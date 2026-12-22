import sharp from "sharp";
import fs from "node:fs";
import images from "../src/data/memory-images.json" with {type:"json"};
const output = {};
for (const [term, entry] of Object.entries(images)) {
  const pixels = await sharp("public"+entry.src).resize(9,8,{fit:"fill"}).greyscale().raw().toBuffer();
  output[term] = Array.from(pixels,(value,i)=>i%9===8?"":Number(value>pixels[i+1])).join("");
}
fs.writeFileSync("src/data/art-index.json",JSON.stringify(output,null,2)+"\n");
console.log(Object.keys(output).length);
