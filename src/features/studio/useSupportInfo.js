import {useEffect,useState} from "react";

export function useSupportInfo(community,access,area,today){
  const [info,saveInfo]=useState();
  const { receive,pro } = access;
  const setInfo = (value) => { saveInfo(value); receive(value); };
  const { call: communityCall, connected: communityConnected } = community;
  async function refresh(syncOrders=true){
    const latest=await communityCall({action:"support.info",syncOrders});
    setInfo(latest);window.dispatchEvent(new Event("coach-usage"));return latest;
  }
  useEffect(()=>{
    let current=true;
    if(communityConnected && ["home","support","poster","admin","appearance","report"].includes(area))
      communityCall({action:"support.info",syncOrders:area==="support"||area==="admin"}).then(data=>{if(current){saveInfo(data);receive(data);}}).catch(()=>{if(current){saveInfo(null);receive(null);}});
    return ()=>{current=false;};
  },[communityCall,communityConnected,area,today,receive,pro]);
  useEffect(()=>{
    if(!communityConnected||area!=="support")return;
    let active=true,last=Date.now();
    const sync=async()=>{
      if(document.hidden||Date.now()-last<5000)return;
      last=Date.now();
      try{
        const data=await communityCall({action:"support.info",syncOrders:true});
        if(active){saveInfo(data);receive(data);window.dispatchEvent(new Event("coach-usage"));}
      }catch{/* Keep the latest checked order history visible while offline. */}
    };
    window.addEventListener("focus",sync);
    document.addEventListener("visibilitychange",sync);
    const interval=setInterval(sync,65000);
    const stop=setTimeout(()=>clearInterval(interval),600000);
    return ()=>{active=false;window.removeEventListener("focus",sync);document.removeEventListener("visibilitychange",sync);clearInterval(interval);clearTimeout(stop);};
  },[area,communityConnected,communityCall,receive]);
  return {info,refresh};
}
