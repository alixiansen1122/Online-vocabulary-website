import { plainText } from "./providers.js";

function definition(lines, phonetic, source) {
  const short = lines.filter(v=>typeof v==="string").map(plainText)
    .filter(s=>/\p{Script=Han}/u.test(s))
    .map(s=>s.split(/[；;]/).slice(0,5).join("；").slice(0,110));
  if (!short.length) return null;
  return {meaning:[...new Set(short)].slice(0,5).join("\n"), phonetic:plainText(phonetic).slice(0,60),source};
}

export function parseYoudaoDefinition(data, term) {
  const item=data?.ec?.word?.[0];
  const phonetic=item?.usphone || item?.phone || data.simple?.word?.[0]?.usphone;
  const lines=(item?.trs || []).flatMap(entry=>(entry.tr||[]).flatMap(x=>x.l?.i||[]));
  const web=data.web_trans?.["web-translation"]?.find(x=>x.key?.toLowerCase()===term.toLowerCase());
  return definition(lines,phonetic,"有道词典") || definition((web?.trans||[]).map(x=>x.value),phonetic,"有道网络释义");
}

export function parseIcibaDefinition(html) {
  const json=html.match(/<script\b[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i)?.[1];
  if (!json) return null;
  const symbol=JSON.parse(json)?.props?.pageProps?.initialReduxState?.word?.wordInfo?.baesInfo?.symbols?.[0];
  return definition((symbol?.parts||[]).map(x=>(x.part||"")+" "+(x.means||[]).filter(s=>typeof s==="string").join("；")),
    symbol?.ph_am || symbol?.ph_en,"爱词霸");
}

export async function dictionaryResponse(raw, fetcher=fetch) {
  const word=(raw||"").trim().replace(/’/g,"'").replace(/\s+/g," ").toLowerCase();
  if(word.length>100 || !/^[a-z][a-z '-]*$/.test(word)) return Response.json({entry:null},{status:400});
  const term=encodeURIComponent(word);
  for(const [address,parse] of [
    ["https://dict.youdao.com/jsonapi?q="+term,async r=>parseYoudaoDefinition(await r.json(),word)],
    ["https://www.iciba.com/word?w="+term,async r=>parseIcibaDefinition(await r.text())],
  ]) {
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),3200);
    try {
      const response=await fetcher(address,{signal:controller.signal,headers:{Accept:"application/json,text/html"}});
      if(!response.ok) continue;
      const entry=await parse(response);
      if(entry) return Response.json({entry},{headers:{"Cache-Control":"public, max-age=3600"}});
    } catch { /* Try the other dictionary; a missing result must not prevent adding a word. */ }
    finally {clearTimeout(timer);}
  }
  return Response.json({entry:null},{headers:{"Cache-Control":"no-store"}});
}
