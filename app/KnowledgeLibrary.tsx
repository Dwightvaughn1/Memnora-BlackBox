"use client";
import {useEffect,useState} from "react";
import type {KnowledgeDoc} from "../lib/knowledge";

async function readFile(file:File) {
  if(file.size>12000000)throw new Error("Choose a file smaller than 12 MB.");
  if(/\.docx$/i.test(file.name)) {
    const {unzipSync,strFromU8}=await import("fflate");
    const archive=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>f.name==="word/document.xml"&&f.originalSize<8000000});
    if(!archive["word/document.xml"])throw new Error("Could not read this Word document.");
    const xml=new DOMParser().parseFromString(strFromU8(archive["word/document.xml"]),"application/xml");
    return Array.from(xml.getElementsByTagName("w:p")).map(p=>Array.from(p.getElementsByTagName("w:t")).map(t=>t.textContent||"").join("")).join("\n");
  }
  if(!/\.(txt|md|markdown)$/i.test(file.name))throw new Error("Choose a DOCX, TXT or Markdown file.");
  return file.text();
}
export default function KnowledgeLibrary() {
  const [docs,setDocs]=useState<KnowledgeDoc[]>([]);
  const [file,setFile]=useState<File|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [remove,setRemove]=useState("");
  async function refresh() {
    const r=await fetch("/api/knowledge",{cache:"no-store"});
    const d=await r.json() as {documents?:KnowledgeDoc[];error?:string};
    if(!r.ok)throw new Error(d.error||"Could not load library.");
    setDocs(d.documents||[]);
  }
  useEffect(()=>{refresh().catch(()=>{});},[]);
  async function action(body:object) {
    const r=await fetch("/api/knowledge",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    const d=await r.json() as {error?:string};
    if(!r.ok)throw new Error(d.error||"Request failed.");
  }
  async function run(fn:()=>Promise<void>) {
    setBusy(true);setNotice("");
    try{await fn();}catch(e){setNotice(e instanceof Error?e.message:"Request failed.");}finally{setBusy(false);}
  }
  return <details className="panel info knowledgepanel"><summary>Shared knowledge library · {docs.length} documents</summary>
    <p>Upload reference documents once. All agent spaces can retrieve relevant passages when answering. Provider-backed spaces send those passages to their configured AI provider.</p>
    <form onSubmit={e=>{e.preventDefault();if(file)run(async()=>{
      const text=await readFile(file);
      if(!text.trim()||text.length>2000000)throw new Error("Document must contain text and be under 2 million characters.");
      await action({action:"add",title:file.name,text});await refresh();setFile(null);
      const input=document.getElementById("knowledge-file") as HTMLInputElement|null;if(input)input.value="";
      setNotice("Document added to shared knowledge.");
    });}}>
      <label className="connectlabel">Reference file (DOCX, TXT, Markdown)<input id="knowledge-file" type="file" accept=".docx,.txt,.md,.markdown" onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
      <button className="primary" disabled={!file||busy}>Add reference</button>
    </form>
    {notice&&<p role="status">{notice}</p>}
    {docs.map(d=><div className="knowledgeitem" key={d.id}><div><b>{d.title}</b><small>{d.characters.toLocaleString()} characters · {d.chunks} passages</small></div>
      {remove===d.id?<><button className="outline" disabled={busy} onClick={()=>run(async()=>{await action({action:"delete",id:d.id});setRemove("");await refresh();setNotice("Reference removed.");})}>Confirm removal</button><button className="outline" onClick={()=>setRemove("")}>Cancel</button></>:<button className="outline" onClick={()=>setRemove(d.id)}>Remove</button>}
    </div>)}
  </details>;
}
