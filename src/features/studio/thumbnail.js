export async function noteThumbnail(file) {
  if(file.size>12e6 || !/^image\/(jpeg|png|webp)$/.test(file.type)) throw Error("请选择 12 MB 内的 JPG、PNG 或 WebP 图片");
  const bmp=await createImageBitmap(file);
  try {
    const canvas=document.createElement("canvas");
    for(const max of [540,360,240,160]) {
      const scale=Math.min(1,max/Math.max(bmp.width,bmp.height));
      canvas.width=Math.max(1,Math.round(bmp.width*scale)); canvas.height=Math.max(1,Math.round(bmp.height*scale));
      canvas.getContext("2d").drawImage(bmp,0,0,canvas.width,canvas.height);
      const src=canvas.toDataURL("image/webp",.72);
      if(src.startsWith("data:image/webp;") && src.length<=28000) return src;
    }
    throw Error("图片压缩失败");
  } finally { bmp.close(); }
}