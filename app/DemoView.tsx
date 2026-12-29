"use client";
import { useState } from "react";
import { Check, Play, FileKey } from "lucide-react";
import type { Run } from "../lib/ledger";
export default function DemoView({hasKey,loadKey,busy,run,runs,inspect,suite}:{
  hasKey:boolean;loadKey:(key:string)=>void;busy:boolean;run:()=>void;runs:Run[];inspect:(id:string)=>void;suite:(id:string)=>void;
}) {
  const [fileError,setFileError]=useState("");
  const last=runs.find(r=>r.mode==="handoff" && [0,1].includes(r.decision));
  return <>
    <div className="heading"><div><div className="eyebrow">CONTEXTCON · AUDITABILITY</div><h1>Shared memory demo</h1><p>Show one agent saving a rule and another applying it from Meko.</p></div></div>
    <div className="panel info demopanel">
      <h2>Run the live handoff</h2>
      <p>The writer saves a synthetic $500 approval rule to your Meko datapack. The reader searches for it and evaluates a $750 proposal. No payment is made.</p>
      <ol><li>Load your existing Meko key for this page.</li><li>Run the handoff to save and retrieve the rule.</li><li>Inspect the decision and evidence in Results.</li></ol>
      {!hasKey?<label className="keyupload"><FileKey size={19}/> Choose downloaded Meko key file
        <input type="file" accept=".txt,.json,text/plain,application/json" onChange={async e=>{
          const f=e.target.files?.[0];if(!f)return;
          if(f.size>100000){setFileError("Choose the Meko key text file.");return;}
          const key=(await f.text()).match(/mko_tkn_[A-Za-z0-9_-]+/)?.[0];
          if(!key){setFileError("No Meko API key found in that file.");return;}
          setFileError("");loadKey(key);
        }}/>
      </label>:<p className="verify"><Check size={16}/> Meko key loaded for this page</p>}
      {fileError&&<p role="alert" className="alert">{fileError}</p>}
      <div className="resultactions"><button className="primary" disabled={!hasKey||busy} onClick={run}><Play size={16}/>{busy?"Running handoff…":"Save synthetic rule & run"}</button></div>
      <p className="note">Each run adds one synthetic memory to Meko. The key stays in this page’s memory until refresh or close.</p>
    </div>
    {last&&<div className="panel info" style={{marginTop:16}}><h2>Latest handoff</h2><p>{last.note}</p><div className="resultactions"><button className="outline" onClick={()=>inspect(last.id)}>Inspect result</button>
      <button className="primary" disabled={busy} onClick={()=>suite(last.id)}>Create 10 audit scenarios</button></div>
      <p className="note">Reuses this verified Meko handoff for ten synthetic policy decisions. The local policy tests include approval, review and rejection. Each scenario can be replayed without another Meko write.</p></div>}
  </>;
}
