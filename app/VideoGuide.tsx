"use client";
export type GuideStep={title:string;target:string;cue:string;action:string;section:"Overview"|"PO Box"|"Connection"|"Spaces"|"Results"|"Hot Ledger"|"Workflows";tab?:"catalog"|"workflow";record?:boolean};
export const guideSteps:GuideStep[]=[
  {title:"Introduce Memnora",target:"overview",section:"Hackathon" as GuideStep["section"],cue:"Memnora coordinates agents and connected tools. BlackBox records the evidence behind each result.",action:"Show the Hackathon home and the payment policy example."},
  {title:"Show the PO Box",target:"catalog",section:"PO Box",tab:"catalog",cue:"The PO Box lists the tools and functions available to Memnora.",action:"Open a connected tool’s Functions to show its available actions."},
  {title:"Show the Meko connection",target:"connection",section:"Connection",cue:"Meko provides shared memory. BlackBox uses the saved connection to read and publish synthetic audit results.",action:"Show the saved connection status. Keep API keys hidden."},
  {title:"Show the memory handoff",target:"handoff",section:"Workflows",cue:"A writer saves a synthetic rule to Meko and a separate reader retrieves it for a policy evaluation.",action:"Show the latest handoff result. If one already exists, use Inspect result. There is no need to write another rule."},
  {title:"Verify the ten audit results",target:"publish",section:"Workflows",cue:"The audit suite contains ten synthetic decisions. BlackBox can publish missing results and verify their shared copies in Meko.",action:"Show the latest suite in Verify all ten in Meko. If needed, select Verify and sync all 10 to Meko and wait for 10/10. Do not create another suite."},
  {title:"Inspect a published decision",target:"published",section:"Results",record:true,cue:"The inspector shows the decision and its recorded evidence. Shared verification identifies the Meko memory.",action:"Show the selected audit scenario and expand Meko shared verification. Retrieve Meko evidence only if you need a fresh lookup."},
  {title:"Show the agent workspace",target:"spaces",section:"Spaces",cue:"Each agent has a conversation space for prompts and responses.",action:"Select an agent and show its existing conversation. A new message can make a live provider call."},
  {title:"Verify and close",target:"ledger",section:"Hot Ledger",record:true,cue:"The ledger links recorded events with hashes so the decision trace can be checked.",action:"Select the published audit record and choose Verify record. Show the verification result, then finish the guide."}
];
export default function VideoGuide({index,onStart,onMove,onStop}:{index:number|null;onStart:()=>void;onMove:(i:number)=>void;onStop:()=>void}) {
  const step=index===null?null:guideSteps[index];
  if(!step||index===null)return <section className="panel info">
    <div className="eyebrow">HACKATHON PRESENTATION</div><h1>Video walkthrough</h1>
    <p>Follow {guideSteps.length} stops through the live workspace. Each stop includes a narration cue and a specific action to show on screen.</p>
    <button className="primary" onClick={onStart}>Start guided walkthrough</button>
    <p className="note">Prepare your connected agents and Meko key first. Live workflow calls may incur provider charges. The guide never runs them automatically.</p>
    <ol className="guideoutline">{guideSteps.map(s=><li key={s.title}>{s.title}</li>)}</ol>
  </section>;
  return <section className="guidecard" aria-label="Video walkthrough guide">
    <div className="guidehead"><span>VIDEO GUIDE · {index+1} / {guideSteps.length}</span><button className="textbtn" onClick={onStop}>End guide</button></div>
    <div className="guideprogress"><i style={{width:((index+1)/guideSteps.length*100)+"%"}}/></div>
    <h2>{step.title}</h2>
    <label className="note">Jump to a step <select value={index} onChange={e=>onMove(Number(e.target.value))}>{guideSteps.map((s,i)=><option key={s.title} value={i}>{i+1}. {s.title}</option>)}</select></label>
    <p><b>Show</b> {step.action}</p>
    <details open key={index}><summary>Narration cue</summary><p>{step.cue}</p></details>
    <div className="guideactions">
      <button className="outline" disabled={index===0} onClick={()=>onMove(index-1)}>Back</button>
      <button className="outline" onClick={()=>onMove(index)}>Return to step</button>
      <button className="primary" onClick={()=>index===guideSteps.length-1?onStop():onMove(index+1)}>{index===guideSteps.length-1?"Finish":"Next step"}</button>
    </div>
  </section>;
}
