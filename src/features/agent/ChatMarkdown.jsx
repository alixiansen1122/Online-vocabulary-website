import {Fragment} from "react";
import {marked} from "marked";

// Render a small allow-list as React text. No HTML injection, remote images,
// interactive elements or model-controlled navigation.
function show(tokens,depth=0){
  if(depth>12)return null;
  return tokens.map((t,i)=>{
    const child=t.tokens?show(t.tokens,depth+1):t.text;
    switch(t.type){
      case "table":{
        const row=(list,Cell)=>list.map((cell,k)=><Cell key={k}>{show(cell.tokens,depth+1)}</Cell>);
        return <div key={i} className="talk-table"><table><thead><tr>{row(t.header,"th")}</tr></thead>
          <tbody>{t.rows.map((r,k)=><tr key={k}>{row(r,"td")}</tr>)}</tbody></table></div>;
      }
      case "list":{
        const Tag=t.ordered?"ol":"ul";
        return <Tag key={i}>{t.items.map((li,k)=><li key={k}>{show(li.tokens,depth+1)}</li>)}</Tag>;
      }
      case "heading":return <h3 key={i}>{child}</h3>;
      case "blockquote":return <blockquote key={i}>{child}</blockquote>;
      case "strong":return <strong key={i}>{child}</strong>;
      case "em":return <em key={i}>{child}</em>;
      case "del":return <del key={i}>{child}</del>;
      case "paragraph":return <p key={i}>{child}</p>;
      case "code":return <pre key={i}>{t.text}</pre>;
      case "codespan":return <code key={i}>{t.text}</code>;
      case "hr":return <hr key={i}/>;
      case "br":return <br key={i}/>;
      default:return <Fragment key={i}>{child}</Fragment>;
    }
  });
}
export default function ChatMarkdown({text}){
  let tokens;
  try{tokens=marked.lexer(text,{gfm:true,breaks:true});}
  catch{tokens=[{type:"text",text}];}
  return <div className="talk-markdown">{show(tokens)}</div>;
}
