const full=import.meta.glob("./*.webp",{eager:true,import:"default"});
const small=import.meta.glob("./thumbs/*.webp",{eager:true,import:"default"});
const media=import.meta.glob("./motion/*.{bin,mp4}",{eager:true,query:"?url",import:"default"});
export const scenes = [
  {id:"summer",name:"夏日溪谷",color:"#F6F9E8"},
  {id:"mist",name:"雾湖松影",color:"#F0F1EA"},
  {id:"coast",name:"海风小憩",color:"#F0F7FA"},
  {id:"snow",name:"雪夜灯火",color:"#212F4D"},
  {id:"station",name:"夏末电车站",color:"#F9F1E6"}
].map(scene=>({
  ...scene,
  url:full["./"+scene.id+".webp"],
  thumb:small["./thumbs/"+scene.id+".webp"],
  motion:media["./motion/"+scene.id+".bin"],
  video:media["./motion/"+scene.id+".mp4"]
}));
