"use client";
import {useEffect,useState} from "react";
import type {MekoSettings} from "../lib/provider-vault";
export default function PoBoxView({settingsOnly=false}:{settingsOnly?:boolean}) {
  const [settings,setSettings]=useState<MekoSettings>({connected:false,enabled:false,datapack:"default"});
  const [key,setKey]=useState("");
  const [pack,setPack]=useState("default");
  const [text,setText]=useState("");
  const [result,setResult]=useState("");
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [packChoices,setPackChoices]=useState<{id:string;name:string}[]>([]);
  useEffect(()=>{fetch("/api/meko",{cache:"no-store"}).then(r=>r.json() as Promise<MekoSettings & {error?:string}>).then(d=>{if(!d.error){setSettings(d);setPack(d.datapack);}}).catch(()=>setNotice("Could not load Meko settings."));},[]);
  function bodyAction(body:object){return (body as {action?:string}).action;}
  async function action(body:object) {
    setBusy(true);setNotice("");
    try {
      const r=await fetch("/api/meko",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const d=await r.json() as Partial<MekoSettings>&{error?:string;result?:unknown};
      if(!r.ok)throw new Error(d.error||"Request failed.");
      if(typeof d.connected==="boolean"){setSettings(d as MekoSettings);setKey("");setNotice(d.connected?"Meko settings saved.":"Meko disconnected.");}
      if(bodyAction(body)==="list-packs" && d.result) {
        const found:{id:string;name:string}[]=[];
        function walk(v:unknown,depth:number) {
          if(depth>10||v==null)return;
          if(typeof v==="string"){try{walk(JSON.parse(v),depth+1);}catch{}return;}
          if(Array.isArray(v)){v.forEach(x=>walk(x,depth+1));return;}
          if(typeof v==="object"){
            const x=v as Record<string,unknown>,id=x.datapack_id??x.id;
            const name=x.name??x.datapack_name;
            if(typeof id==="string"&&/^[0-9a-f-]{36}$/i.test(id)&&typeof name==="string")found.push({id,name});
            else Object.values(x).forEach(y=>walk(y,depth+1));
          }
        }
        walk(d.result,0);setPackChoices(found);setResult(JSON.stringify(d.result,null,2));setNotice(found.length?"Choose the datapack shown in Meko Workbench.":"No selectable datapacks returned. See the response below.");return;
      }
      if("result" in d){setResult(typeof d.result==="string"?d.result:JSON.stringify(d.result,null,2));setNotice("Meko request completed.");}
    }catch(e){setNotice(e instanceof Error?e.message:"Request failed.");}finally{setBusy(false);}
  }
  return <div className="panel info pobox">
    <h2>{settingsOnly?"Meko connection":"PO Box · Shared memory"}</h2>
    <p>{settings.connected?"Meko is connected to this workspace.":"Connect Meko to store and retrieve shared context."}</p>
    {settingsOnly&&<>
      <form onSubmit={e=>{e.preventDefault();action({action:"connect",key,datapack:pack});}}>
        <label className="connectlabel">Meko API key<input type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)} placeholder="mko_tkn_…"/></label>
        <label className="connectlabel">Or choose key file<input type="file" accept=".txt,.json,text/plain" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;const m=(await f.text()).match(/mko_tkn_[A-Za-z0-9_-]+/);setKey(m?.[0]||"");if(!m)setNotice("No Meko key found in file.");}}/></label>
        <label className="connectlabel">Datapack ID or default<input value={pack} onChange={e=>setPack(e.target.value)}/></label>
        <div className="resultactions"><button className="primary" disabled={busy||!key}>Check and save connection</button>
          {settings.connected&&<button type="button" className="outline" disabled={busy} onClick={()=>action({action:"disconnect"})}>Disconnect</button>}</div>
      </form>
      <p className="note">The key is encrypted in this workspace. Meko requests use your saved connection.</p>
    </>}
    {settings.connected&&<>
      {settingsOnly&&<div className="resultactions">
        <button className="outline" disabled={busy} onClick={()=>action({action:"promotion-tools"})}>Check Meko promotion support</button>
        <button className="outline" disabled={busy} onClick={()=>action({action:"list-packs"})}>List Meko datapacks</button>
        {packChoices.map(p=><button className="outline" key={p.id} disabled={busy} onClick={()=>action({action:"select-pack",datapack:p.id}).then(()=>{setPackChoices([]);setResult("");})}>Use {p.name}</button>)}
      </div>}
      <label className="connectlabel"><span><input type="checkbox" checked={settings.enabled} disabled={busy} onChange={e=>action({action:"toggle",enabled:e.target.checked})}/> Include Meko search results in agent prompts</span></label>
      <p className="note">When enabled, relevant search results are sent to the selected agent’s AI provider. External inbox spaces use their own integrations.</p>
      {!settingsOnly&&<form onSubmit={e=>e.preventDefault()}>
        <label className="connectlabel">Search query or memory to save<textarea rows={4} value={text} maxLength={12000} onChange={e=>setText(e.target.value)}/></label>
        <div className="resultactions"><button className="primary" type="button" disabled={busy||!text.trim()} onClick={()=>action({action:"search",text})}>Search Meko</button>
          <button className="outline" type="button" disabled={busy||!text.trim()} onClick={()=>action({action:"save",text})}>Save to Meko</button></div>
      </form>}
    </>}
    {notice&&<p role="status">{notice}</p>}
    {result&&<pre>{result}</pre>}
  </div>;
}
