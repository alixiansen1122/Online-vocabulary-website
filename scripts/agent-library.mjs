import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
export function writeLibrary(dir) {
  const data=name=>JSON.parse(readFileSync(new URL("../src/data/"+name+".json",import.meta.url),"utf8"));
  const synonyms=data("reviewed-synonyms").entries;
  const images=data("word-imagery");
  const dictionary=new Map();
  for(const {term,meaning,pos,examples,roots} of data("bbdc-yszch").chapters.flatMap(c=>c.words)){
    const key=term.toLowerCase();
    if(dictionary.has(key))continue;
    dictionary.set(key,JSON.stringify({term,pos,meaning,roots,example:examples?.[0],
      idea:images[key]?.core,related:synonyms[key]?.items.slice(0,2).map(({term,usage})=>({term,usage}))}).slice(0,1550));
  }
  writeFileSync(join(dir,"library.json"),JSON.stringify(Object.fromEntries(dictionary)));
}
