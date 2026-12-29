"use client";
import { useEffect, useState } from "react";
import { type Run } from "../lib/ledger";
import { type Reviewer } from "../lib/model-review";

export function ModelComparison({run,inspect}:{run:Run;inspect:(id:string)=>void}) {
  const lineage=run.events.find(e=>e.step==="Evidence lineage");
  const comparison=run.events.find(e=>e.step==="Comparison");
  let packet:{packetHash?:string;packet?:{sourceRun?:string}}={};
  let result:{comparison?:string;policyVerdict?:string;note?:string}={};
  try{packet=JSON.parse(lineage?.output||"{}");result=JSON.parse(comparison?.output||"{}");}catch{}
  const reviewers=run.events.filter(e=>e.step==="Model assessment").map(e=>{
    try{return JSON.parse(e.output) as Reviewer;}catch{return null;}
  }).filter((r):r is Reviewer=>!!r);
  return <div>
    <div className="outcomebox"><small>MODEL AGREEMENT</small><h2>{result.comparison==="agree"?"Same verdict":result.comparison==="disagree"?"Different verdicts":"Review incomplete"}</h2>
      <p>Policy lens: {result.policyVerdict||"unknown"}</p></div>
    {reviewers.map(r=><div className="panel info" key={r.provider} style={{marginTop:12}}>
      <h3>{r.provider} · {r.model}</h3><p>{r.status==="completed"?r.assessment?.verdict:r.error}</p>
      {r.assessment&&<><p>{r.assessment.reason}</p><small>Evidence {r.assessment.evidence_id}</small></>}
      <p className="note">{r.latencyMs} ms · Response {r.responseId||"unavailable"}</p>
      {r.usage!=null&&<details><summary>Reported usage</summary><pre>{JSON.stringify(r.usage,null,2)}</pre></details>}
    </div>)}
    <h3>Evidence lineage</h3>
    <p>Both requests use the same evidence packet and instruction. Each provider uses its own API format. The packet contains the policy inputs and source hashes selected from the verified record.</p>
    <p className="note">Packet SHA-256</p><code>{packet.packetHash}</code>
    {packet.packet?.sourceRun&&<div className="resultactions"><button className="outline" onClick={()=>inspect(packet.packet!.sourceRun!)}>Open source record</button></div>}
    <details className="evidence"><summary>Exact shared evidence</summary><pre>{JSON.stringify(packet.packet,null,2)}</pre></details>
    <p className="note">Agreement does not establish correctness. Review the policy verdict and source evidence. No action was executed.</p>
  </div>;
}


type Provider="openai"|"grok"|"groq"|"gemini";
const names:Record<Provider,string>={openai:"OpenAI",grok:"Grok · xAI",groq:"Groq",gemini:"Gemini"};
const patterns:Record<Provider,RegExp>={openai:/sk-[A-Za-z0-9_-]+/,grok:/xai-[A-Za-z0-9_-]+/,groq:/gsk_[A-Za-z0-9_-]+/,gemini:/AIza[0-9A-Za-z_-]+/};

export default function ModelReviewView({runs,busy,complete,inspect}:{runs:Run[];busy:boolean;complete:(id:string,provider:string)=>Promise<void>;inspect:(id:string)=>void}) {
  const sources=runs.filter(r=>r.mode==="suite" || (r.mode==="handoff" && [0,1].includes(r.decision)));
  const [id,setId]=useState(sources[0]?.id||"");
  const [provider,setProvider]=useState<"grok"|"groq"|"gemini">("grok");
  const [saved,setSaved]=useState<Provider[]>([]);
  const [available,setAvailable]=useState(false);
  const [notice,setNotice]=useState("");
  const [working,setWorking]=useState(false);
  async function refresh() {
    try {
      const r=await fetch("/api/provider-keys",{cache:"no-store"});
      const d=await r.json() as {available?:boolean;keys?:{provider:Provider}[]};
      setAvailable(!!d.available);setSaved(d.keys?.map(k=>k.provider)||[]);
    }catch{setNotice("Could not check saved keys.");}
  }
  useEffect(()=>{refresh();},[]);
  async function change(p:Provider,action:"save"|"delete",key="") {
    setWorking(true);setNotice("");
    try {
      const r=await fetch("/api/provider-keys",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({provider:p,action,key})});
      const d=await r.json() as {error?:string};
      if(!r.ok||d.error)throw new Error(d.error||"Key update failed.");
      await refresh();setNotice(names[p]+(action==="save"?" key saved.":" key deleted."));
      return true;
    }catch(e){setNotice(e instanceof Error?e.message:"Key update failed.");return false;}
    finally{setWorking(false);}
  }
  return <>
    <div className="heading"><div><div className="eyebrow">INDEPENDENT VERIFICATION</div><h1>Model review</h1><p>Compare two independent assessments of one evidence packet.</p></div></div>
    <div className="panel info connectionform">
      <h2>1. Save provider keys</h2>
      <p>Saved keys remain in your private workspace until you delete or replace them. They are never displayed again after saving.</p>
      {!available&&<p className="alert">Key storage is not available yet. Refresh or sign in again.</p>}
      <KeyField provider="openai" saved={saved.includes("openai")} disabled={working||!available} change={change}/>
      <label className="connectlabel">Second reviewer
        <select value={provider} onChange={e=>setProvider(e.target.value as typeof provider)}>
          <option value="grok">Grok · xAI</option><option value="groq">Groq · Qwen</option><option value="gemini">Gemini</option>
        </select>
      </label>
      <KeyField key={provider} provider={provider} saved={saved.includes(provider)} disabled={working||!available} change={change}/>
      {notice&&<p role="status">{notice}</p>}
      <h2>2. Select evidence</h2>
      <p>Both models receive the same synthetic evidence. Running a review may incur provider charges.</p>
      <label className="connectlabel">Source record<select value={id} onChange={e=>setId(e.target.value)}>
        <option value="">Select a record</option>
        {sources.map(r=><option key={r.id} value={r.id}>{r.title} · {r.id.slice(0,8)}</option>)}
      </select></label>
      {!sources.length&&<p>Run the Hackathon demo to create a source record first.</p>}
      <div className="resultactions"><button className="primary" disabled={busy||working||!id||!saved.includes("openai")||!saved.includes(provider)} onClick={()=>complete(id,provider)}>{busy?"Reviewing…":"Run independent review"}</button></div>
    </div>
    <div className="panel info" style={{marginTop:16}}><h2>Recent comparisons</h2>
      {runs.filter(r=>r.mode==="consensus").map(r=><button className="item" key={r.id} onClick={()=>inspect(r.id)}><b>{r.title}</b><small>{r.note}</small></button>)}
      {!runs.some(r=>r.mode==="consensus")&&<p>No comparisons recorded yet.</p>}
    </div>
  </>;
}
function KeyField({provider,saved,disabled,change}:{provider:Provider;saved:boolean;disabled:boolean;change:(p:Provider,a:"save"|"delete",key?:string)=>Promise<boolean>}) {
  const [value,setValue]=useState("");
  const [error,setError]=useState("");
  return <div style={{marginTop:16}}>
    <h3>{names[provider]} API key</h3>
    {saved&&<p className="verify">Key saved</p>}
    {provider==="grok"&&<p><a href="https://console.x.ai/" target="_blank" rel="noreferrer">Open xAI Console</a></p>}
    <label className="connectlabel">{saved?"Enter a replacement key":"Paste full key"}
      <input type="password" autoComplete="off" value={value} onChange={e=>setValue(e.target.value)}/>
    </label>
    <label className="connectlabel">Or choose key text file<input type="file" accept=".txt,text/plain" onChange={async e=>{
      const f=e.target.files?.[0];if(!f)return;
      if(f.size>100000){setError("Choose a small key text file.");return;}
      const key=(await f.text()).match(patterns[provider])?.[0];
      if(!key){setError("No matching key found.");return;}
      setError("");setValue(key);
    }}/></label>
    {error&&<p className="alert">{error}</p>}
    <div className="resultactions">
      <button className="primary" disabled={disabled||!value.trim()} onClick={async()=>{if(await change(provider,"save",value)){setValue("");setError("");}}}>{saved?"Replace saved key":"Save key"}</button>
      {saved&&<button className="outline" disabled={disabled} onClick={async()=>{if(await change(provider,"delete"))setValue("");}}>Delete saved key</button>}
    </div>
  </div>;
}
