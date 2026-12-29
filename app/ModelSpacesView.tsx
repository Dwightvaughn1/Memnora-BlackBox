"use client";
import {useEffect,useState} from "react";
import type {Connection,ConnectionProvider} from "../lib/provider-vault";
import {defaultModels,type Turn} from "../lib/feedback";
import type {Run} from "../lib/ledger";

const labels:Record<ConnectionProvider,string>={openai:"OpenAI",xai:"Grok · xAI",groq:"Groq",gemini:"Gemini",external:"External chatbot"};
type Legacy="openai"|"grok"|"groq"|"gemini";
export function ExchangeTrace({run}:{run:Run}) {
  return <div><h3>Feedback transcript</h3>
    <p className="note">{run.note}</p>
    {run.events.filter(e=>e.step==="Model turn").map((e,i)=>{
      let t:Partial<Turn>&{promptHash?:string}={};try{t=JSON.parse(e.output);}catch{}
      return <div className="panel info" key={e.hash} style={{marginTop:12}}>
        <h3>{i+1}. {t.name} · {t.model}</h3><p className="resulttext">{t.response}</p>
        <details className="evidence"><summary>Prompt and lineage</summary><pre>{e.input}</pre><small>Prompt hash</small><code>{t.promptHash}</code><small>Response ID</small><code>{t.responseId||"Unavailable"}</code><small>Event hash</small><code>{e.hash}</code></details>
      </div>;
    })}
  </div>;
}
export default function ModelSpacesView({runs,busy,run,inspect}:{runs:Run[];busy:boolean;run:(a:string,b:string,prompt:string)=>Promise<void>;inspect:(id:string)=>void}) {
  const [connections,setConnections]=useState<Connection[]>([]);
  const [legacy,setLegacy]=useState<Legacy[]>([]);
  const [available,setAvailable]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [name,setName]=useState("");
  const [provider,setProvider]=useState<ConnectionProvider>("openai");
  const [model,setModel]=useState(defaultModels.openai);
  const [key,setKey]=useState("");
  const [active,setActive]=useState("");
  const [first,setFirst]=useState("");
  const [second,setSecond]=useState("");
  const [prompt,setPrompt]=useState("Review the evidence for a $750 payment when human approval is required above $500. Explain the decision and identify any missing information.");
  const [notice,setNotice]=useState("");
  const [saving,setSaving]=useState(false);
  const [confirmDelete,setConfirmDelete]=useState(false);
  const [replace,setReplace]=useState(false);
  const [replacement,setReplacement]=useState("");
  async function test(id:string) {
    setSaving(true);setNotice("Checking provider…");
    try {
      const r=await fetch("/api/connections",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"test",id})});
      const d=await r.json() as {message?:string;error?:string};
      setNotice(d.message||d.error||"Connection check failed.");
    }catch{setNotice("Connection check failed.");}finally{setSaving(false);}
  }
  async function saveReplacement(id:string) {
    setSaving(true);setNotice("");
    try {
      const r=await fetch("/api/connections",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"replace",id,key:replacement})});
      const d=await r.json() as {error?:string};
      if(!r.ok)throw new Error(d.error||"Could not replace key.");
      setReplacement("");setReplace(false);setNotice("Key replaced. Test the connection to check it.");
    }catch(e){setNotice(e instanceof Error?e.message:"Could not replace key.");}finally{setSaving(false);}
  }
  async function refresh() {
    try {
      const r=await fetch("/api/connections",{cache:"no-store"});
      const d=await r.json() as {connections?:Connection[];legacy?:Legacy[];available?:boolean;error?:string};
      if(!r.ok)throw new Error(d.error||"Could not load spaces.");
      setConnections(d.connections||[]);setLegacy(d.legacy||[]);setAvailable(!!d.available);
      setFirst(old=>old||d.connections?.[0]?.id||"");
      setSecond(old=>old||d.connections?.[1]?.id||"");
    }catch(e){setNotice(e instanceof Error?e.message:"Could not load spaces.");}
    finally{setLoaded(true);}
  }
  useEffect(()=>{refresh();},[]);
  async function update(body:object) {
    setSaving(true);setNotice("");
    try {
      const r=await fetch("/api/connections",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const d=await r.json() as {connection?:Connection;error?:string};
      if(!r.ok)throw new Error(d.error||"Could not update space.");
      await refresh();setNotice(d.connection?"Model space saved.":"Model space deleted.");
      if(d.connection){setActive(d.connection.id);setName("");setKey("");}
      return true;
    }catch(e){setNotice(e instanceof Error?e.message:"Could not update space.");return false;}
    finally{setSaving(false);}
  }
  const current=connections.find(c=>c.id===active);
  return <>
    <div className="heading"><div><div className="eyebrow">MODEL WORKSPACE</div><h1>Model spaces</h1><p>Name each API connection and give it its own workspace. Add as many as you need.</p></div></div>
    {notice&&<p role="status" className="note">{notice}</p>}
    {loaded&&!available&&<p className="alert">Key storage is unavailable. Sign in or refresh.</p>}
    <div className="workspace">
      <section className="panel info">
        <h2>Model spaces</h2>
        {connections.map(c=><button className={active===c.id?"item chosen":"item"} key={c.id} onClick={()=>{setActive(c.id);setConfirmDelete(false);setReplace(false);setReplacement("");}}><b>{c.name}</b><small>{labels[c.provider]} · {c.model}</small></button>)}
        {!connections.length&&<p>No spaces yet.</p>}
        <button className="outline" onClick={()=>{setActive("");setConfirmDelete(false);}}>Add a space</button>
      </section>
      <section className="panel info">
        {current?<>
          <div className="eyebrow">MODEL SPACE</div><h2>{current.name}</h2>
          <p>{labels[current.provider]} · {current.model}</p><p className="verify">API key saved privately</p>
          <p>Use this space in a feedback exchange below. Keys stay saved across visits.</p>
          <div className="resultactions"><button className="outline" disabled={saving} onClick={()=>test(current.id)}>Test connection</button>
            <button className="outline" onClick={()=>setReplace(!replace)}>Replace key</button></div>
          {replace&&<form onSubmit={e=>{e.preventDefault();saveReplacement(current.id);}}>
            <label className="connectlabel">New {labels[current.provider]} API key<input type="password" autoComplete="off" required value={replacement} onChange={e=>setReplacement(e.target.value)}/></label>
            <label className="connectlabel">Or choose key text file<input type="file" accept=".txt,text/plain" onChange={async e=>{const f=e.target.files?.[0];if(f&&f.size<10000)setReplacement((await f.text()).trim());}}/></label>
            <button className="primary" disabled={saving||!replacement.trim()}>Save replacement</button>
          </form>}
          {!confirmDelete?<button className="outline" onClick={()=>setConfirmDelete(true)}>Delete space</button>:<div><p>Delete this connection and its saved key?</p><button className="primary" disabled={saving} onClick={async()=>{if(await update({action:"delete",id:current.id})){setActive("");setFirst("");setSecond("");setConfirmDelete(false);}}}>Confirm delete</button> <button className="outline" onClick={()=>setConfirmDelete(false)}>Cancel</button></div>}
        </>:<form onSubmit={async e=>{e.preventDefault();await update({action:"add",name,provider,model,key});}}>
          <h2>Add a model space</h2>
          <label className="connectlabel">Space name<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="Memnora reviewer"/></label>
          <label className="connectlabel">API provider<select value={provider} onChange={e=>{const p=e.target.value as ConnectionProvider;setProvider(p);setModel(defaultModels[p]);}}>{Object.entries(labels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
          <label className="connectlabel">Model ID<input required value={model} onChange={e=>setModel(e.target.value)}/></label>
          <label className="connectlabel">Full API key<input required type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)}/></label>
          <label className="connectlabel">Or choose key text file<input type="file" accept=".txt,text/plain" onChange={async e=>{const f=e.target.files?.[0];if(f&&f.size<10000)setKey((await f.text()).trim());}}/></label>
          <button className="primary" disabled={!available||saving||!name.trim()||!key.trim()}>Save and create space</button>
        </form>}
      </section>
    </div>
    {legacy.length>0&&<div className="panel info" style={{marginTop:16}}><h2>Previously saved keys</h2><p>Create a space from an existing saved key without entering it again.</p>
      {legacy.map(l=><button className="outline" key={l} disabled={saving||!available} onClick={()=>{const p=l==="grok"?"xai":l;update({action:"add",name:labels[p],provider:p,model:defaultModels[p],legacy:l});}}>Create {labels[l==="grok"?"xai":l]} space</button>)}
    </div>}
    <div className="panel info" style={{marginTop:16}}>
      <h2>Feedback exchange</h2><p>Test each space first if a previous exchange returned HTTP 401. </p><p>The first model answers, the second reviews and sends feedback, then the first responds. All three turns are recorded. Each run makes up to three billable API calls.</p>
      <label className="connectlabel">First space<select value={first} onChange={e=>setFirst(e.target.value)}><option value="">Select a space</option>{connections.map(c=><option value={c.id} key={c.id}>{c.name} · {labels[c.provider]} · {c.id.slice(0,6)}</option>)}</select></label>
      <label className="connectlabel">Feedback space<select value={second} onChange={e=>setSecond(e.target.value)}><option value="">Select a space</option>{connections.map(c=><option value={c.id} key={c.id}>{c.name} · {labels[c.provider]} · {c.id.slice(0,6)}</option>)}</select></label>
      <label className="connectlabel">Starting prompt<textarea rows={5} maxLength={4000} value={prompt} onChange={e=>setPrompt(e.target.value)}/></label>
      <button className="primary" disabled={busy||!first||!second||first===second||!prompt.trim()} onClick={()=>run(first,second,prompt)}>{busy?"Exchange running…":"Run feedback exchange"}</button>
    </div>
    <div className="panel info" style={{marginTop:16}}><h2>Exchange history</h2>{runs.filter(r=>r.mode==="exchange").map(r=><button className="item" key={r.id} onClick={()=>inspect(r.id)}><b>{r.title}</b><small>{r.note}</small></button>)}</div>
  </>;
}
