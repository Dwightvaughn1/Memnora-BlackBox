import {env} from "cloudflare:workers";
import {getChatGPTUser} from "../../chatgpt-auth";
import {connectionRows,toolBoxes,readMekoConnection,type Connection,type ToolBox} from "../../../lib/provider-vault";
import {deliver} from "../../../lib/agent-space";
import {invokeTool,toolFunctions,invokeFunction,fillTemplate} from "../../../lib/po-box";
import {callMeko,searchMeko} from "../../../lib/meko";
import {append,redact,type EventRecord,type Run} from "../../../lib/ledger";
export const dynamic="force-dynamic";
type Step={kind:"agent"|"tool";id:string;functionId?:string;instruction?:string};
type Workflow={id:string;name:string;steps:Step[];memory:boolean;created:string};
async function init(db:D1Database) {
  await db.prepare("CREATE TABLE IF NOT EXISTS workflows (id TEXT PRIMARY KEY,owner TEXT NOT NULL,name TEXT NOT NULL,steps TEXT NOT NULL,memory INTEGER NOT NULL,created TEXT NOT NULL)").run();
}
export async function GET() {
  const u=await getChatGPTUser();
  if(!u||!env.DB)return Response.json({error:"Sign in first."},{status:401});
  await init(env.DB);
  const rows=(await env.DB.prepare("SELECT id,name,steps,memory,created FROM workflows WHERE owner=? ORDER BY created DESC").bind(u.userId).all<{id:string;name:string;steps:string;memory:number;created:string}>()).results;
  return Response.json({workflows:rows.map(r=>({...r,steps:JSON.parse(r.steps),memory:!!r.memory}))},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(req:Request) {
  const u=await getChatGPTUser(),db=env.DB,secret=env.BLACKBOX_VAULT_KEY;
  if(!u||!db||!secret)return Response.json({error:"Secure workspace unavailable."},{status:401});
  if(!req.headers.get("content-type")?.includes("application/json")||(req.headers.get("origin")&&req.headers.get("origin")!==new URL(req.url).origin))return Response.json({error:"Invalid request."},{status:403});
  try {
    const b=await req.json() as {action?:string;id?:string;name?:string;steps?:Step[];memory?:boolean;writeMemory?:boolean;approveTools?:boolean;input?:string};
    await init(db);
    if(b.action==="delete"&&typeof b.id==="string") {
      await db.prepare("DELETE FROM workflows WHERE owner=? AND id=?").bind(u.userId,b.id).run();return Response.json({ok:true});
    }
    const agents=await connectionRows(db,u.userId),tools=await toolBoxes(db,u.userId),functions=await toolFunctions(db,u.userId);
    let steps=b.steps,memory=!!b.memory,name=b.name||"";
    if(b.action==="run"&&b.id) {
      const row=await db.prepare("SELECT name,steps,memory FROM workflows WHERE owner=? AND id=?").bind(u.userId,b.id).first<{name:string;steps:string;memory:number}>();
      if(!row)return Response.json({error:"Workflow not found."},{status:404});
      steps=JSON.parse(row.steps);memory=!!row.memory;name=row.name;
    }
    if(!name.trim()||name.length>80||!Array.isArray(steps)||!steps.length||steps.length>4||steps.some(s=>!s||(s.instruction!==undefined&&(typeof s.instruction!=="string"||s.instruction.length>2000))||!(s.kind==="agent"?agents.some(a=>a.id===s.id&&a.provider!=="external"):s.kind==="tool"&&tools.some(t=>t.id===s.id)&&(!s.functionId||functions.some(f=>f.id===s.functionId&&f.boxId===s.id)))))
      return Response.json({error:"Choose a name and one to four connected agents or tools."},{status:400});
    if(b.action==="save") {
      const w:Workflow={id:crypto.randomUUID(),name:name.trim(),steps,memory,created:new Date().toISOString()};
      await db.prepare("INSERT INTO workflows(id,owner,name,steps,memory,created) VALUES(?,?,?,?,?,?)").bind(w.id,u.userId,w.name,JSON.stringify(steps),memory?1:0,w.created).run();
      return Response.json({workflow:w});
    }
    if(b.action!=="run"||typeof b.input!=="string"||!b.input.trim()||b.input.length>16000)return Response.json({error:"Enter a workflow prompt up to 16,000 characters."},{status:400});
    if(steps.some(s=>s.kind==="tool")&&!b.approveTools)return Response.json({error:"Approve sending data to the selected tool endpoints first."},{status:400});
    const meko=memory||b.writeMemory?await readMekoConnection(db,secret,u.userId):null;
    if((memory||b.writeMemory)&&!meko)return Response.json({error:"Connect Meko in Connection to use shared memory."},{status:400});
    const id=crypto.randomUUID(),created=new Date().toISOString(),events:EventRecord[]=[];
    let output=redact(b.input.trim()),failed=false;
    await append(events,"Request","Memnora",output,"Workflow "+name+" requested.");
    const original=output;
    for(const [index,step] of steps.entries()) {
      const agent=step.kind==="agent"?agents.find(a=>a.id===step.id) as Connection:undefined;
      const tool=step.kind==="tool"?tools.find(t=>t.id===step.id) as ToolBox:undefined;
      const label=agent?.name||tool!.name+(step.functionId?" · "+functions.find(f=>f.id===step.functionId)?.name:""),input=output.slice(0,16000);
      const instruction=step.instruction?.trim()||"Complete the selected function for the original request and return the result to Memnora.";
      const coordination={prompt:original,instruction,step:index+1};
      await append(events,"Memnora dispatch","Memnora",original,JSON.stringify({destination:label,...coordination}));
      try {
        if(agent) {
          const reply=await deliver(db,secret,u.userId,agent,JSON.stringify({originalRequest:original,previousResult:input}),"Memnora workflow","agent",false,{memory,coordinator:instruction});
          if(reply.role==="error")throw new Error(reply.text);
          output=reply.text;
        } else {
          let context="";
          if(memory&&meko) {
            context=await searchMeko(meko.key,meko.datapack,input,"memnora-tool-"+tool!.id);
            context=context.slice(0,10000);
            await append(events,"Context search","Memnora",input,context);
          }
          const fn=functions.find(f=>f.id===step.functionId&&f.boxId===tool!.id);
          output=fn?await invokeFunction(db,secret,u.userId,tool!,fn,fillTemplate(fn.template,input,context,coordination) as Record<string,unknown>):await invokeTool(db,secret,u.userId,tool!,input,context,coordination);
        }
        await append(events,agent?"Agent step":"Tool step",label,input,output);
        await append(events,"Memnora relay","Memnora",label,output);
      }catch(e) {
        failed=true;
        await append(events,"Workflow stopped",label,input,e instanceof Error&&/^(HTTP |Provider |Tool )/.test(e.message)?e.message:"Step failed. Check the connection.");
        break;
      }
    }
    if(b.writeMemory&&meko&&!failed) {
      try {
        await callMeko(meko.key,"memory_add",{text:output.slice(0,12000),agent_id:"memnora-workflow",run_id:id,...(meko.datapack!=="default"?{datapack_id:meko.datapack}:{})});
        await append(events,"Shared memory write","Memnora",output.slice(0,12000),"Meko accepted the result.");
      }catch {failed=true;await append(events,"Workflow stopped","Memnora","Save to Meko","Memory write failed.");}
    }
    await append(events,"Constraint check","Memnora","Workflow completion",failed?"Stopped for review.":"Configured steps completed.");
    const run:Run={id,created,title:name,mode:"workflow",decision:failed?0:1,events,note:failed?"Workflow stopped for review.":"Workflow completed."};
    await db.prepare("INSERT INTO runs(id,owner,created,payload) VALUES(?,?,?,?)").bind(id,u.userId,created,JSON.stringify(run)).run();
    return Response.json({run,output,failed});
  }catch{return Response.json({error:"Workflow request failed."},{status:400});}
}
