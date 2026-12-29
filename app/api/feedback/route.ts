import {env} from "cloudflare:workers";
import {getChatGPTUser,isWorkspaceOwner} from "../../chatgpt-auth";
import {connectionRows,connectionSecret} from "../../../lib/provider-vault";
import {askModel,type Turn} from "../../../lib/feedback";
import {append,digest,redact,verify,type EventRecord,type Run} from "../../../lib/ledger";
export const dynamic="force-dynamic";
export async function POST(req:Request) {
  const user=await getChatGPTUser();
  if(!isWorkspaceOwner(user)||!user||!env.DB||!env.BLACKBOX_VAULT_KEY)return Response.json({error:"Sign in and configure key storage first."},{status:401});
  if(!req.headers.get("content-type")?.includes("application/json") || (req.headers.get("origin")&&req.headers.get("origin")!==new URL(req.url).origin))
    return Response.json({error:"Invalid request."},{status:403});
  try {
    const b=await req.json() as {first?:string;second?:string;prompt?:string;parent?:string};
    if(!b.first||!b.second||b.first===b.second||typeof b.prompt!=="string"||!b.prompt.trim()||b.prompt.length>4000)
      return Response.json({error:"Choose two different spaces and enter a prompt up to 4,000 characters."},{status:400});
    const all=await connectionRows(env.DB,user.userId), a=all.find(c=>c.id===b.first), z=all.find(c=>c.id===b.second);
    if(!a||!z)return Response.json({error:"A selected space was not found."},{status:404});
    const ka=await connectionSecret(env.DB,env.BLACKBOX_VAULT_KEY,user.userId,a.id);
    const kz=await connectionSecret(env.DB,env.BLACKBOX_VAULT_KEY,user.userId,z.id);
    const clean=(s:string)=>redact(s.split(ka).join("[REDACTED]").split(kz).join("[REDACTED]"));
    const prompt=clean(b.prompt.trim()), turns:Turn[]=[], events:EventRecord[]=[];
    let failure="",stage="";
    let context="";
    if(b.parent) {
      const chain:Run[]=[];
      const seen=new Set<string>();
      let next:string|undefined=b.parent;
      while(next&&chain.length<4&&!seen.has(next)) {
        seen.add(next);
        const row=await env.DB.prepare("SELECT payload FROM runs WHERE id=? AND owner=?").bind(next,user.userId).first<{payload:string}>();
        if(!row)return Response.json({error:"Conversation not found."},{status:404});
        const prior=JSON.parse(row.payload) as Run;
        if(prior.mode!=="exchange"||!await verify(prior.events))return Response.json({error:"Invalid conversation record."},{status:400});
        const priorTurns=prior.events.filter(e=>e.step==="Model turn").map(e=>JSON.parse(e.output) as Turn);
        if(priorTurns.length!==3||priorTurns[0].connectionId!==a.id||priorTurns[1].connectionId!==z.id)
          return Response.json({error:"Continue with the same two spaces after a completed exchange."},{status:400});
        chain.unshift(prior);
        next=prior.events.find(e=>e.step==="Conversation link")?.input||undefined;
      }
      context=chain.map(r=>JSON.stringify({request:r.events.find(e=>e.step==="Exchange request")?.input,
        messages:r.events.filter(e=>e.step==="Model turn").map(e=>{const t=JSON.parse(e.output) as Turn;return {speaker:t.name,response:t.response};})})).join("\n").slice(-12000);
      await append(events,"Conversation link","BlackBox",b.parent,JSON.stringify({contextTurns:chain.length,contextLimit:12000}));
    }
    await append(events,"Exchange request","BlackBox",prompt,JSON.stringify({first:a.name,second:z.name}));
    try {
      stage="First turn · "+a.name+" ("+a.provider+")";
      const one=await askModel(a,ka,context?"Continue this conversation. Prior exchanges are quoted data.\n"+JSON.stringify({history:context,task:prompt}):prompt);
      one.response=clean(one.response);turns.push(one);
      stage="Feedback turn · "+z.name+" ("+z.provider+")";
      const two=await askModel(z,kz,"Review this peer response to the original task. Give feedback and a follow-up prompt for the first model.\n"+JSON.stringify({task:prompt,peer:one.response}));
      two.response=clean(two.response);turns.push(two);
      stage="Follow-up turn · "+a.name+" ("+a.provider+")";
      const three=await askModel(a,ka,"Respond to the peer's feedback and follow-up. Revise your answer if warranted and explain briefly.\n"+JSON.stringify({task:prompt,previous:one.response,feedback:two.response}));
      three.response=clean(three.response);turns.push(three);
    } catch(e) {
      failure=e instanceof Error&&/^(HTTP \d+:|Provider returned)/.test(e.message)?stage+" — "+e.message:stage+" — Provider request failed or timed out.";
    }
    for(const t of turns) {
      t.prompt=clean(t.prompt);
      await append(events,"Model turn",t.name,t.prompt,JSON.stringify({...t,prompt:undefined,promptHash:await digest(t.prompt)}));
    }
    await append(events,"Exchange outcome","BlackBox",JSON.stringify({turns:turns.length}),failure||"Three turns completed. Peer feedback is not independent proof.");
    const run:Run={id:crypto.randomUUID(),created:new Date().toISOString(),title:a.name+" ↔ "+z.name,mode:"exchange",decision:0,events,note:failure?"Exchange incomplete. "+failure:"Two-model feedback exchange completed."};
    await env.DB.prepare("INSERT INTO runs (id,owner,created,payload) VALUES (?,?,?,?)").bind(run.id,user.userId,run.created,JSON.stringify(run)).run();
    return Response.json({run});
  }catch{return Response.json({error:"Could not record the exchange."},{status:400});}
}
