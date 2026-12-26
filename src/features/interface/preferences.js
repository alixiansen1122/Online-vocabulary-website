import {createContext,useContext} from "react";
export const InterfaceContext=createContext(null);
export function useInterface(){return useContext(InterfaceContext);}
export const modes={standard:"标准",simple:"极简",visual:"图像"};
export const defaults={mode:"standard",compact:false,motion:true,rich:false,rest:true,haptic:false,resume:false,auto:false,aux:100};
export const locations=["home","review","quiz","calendar","partners","garden","library","shelf","listen","mixed","walkman","reading","coach","errors","report","appearance","poster","community"];
export function pulse(enabled){if(enabled&&navigator.vibrate)navigator.vibrate(12);}
