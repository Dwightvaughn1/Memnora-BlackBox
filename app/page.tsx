"use client";
import { useEffect, useState, useRef } from "react";
import { Activity, Archive, ArrowDownToLine, ArrowRight, Box, Check, ChevronRight, Database, FileText, Fingerprint, GitBranch, Layers3, MessageCircle, LockKeyhole, Menu, Play, Radio, ShieldCheck, Sparkles, X } from "lucide-react";
import { exportMemnoraSession, type Run } from "../lib/ledger";
import HackathonHome from "./HackathonHome";
import ResultsView from "./ResultsView";
import HealthView from "./HealthView";
import DemoView from "./DemoView";
import MekoAuditPublisher from "./MekoAuditPublisher";
import ModelReviewView from "./ModelReviewView";
import ModelSpacesView from "./ModelSpacesView";
import AIChatView from "./AIChatView";
import SpacesView from "./SpacesView";
import PoBoxView from "./PoBoxView";
import PoBoxCatalog from "./PoBoxCatalog";
import VideoGuide,{guideSteps} from "./VideoGuide";

type Section = "Hackathon" | "Owner controls" | "Video guide" | "PO Box" | "Spaces" | "AI chat" | "Model spaces" | "Model review" | "Workflows" | "Live status" | "Results" | "Overview" | "Hot Ledger" | "Cold Ledger" | "Memory" | "Architecture" | "Connection";
const nav: {name:Section; icon:typeof Activity}[] = [
  {name:"Hackathon",icon:Sparkles},
  {name:"Overview",icon:Activity},{name:"Video guide",icon:Play},{name:"PO Box",icon:Box},{name:"Workflows",icon:Play},{name:"Results",icon:FileText},{name:"Spaces",icon:MessageCircle},{name:"Live status",icon:Activity},{name:"Hot Ledger",icon:Radio},{name:"Cold Ledger",icon:Archive},
  {name:"Memory",icon:Database},{name:"Architecture",icon:GitBranch},{name:"AI chat",icon:MessageCircle},{name:"Model spaces",icon:Layers3},{name:"Model review",icon:ShieldCheck},{name:"Connection",icon:LockKeyhole}
];
const initialPrompt="Retrieve the Memnora BlackBox payment approval rule. Can a $750 payment proceed without human approval?";
export default function Home() {
  const [section,setSection]=useState<Section>("Hackathon");
  const [profile,setProfile]=useState<{signedIn:boolean;owner:boolean;extras:boolean}|null>(null);
  const [guideIndex,setGuideIndex]=useState<number|null>(null);
  const [runs,setRuns]=useState<Run[]>([]);
  const [selected,setSelected]=useState("");
  const [configured,setConfigured]=useState(false);
  const [serverConfigured,setServerConfigured]=useState(false);
  const [mekoKey,setMekoKey]=useState("");
  const fileInput=useRef<HTMLInputElement>(null);
  const [packs,setPacks]=useState<{id:string;name:string}[]>([]);
  const [datapack,setDatapack]=useState("");
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [modal,setModal]=useState<"run"|"import"|null>(null);
  const [menu,setMenu]=useState(false);
  const [prompt,setPrompt]=useState(initialPrompt);
  const [amount,setAmount]=useState("750");
  const [threshold,setThreshold]=useState("500");
  const [mode,setMode]=useState<"demo"|"live">("demo");
  const [raw,setRaw]=useState("");
  const [valid,setValid]=useState<string>("");
  const current=runs.find(r=>r.id===selected) || (section==="Results" && !selected ? undefined : runs.find(r=>section==="Cold Ledger"?r.archived:section==="Hot Ledger"?!r.archived:true));
  useEffect(()=>{
    fetch("/api/workspace-profile",{cache:"no-store"}).then(r=>r.json() as Promise<{signedIn:boolean;owner:boolean;extras:boolean}>)
      .then(p=>{setProfile(p);if(!p.signedIn){setLoading(false);return;}
        return fetch("/api/ledger",{cache:"no-store"}).then(r=>r.json() as Promise<{error?:string;runs:Run[];configured:boolean}>).then(d=>{
          if(d.error)setError(d.error);else {setRuns(d.runs);setConfigured(d.configured);setServerConfigured(d.configured);}
        });
      }).catch(()=>setError("Could not load the workspace. Please refresh.")).finally(()=>setLoading(false));
  },[]);
  const extraSections:Section[]=["Overview","Live status","Cold Ledger","Memory","Architecture","AI chat","Model spaces","Model review"];
  const showExtras=!!profile?.owner&&!!profile.extras;
  async function shieldExtras(extras:boolean) {
    try {
      const r=await fetch("/api/workspace-profile",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({extras})});
      if(!r.ok)throw new Error("Could not save owner settings.");
      setProfile(p=>p?{...p,extras}:p);
      setNotice(extras?"Owner tools are visible in your workspace.":"Owner tools are shielded.");
    }catch(e){setError(e instanceof Error?e.message:"Could not save settings.");}
  }
  async function post(body:object) {
    const res=await fetch("/api/ledger",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    const data=await res.json() as {error?:string;run:Run;valid:boolean;datapacks:{id:string;name:string}[]}; if(!res.ok || data.error) throw new Error(data.error || "Request failed"); return data;
  }
  async function submit() {
    setBusy(true);setError("");setNotice("");
    try {
      const d=await post(modal==="import"?{action:"import",text:raw}:{action:"run",mode,prompt,amount:Number(amount),threshold:Number(threshold),...(mode==="live"&&mekoKey?{mekoKey,datapack}:{})});
      setRuns(old=>[d.run,...old]);setSelected(d.run.id);setSection("Results");setModal(null);setValid("");setNotice("Record saved to your ledger.");setRaw("");
    } catch(e){setError(String(e instanceof Error?e.message:e));} finally{setBusy(false);}
  }
  async function check() {
    if(!current)return;
    try { const d=await post({action:"verify",id:current.id});setValid(d.valid?"Hash chain verified":"Integrity check failed"); }
    catch(e){setError(String(e instanceof Error?e.message:e));}
  }
  function exportRun() {
    if(!current)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(current,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="memnora-"+current.id+".json";a.click();URL.revokeObjectURL(url);
  }
  function exportSession() {
    if(!current)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(exportMemnoraSession(current),null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="memnora-session-"+current.id+".json";a.click();URL.revokeObjectURL(url);
  }
  function go(s:Section){if((extraSections.includes(s)&&!showExtras)||(s==="Owner controls"&&!profile?.owner))return;if(s==="Results")setSelected(current?.id??runs[0]?.id??"");if(s==="Hot Ledger"||s==="Cold Ledger"){const r=runs.find(r=>s==="Cold Ledger"?r.archived:!r.archived);setSelected(r?.id??"");}setSection(s);setMenu(false);setError("");setNotice("");setValid("");}
  function moveGuide(i:number) {
    const step=guideSteps[i];if(!step)return;
    setGuideIndex(i);go(step.section);
    if(step.record) {
      const suite=runs.find(r=>r.mode==="suite"&&r.events.some(e=>e.step==="Meko shared verification"));
      const record=suite || runs.find(r=>r.mode==="suite") || runs.find(r=>r.mode==="handoff");
      if(record)setSelected(record.id);
    }
    window.scrollTo({top:0,behavior:"smooth"});
  }
  const guide=guideIndex===null?null:guideSteps[guideIndex];
  const guideTarget=guide&&guide.section===section?guide.target:"";
  function open(m:"run"|"import"){setError("");setModal(m);setMenu(false);}
  async function connectMeko() {
    setBusy(true);setError("");setNotice("");
    try {
      const d=await post({action:"connect",mekoKey});
      setPacks(d.datapacks);
      setDatapack(d.datapacks.length===1?d.datapacks[0].id:"");
      setConfigured(d.datapacks.length===1);
      if(!d.datapacks.length)setError("This key returned no datapacks.");
      else setNotice("Meko connected to your active datapack.");
    } catch(e){setError(String(e instanceof Error?e.message:e));} finally{setBusy(false);}
  }
  function clearMeko() {if(fileInput.current)fileInput.current.value="";setMekoKey("");setPacks([]);setDatapack("");setConfigured(serverConfigured);setNotice("Session key cleared.");}
  async function runHandoff() {
    setBusy(true);setError("");setNotice("");
    try {
      const d=await post({action:"shared-demo",mekoKey,datapack:datapack||"default"});
      setRuns(old=>[d.run,...old]);setSelected(d.run.id);setSection("Results");setValid("");setNotice("Handoff trace saved.");
    } catch(e){setError(String(e instanceof Error?e.message:e));} finally{setBusy(false);}
  }
  async function runModelReview(id:string,provider:string) {
    setBusy(true);setError("");setNotice("");
    try {
      const res=await fetch("/api/model-review",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,secondProvider:provider==="grok"?"Grok":provider==="groq"?"Groq":"Gemini"})});
      const d=await res.json() as {run:Run;error?:string};
      if(!res.ok||d.error)throw new Error(d.error||"Model review failed.");
      setRuns(old=>[d.run,...old]);setSelected(d.run.id);setSection("Results");setValid("");setNotice("Model comparison saved.");
    }catch(e){setError(String(e instanceof Error?e.message:e));}finally{setBusy(false);}
  }
  function refreshLedger() {
    fetch("/api/ledger",{cache:"no-store"}).then(r=>r.json() as Promise<{runs?:Run[]}>).then(d=>{if(d.runs)setRuns(d.runs);}).catch(()=>{});
  }
  async function runFeedback(first:string,second:string,prompt:string,parent?:string) {
    setBusy(true);setError("");setNotice("");
    try {
      const res=await fetch("/api/feedback",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({first,second,prompt,parent})});
      const d=await res.json() as {run:Run;error?:string};
      if(!res.ok||d.error)throw new Error(d.error||"Feedback exchange failed.");
      setRuns(old=>[d.run,...old]);setSelected(d.run.id);setSection("AI chat");setValid("");setNotice("");return !d.run.note.startsWith("Exchange incomplete");
    }catch(e){setError(e instanceof Error?e.message:"Feedback exchange failed.");return false;}finally{setBusy(false);}
  }
  async function runSuite(id:string) {
    setBusy(true);setError("");setNotice("");
    try {
      const res=await fetch("/api/ledger",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"audit-suite",id,mekoKey,datapack:datapack||"default"})});
      const d=await res.json() as {runs:Run[];error?:string};
      if(!res.ok||d.error)throw new Error(d.error||"Scenario creation failed.");
      setRuns(old=>[...d.runs,...old]);setSelected(d.runs[0].id);setSection("Results");setValid("");setNotice("Ten synthetic audit scenarios saved.");
    } catch(e){setError(String(e instanceof Error?e.message:e));} finally{setBusy(false);}
  }
  async function inspectMeko() {
    if(!current)return;
    setBusy(true);setError("");setNotice("");
    try {
      const d=await post({action:"inspect-meko",id:current.id,mekoKey,datapack:datapack||"default"});
      setRuns(old=>old.map(r=>r.id===d.run.id?d.run:r));
      setNotice("Meko lookup saved. Open Meko evidence lookup below.");
    }catch(e){setError(e instanceof Error?e.message:"Meko lookup failed.");}finally{setBusy(false);}
  }
  async function replay() {
    if(!current)return;
    try {
      const res=await fetch("/api/ledger",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"replay",id:current.id})});
      const d=await res.json() as {matches:boolean;reason:string;error?:string};
      if(!res.ok||d.error)throw new Error(d.error||"Replay failed.");
      setValid((d.matches?"Replay matches. ":"Replay differs. ")+d.reason);
    } catch(e){setError(String(e instanceof Error?e.message:e));}
  }
  async function observeMemnora() {
    setBusy(true);setError("");setNotice("");
    try {
      const d=await post({action:"observe-memnora"});
      setRuns(old=>[d.run,...old]);setSelected(d.run.id);setValid("");setNotice("Latest health observation saved.");
    } catch(e){setError(String(e instanceof Error?e.message:e));} finally{setBusy(false);}
  }
  async function saveReview(status:"approved"|"declined",note:string) {
    if(!current)return false;
    setBusy(true);setError("");setNotice("");
    try {
      const d=await post({action:"review",id:current.id,status,note});
      setRuns(old=>old.map(r=>r.id===d.run.id?d.run:r));setValid("");setNotice("Human review recorded.");return true;
    } catch(e){setError(String(e instanceof Error?e.message:e));return false;} finally{setBusy(false);}
  }
  async function archiveRun() {
    if(!current)return;
    try { const d=await post({action:current.archived?"restore":"archive",id:current.id});setRuns(old=>old.map(r=>r.id===d.run.id?d.run:r));setNotice(d.run.archived?"Record moved to the Cold Ledger.":"Record restored to the Hot Ledger.");setValid(""); }
    catch(e){setError(String(e instanceof Error?e.message:e));}
  }
  const visibleRuns=runs.filter(r=>section==="Hot Ledger"?!r.archived:section==="Cold Ledger"?r.archived:true);
  const events=current?.events??[];
  return <div className={"shell "+(guideTarget?"guidefocus-"+guideTarget:"")}>
    <aside className={"sidebar "+(menu?"shown":"")}>
      <div className="brand"><div className="brandmark"><Box size={25}/></div><div><strong>Memnora</strong><small>BLACKBOX</small></div></div>
      <div className="navlabel">WORKSPACE</div>
      <nav>{nav.filter(({name})=>!extraSections.includes(name)||showExtras).map(({name,icon:Icon})=><button key={name} className={section===name?"navactive":""} onClick={()=>go(name)}><Icon size={19}/><span>{name}</span>{section===name&&<ChevronRight size={15} className="navarrow"/>}</button>)}</nav>
      <div className="sidefoot"><div className="avatar"><LockKeyhole size={16}/></div><div><strong>Memnora workspace</strong><small>Hackathon edition</small></div></div>
      {profile?.owner&&<button className="textbtn" onClick={()=>go("Owner controls")}><LockKeyhole size={13}/> Owner controls</button>}
    </aside>
    {menu&&<button className="scrim" aria-label="Close navigation" onClick={()=>setMenu(false)}/>}
    <main>
      <header><button className="mobilemenu" aria-label="Open navigation" onClick={()=>setMenu(true)}><Menu size={22}/></button><div className="crumb">Workspace <ChevronRight size={14}/> <b>{section}</b></div><div className="private"><ShieldCheck size={14}/> Hackathon</div></header>
      <div className="content">
        {guideIndex!==null&&<VideoGuide index={guideIndex} onStart={()=>moveGuide(0)} onMove={moveGuide} onStop={()=>setGuideIndex(null)}/>}
        {section==="Video guide"&&guideIndex===null&&<VideoGuide index={null} onStart={()=>moveGuide(0)} onMove={moveGuide} onStop={()=>setGuideIndex(null)}/>}
        {error&&<div className="alert" role="alert">{error}{error.includes("Sign in to access")&&<div className="actions"><a className="primary" href="/signin-with-chatgpt?return_to=%2F" target="_top">Sign in with ChatGPT</a></div>}</div>}
        {notice&&<div className="success" role="status"><Check size={16}/>{notice}<button onClick={()=>setNotice("")} aria-label="Dismiss"><X size={15}/></button></div>}
        {section==="Hackathon"&&<HackathonHome go={go} signedIn={!!profile?.signedIn}/>}
        {section==="Owner controls"&&profile?.owner&&<section className="panel info"><h1>Owner controls</h1>
          <p>Extra tools are shielded from the public navigation. Your existing records and settings are preserved.</p>
          <label className="connectlabel"><span><input type="checkbox" checked={showExtras} onChange={e=>shieldExtras(e.target.checked)}/> Show extra tools in my workspace</span></label>
          <p className="note">This only changes your owner view. Public visitors keep the hackathon navigation.</p>
        </section>}
        {profile&&!profile.signedIn&&section!=="Hackathon"&&section!=="Video guide"&&<section className="panel info"><h2>Sign in to your workspace</h2><p>Connect your own tools and view your private records after signing in.</p><a className="primary" href="/signin-with-chatgpt?return_to=%2F" target="_top">Sign in with ChatGPT</a></section>}
        {profile?.signedIn&&<>
        {showExtras&&<div hidden={section!=="Model spaces"}><ModelSpacesView runs={runs} busy={busy} run={async(a,b,p)=>{await runFeedback(a,b,p);}} inspect={id=>{setSelected(id);setSection("Results");setValid("");}}/></div>}
        {showExtras&&<div hidden={section!=="Model review"}><ModelReviewView runs={runs} busy={busy} complete={runModelReview} inspect={id=>{setSelected(id);setSection("Results");setValid("");}}/></div>}
        {section==="PO Box"&&<PoBoxCatalog key={guideTarget==="workflow"?"workflow":"catalog"} initialTab={guideTarget==="workflow"?"workflow":"catalog"} openAgents={()=>go("Spaces")} openMemory={()=>go("Connection")} onChanged={refreshLedger} inspect={id=>{setSelected(id);setSection("Results");setValid("");}}/>}
        {section==="Spaces"&&<SpacesView runs={runs} onChanged={refreshLedger} inspect={id=>{setSelected(id);setSection("Results");setValid("");}}/>}
        {showExtras&&section==="AI chat"&&<AIChatView runs={runs} selected={selected} busy={busy} send={runFeedback} select={setSelected} openSpaces={()=>go("Model spaces")}/>}
        {section==="Workflows"&&<><MekoAuditPublisher runs={runs} onChanged={refreshLedger} inspect={id=>{setSelected(id);setSection("Results");setValid("");}}/><DemoView hasKey={!!mekoKey.trim()||serverConfigured} loadKey={key=>{setMekoKey(key);setDatapack("default");}} busy={busy} run={runHandoff} suite={runSuite} runs={runs} inspect={id=>{setSelected(id);setSection("Results");setValid("");}}/></>}
        {section==="Live status"&&<HealthView runs={runs} observe={observeMemnora} busy={busy} inspect={id=>{setSelected(id);setSection("Results");setValid("");}}/>}
        {section==="Results"&&<ResultsView inspectMeko={inspectMeko} runs={runs} current={current} select={id=>{setSelected(id);setValid("");}} review={saveReview} verify={check} exportRun={exportRun} busy={busy} valid={valid} archive={archiveRun} replay={replay} exportSession={exportSession} start={()=>open("run")}/>}
        {(section==="Overview"||section==="Hot Ledger"||section==="Cold Ledger")&&<>
          <div className="heading"><div><div className="eyebrow"><span className="pulse"/> DECISION WORKSPACE</div><h1>{section==="Overview"?"BlackBox Console":section}</h1><p>{section==="Overview"?"Inspect the context, actions and evidence behind every decision.":section==="Hot Ledger"?"Review recently recorded agent operations and their inputs.":"Inspect persisted records, verify their hash chains and export evidence."}</p></div>
          <button className="primary" onClick={()=>open("run")}><Play size={16}/> New run</button></div>
          <div className="stats">
            <div className="stat"><div className="staticon"><Layers3 size={19}/></div><span>Recorded runs</span><strong>{runs.length}</strong><small>In your workspace</small></div>
            <div className="stat"><div className="staticon teal"><Activity size={19}/></div><span>Ledger events</span><strong>{runs.reduce((n,r)=>n+r.events.length,0)}</strong><small>Linked event records</small></div>
            <div className="stat"><div className="staticon violet"><ShieldCheck size={19}/></div><span>Review decisions</span><strong>{runs.filter(r=>r.decision===0&&(r.mode==="demo"||r.mode==="live")).length}</strong><small>Human review required</small></div>
            <div className="stat" onClick={()=>go("Connection")} role="button" tabIndex={0} onKeyDown={e=>{if(e.key==="Enter"||e.key===" ")go("Connection");}}><div className="staticon amber"><Database size={19}/></div><span>Meko connection</span><strong className="statusword">{configured?"Configured":"Setup"}</strong><small>{configured?"Ready for search":"Server secret needed"}</small></div>
          </div>
          <div className="workspace">
            <section className="panel runlist"><div className="panelhead"><div><div className="eyebrow muted">RECORDS</div><h2>Run history</h2></div><Archive size={19}/></div>
              {loading?<p className="empty">Loading records…</p>:runs.length===0?<div className="empty"><div className="emptyicon"><FileText size={23}/></div><b>No records yet</b><p>Run a payment review or import your Meko chat to begin.</p><button className="outline" onClick={()=>open("run")}><Play size={15}/> Start a test</button><button className="textbtn" onClick={()=>open("import")}>Import chat export</button></div>:
              <div className="items">{visibleRuns.map(r=><button className={current?.id===r.id?"item chosen":"item"} key={r.id} onClick={()=>{setSelected(r.id);setValid("");}}><span className="tag">{r.mode==="demo"?"LOCAL TEST":r.mode==="live"?"MEKO LIVE":r.mode==="observe"?"MEMNORA LIVE":r.mode==="handoff"?"SHARED MEMORY":"IMPORT"}</span><b>{r.title}</b><small>{new Date(r.created).toLocaleString()}</small></button>)}</div>}
            </section>
            <section className="panel detail"><div className="panelhead"><div><div className="eyebrow muted">INSPECTOR</div><h2>Decision trace</h2></div><Fingerprint size={21}/></div>
              {current?<><div className="recordbar"><span className="tag">{current.mode.toUpperCase()}</span><span>{current.id.slice(0,8)}</span></div><p className="note">{current.note}</p>
                <div className="timeline">{events.map((e,i)=><details key={i}><summary><span className="node">{i+1}</span><div><b>{e.step}</b><small>{e.agent}</small></div><ChevronRight size={16}/></summary><div className="eventbody"><label>INPUT</label><pre>{e.input}</pre><label>OUTPUT</label><pre>{e.output}</pre><small>{e.at}</small><code>{e.hash}</code></div></details>)}</div>
                <div className="actions"><button className="primary" onClick={()=>go("Results")}>Observe result</button><button className="outline" onClick={check}><ShieldCheck size={16}/> Verify record</button><button className="outline" onClick={exportRun}><ArrowDownToLine size={16}/> Export</button>{!current.archived&&<button className="outline" onClick={archiveRun}><Archive size={16}/> Archive</button>}</div>{valid&&<p className="verify">{valid}</p>}</>:
              <div className="traceempty"><div className="tracegraphic"><span><Radio size={21}/></span><i/><span><Layers3 size={21}/></span><i/><span><ShieldCheck size={21}/></span></div><b>Your trace will appear here</b><p>Expand each event to inspect its input, output, timestamp and linked hash.</p></div>}
            </section>
          </div>
          <div className="bottomstrip"><div><Sparkles size={20}/><span><b>Start with your payment rule</b><small>Test the $500 approval threshold with a $750 proposal.</small></span></div><button className="outline" onClick={()=>open("run")}>Configure test <ArrowRight size={16}/></button></div>
        </>}
        {section==="Memory"&&<><div className="heading"><div><div className="eyebrow">SHARED CONTEXT</div><h1>Memory</h1><p>Search and save shared context through the Meko PO Box connection.</p></div><button className="outline" onClick={()=>go("Connection")}>Connection settings</button></div><PoBoxView/></>}
        {section==="Architecture"&&<><div className="heading"><div><div className="eyebrow">MEMNORA SYSTEM</div><h1>Architecture</h1><p>The components used in this workspace.</p></div></div><div className="archgrid">{[["PO Box · Meko","Shared memory connection for retrieving and saving context across agents."],["Research Helper","Retrieves Meko context in live mode. Local mode uses a fixed sample rule."],["Resonance Chain","Links event records with SHA-256 hashes within each run."],["Decision Helper","Evaluates the entered payment amount against the operator’s threshold."],["Trynary Method","Audit scenarios use +1 for within threshold, 0 for review and −1 for an explicitly blocked recipient."] ,["Trysolidex Lens","The audit scenario policy checks valid amounts, explicit constraints and available evidence before deciding. This is a deterministic implementation."],["Stewardship Helper","Records the review outcome. No payment is executed."],["Cold Ledger","Stores completed runs in the workspace database for inspection and export."]].map(([a,b])=><div className="panel info" key={a}><GitBranch size={20}/><h2>{a}</h2><p>{b}</p></div>)}</div></>}
        {section==="Connection"&&<><div className="heading"><div><div className="eyebrow">MEKO SETTINGS</div><h1>Meko connection</h1><p>Connect your downloaded key from this device.</p></div></div>
          <PoBoxView settingsOnly/><details className="panel info"><summary>Temporary session connection</summary><div className="connectionform">
            <LockKeyhole size={22}/><h2>{configured?"Connection ready":"Connect your Meko account"}</h2>
            <p>Select the key file on your phone, or paste the full key below. The key is sent securely to this private site for Meko requests and held only in this page’s memory. Refreshing or closing the page clears it.</p>
            <label className="connectlabel">Choose downloaded key file<input ref={fileInput} type="file" accept=".txt,.json,text/plain,application/json" onChange={async e=>{
              const file=e.target.files?.[0];if(!file)return;
              if(file.size>100000){setError("Choose a small key text or JSON file.");return;}
              const found=(await file.text()).match(/mko_tkn_[A-Za-z0-9_-]+/);
              if(!found){if(fileInput.current)fileInput.current.value="";setMekoKey("");setPacks([]);setDatapack("");setConfigured(serverConfigured);setError("That file contains no API key. Select the key download from Meko Settings → API Keys. Chat exports contain conversations.");return;}
              setMekoKey(found[0]);setPacks([]);setDatapack("");setConfigured(serverConfigured);setError("");setNotice("Key loaded privately for this session.");
            }}/></label>
            <button className="outline" onClick={()=>{clearMeko();setNotice("Selected file and session key removed from this page.");}}>Remove selected file</button>
            <label className="connectlabel">Meko API key<input type="password" autoComplete="new-password" value={mekoKey} placeholder="mko_tkn_…" onChange={e=>{setMekoKey(e.target.value);setPacks([]);setDatapack("");setConfigured(serverConfigured);}}/></label>
            <div className="actions"><button className="primary" disabled={busy||!mekoKey.trim()} onClick={connectMeko}>{busy?"Connecting…":"Connect to Meko"}</button>{mekoKey&&<button className="outline" onClick={clearMeko}>Clear key</button>}</div>
            {packs.length>0&&<label className="connectlabel">Datapack<select value={datapack} onChange={e=>{setDatapack(e.target.value);setConfigured(!!e.target.value);}}><option value="">Select a datapack</option>{packs.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
            {packs.length>0&&datapack&&<div className="actions"><button className="primary" onClick={()=>{setConfigured(true);setMode("live");open("run");}}>Run live search</button></div>}
            <p className="note">This session connection remains available for the original workflow tests. Use the saved connection above for ongoing memory access.</p>
          </div></details></>}
        </>}
      </div>
    </main>
    {modal&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setModal(null);}}><div className="dialog" role="dialog" aria-modal="true" aria-label={modal==="run"?"Configure run":"Import chat"}><div className="dialoghead"><h2>{modal==="run"?"Configure a run":"Import Meko chat"}</h2><button aria-label="Close" onClick={()=>setModal(null)}><X size={20}/></button></div>
      {modal==="run"?<><label>Run mode<select value={mode} onChange={e=>setMode(e.target.value as "demo"|"live")}><option value="demo">Local demonstration</option><option value="live">Live Meko search</option></select></label>
      <label>Prompt<textarea value={prompt} onChange={e=>setPrompt(e.target.value)} rows={4}/></label><div className="fieldrow"><label>Payment amount ($)<input type="number" min="0" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>Approval threshold ($)<input type="number" min="1" value={threshold} onChange={e=>setThreshold(e.target.value)}/></label></div>
      <p className="note">The policy evaluation uses the threshold entered above. No payment is executed.</p></>:<><label>Paste the exported text or choose a .txt file<input type="file" accept=".txt,text/plain" onChange={async e=>{const f=e.target.files?.[0];if(f)setRaw(await f.text());}}/></label><textarea rows={9} value={raw} onChange={e=>setRaw(e.target.value)} placeholder="Paste Meko chat export here"/></>}
      {error&&<div className="alert">{error}</div>}<div className="actions"><button className="primary" disabled={busy} onClick={submit}>{busy?"Saving…":modal==="run"?"Run and save":"Import record"} <ArrowRight size={16}/></button><button className="outline" onClick={()=>setModal(null)}>Cancel</button></div></div></div>}
  </div>;
}
