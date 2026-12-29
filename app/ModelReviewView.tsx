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

export default function ModelReviewView({runs,busy,complete,inspect}:{runs:Run[];busy:boolean;complete:(id:string,openai:string,gemini:string,groq:string,provider:string)=>Promise<void>;inspect:(id:string)=>void}) {
  const sources=runs.filter(r=>r.mode==="suite" || (r.mode==="handoff" && [0,1].includes(r.decision)));
  const [id,setId]=useState(sources[0]?.id||"");
  const [openai,setOpenai]=useState("");
  const [gemini,setGemini]=useState("");
  const [groq,setGroq]=useState("");
  const [provider,setProvider]=useState<"Groq"|"Gemini">("Groq");
  const [configured,setConfigured]=useState({openai:false,gemini:false,groq:false});
  const [fileError,setFileError]=useState("");
  useEffect(()=>{fetch("/api/model-review").then(r=>r.json() as Promise<{openai:boolean;gemini:boolean;groq:boolean}>).then(d=>setConfigured({openai:!!d.openai,gemini:!!d.gemini,groq:!!d.groq})).catch(()=>{});},[]);
  async function load(file:File|undefined,kind:"openai"|"gemini"|"groq") {
    if(!file)return;
    if(file.size>100000){setFileError("Choose a small key text file.");return;}
    const key=(await file.text()).match(kind==="openai"?/sk-[A-Za-z0-9_-]+/:kind==="groq"?/gsk_[A-Za-z0-9_-]+/:/AIza[0-9A-Za-z_-]+/)?.[0];
    if(!key){setFileError("No matching key found in that file.");return;}
    setFileError("");if(kind==="openai")setOpenai(key);else if(kind==="groq")setGroq(key);else setGemini(key);
  }
  return <>
    <div className="heading"><div><div className="eyebrow">INDEPENDENT VERIFICATION</div><h1>Model review</h1><p>Compare two independent assessments of one recorded evidence packet.</p></div></div>
    <div className="panel info connectionform">
      <h2>1. Connect the reviewers</h2>
      <p>Enter your API keys or load key text files. Session keys are held in this page until it closes or refreshes. Each run sends evidence to both providers and may incur API charges.</p>
      <label className="connectlabel">OpenAI API key
        <input type="password" autoComplete="off" value={openai} onChange={e=>setOpenai(e.target.value)} placeholder={configured.openai?"Server key configured":"Paste OpenAI key"}/>
      </label>
      <label className="connectlabel">Or choose OpenAI key file<input type="file" accept=".txt,text/plain" onChange={e=>load(e.target.files?.[0],"openai")}/></label>
      <label className="connectlabel">Second reviewer
        <select value={provider} onChange={e=>setProvider(e.target.value as "Groq"|"Gemini")}>
          <option value="Groq">Groq · Qwen (free plan available)</option>
          <option value="Gemini">Gemini</option>
        </select>
      </label>
      {provider==="Groq"?<>
        <p><a href="https://console.groq.com/keys" target="_blank" rel="noreferrer">Get a Groq API key</a></p>
        <label className="connectlabel">Groq API key
          <input type="password" autoComplete="off" value={groq} onChange={e=>setGroq(e.target.value)} placeholder={configured.groq?"Server key configured":"Paste Groq key"}/>
        </label>
        <label className="connectlabel">Or choose Groq key file<input type="file" accept=".txt,text/plain" onChange={e=>load(e.target.files?.[0],"groq")}/></label>
      </>:<>
        <label className="connectlabel">Gemini API key
          <input type="password" autoComplete="off" value={gemini} onChange={e=>setGemini(e.target.value)} placeholder={configured.gemini?"Server key configured":"Paste Gemini key"}/>
        </label>
        <label className="connectlabel">Or choose Gemini key file<input type="file" accept=".txt,text/plain" onChange={e=>load(e.target.files?.[0],"gemini")}/></label>
      </>}
      {fileError&&<p className="alert">{fileError}</p>}
      <button className="outline" onClick={()=>{setOpenai("");setGemini("");setGroq("");setFileError("");}}>Clear session keys</button>
      <h2>2. Select evidence</h2>
      <p>Only synthetic handoffs and audit scenarios can be sent for review. Both models receive the same packet.</p>
      <label className="connectlabel">Source record<select value={id} onChange={e=>setId(e.target.value)}>
        <option value="">Select a record</option>
        {sources.map(r=><option key={r.id} value={r.id}>{r.title} · {r.id.slice(0,8)}</option>)}
      </select></label>
      {!sources.length&&<p>Run the Hackathon demo to create a source record first.</p>}
      <div className="resultactions"><button className="primary" disabled={busy||!id||!(openai||configured.openai)||!(provider==="Gemini"?(gemini||configured.gemini):(groq||configured.groq))} onClick={()=>complete(id,openai,gemini,groq,provider)}>{busy?"Reviewing…":"Run independent review"}</button></div>
    </div>
    <div className="panel info" style={{marginTop:16}}><h2>Recent comparisons</h2>
      {runs.filter(r=>r.mode==="consensus").map(r=><button className="item" key={r.id} onClick={()=>inspect(r.id)}><b>{r.title}</b><small>{r.note}</small></button>)}
      {!runs.some(r=>r.mode==="consensus")&&<p>No comparisons recorded yet.</p>}
    </div>
  </>;
}
