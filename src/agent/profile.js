export const blankProfile = {goal:"",interest:"",minutes:10,enabled:false};
export function checkedProfile(value) {
  const {goal,interest,minutes,enabled} = value;
  if (![goal,interest].every(s=>typeof s==="string" && s.length<=60) ||
      !Number.isInteger(minutes) || minutes<1 || minutes>60 || typeof enabled!=="boolean") {
    throw Error("请检查偏好和每日时长");
  }
  return {goal,interest,minutes,enabled};
}
const key = owner=>"reader:coach:profile:"+owner;
export function loadProfile(owner) {
  try { return checkedProfile(JSON.parse(localStorage.getItem(key(owner)))); }
  catch { return blankProfile; }
}
export function saveProfile(owner,profile) {
  if (!profile) localStorage.removeItem(key(owner));
  else localStorage.setItem(key(owner),JSON.stringify(checkedProfile(profile)));
}
