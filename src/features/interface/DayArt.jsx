import {Sprout} from "lucide-react";
import {timeOfDay} from "./behavior.js";

export function DayArt({date}){
  const time=timeOfDay(date);
  return <svg className="leaf-art" data-time={time} viewBox="0 0 360 196" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
    <circle cx="270" cy={time==="afternoon"?44:77} r={time==="evening"?17:24} fill="var(--disc)"/>
    {time==="evening"?<g fill="var(--reader-text)">{[[148,48],[214,24],[319,55],[179,79],[335,20]].map(([x,y])=><circle key={x} cx={x} cy={y} r="1.6"/>)}</g>:
    <path d="M104 58q5-1 9 3 3-6 10-7M133 46q4 0 7 3 2-4 7-5" stroke="var(--pine)" fill="none" strokeWidth="1.5"/>}
    <path fill="var(--pine)" opacity=".18" d="M0 125 77 88 106 94 132 91 159 74 176 79 201 68 223 83 259 102 284 91 306 95 341 68 360 66V170H0Z"/>
    <path fill="var(--pine)" opacity=".28" d="M360 73 332 91 300 102 267 116 230 107 219 111 174 87 166 91 114 111 83 116 50 110 0 152V196H360Z"/>
    <path fill="var(--reader-bg)" d="M0 141Q121 128 178 136T360 143V196H0Z"/>
    <path fill="var(--lake)" d="M0 145Q151 134 214 146T360 144V196H0Z"/>
    <path fill="var(--pine)" opacity=".58" d="M360 94Q318 101 301 121T245 139L360 142ZM0 98Q71 112 111 120T224 141H0Z"/>
    <path className="leaf-ripple" stroke="var(--reader-bg)" strokeWidth="2" strokeLinecap="round" d="M191 153h45m12 9h20m-62 4h21m-51 15h39m-75-18h26"/>
    <path fill="var(--pine)" opacity=".8" d="M360 146Q307 156 279 176T196 196H360Z"/>
  </svg>;
}

export function Finish({children}){
  return <div className="leaf-finish" role="status"><Sprout size={32} aria-hidden="true"/><div>{children}</div></div>;
}
