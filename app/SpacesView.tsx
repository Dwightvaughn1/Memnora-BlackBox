"use client";
import {useEffect,useRef,useState} from "react";
import type {Connection,ConnectionProvider} from "../lib/provider-vault";
import type {SpaceMessage} from "../lib/agent-space";
import type {Run} from "../lib/ledger";
import KnowledgeLibrary from "./KnowledgeLibrary";
import {ChatTranscript} from "./AIChatView";

const labels:Record<ConnectionProvider,string>={openai:"OpenAI",xai:"Grok · xAI",groq:"Groq",gemini:"Gemini",external:"External chatbot"};
type Legacy="openai"|"grok"|"groq"|"gemini";
export default function SpacesView({runs,inspect,onChanged}:{runs:Run[];inspect:(id:string)=>void;onChanged:()=>void}) {
  const [spaces,setSpaces]=useState<Connection[]>([]);
  const [legacy,setLegacy]=useState<Legacy[]>([]);
  const [active,setActive]=useState("");
  const [msgs,setMsgs]=useState<SpaceMessage[]>([]);
  const [adding,setAdding]=useState(false);
  const [name,setName]=useState("");
  const [provider,setProvider]=useState<ConnectionProvider>("openai");
  const [model,setModel]=useState("gpt-4o-mini");
  const [key,setKey]=useState("");
  const [draft,setDraft]=useState("");
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [inbox,setInbox]=useState(false);
  const [token,setToken]=useState("");
  const [settings,setSettings]=useState(false);
  const [replacement,setReplacement]=useState("");
  const [forward,setForward]=useState("");
  const [destination,setDestination]=useState("");
  const [confirmDelete,setConfirmDelete]=useState(false);
  const activeRef=useRef(active);
  activeRef.current=active;
  const current=spaces.find(c=>c.id===active);
  const defaults:Record<ConnectionProvider,string>={openai:"gpt-4o-mini",xai:"grok-4.7",groq:"llama-3.3-70b-versatile",gemini:"gemini-2.5-flash",external:"External chatbot"};
  async function post(url:string,body:object) {
    const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    const d=await r.json() as {error?:string;connection?:Connection;token?:string;message?:string;ok?:boolean;reply?:SpaceMessage};
    if(!r.ok)throw new Error(d.error||"Request failed.");
    return d;
  }
  async function loadSpaces() {
    const r=await fetch("/api/connections",{cache:"no-store"});
    const d=await r.json() as {connections?:Connection[];legacy?:Legacy[];error?:string};
    if(!r.ok)throw new Error(d.error||"Could not load spaces.");
    setSpaces(d.connections||[]);setLegacy(d.legacy||[]);
    setActive(old=>old||(d.connections?.[0]?.id||""));
  }
  async function loadMessages(id:string) {
    if(!id)return;
    const r=await fetch("/api/space-chat?id="+encodeURIComponent(id),{cache:"no-store"});
    const d=await r.json() as {messages?:SpaceMessage[];inbox?:boolean;error?:string};
    if(!r.ok)throw new Error(d.error||"Could not load messages.");
    if(activeRef.current===id){setMsgs(d.messages||[]);setInbox(!!d.inbox);}
  }
  useEffect(()=>{loadSpaces().catch(e=>setNotice(e.message));},[]);
  useEffect(()=>{
    setMsgs([]);setToken("");setInbox(false);setSettings(false);setReplacement("");setForward("");setConfirmDelete(false);
    if(!active)return;
    loadMessages(active).catch(e=>setNotice(e.message));
    const timer=setInterval(()=>{loadMessages(active).catch(()=>{});},15000);
    return ()=>clearInterval(timer);
  },[active]);
  async function perform(fn:()=>Promise<void>) {
    setBusy(true);setNotice("");
    try{await fn();}catch(e){setNotice(e instanceof Error?e.message:"Request failed.");}finally{setBusy(false);}
  }
  function choose(id:string) {setActive(id);setAdding(false);setDraft("");setNotice("");}
  async function add(legacyKey?:Legacy) {
    await perform(async()=>{
      const p=legacyKey==="grok"?"xai":legacyKey||provider;
      const d=await post("/api/connections",{action:"add",name:legacyKey?labels[p as ConnectionProvider]:name,provider:p,model:legacyKey?defaults[p as ConnectionProvider]:model,key,legacy:legacyKey});
      await loadSpaces();setActive(d.connection!.id);setAdding(false);setName("");setKey("");setNotice("Space created.");
    });
  }
  async function send() {
    if(!current||!draft.trim())return;
    await perform(async()=>{
      const d=await post("/api/space-chat",{action:"send",id:current.id,text:draft});
      setDraft("");await loadMessages(current.id);onChanged();
      if(d.reply?.role==="error")setNotice("The model could not respond. Check connection settings below.");
    });
  }
  async function spaceAction(action:string,extra:object={}) {
    if(!current)return;
    await perform(async()=>{
      const d=await post("/api/space-chat",{action,id:current.id,...extra});
      if(action==="create-inbox"){setToken(d.token||"");setInbox(true);setNotice("Copy the inbox token now. It is shown once.");}
      if(action==="revoke-inbox"){setToken("");setInbox(false);setNotice("Inbox token revoked.");}
      if(action==="forward"){setForward("");setNotice("Message delivered to the selected space.");onChanged();}
    });
  }
  const earlier=runs.filter(r=>r.mode==="exchange");
  return <>
    <div className="heading"><div><div className="eyebrow">AGENT WORKSPACE</div><h1>Spaces</h1><p>Each agent has a place to receive prompts and respond.</p></div>
      <button className="primary" onClick={()=>{setAdding(true);setNotice("");}}>Add space</button></div>
    {notice&&<div role="status" className="success">{notice}<button onClick={()=>setNotice("")} aria-label="Dismiss">×</button></div>}
    <KnowledgeLibrary/>
    <div className="spaceslayout">
      <section className="panel info spaceindex"><h2>Agents</h2>
        {spaces.map(c=><button key={c.id} className={active===c.id&&!adding?"item chosen":"item"} onClick={()=>choose(c.id)}><b>{c.name}</b><small>{labels[c.provider]} · {c.id.slice(0,6)}</small></button>)}
        {!spaces.length&&<p>No spaces yet.</p>}
      </section>
      <section className="panel info spacechat">
      {adding?<form onSubmit={e=>{e.preventDefault();add();}}>
        <h2>Add an agent space</h2>
        <label className="connectlabel">Name<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="Memnora"/></label>
        <label className="connectlabel">Provider<select value={provider} onChange={e=>{const p=e.target.value as ConnectionProvider;setProvider(p);setModel(defaults[p]);}}>{Object.entries(labels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
        {provider==="external"?<p>After creating this space, enable its inbox in Settings to connect your chatbot.</p>:<>
        <label className="connectlabel">Model ID<input required value={model} onChange={e=>setModel(e.target.value)}/></label>
        <label className="connectlabel">Full API key<input type="password" autoComplete="off" required value={key} onChange={e=>setKey(e.target.value)}/></label>
        <label className="connectlabel">Or choose key file<input type="file" accept=".txt,text/plain" onChange={async e=>{const f=e.target.files?.[0];if(f&&f.size<10000)setKey((await f.text()).trim());}}/></label>
        </>}
        <button className="primary" disabled={busy||!name.trim()||(provider!=="external"&&!key.trim())}>Create space</button> <button type="button" className="outline" onClick={()=>{setAdding(false);setKey("");}}>Cancel</button>
        {legacy.length>0&&<div><h3>Use a previously saved key</h3>{legacy.map(l=><button type="button" className="outline" key={l} disabled={busy} onClick={()=>add(l)}>{l==="grok"?"Grok":labels[l]} key</button>)}</div>}
      </form>:current?<>
        <div className="spaceheading"><div><div className="eyebrow">{labels[current.provider]}</div><h2>{current.name}</h2><small>{current.model}</small></div>
          <button className="outline" onClick={()=>setSettings(!settings)}>{settings?"Close settings":"Settings & inbox"}</button></div>
        <div className="chatlog spacechatlog" aria-live="polite">
          {!msgs.length&&<p className="note">Send a message to this agent. Messages from other agents will also appear here.</p>}
          {msgs.map(m=><div key={m.id} className={"chatbubble "+(m.role==="user"?"userbubble":m.role==="agent"?"secondbubble":"firstbubble")}>
            <small>{m.source} · {new Date(m.created).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}</small><p>{m.text}</p>
            {m.role==="assistant"&&spaces.length>1&&<><button className="textbtn" onClick={()=>{setForward(forward===m.id?"":m.id);setDestination("");}}>Send to another agent</button>
              {forward===m.id&&<div><select value={destination} onChange={e=>setDestination(e.target.value)}><option value="">Choose agent</option>{spaces.filter(c=>c.id!==current.id).map(c=><option key={c.id} value={c.id}>{c.name} · {labels[c.provider]}</option>)}</select>
                <button className="outline" disabled={busy||!destination} onClick={()=>spaceAction("forward",{id:destination,sourceSpace:current.id,messageId:m.id})}>Forward</button></div>}</>}
            <details><summary>Record</summary><button className="textbtn" onClick={()=>inspect(m.runId)}>Open ledger record</button></details>
          </div>)}
        </div>
        <form onSubmit={e=>{e.preventDefault();send();}}>
          <label className="connectlabel">Message {current.name}<textarea rows={3} maxLength={16000} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Type a prompt…"/></label>
          <button className="primary" disabled={busy||!draft.trim()}>{busy?"Waiting for agent…":"Send message"}</button>
        </form>
        {settings&&<div className="spacesettings">
          <h3>Agent inbox</h3><p>Allow another application to send prompts to this space. Each token allows up to 120 requests per hour.</p>
          <div className="resultactions"><button className="outline" disabled={busy} onClick={()=>spaceAction("create-inbox")}>{inbox?"Rotate inbox token":"Enable inbox"}</button>
            {inbox&&<button className="outline" disabled={busy} onClick={()=>spaceAction("revoke-inbox")}>Revoke token</button>}</div>
          {token&&<div><p>Endpoint</p><code>{typeof window!=="undefined"?window.location.origin:""}/api/agent-inbox/{current.id}</code><p>Bearer token · shown once</p><code>{token}</code>
            {current.provider==="external"&&<p>Poll this endpoint with GET to receive pending prompts. POST {"{\"replyTo\":\"prompt ID\",\"reply\":\"response text\"}"} to reply using the same token.</p>}
            <p>Send a JSON POST with <code>{'{"sender":"Agent name","prompt":"Your prompt"}'}</code> and the token in the Authorization header.</p></div>}
          {current.provider!=="external"&&<><h3>Provider key</h3>
          <form onSubmit={e=>{e.preventDefault();perform(async()=>{const d=await post("/api/connections",{action:"replace-test",id:current.id,key:replacement});setReplacement("");setNotice("Key saved. "+d.message);});}}>
            <label className="connectlabel">Replacement API key<input type="password" autoComplete="off" value={replacement} onChange={e=>setReplacement(e.target.value)}/></label>
            <button className="outline" disabled={busy||!replacement.trim()}>Check and replace key</button>
          </form>
          <div className="resultactions"><button className="outline" disabled={busy} onClick={()=>perform(async()=>{const d=await post("/api/connections",{action:"test",id:current.id});setNotice(d.message||"Check completed.");})}>Test connection</button></div></>}
          {!confirmDelete?<button className="outline" onClick={()=>setConfirmDelete(true)}>Delete space</button>:<div><p>Delete this space and its saved key? Ledger records remain.</p><button className="outline" disabled={busy} onClick={()=>perform(async()=>{await post("/api/connections",{action:"delete",id:current.id});setActive("");await loadSpaces();setConfirmDelete(false);})}>Confirm delete</button> <button className="outline" onClick={()=>setConfirmDelete(false)}>Cancel</button></div>}
        </div>}
      </>:<p>Select an agent or add a space.</p>}
      </section>
    </div>
    {earlier.length>0&&<details className="panel info" style={{marginTop:16}}><summary>Earlier model exchanges</summary>{earlier.map(r=><details key={r.id} className="evidence"><summary>{r.title} · {new Date(r.created).toLocaleString()}</summary><ChatTranscript run={r}/><button className="outline" onClick={()=>inspect(r.id)}>Open ledger record</button></details>)}</details>}
  </>;
}
