type Tool = {name:string;description?:string;inputSchema?:{required?:string[];properties?:Record<string,unknown>}};
type Rpc = {result?:{content?:{type?:string;text?:string}[];structuredContent?:unknown;isError?:boolean;tools?:Tool[]};error?:{message?:string}};
const endpoint="https://mcp.mekodata.ai/mcp";
function unpack(body:string):Rpc {
  try{return JSON.parse(body);}catch{}
  const lines=body.split("\n").filter(l=>l.startsWith("data:")).map(l=>l.slice(5).trim());
  for(let i=lines.length-1;i>=0;i--){try{const r=JSON.parse(lines[i]);if(r.result||r.error)return r;}catch{}}
  throw new Error("Meko returned an unreadable response.");
}
function safeMessage(message:unknown,key:string) {
  return String(message||"Unknown Meko error").split(key).join("[redacted]")
    .replace(/mko_tkn_[A-Za-z0-9_-]+/g,"[redacted]").replace(/Bearer\s+[A-Za-z0-9_.-]+/gi,"Bearer [redacted]").slice(0,350);
}
export async function callMeko(key:string,name:string,args:Record<string,unknown>,inspect=false) {
  const headers:Record<string,string>={Authorization:"Bearer "+key,"Content-Type":"application/json",Accept:"application/json, text/event-stream","User-Agent":"Memnora-BlackBox/1.0"};
  async function rpc(method:string,params:unknown,id?:number) {
    const r=await fetch(endpoint,{method:"POST",headers,body:JSON.stringify({jsonrpc:"2.0",...(id?{id}:{}),method,params}),signal:AbortSignal.timeout(25000)});
    const session=r.headers.get("mcp-session-id");if(session)headers["mcp-session-id"]=session;
    if(!r.ok)throw new Error("Meko "+method+" failed (HTTP "+r.status+").");
    if(!id)return null;
    const data=unpack(await r.text());
    if(data.error)throw new Error("Meko "+method+": "+safeMessage(data.error.message,key));
    return data.result;
  }
  const init=await rpc("initialize",{protocolVersion:"2025-03-26",capabilities:{},clientInfo:{name:"memnora-blackbox",version:"1.0"}},1);
  headers["MCP-Protocol-Version"]=(init as {protocolVersion?:string})?.protocolVersion||"2025-03-26";
  await rpc("notifications/initialized",{});
  const catalog=await rpc("tools/list",{},2);
  if(name==="__promotion_catalog")return catalog?.tools?.filter(t=>/promot/i.test(t.name+" "+(t.description||""))).map(t=>({name:t.name,description:t.description,inputSchema:t.inputSchema}))||[];
  const tool=catalog?.tools?.find(t=>t.name===name || t.name.endsWith("_"+name));
  if(!tool)throw new Error("Meko does not expose "+name+" to this key.");
  if(inspect)return {connected:true};
  function unpackResult(result:Rpc["result"]|null):unknown {
    if(result?.structuredContent)return result.structuredContent;
    const text=result?.content?.find(c=>c.type==="text")?.text;
    if(text){try{return JSON.parse(text);}catch{return text;}}
    return result?.content??null;
  }
  function conversationRequired(result:Rpc["result"]|null) {
    const value=unpackResult(result) as {error?:string}|null;
    return value?.error==="conversation_id_required";
  }
  function extractConversation(v:unknown,depth=0):string {
    if(depth>10||v==null)return "";
    if(typeof v==="string"){try{return extractConversation(JSON.parse(v),depth+1);}catch{return "";}}
    if(Array.isArray(v)){for(const x of v){const id=extractConversation(x,depth+1);if(id)return id;}return "";}
    if(typeof v==="object"){
      const x=v as Record<string,unknown>;
      if(typeof x.conversation_id==="string")return x.conversation_id;
      if(typeof x.id==="string"&&/^[0-9a-f-]{32,36}$/i.test(x.id))return x.id;
      for(const y of Object.values(x)){const id=extractConversation(y,depth+1);if(id)return id;}
    }
    return "";
  }
  async function invoke(name:string,parameters:Record<string,unknown>,id:number) {
    let result=await rpc("tools/call",{name,arguments:parameters},id);
    if(conversationRequired(result)&&!parameters.conversation_id) {
      const creator=catalog?.tools?.find(t=>t.name==="conversation_create"||t.name.endsWith("_conversation_create"));
      if(!creator)throw new Error("Meko requires a stored conversation but cannot create one.");
      const created=await rpc("tools/call",{name:creator.name,arguments:{
        agent_id:typeof parameters.agent_id==="string"?parameters.agent_id:"memnora-research",
        session_id:crypto.randomUUID(),title:"Memnora BlackBox review",
        ...(parameters.datapack_id?{datapack_id:parameters.datapack_id}:{})
      }},id+100);
      const conversation_id=extractConversation(unpackResult(created));
      if(!conversation_id)throw new Error("Meko could not create the required conversation.");
      result=await rpc("tools/call",{name,arguments:{...parameters,conversation_id}},id);
    }
    const value=unpackResult(result) as {error?:unknown}|null;
    if(value&&typeof value==="object"&&value.error)throw new Error("Meko "+name+": "+safeMessage(value.error,key));
    return result;
  }
  const required=tool.inputSchema?.required??[];
  const conversationTool=catalog?.tools?.find(t=>t.name==="conversation_create"||t.name.endsWith("_conversation_create"));
  if((required.includes("datapack_id") || (required.includes("conversation_id") && conversationTool?.inputSchema?.required?.includes("datapack_id")))&&!args.datapack_id) {
    const listTool=catalog?.tools?.find(t=>t.name==="datapack_list"||t.name.endsWith("_datapack_list"));
    if(!listTool)throw new Error("Meko requires a datapack ID and does not expose its datapack list.");
    const listed=await invoke(listTool.name,{},4);
    if(listed?.isError)throw new Error("Meko datapack list: "+safeMessage(listed.content?.map(c=>c.text??"").join(" "),key));
    const root=listed?.structuredContent??listed?.content;
    const candidates:{id:string;name:string}[]=[];
    function walk(v:unknown,depth:number) {
      if(depth>8||v==null)return;
      if(typeof v==="string"){try{walk(JSON.parse(v),depth+1);}catch{};return;}
      if(Array.isArray(v)){v.forEach(x=>walk(x,depth+1));return;}
      if(typeof v==="object"){
        const x=v as Record<string,unknown>,id=x.datapack_id??x.id;
        const name=x.name??x.datapack_name;
        if(typeof id==="string"&&typeof name==="string")candidates.push({id,name});
        else Object.values(x).forEach(y=>walk(y,depth+1));
      }
    }
    walk(root,0);
    const selected=candidates.find(c=>c.name==="meko_default_datapack")??(candidates.length===1?candidates[0]:undefined);
    if(!selected)throw new Error("Meko requires a datapack ID; no unique default was found.");
    args={...args,datapack_id:selected.id};
  }
  if(required.includes("conversation_id")&&!args.conversation_id) {
    const creator=conversationTool;
    if(!creator)throw new Error("Meko requires a conversation ID but does not expose conversation_create.");
    const created=await rpc("tools/call",{name:creator.name,arguments:{
      agent_id:typeof args.agent_id==="string"?args.agent_id:"memnora-research",
      session_id:crypto.randomUUID(),
      title:"Memnora BlackBox review",
      ...(args.datapack_id?{datapack_id:args.datapack_id}:{})
    }},5);
    if(created?.isError)throw new Error("Meko conversation_create: "+safeMessage(created.content?.map(c=>c.text??"").join(" "),key));
    let conversationId="";
    function findId(v:unknown,depth:number):string {
      if(depth>7||v==null)return "";
      if(typeof v==="string"){try{return findId(JSON.parse(v),depth+1);}catch{return "";}}
      if(Array.isArray(v)){for(const x of v){const id=findId(x,depth+1);if(id)return id;}return "";}
      if(typeof v==="object"){
        const x=v as Record<string,unknown>;
        if(typeof x.conversation_id==="string")return x.conversation_id;
        if(typeof x.id==="string" && /^[0-9a-f-]{32,36}$/i.test(x.id))return x.id;
        for(const k of ["result","data","conversation","text","content"]){const id=findId(x[k],depth+1);if(id)return id;}
      }
      return "";
    }
    conversationId=findId(created?.structuredContent??created?.content,0);
    if(!conversationId)throw new Error("Meko created no recognizable conversation ID.");
    args={...args,conversation_id:conversationId};
  }
  const result=await invoke(tool.name,args,3);
  if(result?.isError)throw new Error("Meko "+name+": "+safeMessage(result.content?.map(c=>c.text??"").join(" "),key));
  if(result?.structuredContent)return result.structuredContent;
  const txt=result?.content?.find(c=>c.type==="text")?.text;
  if(txt){try{return JSON.parse(txt);}catch{return txt;}}
  return result?.content??null;
}
export async function searchMeko(key:string,datapack:string,query:string,agent:string) {
  const result=await callMeko(key,"context_search",{query,...(datapack&&datapack!=="default"?{datapack_id:datapack}:{}),agent_id:agent,limit:5});
  return typeof result==="string"?result:JSON.stringify(result,null,2);
}


// Meko may wrap search matches in result, data or category collections.
export function mekoMemories(value:unknown):Record<string,unknown>[] {
  const found:Record<string,unknown>[]=[];
  function visit(v:unknown,depth:number) {
    if(depth>10||v==null)return;
    if(typeof v==="string"){try{visit(JSON.parse(v),depth+1);}catch{} return;}
    if(Array.isArray(v)){v.forEach(x=>visit(x,depth+1));return;}
    if(typeof v==="object"){
      const x=v as Record<string,unknown>;
      if(typeof x.data==="string"&&("id" in x||"memory_id" in x)||typeof x.chunk_text==="string"||typeof x.memory==="string"||typeof x.content==="string"&&("id" in x||"memory_id" in x)||typeof x.text==="string"&&("id" in x||"memory_id" in x))found.push(x);
      else Object.values(x).forEach(y=>visit(y,depth+1));
    }
  }
  visit(value,0);
  return found;
}
