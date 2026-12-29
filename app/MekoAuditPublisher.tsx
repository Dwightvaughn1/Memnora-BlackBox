"use client";
import {useState} from "react";
import type {Run} from "../lib/ledger";
export default function MekoAuditPublisher({runs,onChanged,inspect}:{runs:Run[];onChanged:()=>void;inspect:(id:string)=>void}) {
  const [busy,setBusy]=useState(false);
  const [statuses,setStatuses]=useState<Record<string,string>>({});
  const suiteId=(r:Run)=>r.events.find(e=>e.step==="Shared memory write")?.input.match(/Synthetic audit summary ([0-9a-f-]{36})/i)?.[1];
  const suites=runs.filter(r=>r.mode==="suite"&&suiteId(r));
  const latest=suites[0];
  const batch=latest?suites.filter(r=>suiteId(r)===suiteId(latest)).sort((a,b)=>Number(a.title.replace(/\D/g,""))-Number(b.title.replace(/\D/g,""))):[];
  const verified=Object.values(statuses).filter(s=>s==="Verified in Collective Memories").length;
  async function sync() {
    setBusy(true);setStatuses({});
    try {
      for(const run of batch) {
        setStatuses(old=>({...old,[run.id]:"Checking Meko…"}));
        try {
          async function request(body:Record<string,unknown>) {
            const res=await fetch("/api/ledger",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
            const d=await res.json() as {error?:string;status?:string;outcomes?:{status:string}[]};
            if(!res.ok||d.error)throw new Error(d.error||"Request failed.");
            return d;
          }
          let d=await request({action:"sync-audit-result",id:run.id});
          if(d.status?.startsWith("No unique private memory found")&&!run.events.some(e=>e.step==="Meko publication")) {
            setStatuses(old=>({...old,[run.id]:"Sending synthetic result…"}));
            const sent=await request({action:"publish-audit-results",ids:[run.id]});
            const result=sent.outcomes?.[0]?.status||"Write unconfirmed";
            if(result==="Saved to Meko"||result==="Already saved") {
              setStatuses(old=>({...old,[run.id]:"Promoting and verifying…"}));
              d=await request({action:"sync-audit-result",id:run.id});
            } else {setStatuses(old=>({...old,[run.id]:result}));continue;}
          }
          setStatuses(old=>({...old,[run.id]:d.status||"Unconfirmed"}));
        }catch(e){setStatuses(old=>({...old,[run.id]:e instanceof Error?e.message:"Unconfirmed"}));}
      }
    } finally {setBusy(false);onChanged();}
  }
  function exportReport() {
    const lines=["# Memnora BlackBox audit report","", "Generated "+new Date().toISOString(),"",
      "Synthetic policy decisions. Shared verification reflects the last recorded Meko check for each result.","",
      "| Scenario | Outcome | Shared verification |","| --- | --- | --- |"];
    for(const r of batch) {
      const receipt=r.events.filter(e=>e.step==="Meko shared verification").at(-1);
      lines.push("| "+r.title+" | "+(r.decision===1?"Within threshold":r.decision===-1?"Rejected":"Human review")+" | "+(receipt?"Recorded":"Not recorded")+" |");
    }
    for(const r of batch) {
      const policy=r.events.find(e=>e.step==="Policy evaluation");
      const receipt=r.events.filter(e=>e.step==="Meko shared verification").at(-1);
      lines.push("","## "+r.title,"","Run: "+r.id,"Created: "+r.created,"",
        "Inputs","", "```json",r.events.find(e=>e.step==="Request")?.input||"{}", "```","",
        "Decision", "",policy?.output||"No policy output recorded.","",
        "Shared verification", "",receipt?receipt.output:"No shared verification recorded.","",
        "Final event hash: "+(r.events.at(-1)?.hash||"Unavailable"));
    }
    lines.push("","Hash links are local integrity evidence. The report does not independently authenticate the database or execute payments.");
    const url=URL.createObjectURL(new Blob([lines.join("\n")],{type:"text/markdown"}));
    const a=document.createElement("a");a.href=url;a.download="memnora-audit-report.md";a.click();URL.revokeObjectURL(url);
  }
  return <section className="panel info" style={{marginBottom:16}} id="meko-audit-publisher">
    <div className="eyebrow">HACKATHON · MEKO RESULTS</div>
    <h2>Verify all ten in Meko</h2>
    <p>Send any unpublished synthetic results, promote them to shared memory, and verify each copy in Meko. Each verified result is logged in BlackBox.</p>
    {batch.length?<><button className="primary" disabled={busy} onClick={sync}>{busy?"Checking and promoting…":"Verify and sync all 10 to Meko"}</button>
      <button className="outline" disabled={busy} onClick={exportReport}>Export audit report</button>
      <p role="status">{verified} / {batch.length} verified in Collective Memories in this check.</p>
      {batch.map(r=><div className="workflowstep" key={r.id}>
        <strong>{r.title}</strong><span>{statuses[r.id]||"Not checked this session"}</span>
        <button className="outline" onClick={()=>inspect(r.id)}>Inspect</button>
      </div>)}</>:<p>No audit suite found. Create one in Workflows after a verified memory handoff.</p>}
    <p className="note">Existing memories are reused. Unconfirmed writes are flagged for review to avoid duplicates.</p>
  </section>;
}
