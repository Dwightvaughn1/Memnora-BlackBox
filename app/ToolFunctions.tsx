"use client";
import {useState} from "react";
import type {ToolBox} from "../lib/provider-vault";
import type {ToolFunction} from "../lib/po-box";
import type {Run} from "../lib/ledger";
export default function ToolFunctions({box,functions,refresh,inspect,onChanged}:{box:ToolBox;functions:ToolFunction[];refresh:()=>Promise<void>;inspect:(id:string)=>void;onChanged:()=>void}) {
  const [adding,setAdding]=useState(false);
  const [name,setName]=useState("");
  const [url,setUrl]=useState(box.url);
  const [method,setMethod]=useState<ToolFunction["method"]>("POST");
  const [template,setTemplate]=useState('{"input":"{{input}}"}');
  const [active,setActive]=useState("");
  const [args,setArgs]=useState("{}");
  const [approve,setApprove]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [output,setOutput]=useState("");
  const [runId,setRunId]=useState("");
  const [remove,setRemove]=useState("");
  async function post(body:object) {
    const r=await fetch("/api/po-box",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    const d=await r.json() as {error?:string;output?:string;run?:Run};
    if(!r.ok)throw new Error(d.error||"Request failed.");return d;
  }
  function object(s:string) {
    let v:unknown;try{v=JSON.parse(s);}catch{throw new Error("Enter valid JSON.");}
    if(!v||typeof v!=="object"||Array.isArray(v))throw new Error("Enter a JSON object.");
    return v;
  }
  async function perform(fn:()=>Promise<void>) {
    setBusy(true);setNotice("");try{await fn();}catch(e){setNotice(e instanceof Error?e.message:"Request failed.");}finally{setBusy(false);}
  }
  return <details className="toolfunctions"><summary>Functions · {functions.length}</summary>
    {functions.map(f=><div className="functionrow" key={f.id}><button className="outline" onClick={()=>{setActive(active===f.id?"":f.id);setArgs(JSON.stringify(f.template,null,2));setApprove(false);setOutput("");setRunId("");}}>{f.method} · {f.name}</button>
      {active===f.id&&<div><p>{f.url}</p>
        <label className="connectlabel">JSON arguments<textarea rows={4} value={args} onChange={e=>{setArgs(e.target.value);setApprove(false);}}/></label>
        <label className="connectlabel"><span><input type="checkbox" checked={approve} onChange={e=>setApprove(e.target.checked)}/> Approve sending these arguments to this endpoint</span></label>
        <button className="primary" disabled={busy||!approve} onClick={()=>perform(async()=>{
          const d=await post({action:"invoke",boxId:box.id,functionId:f.id,args:object(args),approved:approve});
          onChanged();setOutput(d.output||"Empty response.");setRunId(d.run?.id||"");setApprove(false);setNotice("Function completed.");
        })}>Run function</button>
        {output&&<pre>{output}</pre>}{runId&&<button className="outline" onClick={()=>inspect(runId)}>Inspect ledger record</button>}
        {remove===f.id?<><button className="outline" onClick={()=>perform(async()=>{await post({action:"delete-function",boxId:box.id,functionId:f.id});setRemove("");setActive("");await refresh();})}>Confirm removal</button> <button className="outline" onClick={()=>setRemove("")}>Cancel</button></>:<button className="outline" onClick={()=>setRemove(f.id)}>Remove function</button>}
      </div>}
    </div>)}
    <button className="outline" onClick={()=>setAdding(!adding)}>{adding?"Cancel":"Add function"}</button>
    {adding&&<form onSubmit={e=>{e.preventDefault();perform(async()=>{
      await post({action:"add-function",boxId:box.id,name,url,method,template:object(template)});
      setName("");setAdding(false);await refresh();setNotice("Function added.");
    });}}>
      <label className="connectlabel">Function name<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>
      <label className="connectlabel">Endpoint URL<input type="url" required value={url} onChange={e=>setUrl(e.target.value)}/></label>
      <label className="connectlabel">Method<select value={method} onChange={e=>setMethod(e.target.value as ToolFunction["method"])}>{["GET","POST","PUT","PATCH","DELETE"].map(m=><option key={m}>{m}</option>)}</select></label>
      <label className="connectlabel">JSON argument template<textarea rows={4} value={template} onChange={e=>setTemplate(e.target.value)}/></label>
      <p className="note">Use {"{{input}}"} for the previous workflow step and {"{{context}}"} for shared memory. In workflows, {"{{prompt}}"} is the original request, {"{{instruction}}"} is the step task, and {"{{step}}"} is the step number. Functions must use the tool’s HTTPS origin. GET sends arguments as query parameters.</p>
      <button className="primary" disabled={busy}>Save function</button>
    </form>}
    {notice&&<p role="status">{notice}</p>}
  </details>;
}
