import {env} from "cloudflare:workers";
import {authorizeInbox,findSpace,deliver,externalReply,pendingExternal} from "../../../../lib/agent-space";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
async function authenticate(req:Request,ctx:Context) {
  if(!env.DB||!env.BLACKBOX_VAULT_KEY)return null;
  const {id}=await ctx.params,auth=req.headers.get("authorization")||"";
  if(!/^Bearer bbx_[a-f0-9]{64}$/.test(auth))return null;
  const grant=await authorizeInbox(env.DB,id,auth.slice(7));
  if(!grant)return null;
  const space=await findSpace(env.DB,grant.owner,id);
  return space?{owner:grant.owner,space}:null;
}
export async function GET(req:Request,ctx:Context) {
  const grant=await authenticate(req,ctx);
  if(!grant||!env.DB)return Response.json({error:"Invalid token or hourly limit reached."},{status:401});
  if(grant.space.provider!=="external")return Response.json({error:"Polling is available for external chatbots."},{status:400});
  return Response.json({prompts:await pendingExternal(env.DB,grant.owner,grant.space.id)},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(req:Request,ctx:Context) {
  const grant=await authenticate(req,ctx);
  if(!grant||!env.DB||!env.BLACKBOX_VAULT_KEY)return Response.json({error:"Invalid token or hourly limit reached."},{status:401});
  if(Number(req.headers.get("content-length")||0)>40000)return Response.json({error:"Request too large."},{status:413});
  try {
    const b=await req.json() as {prompt?:string;sender?:string;reply?:string;replyTo?:string};
    if(grant.space.provider==="external"&&typeof b.reply==="string"&&typeof b.replyTo==="string") {
      if(!b.reply.trim()||b.reply.length>16000)return Response.json({error:"Invalid reply."},{status:400});
      const reply=await externalReply(env.DB,grant.owner,grant.space,b.reply.trim(),b.replyTo);
      return Response.json({message:reply.text,runId:reply.runId});
    }
    if(typeof b.prompt!=="string"||!b.prompt.trim()||b.prompt.length>16000)return Response.json({error:"Provide a prompt up to 16,000 characters."},{status:400});
    const sender=typeof b.sender==="string"?b.sender.trim().slice(0,80):"External agent";
    const reply=await deliver(env.DB,env.BLACKBOX_VAULT_KEY,grant.owner,grant.space,b.prompt.trim(),sender||"External agent","agent",false);
    return Response.json({message:reply.text,status:grant.space.provider==="external"?"queued":reply.role==="error"?"failed":"completed",runId:reply.runId},{status:reply.role==="error"?502:200});
  }catch{return Response.json({error:"Delivery failed or prompt already answered."},{status:400});}
}
