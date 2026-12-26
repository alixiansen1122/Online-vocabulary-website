export function motionLevel(prefs,reduced=false){
  if(reduced||prefs.motion===false)return "off";
  return prefs.rich?"rich":"gentle";
}

// A pause starts a fresh reading gesture. Holding down next should never queue slides.
export function transition(previous,word,book,index,time,level){
  if(!previous||level==="off"||!word||time-previous.time<185)return null;
  const direction=index<previous.index?-1:1;
  const flip=book!==previous.book;
  if(!flip&&previous.word===word)return null;
  return {flip,direction,distance:(level==="rich"?22:10)*direction,ms:flip?280:160};
}

export function timeOfDay(date){
  const hour=new Date(date).getHours();
  return hour<6||hour>=18?"evening":hour<12?"morning":"afternoon";
}

export function milestones(longest){
  return [7,30,100].map(days=>({days,earned:longest>=days}));
}

export const BREAK_INTERVAL=40*60*1000;
export function restClock(state,now,activeMs){
  const ms=(now-state.at>5*60000?0:state.ms)+activeMs;
  return {at:now,ms:ms>=BREAK_INTERVAL?0:ms,remind:ms>=BREAK_INTERVAL};
}
