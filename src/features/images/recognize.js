import {createWorker} from "tesseract.js";
import workerPath from "tesseract.js/dist/worker.min.js?url";
import corePath from "tesseract.js-core/tesseract-core-lstm.wasm.js?url";
import {checkText} from "./audit.js";

export async function recognize(batch, entries, progress) {
  const worker=await createWorker(["eng","chi_sim"],1,{
    workerPath,corePath:new URL(corePath,location.href).href,
    langPath:location.origin+"/assets/ocr",gzip:false,workerBlobURL:false,
  });
  try {
    const map=new Map(entries.map(x=>[x.term,x.word]));
    for (const [i,item] of batch.entries()) {
      const {data}=await worker.recognize(item.src);
      progress(i,map.has(item.term)?checkText(data.text,map.get(item.term)):"请先指定单词");
    }
  } finally {await worker.terminate();}
}