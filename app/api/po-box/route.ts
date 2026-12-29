import {env} from "cloudflare:workers";
import {getChatGPTUser} from "../../chatgpt-auth";
import {toolBoxes,addToolBox,connectionRows,mekoSettings} from "../../../lib/provider-vault";
import {append,type Run,type EventRecord,redact} from "../../../lib/ledger";
import {validToolUrl,toolFunctions,addToolFunction,validMethod,invokeFunction,type ToolFunction} from "../../../lib/po-box";
export const dynamic="force-dynamic";
export async function GET() {
  const u=await getChatGPTUser();
  if(!u||!env.DB)return Response.json({error:"Sign in first."},{status:401});
  return Response.json({agents:await connectionRows(env.DB,u.userId),tools:await toolBoxes(env.DB,u.userId),functions:await toolFunctions(env.DB,u.userId),memory:await mekoSettings(env.DB,u.userId)},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(req:Request) {
  const u=await getChatGPTUser(),db=env.DB,secret=env.BLACKBOX_VAULT_KEY;
  if(!u||!db||!secret)return Response.json({error:"Secure workspace unavailable."},{status:401});
  if(!req.headers.get("content-type")?.includes("application/json")||(req.headers.get("origin")&&req.headers.get("origin")!==new URL(req.url).origin))return Response.json({error:"Invalid request."},{status:403});
  try {
    const b=await req.json() as {action?:string;name?:string;url?:string;token?:string;id?:string;boxId?:string;functionId?:string;method?:string;template?:Record<string,unknown>;args?:Record<string,unknown>;approved?:boolean};
    if(b.action==="add"&&typeof b.name==="string"&&b.name.trim()&&b.name.length<=80&&typeof b.url==="string"&&validToolUrl(b.url)&&(!b.token||typeof b.token==="string"&&b.token.length<=4000&&!/[\r\n]/.test(b.token)))
      return Response.json({tool:await addToolBox(db,secret,u.userId,b.name.trim(),b.url,b.token||"")});
    if(b.action==="add-function"||b.action==="invoke"||b.action==="delete-function") {
      const boxes=await toolBoxes(db,u.userId),box=boxes.find(t=>t.id===b.boxId);
      if(!box)return Response.json({error:"Tool not found."},{status:404});
      if(b.action==="add-function") {
        if(!b.name?.trim()||b.name.length>80||!b.url||!validToolUrl(b.url)||!validMethod(b.method)||!b.template||typeof b.template!=="object"||Array.isArray(b.template)||JSON.stringify(b.template).length>12000)
          return Response.json({error:"Enter a name, same-origin HTTPS endpoint, method and JSON object."},{status:400});
        return Response.json({function:await addToolFunction(db,u.userId,box,b.name.trim(),b.url,b.method,b.template)});
      }
      const fn=(await toolFunctions(db,u.userId)).find(f=>f.id===b.functionId&&f.boxId===box.id);
      if(!fn)return Response.json({error:"Function not found."},{status:404});
      if(b.action==="delete-function") {
        await db.prepare("DELETE FROM tool_functions WHERE owner=? AND id=?").bind(u.userId,fn.id).run();return Response.json({ok:true});
      }
      if(!b.args||typeof b.args!=="object"||Array.isArray(b.args)||JSON.stringify(b.args).length>16000||!b.approved)
        return Response.json({error:"Provide JSON arguments and approve the request."},{status:400});
      const output=await invokeFunction(db,secret,u.userId,box,fn,b.args);
      const events:EventRecord[]=[],id=crypto.randomUUID(),created=new Date().toISOString();
      await append(events,"Request","Workspace owner",fn.name,"Tool function approved.");
      await append(events,"Tool step",box.name+" · "+fn.name,JSON.stringify(b.args),output);
      const run:Run={id,created,title:box.name+" · "+fn.name,mode:"workflow",decision:1,events,note:"Tool function completed."};
      await db.prepare("INSERT INTO runs(id,owner,created,payload) VALUES(?,?,?,?)").bind(id,u.userId,created,JSON.stringify(run)).run();
      return Response.json({output: redact(output),run});
    }
    if(b.action==="delete"&&typeof b.id==="string") {
      await toolFunctions(db,u.userId);await db.batch([
        db.prepare("DELETE FROM tool_functions WHERE owner=? AND box_id=?").bind(u.userId,b.id),
        db.prepare("DELETE FROM tool_boxes WHERE owner=? AND id=?").bind(u.userId,b.id)]);return Response.json({ok:true});
    }
    return Response.json({error:"Enter a name and public HTTPS endpoint."},{status:400});
  }catch(e){return Response.json({error:e instanceof Error&&/^(Tool |Function )/.test(e.message)?e.message:"Could not update tool connection."},{status:400});}
}
