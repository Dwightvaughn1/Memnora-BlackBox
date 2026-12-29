"use client";
import { useState } from "react";
import { ArrowDownToLine, CheckCircle2, ClipboardCheck, FileSearch, ShieldCheck } from "lucide-react";
import { ModelComparison } from "./ModelReviewView";
import { ChatTranscript } from "./AIChatView";
import { getResult, type Run } from "../lib/ledger";

export default function ResultsView({inspectMeko,runs,current,select,review,verify,exportRun,busy,valid,start,archive,exportSession,replay}:{
  inspectMeko:()=>void; runs:Run[]; current?:Run; select:(id:string)=>void;
  review:(status:"approved"|"declined",note:string)=>Promise<boolean>;
  verify:()=>void; exportRun:()=>void; busy:boolean; valid:string; start:()=>void; archive:()=>void; exportSession:()=>void; replay:()=>void;
}) {
  const [filter,setFilter]=useState("all");
  const [search,setSearch]=useState("");
  const [note,setNote]=useState("");
  const [choice,setChoice]=useState<"approved"|"declined"|null>(null);
  const result=current?getResult(current):null;
  const filtered=runs.filter(r=>filter==="all" || (filter==="pending"?getResult(r).status==="Needs review":r.archived)).filter(r=>(r.title+" "+r.id).toLowerCase().includes(search.toLowerCase()));
  return <>
    <div className="heading"><div><div className="eyebrow">DECISION WORKSPACE</div><h1>Results Observatory</h1><p>Observe outcomes, supporting evidence and human review for each recorded run.</p></div><button className="primary" onClick={start}>New run</button></div>
    <div className="resultcounts">
      <div className="panel count"><small>Recorded results</small><strong>{runs.length}</strong></div>
      <div className="panel count"><small>Awaiting review</small><strong>{runs.filter(r=>getResult(r).status==="Needs review").length}</strong></div>
      <div className="panel count"><small>Archived</small><strong>{runs.filter(r=>r.archived).length}</strong></div>
    </div>
    <div className="workspace resultsworkspace">
      <section className="panel"><div className="panelhead"><h2>Result history</h2><FileSearch size={20}/></div>
        <div className="resultsearch"><label>Search results<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Title or record ID"/></label></div>
        <div className="filterbar">{[["all","All"],["pending","Needs review"],["archived","Archived"]].map(([id,label])=><button key={id} className={filter===id?"filter selected":"filter"} onClick={()=>{setFilter(id);const f=runs.find(r=>id==="all"||(id==="pending"?getResult(r).status==="Needs review":r.archived));select(f?.id??"");setChoice(null);setNote("");}}>{label}</button>)}</div>
        {filtered.length?<div className="items">{filtered.map(r=><button key={r.id} className={current?.id===r.id?"item chosen":"item"} onClick={()=>{select(r.id);setChoice(null);setNote("");}}><span className="tag">{getResult(r).status}</span><b>{r.title}</b><small>{new Date(r.created).toLocaleString()}</small></button>)}</div>:<p className="empty">No results in this view.</p>}
      </section>
      <section className="panel"><div className="panelhead"><h2>Result inspector</h2><ClipboardCheck size={20}/></div>
        {current&&result? <div className="resultbody">
          <div className="resultmeta"><span className="tag">{current.mode==="live"?"MEKO LIVE":current.mode==="demo"?"LOCAL TEST":current.mode==="observe"?"MEMNORA LIVE":current.mode==="handoff"?"SHARED MEMORY":current.mode==="suite"?"AUDIT SCENARIO":current.mode==="consensus"?"MODEL REVIEW":current.mode==="exchange"?"FEEDBACK EXCHANGE":current.mode==="agent"?"AGENT SPACE":current.mode==="workflow"?"WORKFLOW":"IMPORT"}</span><span>{current.id.slice(0,8)}</span>{current.archived&&<span className="tag">ARCHIVED</span>}</div>
          <div className="outcomebox"><small>RECORDED OUTCOME</small><h2>{result.outcome}</h2><p>{result.status}</p></div>
          {current.mode==="workflow"?<div><h3>Workflow steps</h3>{current.events.filter(e=>["Agent step","Tool step","Workflow stopped"].includes(e.step)).map(e=><div className="chatbubble" key={e.hash}><small>{e.agent} · {e.step}</small><p>{e.output}</p></div>)}</div>:current.mode==="agent"?<div><h3>Agent messages</h3>
            {current.events.filter(e=>["Incoming prompt","Model response","Model error"].includes(e.step)).map(e=>{
              let text=e.input;
              if(e.step==="Model response"){try{text=JSON.parse(e.output).response||"";}catch{}}
              if(e.step==="Model error")text=e.output;
              return <div className="chatbubble" key={e.hash}><small>{e.agent} · {e.step}</small><p>{text}</p></div>;
            })}
          </div>:current.mode==="exchange"?<ChatTranscript run={current}/>:current.mode==="consensus"?<ModelComparison run={current} inspect={select}/>:<>
          {current.mode==="handoff"?<><h3>Agent handoff</h3><p className="resulttext">{current.note}</p></>:current.mode==="observe"?<><h3>Service health</h3><pre>{current.events.find(e=>e.step==="Service health")?.output}</pre></>:<><h3>{current.mode==="import"?"Imported response":"AI response"}</h3><p className="resulttext">{result.answer||"No model-generated answer was recorded for this run."}</p></>}
          <h3>Why this decision?</h3><p className="resulttext">{(()=>{
            const output=current.events.find(e=>e.step==="Policy evaluation")?.output;
            if(current.mode==="suite" && output){try{return JSON.parse(output).reason as string;}catch{}}
            return output||"No policy evaluation recorded.";
          })()}</p>
          {current.mode==="suite"&&<p className="note">Synthetic scenario · Trynary outcome {current.decision>0?"+1":current.decision}. The policy lens uses the recorded inputs and referenced Meko evidence.</p>}
          </>}
          <h3>Evidence and provenance</h3>
          {current.events.some(e=>e.step==="Meko shared verification")&&<details className="evidence"><summary>Meko shared verification</summary><pre>{current.events.filter(e=>e.step==="Meko shared verification").at(-1)?.output}</pre></details>}
          {current.events.some(e=>e.step==="Meko publication")&&<p className="verify">Meko accepted this individual audit result. Retrieve shared evidence to verify its promoted copy.</p>}
          {["suite","handoff","live"].includes(current.mode)&&<div className="resultactions"><button className="outline" disabled={busy} onClick={inspectMeko}>Retrieve Meko evidence</button></div>}
          {result.evidence.length?result.evidence.map((e,i)=>{
            let lookup:{status?:string;scope?:string;matches?:Record<string,unknown>[]} | null=null;
            if(e.step==="Meko evidence lookup"){try{lookup=JSON.parse(e.output);}catch{}}
            return <details className="evidence" key={i} open={e.step==="Meko evidence lookup"&&i===result.evidence.length-1}>
              <summary>{e.step}{lookup?.status?" · "+lookup.status:""}</summary>
              <p>Recorded {new Date(e.at).toLocaleString()}</p>
              {lookup?<><p>{lookup.scope}</p>{lookup.matches?.map((m,j)=><div className="chatbubble" key={j}><small>Meko · {String(m.id??m.memory_id??m.document_id??"source ID unavailable")}</small><p>{String(m.memory??m.content??m.text??m.chunk_text??"")}</p></div>)}
              {!lookup.matches?.length&&<p>No matching memory was verified. Check the connected datapack.</p>}
              <details><summary>Raw Meko response</summary><pre>{e.output}</pre></details></>:<><p>{e.input}</p><pre>{e.output}</pre></>}
              <code>{e.hash}</code></details>;
          }):<p>No supporting context recorded.</p>}
          <h3>Review</h3>
          {result.review?<div className="outcomebox"><b>{result.status}</b><p>{result.review.note}</p><small>{new Date(result.review.at).toLocaleString()}</small></div>:
            result.status==="Needs review"?<><p className="resulttext">Record your review of this result. No payment will be executed.</p>
              {!choice?<div className="resultactions"><button className="outline" onClick={()=>setChoice("approved")}>Approve review</button><button className="outline" onClick={()=>setChoice("declined")}>Decline review</button></div>:
              <form onSubmit={async e=>{e.preventDefault();if(await review(choice,note)){setChoice(null);setNote("");}}}><label>Reason for {choice==="approved"?"approval":"decline"}<textarea required maxLength={2000} value={note} onChange={e=>setNote(e.target.value)} rows={3}/></label><div className="resultactions"><button className="primary" disabled={busy||!note.trim()}>Save review</button><button type="button" className="outline" onClick={()=>setChoice(null)}>Cancel</button></div></form>}
            </>:<p className="resulttext">No pending human review.</p>}
          <div className="resultactions">{current.mode==="suite"&&<button className="primary" onClick={replay}>Replay decision</button>}<button className="outline" onClick={verify}><ShieldCheck size={16}/> Verify record</button><button className="outline" onClick={exportRun}><ArrowDownToLine size={16}/> Export evidence</button><button className="outline" onClick={exportSession}>Export Memnora session</button><button className="outline" disabled={busy} onClick={archive}>{current.archived?"Restore to Hot Ledger":"Archive to Cold Ledger"}</button></div>
          {valid&&<p className="verify"><CheckCircle2 size={15}/> {valid}</p>}
          <details className="evidence"><summary>Full decision trace</summary>{current.events.map((e,i)=><div key={i}><h3>{e.step}</h3><small>{e.agent} · {e.at}</small><p>Input</p><pre>{e.input}</pre><p>Output</p><pre>{e.output}</pre><code>{e.hash}</code></div>)}</details>
        </div>:<p className="empty">Select a result to inspect it.</p>}
      </section>
    </div>
  </>;
}
