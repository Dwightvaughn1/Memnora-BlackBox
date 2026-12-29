"use client";
import {useState} from "react";
import {ArrowRight,ShieldCheck} from "lucide-react";
import {evaluateLens} from "../lib/ledger";
type Destination="Video guide"|"PO Box"|"Workflows"|"Results"|"Spaces"|"Connection";
export default function HackathonHome({go,signedIn}:{go:(s:Destination)=>void;signedIn:boolean}) {
  const [scenario,setScenario]=useState("review");
  const cases:Record<string,{amount:number;threshold:number;blocked:boolean;evidence:boolean}>={
    within:{amount:250,threshold:500,blocked:false,evidence:true},
    review:{amount:750,threshold:500,blocked:false,evidence:true},
    blocked:{amount:750,threshold:500,blocked:true,evidence:true}
  };
  const input=cases[scenario],decision=evaluateLens(input);
  return <>
    <div className="heading"><div><div className="eyebrow">HACKATHON DEMO</div><h1>Memnora BlackBox</h1><p>Memnora coordinates helpers and connected tools. BlackBox records the instructions, evidence and results for review.</p></div></div>
    <div className="panel info"><h2>Start the presentation</h2><p>Follow the guided video walkthrough to show the PO Box, shared memory, workflow and decision evidence.</p>
      <button className="primary" onClick={()=>go("Video guide")}>Open video guide <ArrowRight size={16}/></button>
    </div>
    <div className="panel info" style={{marginTop:16}}><div className="eyebrow">PUBLIC INTERACTIVE DEMO</div><h2><ShieldCheck size={20}/> Payment policy example</h2>
      <p>Choose a synthetic scenario to inspect the local policy evaluation. No payment is executed and no API key is needed.</p>
      <label className="connectlabel">Scenario<select value={scenario} onChange={e=>setScenario(e.target.value)}>
        <option value="review">Above threshold · human review</option><option value="within">Within threshold</option><option value="blocked">Blocked recipient</option>
      </select></label>
      <div className="recordbar"><span className="tag">LOCAL DEMO</span><b>{decision.value===1?"Within threshold":decision.value===-1?"Rejected by constraint":"Human approval required"}</b></div>
      <p>{decision.reason}</p>
      <details className="evidence"><summary>Inspect inputs and policy result</summary><pre>{JSON.stringify({inputs:input,result:decision},null,2)}</pre></details>
    </div>
    <div className="archgrid" style={{marginTop:16}}>
      {([["PO Box","Connect tools and functions to Memnora."],["Workflows","Inspect the live Meko handoff and audit scenarios."],["Results","Review recorded evidence and verify the ledger."]] as const).map(([name,description])=><div className="panel info" key={name}><h2>{name}</h2><p>{description}</p><button className="outline" onClick={()=>go(name)}>Open {name}</button></div>)}
    </div>
    {!signedIn&&<div className="panel info" style={{marginTop:16}}><h2>Connect your workspace</h2><p>Sign in to manage your own tools, memory and recorded results.</p><a className="primary" href="/signin-with-chatgpt?return_to=%2F" target="_top">Sign in with ChatGPT</a></div>}
  </>;
}
