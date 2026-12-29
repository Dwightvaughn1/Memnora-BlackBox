"use client";
import {useEffect,useMemo,useState} from "react";
import type {Connection} from "../lib/provider-vault";
import type {Turn} from "../lib/feedback";
import type {Run} from "../lib/ledger";

function turns(run:Run):{turn:Partial<Turn>;prompt:string;hash:string}[] {
  return run.events.filter(e=>e.step==="Model turn").map(e=>{
    let turn:Partial<Turn>={};try{turn=JSON.parse(e.output);}catch{}
    return {turn,prompt:e.input,hash:e.hash};
  });
}
function parent(run:Run) {return run.events.find(e=>e.step==="Conversation link")?.input||"";}
export function ChatTranscript({run}:{run:Run}) {
  const messages=turns(run);
  return <div className="chattranscript">
    <div className="chatbubble userbubble"><small>You · starting prompt</small><p>{run.events.find(e=>e.step==="Exchange request")?.input||"Prompt unavailable"}</p></div>
    {messages.map(({turn:t,prompt,hash},i)=><div key={hash} className={"chatbubble "+(i===1?"secondbubble":"firstbubble")}>
      <small>{t.name||"Model"} · {t.provider} · {t.model} · {i===1?"Feedback":"Response"}</small>
      <p>{t.response||"No response recorded."}</p>
      <details><summary>What this model received</summary><pre>{prompt}</pre><small>Response ID · {t.responseId||"Unavailable"}</small><code>{hash}</code></details>
    </div>)}
    {run.note.startsWith("Exchange incomplete")&&<div className="alert">{run.note}</div>}
  </div>;
}
function RepairConnection({space}:{space:Connection}) {
  const [key,setKey]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  async function repair() {
    setBusy(true);setMessage("");
    try {
      const r=await fetch("/api/connections",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"replace-test",id:space.id,key})});
      const d=await r.json() as {error?:string;message?:string};
      if(!r.ok)throw new Error(d.error||"Could not check the key.");
      setKey("");setMessage("Key saved. "+(d.message||"Provider accepted the key."));
    }catch(e){setMessage(e instanceof Error?e.message:"Could not check the key.");}finally{setBusy(false);}
  }
  return <div className="outcomebox">
    <h3>Repair {space.provider} connection</h3>
    <p>Paste the full API secret for {space.name}. Include the existing prefix once. BlackBox will check it with the provider before replacing the saved key.</p>
    <form onSubmit={e=>{e.preventDefault();repair();}}>
      <label className="connectlabel">Full API secret<input type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)}/></label>
      <button className="primary" disabled={busy||!key.trim()}>{busy?"Checking…":"Check and save key"}</button>
    </form>
    {message&&<p role="status">{message}</p>}
  </div>;
}
export default function AIChatView({runs,selected,busy,send,select,openSpaces}:{runs:Run[];selected:string;busy:boolean;send:(a:string,b:string,prompt:string,parent?:string)=>Promise<boolean>;select:(id:string)=>void;openSpaces:()=>void}) {
  const [spaces,setSpaces]=useState<Connection[]>([]);
  const [first,setFirst]=useState("");
  const [second,setSecond]=useState("");
  const [draft,setDraft]=useState("");
  const [thread,setThread]=useState("");
  const [notice,setNotice]=useState("");
  const exchanges=useMemo(()=>runs.filter(r=>r.mode==="exchange"),[runs]);
  useEffect(()=>{
    fetch("/api/connections",{cache:"no-store"}).then(r=>r.json() as Promise<{connections?:Connection[];error?:string}>).then(d=>{
      if(d.error){setNotice(d.error);return;}
      const c=d.connections||[];setSpaces(c);setFirst(c[0]?.id||"");setSecond(c[1]?.id||"");
    }).catch(()=>setNotice("Could not load model spaces."));
  },[]);
  useEffect(()=>{
    const r=exchanges.find(r=>r.id===selected);
    if(r){setThread(selected);const t=turns(r);if(t[0]?.turn.connectionId&&t[1]?.turn.connectionId){setFirst(t[0].turn.connectionId);setSecond(t[1].turn.connectionId);}}
  },[selected,exchanges]);
  const current=exchanges.find(r=>r.id===thread);
  const history:Run[]=[];
  let cursor=current;
  const visited=new Set<string>();
  while(cursor&&!visited.has(cursor.id)) {visited.add(cursor.id);history.unshift(cursor);cursor=exchanges.find(r=>r.id===parent(cursor!));}
  const rootIds=new Set(exchanges.map(parent).filter(Boolean));
  const conversations=exchanges.filter(r=>!rootIds.has(r.id));
  const currentTurns=current?turns(current):[];
  const canContinue=!!current&&currentTurns.length===3;
  const failedSpace=current?.note.includes("HTTP 401")?spaces.find(c=>c.id===(current.note.includes("Feedback turn")?second:first)):undefined;
  function pick(id:string) {
    setThread(id);setDraft("");setNotice("");
    const r=exchanges.find(x=>x.id===id),t=r?turns(r):[];
    if(t[0]?.turn.connectionId&&t[1]?.turn.connectionId){setFirst(t[0].turn.connectionId);setSecond(t[1].turn.connectionId);}
  }
  async function submit() {
    if(!draft.trim()||!first||!second||first===second)return;
    const ok=await send(first,second,draft.trim(),canContinue?current?.id:undefined);
    if(ok)setDraft("");
  }
  return <>
    <div className="heading"><div><div className="eyebrow">MODEL CONVERSATIONS</div><h1>AI chat</h1><p>Watch two models exchange messages and follow their feedback.</p></div>
      <button className="outline" onClick={()=>{setThread("");setDraft("");setNotice("");}}>New chat</button></div>
    <div className="panel info chatpanel">
      <div className="chatselectors">
        <label className="connectlabel">First model<select value={first} disabled={canContinue||busy} onChange={e=>setFirst(e.target.value)}><option value="">Select a space</option>{spaces.map(c=><option key={c.id} value={c.id}>{c.name} · {c.provider} · {c.id.slice(0,6)}</option>)}</select></label>
        <label className="connectlabel">Feedback model<select value={second} disabled={canContinue||busy} onChange={e=>setSecond(e.target.value)}><option value="">Select a space</option>{spaces.map(c=><option key={c.id} value={c.id}>{c.name} · {c.provider} · {c.id.slice(0,6)}</option>)}</select></label>
      </div>
      {spaces.length<2&&<p>Two saved model spaces are needed. <button className="outline" onClick={openSpaces}>Open Model spaces</button></p>}
      {notice&&<p role="status">{notice}</p>}
      <div className="chatlog" aria-live="polite">
        {history.length?history.map(r=><ChatTranscript key={r.id} run={r}/>):<p className="note">Enter a starting prompt. The first model answers, the second gives feedback, and the first replies.</p>}
      </div>
      {failedSpace&&<RepairConnection key={failedSpace.id} space={failedSpace}/>}
      <form onSubmit={e=>{e.preventDefault();submit();}}>
        <label className="connectlabel">{canContinue?"Follow-up message":"Starting message"}<textarea rows={3} maxLength={4000} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Write a message to the models…"/></label>
        <button className="primary" disabled={busy||!first||!second||first===second||!draft.trim()}>{busy?"Models exchanging messages…":"Send to models"}</button>
        <p className="note">Each send makes up to three billable API calls. Previous context is limited to the latest four exchanges.</p>
      </form>
    </div>
    <div className="panel info" style={{marginTop:16}}><h2>Chat history</h2>
      {conversations.map(r=><button className={thread===r.id?"item chosen":"item"} key={r.id} onClick={()=>pick(r.id)}><b>{r.title}</b><small>{new Date(r.created).toLocaleString()} · {r.note.startsWith("Exchange incomplete")?"Incomplete":"Recorded"}</small></button>)}
      {!conversations.length&&<p>No conversations recorded yet.</p>}
    </div>
  </>;
}
