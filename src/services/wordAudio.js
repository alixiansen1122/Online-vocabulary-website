// Public, content-versioned word clips only. No user IDs, imported text or examples.
const CACHE = "reader-kokoro-v1";
const INDEX = "/word-audio/library.json";
const recent = new Map();
const pending = new Map();
let generation = 0;
let library, loaded, directory;
function saveDirectory(cache) {
  if (!loaded) return;
  directory ??= cache.put(INDEX, Response.json(loaded)).catch(error => { directory = null; throw error; });
  return directory;
}

export function preparedAudio(term, accent) {
  const clip = loaded && clipFor(loaded, term, accent);
  return clip ? recent.get(clip.url)?.blob : null;
}

export function wordLibrary() {
  return library ??= import("./wordAudioIndex.js")
    .then(module => { loaded = module.default; return loaded; }).catch(error => { library = null; throw error; });
}

export function clipFor(index, term, accent) {
  const key = String(term).trim().toLowerCase();
  if (!Object.hasOwn(index, key)) return null;
  const offset = accent === "uk" ? 2 : 0;
  const id = index[key][offset];
  return { url: "/word-audio/" + (offset ? "uk/" : "us/") + id + ".mp3", size: index[key][offset+1] };
}

async function storage() {
  if (!globalThis.caches) throw Error("浏览器未开放离线存储，请使用 HTTPS 或系统浏览器");
  return caches.open(CACHE);
}

async function readBlob(response, clip) {
  if (response?.status !== 200) throw Error("音频暂时不可用");
  const data = await response.blob();
  if (data.size !== clip.size) throw Error("音频不完整");
  const prefix = new Uint8Array(await data.slice(0, 2).arrayBuffer());
  if (prefix[0] !== 255 || (prefix[1] & 224) !== 224) throw Error("未知的音频格式");
  return data.slice(0, data.size, "audio/mpeg");
}

async function fetchClip(clip) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(clip.url, { signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer" });
    return await readBlob(response, clip);
  } finally { clearTimeout(timer); }
}

async function loadClip(clip, epoch) {
  try {
    const cache = await storage();
    const hit = await cache.match(clip.url);
    if (hit) {
      try { return { blob: await readBlob(hit, clip), saved: true }; }
      catch { await cache.delete(clip.url); }
    }
  } catch { /* Playback still works without persistent storage. */ }
  if (epoch !== generation) throw Error("缓存已清理");
  return { blob: await fetchClip(clip), saved: false };
}

// Share downloads between manual playback, navigation prefetch and offline packs.
// A manual download must report storage failures, even when playback can succeed.
export async function readClip(clip, save = true, required = false) {
  const epoch = generation;
  let job = recent.get(clip.url) || pending.get(clip.url);
  if (!job) {
    job = loadClip(clip, epoch).finally(() => {
      if (pending.get(clip.url) === job) pending.delete(clip.url);
    });
    pending.set(clip.url, job);
  }
  const item = await job;
  if (epoch !== generation) throw Error("缓存已清理");
  if (recent.size >= 8 && !recent.has(clip.url)) recent.delete(recent.keys().next().value);
  recent.set(clip.url, item);
  if (save && !item.saved) {
    item.saving ??= storage().then(cache => {
      if (generation !== epoch) throw Error("缓存已清理");
      return Promise.all([saveDirectory(cache), cache.put(clip.url, new Response(item.blob))]);
    }).then(() => { item.saved = true; }).catch(error => {
      item.saving = null;
      if (required) throw error;
    });
    await item.saving;
    if (required && !item.saved) throw Error("离线存储不可用");
  }
  return item.blob;
}

export async function clearWordAudio() {
  generation++;
  directory = null;
  recent.clear();
  pending.clear();
  await caches.delete(CACHE);
}

export async function cachedPaths() {
  const cache = await storage();
  return new Set((await cache.keys()).map(request => new URL(request.url).pathname));
}

export function selectClips(index, words, accents) {
  const clips = new Map();
  for (const word of words) {
    for (const accent of accents) {
      const clip = clipFor(index, word.term, accent);
      if (clip) clips.set(clip.url, clip);
    }
  }
  return [...clips.values()];
}

export async function downloadClips(clips, signal, progress) {
  const cache = await storage();
  // The offline launch page only needs the public lookup table.
  await wordLibrary();
  await saveDirectory(cache);
  let cursor = 0, done = 0, failed = 0, fatal;
  async function run() {
    while (!signal.aborted && !fatal && cursor < clips.length) {
      const clip = clips[cursor++];
      try { await readClip(clip, true, true); }
      catch (error) {
        failed++;
        if (error.name === "QuotaExceededError") fatal = Error("设备空间不足，已保留下载成功的音频");
        else if (failed >= 5 || navigator.onLine === false) fatal = Error("下载中断，检查网络和存储空间后可继续");
      }
      if (!signal.aborted) progress(++done, failed);
    }
  }
  await Promise.all(Array.from({ length: 5 }, run));
  if (fatal) throw fatal;
  return failed;
}
