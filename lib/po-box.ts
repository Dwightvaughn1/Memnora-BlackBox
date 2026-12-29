import {redact} from "./ledger";
import {toolToken,type ToolBox} from "./provider-vault";
export function validToolUrl(value:string) {
  try {
    const u=new URL(value),h=u.hostname.toLowerCase();
    if(u.protocol!=="https:"||u.username||u.password||u.port||u.hash||!h.includes(".")||h.includes(":")||/^[\d.]+$/.test(h)||/(^|\.)(localhost|local|internal|test|invalid|example)$/.test(h))return false;
    return true;
  }catch{return false;}
}
export async function invokeTool(db:D1Database,secret:string,owner:string,box:ToolBox,input:string,context="",coordination?:{prompt:string;instruction:string;step:number}) {
  if(!validToolUrl(box.url))throw new Error("Invalid tool endpoint.");
  const token=await toolToken(db,secret,owner,box.id);
  const r=await fetch(box.url,{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify({input,...(context?{context}:{}),...(coordination?{memnora:coordination}:{})}),redirect:"error",signal:AbortSignal.timeout(25000)});
  if(!r.ok)throw new Error("Tool returned HTTP "+r.status+".");
  const reader=r.body?.getReader();
  if(!reader)return "";
  const decoder=new TextDecoder();let result="",size=0;
  while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>64000){await reader.cancel();throw new Error("Tool response exceeds 64 KB.");}result+=decoder.decode(part.value,{stream:true});}
  result+=decoder.decode();
  return redact(token?result.split(token).join("[REDACTED]"):result);
}

export type ToolFunction={id:string;boxId:string;name:string;url:string;method:"GET"|"POST"|"PUT"|"PATCH"|"DELETE";template:Record<string,unknown>};
export async function toolFunctions(db:D1Database,owner:string):Promise<ToolFunction[]> {
  await db.prepare("CREATE TABLE IF NOT EXISTS tool_functions (id TEXT PRIMARY KEY,owner TEXT NOT NULL,box_id TEXT NOT NULL,name TEXT NOT NULL,url TEXT NOT NULL,method TEXT NOT NULL,template TEXT NOT NULL)").run();
  const rows=(await db.prepare("SELECT id,box_id,name,url,method,template FROM tool_functions WHERE owner=? ORDER BY rowid").bind(owner).all<{id:string;box_id:string;name:string;url:string;method:ToolFunction["method"];template:string}>()).results;
  return rows.map(r=>({id:r.id,boxId:r.box_id,name:r.name,url:r.url,method:r.method,template:JSON.parse(r.template)}));
}
export function validMethod(m:unknown):m is ToolFunction["method"] {
  return typeof m==="string"&&["GET","POST","PUT","PATCH","DELETE"].includes(m);
}
export async function addToolFunction(db:D1Database,owner:string,box:ToolBox,name:string,url:string,method:ToolFunction["method"],template:Record<string,unknown>) {
  await toolFunctions(db,owner);
  if(!validToolUrl(url)||new URL(url).origin!==new URL(box.url).origin)throw new Error("Function must use the tool's HTTPS origin.");
  const id=crypto.randomUUID();
  await db.prepare("INSERT INTO tool_functions(id,owner,box_id,name,url,method,template) VALUES(?,?,?,?,?,?,?)").bind(id,owner,box.id,name,url,method,JSON.stringify(template)).run();
  return {id,boxId:box.id,name,url,method,template};
}
export function fillTemplate(value:unknown,input:string,context:string,coordination?:{prompt:string;instruction:string;step:number}):unknown {
  if(typeof value==="string")return value.replace(/\{\{(input|context|prompt|instruction|step)\}\}/g,(_,k:string)=>k==="input"?input:k==="context"?context:k==="prompt"?coordination?.prompt||"":k==="instruction"?coordination?.instruction||"":String(coordination?.step||""));
  if(Array.isArray(value))return value.map(v=>fillTemplate(v,input,context,coordination));
  if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,fillTemplate(v,input,context,coordination)]));
  return value;
}
export async function invokeFunction(db:D1Database,secret:string,owner:string,box:ToolBox,fn:ToolFunction,args:Record<string,unknown>) {
  if(!validToolUrl(fn.url)||new URL(fn.url).origin!==new URL(box.url).origin||fn.boxId!==box.id)throw new Error("Invalid tool function endpoint.");
  const token=await toolToken(db,secret,owner,box.id),url=new URL(fn.url);
  if(fn.method==="GET")for(const [k,v] of Object.entries(args))url.searchParams.set(k,typeof v==="string"?v:JSON.stringify(v));
  const r=await fetch(url.toString(),{method:fn.method,headers:{Accept:"application/json","Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},
    ...(fn.method==="GET"?{}:{body:JSON.stringify(args)}),redirect:"error",signal:AbortSignal.timeout(25000)});
  if(!r.ok)throw new Error("Tool returned HTTP "+r.status+".");
  const reader=r.body?.getReader();if(!reader)return "";
  const decoder=new TextDecoder();let result="",size=0;
  while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>64000){await reader.cancel();throw new Error("Tool response exceeds 64 KB.");}result+=decoder.decode(part.value,{stream:true});}
  result+=decoder.decode();return redact(token?result.split(token).join("[REDACTED]"):result);
}
