"use client";
import {useEffect,useState} from "react";
import type {Connection,ToolBox,MekoSettings} from "../lib/provider-vault";
import ToolFunctions from "./ToolFunctions";
import type {ToolFunction} from "../lib/po-box";
import type {Run} from "../lib/ledger";
type Step={kind:"agent"|"tool";id:string;functionId?:string;instruction?:string};
type Workflow={id:string;name:string;steps:Step[];memory:boolean};
type Catalog={agents:Connection[];tools:ToolBox[];functions:ToolFunction[];memory:MekoSettings};
const providers=["OpenAI","Grok · xAI","Gemini","Groq","External chatbot"];
export default function PoBoxCatalog({openAgents,openMemory,onChanged,inspect,initialTab="catalog"}:{initialTab?:"catalog"|"workflow";openAgents:()=>void;openMemory:()=>void;onChanged:()=>void;inspect:(id:string)=>void}) {
  const [catalog,setCatalog]=useState<Catalog|null>(null);
  const [workflows,setWorkflows]=useState<Workflow[]>([]);
  const [tab,setTab]=useState<"catalog"|"workflow">(initialTab);
  const [adding,setAdding]=useState(false);
  const [toolName,setToolName]=useState("");
  const [url,setUrl]=useState("");
  const [token,setToken]=useState("");
  const [name,setName]=useState("");
  const [steps,setSteps]=useState<Step[]>([]);
  const [memory,setMemory]=useState(false);
  const [write,setWrite]=useState(false);
  const [approved,setApproved]=useState(false);
  const [input,setInput]=useState("");
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [result,setResult]=useState<{run:Run;output:string;failed:boolean}|null>(null);
  const [remove,setRemove]=useState("");
  async function get() {
    const [a,b]=await Promise.all([fetch("/api/po-box",{cache:"no-store"}),fetch("/api/workflow",{cache:"no-store"})]);
    const c=await a.json() as Catalog & {error?:string};
    const w=await b.json() as {workflows?:Workflow[];error?:string};
    if(!a.ok||!b.ok)throw new Error(c.error||w.error||"Could not load workspace.");
    setCatalog(c);setWorkflows(w.workflows||[]);
  }
  useEffect(()=>{get().catch(e=>setNotice(e.message));},[]);
  async function post(url:string,body:object) {
    const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    const d=await r.json() as {error?:string;run?:Run;output?:string;failed?:boolean};
    if(!r.ok)throw new Error(d.error||"Request failed.");return d;
  }
  async function run(fn:()=>Promise<void>) {
    setBusy(true);setNotice("");try{await fn();}catch(e){setNotice(e instanceof Error?e.message:"Request failed.");}finally{setBusy(false);}
  }
  const choices: {step:Step;label:string}[]=[
    ...(catalog?.agents||[]).filter(a=>a.provider!=="external").map(a=>({step:{kind:"agent" as const,id:a.id},label:a.name+" · "+a.provider})),
    ...(catalog?.tools||[]).map(t=>({step:{kind:"tool" as const,id:t.id},label:t.name+" · default function"})),
    ...(catalog?.functions||[]).map(f=>({step:{kind:"tool" as const,id:f.boxId,functionId:f.id},label:(catalog?.tools.find(t=>t.id===f.boxId)?.name||"Tool")+" · "+f.name}))
  ];
  const label=(s:Step)=>choices.find(c=>c.step.id===s.id&&c.step.kind===s.kind&&c.step.functionId===s.functionId)?.label||"Unavailable connection";
  const hasTools=steps.some(s=>s.kind==="tool");
  function selectWorkflow(w:Workflow) {setName(w.name);setSteps(w.steps);setMemory(w.memory);setApproved(false);setWrite(false);setResult(null);setTab("workflow");}
  async function execute() {
    await run(async()=>{
      setResult(null);
      const d=await post("/api/workflow",{action:"run",name,steps,memory,input,approveTools:approved,writeMemory:write});
      if(d.run)setResult({run:d.run,output:d.output||"",failed:!!d.failed});
      setNotice(d.failed?"Workflow stopped for review.":"Workflow completed.");setApproved(false);setWrite(false);onChanged();
    });
  }
  return <>
    <div className="heading"><div><div className="eyebrow">STARGATE WORKSPACE</div><h1>PO Box</h1><p>Connect tools to Memory and assemble workflows governed by Memnora.</p></div></div>
    <div className="poboxtabs"><button className={tab==="catalog"?"primary":"outline"} onClick={()=>setTab("catalog")}>Tool catalog</button><button className={tab==="workflow"?"primary":"outline"} onClick={()=>setTab("workflow")}>Workflow builder</button></div>
    {notice&&<p role="status" className="success">{notice}</p>}
    {tab==="catalog"?<>
      <div className="cataloggrid">
        {providers.map(p=><div className="panel info" key={p}><div className="eyebrow">AGENT PROVIDER</div><h2>{p}</h2><p>Connect an agent space to send and receive messages.</p><button className="outline" onClick={openAgents}>Manage spaces</button></div>)}
        <div className="panel info"><div className="eyebrow">MEMORY</div><h2>Meko</h2><p>{catalog?.memory.connected?"Connected to shared memory.":"Connect shared memory for workflow context."}</p><button className="outline" onClick={openMemory}>Memory connection</button></div>
        {(catalog?.agents||[]).map(a=><div className="panel info" key={a.id}><div className="eyebrow">CONNECTED SPACE</div><h2>{a.name}</h2><p>{a.provider} · {a.model}</p><button className="outline" onClick={openAgents}>Open spaces</button></div>)}
        {(catalog?.tools||[]).map(t=><div className="panel info" key={t.id}><div className="eyebrow">CONNECTED API</div><h2>{t.name}</h2><p>{new URL(t.url).hostname}</p>
          <ToolFunctions box={t} functions={(catalog?.functions||[]).filter(f=>f.boxId===t.id)} refresh={get} inspect={inspect} onChanged={onChanged}/>
          {remove===t.id?<><button className="outline" disabled={busy} onClick={()=>run(async()=>{await post("/api/po-box",{action:"delete",id:t.id});setRemove("");await get();})}>Confirm removal</button> <button className="outline" onClick={()=>setRemove("")}>Cancel</button></>:<button className="outline" onClick={()=>setRemove(t.id)}>Remove</button>}</div>)}
      </div>
      <section className="panel info" style={{marginTop:16}}><button className="primary" onClick={()=>setAdding(!adding)}>{adding?"Close form":"Add API tool"}</button>
        {adding&&<form onSubmit={e=>{e.preventDefault();run(async()=>{await post("/api/po-box",{action:"add",name:toolName,url,token});setToken("");setToolName("");setUrl("");setAdding(false);await get();setNotice("API tool connected.");});}}>
          <label className="connectlabel">Tool name<input required maxLength={80} value={toolName} onChange={e=>setToolName(e.target.value)}/></label>
          <label className="connectlabel">HTTPS endpoint<input required type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://api.example.com/action"/></label>
          <label className="connectlabel">Bearer API key, if required<input type="password" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)}/></label>
          <p className="note">This connector sends a JSON POST with input and, when enabled, Meko context to the fixed endpoint. The key is encrypted.</p>
          <button className="primary" disabled={busy}>Save tool</button>
        </form>}
      </section>
    </>:<>
      <section className="panel info workflowbuilder">
        <h2>Memnora workflow</h2><p>Memnora receives the request, relays instructions to each selected helper or tool, and records each result. Steps run in the order shown.</p>
        <label className="connectlabel">Name<input value={name} maxLength={80} onChange={e=>setName(e.target.value)} placeholder="Research review"/></label>
        {steps.map((s,i)=><div className="workflowstep" key={i}><b>{i+1}. {label(s)}</b><button className="outline" onClick={()=>{setSteps(steps.filter((_,j)=>j!==i));setApproved(false);}}>Remove</button>
          <label className="connectlabel">Memnora instruction<textarea rows={2} maxLength={2000} value={s.instruction||""} placeholder="Describe this step’s task" onChange={e=>{setSteps(steps.map((v,j)=>i===j?{...v,instruction:e.target.value}:v));setApproved(false);}}/></label>
          {i>0&&<button className="outline" onClick={()=>{const next=[...steps];[next[i-1],next[i]]=[next[i],next[i-1]];setSteps(next);setApproved(false);}}>Move up</button>}</div>)}
        <label className="connectlabel">Add connected agent or tool<select value="" disabled={steps.length>=4} onChange={e=>{const c=choices[Number(e.target.value)];if(c){setSteps([...steps,c.step]);setApproved(false);}}}>
          <option value="">Choose connection</option>{choices.map((c,i)=><option key={i} value={i}>{c.label}</option>)}</select></label>
        <label className="connectlabel"><span><input type="checkbox" checked={memory} disabled={!catalog?.memory.connected} onChange={e=>setMemory(e.target.checked)}/> Read Meko memory for agent and tool steps</span></label>
        <button className="outline" disabled={busy||!name.trim()||!steps.length} onClick={()=>run(async()=>{await post("/api/workflow",{action:"save",name,steps,memory});await get();setNotice("Workflow saved.");})}>Save workflow</button>
        <hr/>
        <label className="connectlabel">Starting prompt<textarea rows={4} maxLength={16000} value={input} onChange={e=>setInput(e.target.value)}/></label>
        {hasTools&&<label className="connectlabel"><span><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/> Approve sending this workflow’s data to its selected API endpoints</span></label>}
        <label className="connectlabel"><span><input type="checkbox" disabled={!catalog?.memory.connected} checked={write} onChange={e=>setWrite(e.target.checked)}/> Save the final result to Meko</span></label>
        <button className="primary" disabled={busy||!name.trim()||!steps.length||!input.trim()||(hasTools&&!approved)} onClick={execute}>{busy?"Running…":"Run workflow"}</button>
        {result&&<div><h3>{result.failed?"Stopped for review":"Workflow result"}</h3><pre>{result.output}</pre><button className="outline" onClick={()=>inspect(result.run.id)}>Inspect ledger record</button></div>}
      </section>
      <section className="panel info" style={{marginTop:16}}><h2>Saved workflows</h2>
        {workflows.map(w=><div className="workflowstep" key={w.id}><button className="outline" onClick={()=>selectWorkflow(w)}>{w.name}</button>
          {remove===w.id?<><button className="outline" disabled={busy} onClick={()=>run(async()=>{await post("/api/workflow",{action:"delete",id:w.id});setRemove("");await get();})}>Confirm removal</button><button className="outline" onClick={()=>setRemove("")}>Cancel</button></>:<button className="outline" onClick={()=>setRemove(w.id)}>Remove</button>}</div>)}
      </section>
    </>}
  </>;
}
