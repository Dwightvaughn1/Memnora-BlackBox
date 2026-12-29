"use client";
import { Activity, ExternalLink } from "lucide-react";
import type { Run } from "../lib/ledger";
export default function HealthView({runs,observe,busy,inspect}:{runs:Run[];observe:()=>void;busy:boolean;inspect:(id:string)=>void}) {
  const records=runs.filter(r=>r.mode==="observe");
  const latest=records[0];
  let data:Record<string,unknown>={};
  try {data=JSON.parse(latest?.events.find(e=>e.step==="Service health")?.output??"{}");} catch {}
  const labels: [string,string][]=[["httpStatus","HTTP status"],["status","Service status"],["engine","AI engine"],["databaseConnected","Database connected"],["circuitBreaker","Model circuit breaker"],["heapLevel","Memory pressure"],["heapPercent","Memory used (%)"],["buildId","Build ID"],["observedAt","Observed at"]];
  return <>
    <div className="heading"><div><div className="eyebrow">LIVE MONITORING</div><h1>Memnora status</h1><p>Read the public health report from Memnora Chat.</p></div><button className="primary" disabled={busy} onClick={observe}><Activity size={17}/>{busy?"Checking…":"Check live status"}</button></div>
    <div className="panel info"><h2>Memnora Chat</h2><p>Read-only connection to <a className="textbtn" href="https://memnorachat.com/api/health" target="_blank" rel="noreferrer">Health endpoint <ExternalLink size={14}/></a>. No API key is required for this report.</p>
    {latest?<><div className="outcomebox"><small>LAST OBSERVATION</small><h2>{String(data.status??"Unknown")}</h2><small>{String(data.observedAt??"")}</small></div>{!!data.error&&<p role="alert" className="alert">{String(data.error)} Check again to refresh the observation.</p>}<div className="healthgrid">{labels.map(([key,label])=><div key={key}><small>{label}</small><strong>{data[key]===null||data[key]===undefined?"Not reported":String(data[key])}</strong></div>)}</div><button className="outline" onClick={()=>inspect(latest.id)}>Inspect recorded result</button></>:<p>Run a live check to record the first observation.</p>}</div>
    {records.length>0&&<div className="panel info" style={{marginTop:16}}><h2>Observation history</h2>{records.map(r=><button className="item" key={r.id} onClick={()=>inspect(r.id)}><b>{r.title}</b><small>{new Date(r.created).toLocaleString()}</small></button>)}</div>}
  </>;
}
