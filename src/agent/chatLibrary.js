export const defaultTeacher={name:"小雅",style:"温柔耐心",language:"中文",depth:"标准",level:"雅思",target:"",instructions:""};
export function teacherText(t){
  return [t.name,t.style,t.language+"回答",t.depth+"讲解",t.level,t.target&&"目标 "+t.target,t.instructions].filter(Boolean).join(" · ");
}
export function recentPairs(items){
  const pairs=[];
  for(const {question,reply,stopped} of [...items].reverse()){
    if(!reply||stopped)continue;
    const next={question,reply};
    if(pairs.length>=6||JSON.stringify([next,...pairs]).length>14000)break;
    pairs.unshift(next);
  }
  return pairs;
}
export const chatKey=(owner,book)=>"reader.chat.v1:"+JSON.stringify([owner,book]);
export const teacherKey=owner=>"reader.teachers.v1:"+owner;
export function loadChat(key){
  try{
    const data=JSON.parse(localStorage.getItem(key));
    if(data&&Array.isArray(data.threads)&&data.threads.every(t=>typeof t.id==="string"&&
      Array.isArray(t.turns)&&t.turns.every(m=>typeof m.reply==="string"&&typeof m.question==="string")))return data;
  }catch{/* allow chat when storage is blocked */}
  return {threads:[],active:"",daily:""};
}
export function loadTeachers(key){
  try{
    const data=JSON.parse(localStorage.getItem(key));
    if(data?.list?.[data.active]&&data.list.every(t=>Object.keys(defaultTeacher).every(k=>typeof t[k]==="string")))return data;
  }catch{/* use defaults */}
  return {active:0,list:[defaultTeacher]};
}
export function saveLocal(key,value){
  try{
    localStorage.setItem(key,JSON.stringify(value));
    return true;
  }catch{return false;}
}
