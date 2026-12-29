import {env} from "cloudflare:workers";
import {getChatGPTUser} from "../../chatgpt-auth";
import {findSpace,messages,deliver,inboxToken,revokeInbox,inboxEnabled} from "../../../lib/agent-space";
export const dynamic="force-dynamic";
export async function GET(req:Request) {
  const user=await getChatGPTUser(),db=env.DB;
  if(!user||!db)return Response.json({error:"Sign in first."},{status:401});
  const id=new URL(req.url).searchParams.get("id")||"";
  if(!await findSpace(db,user.userId,id))return Response.json({error:"Space not found."},{status:404});
  return Response.json({messages:await messages(db,user.userId,id),inbox:await inboxEnabled(db,user.userId,id)},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(req:Request) {
  const user=await getChatGPTUser(),db=env.DB;
  if(!user||!db||!env.BLACKBOX_VAULT_KEY)return Response.json({error:"Sign in and configure key storage first."},{status:401});
  if(!req.headers.get("content-type")?.includes("application/json")||(req.headers.get("origin")&&req.headers.get("origin")!==new URL(req.url).origin))
    return Response.json({error:"Invalid request."},{status:403});
  try {
    const b=await req.json() as {action?:string;id?:string;text?:string;sourceSpace?:string;messageId?:string};
    const c=await findSpace(db,user.userId,b.id||"");
    if(!c)return Response.json({error:"Space not found."},{status:404});
    if(b.action==="create-inbox")return Response.json({token:await inboxToken(db,user.userId,c.id)},{headers:{"Cache-Control":"no-store"}});
    if(b.action==="revoke-inbox"){await revokeInbox(db,user.userId,c.id);return Response.json({ok:true});}
    let text=b.text||"",source="You",role:"user"|"agent"="user";
    if(b.action==="forward") {
      const from=await findSpace(db,user.userId,b.sourceSpace||"");
      if(!from||from.id===c.id)return Response.json({error:"Choose a different destination."},{status:400});
      const m=(await messages(db,user.userId,from.id)).find(x=>x.id===b.messageId&&x.role==="assistant");
      if(!m)return Response.json({error:"Message not found."},{status:404});
      text="Review this message from "+from.name+" and respond:\n"+m.text;source=from.name;role="agent";
    } else if(b.action!=="send")return Response.json({error:"Unknown action."},{status:400});
    if(typeof text!=="string"||!text.trim()||text.length>16000)return Response.json({error:"Enter a message up to 16,000 characters."},{status:400});
    const reply=await deliver(db,env.BLACKBOX_VAULT_KEY,user.userId,c,text.trim(),source,role);
    return Response.json({reply});
  }catch{return Response.json({error:"Could not deliver the message."},{status:400});}
}
