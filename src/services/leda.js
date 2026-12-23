// Public Leda packs contain consecutive, unmodified MP3 files. Only the chosen clip reaches the player.
const CACHE = "reader-leda-v1";
const INDEX = "/leda/directory.json";
const pending = new Map();
const recent = new Map();
let catalog, loaded, generation = 0;
export function sourceKey(accent) {
  return accent === "uk" ? "ukWordVoice" : "usWordVoice";
}

export function voiceKey(term,accent) {
  return accent + ":" + term.trim().toLowerCase();
}

export function wordSource(settings, term, accent) {
  return settings.wordVoices?.[voiceKey(term, accent)] ?? settings[sourceKey(accent)] ?? "browser";
}

function library() {
  return catalog ??= import("./ledaIndex.js").then(({default: packs}) => {
    const index = new Map();
    for (const [us, uk, rows] of packs) {
      const groups = [us,uk].map((hash,i)=>({
        url: "/leda/"+(i ? "uk" : "us")+"/"+hash+".bin", hash, size:0
      }));
      for (const [term,usBytes,ukBytes] of rows) {
        const clips = [usBytes,ukBytes].map((size,i)=>{
          const pack = groups[i];
          const start = pack.size;
          pack.size += size;
          return { pack, start, end: pack.size };
        });
        index.set(term,{us:clips[0],uk:clips[1]});
      }
    }
    loaded = index;
    return index;
  }).catch(error=>{catalog=null; throw error;});
}

export async function recordingFor(term, accent) {
  const index = await library();
  return index.get(term.trim().toLowerCase())?.[accent];
}

export function preparedRecording(term,accent) {
  const clip = loaded?.get(term.trim().toLowerCase())?.[accent];
  return clip && recent.get(clip.pack.url)?.blob.slice(clip.start,clip.end,"audio/mpeg");
}

async function verifiedBlob(response, pack) {
  if (response?.status !== 200) throw Error("录音未加载");
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== pack.size) throw Error("录音不完整");
  if (globalThis.crypto?.subtle) {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    const prefix = Array.from(hash.slice(0,10),b=>b.toString(16).padStart(2,"0")).join("");
    if (prefix !== pack.hash) throw Error("录音校验失败");
  }
  return new Blob([bytes]);
}

async function loadPack(pack, epoch) {
  let cache;
  try {
    cache = await caches.open(CACHE);
    const response = await cache.match(pack.url);
    if (response) {
      try {return {blob:await verifiedBlob(response,pack),saved:true};}
      catch {await cache.delete(pack.url);}
    }
  } catch { /* Playback can continue without persistent storage. */ }
  if (navigator.onLine === false || epoch !== generation) throw Error("录音未缓存");
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),10000);
  try {
    const response = await fetch(pack.url, {credentials:"omit", referrerPolicy:"no-referrer",signal:controller.signal});
    const blob = await verifiedBlob(response,pack);
    if (cache && epoch === generation) {
      try {
        await cache.put(pack.url,new Response(blob));
        return {blob,saved:true};
      } catch { /* The download UI reports insufficient space. */ }
    }
    return {blob,saved:false};
  } finally {clearTimeout(timer);}
}

async function getPack(pack, required = false) {
  const epoch = generation;
  const key = pack.url;
  let job = recent.get(key);
  if (required) job = null; // Recheck persistent storage after eviction or cleanup by another tab.
  job ??= pending.get(key);
  if (!job) {
    job = loadPack(pack,epoch).finally(()=>{if(pending.get(key)===job) pending.delete(key);});
    pending.set(key,job);
  }
  const item = await job;
  if (epoch !== generation) throw Error("录音缓存已清理");
  if (required && !item.saved) throw Error("无法保存录音，请检查存储权限和可用空间。");
  if (recent.size>=4) recent.delete(recent.keys().next().value);
  recent.set(key,item);
  return item.blob;
}

export async function readRecording(term,accent) {
  const clip = await recordingFor(term,accent);
  if (!clip) return null;
  const blob = await getPack(clip.pack);
  return blob.slice(clip.start,clip.end,"audio/mpeg");
}

export async function planRecordings(terms, accents) {
  const index = await library();
  const packs = new Set();
  for (const term of terms) {
    const pair = index.get(term.trim().toLowerCase());
    if (pair) for (const accent of accents) packs.add(pair[accent].pack);
  }
  return [...packs];
}

export async function saveRecordings(packs, signal, progress) {
  const cache = await caches.open(CACHE);
  const index = await library();
  const epoch = generation;
  let next = 0, failure;
  async function worker() {
    while (!signal.aborted && !failure && next<packs.length) {
      const pack = packs[next++];
      try {
        await getPack(pack,true);
        progress(pack);
      } catch (error) {failure = error;}
    }
  }
  await Promise.all(Array.from({length:4}, worker));
  if (epoch !== generation) throw Error("录音缓存已清理");
  // Keep downloaded chapters playable during a voice upgrade, including after a pause.
  const previous = await (await cache.match(INDEX))?.json().catch(()=>null);
  const available = new Set((await cache.keys()).map(request=>new URL(request.url).pathname));
  const obsolete = new Set();
  const directory = Object.fromEntries(Array.from(index, ([term,{us,uk}])=>[
    term,[us,uk].map((clip,i)=>{
      const old = previous?.[term]?.[i];
      if (old && old[0] !== clip.pack.url && available.has(old[0])) {
        if (!available.has(clip.pack.url)) return old;
        obsolete.add(old[0]);
      }
      return [clip.pack.url,clip.start,clip.end];
    })
  ]));
  await cache.put(INDEX,Response.json(directory));
  for (const clips of Object.values(directory)) for (const [url] of clips) obsolete.delete(url);
  for (const url of obsolete) if (/^\/leda\/(us|uk)\/[a-f0-9]{20}\.bin$/.test(url)) await cache.delete(url);
  if (failure) throw failure;
}

export async function recordingStatus(packs) {
  if (!await caches.has(CACHE)) return {saved:new Set(),count:0,bytes:0,indexed:false,any:false};
  const cache = await caches.open(CACHE);
  const keys = new Set((await cache.keys()).map(request => new URL(request.url).pathname));
  const saved = packs.filter(pack => keys.has(pack.url));
  return {
    saved: new Set(saved.map(pack=>pack.url)),
    count: saved.length,
    bytes: saved.reduce((total, pack) => total + pack.size, 0),
    indexed: keys.has(INDEX) && (!packs.length || await directoryCovers(cache,packs)),
    any: [...keys].some(key => key.endsWith(".bin")),
  };
}

async function directoryCovers(cache,packs) {
  const directory = await (await cache.match(INDEX))?.json().catch(()=>null);
  const urls = new Set(Object.values(directory || {}).flatMap(pair=>pair.map(clip=>clip?.[0])));
  return packs.every(pack=>urls.has(pack.url));
}

export async function clearRecordings(packs) {
  generation++;
  recent.clear();
  pending.clear();
  if (packs) {
    const cache = await caches.open(CACHE);
    for (const pack of packs) await cache.delete(pack.url);
  } else await caches.delete(CACHE);
}
