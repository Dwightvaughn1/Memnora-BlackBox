import {env} from "cloudflare:workers";
import {getChatGPTUser} from "../../chatgpt-auth";
import {mekoSettings,saveMekoConnection,readMekoConnection} from "../../../lib/provider-vault";
import {callMeko,searchMeko} from "../../../lib/meko";
export const dynamic="force-dynamic";
export async function GET() {
  const u=await getChatGPTUser();
  if(!u||!env.DB)return Response.json({error:"Sign in first."},{status:401});
  return Response.json(await mekoSettings(env.DB,u.userId),{headers:{"Cache-Control":"no-store"}});
}
export async function POST(req:Request) {
  const u=await getChatGPTUser(),db=env.DB,secret=env.BLACKBOX_VAULT_KEY;
  if(!u||!db||!secret)return Response.json({error:"Sign in and configure secure storage first."},{status:401});
  if(!req.headers.get("content-type")?.includes("application/json")||(req.headers.get("origin")&&req.headers.get("origin")!==new URL(req.url).origin))return Response.json({error:"Invalid request."},{status:403});
  try {
    const b=await req.json() as {action?:string;key?:string;datapack?:string;text?:string;enabled?:boolean};
    if(b.action==="connect") {
      const key=(b.key||"").trim(),pack=(b.datapack||"default").trim();
      if(!/^mko_tkn_[A-Za-z0-9_-]+$/.test(key)||!/^[A-Za-z0-9_-]{1,120}$/.test(pack))return Response.json({error:"Enter a valid Meko key and datapack."},{status:400});
      await callMeko(key,"context_search",{},true);
      await saveMekoConnection(db,secret,u.userId,key,pack);
      return Response.json(await mekoSettings(db,u.userId));
    }
    if(b.action==="disconnect") {
      await mekoSettings(db,u.userId);
      await db.prepare("DELETE FROM meko_connections WHERE owner=?").bind(u.userId).run();
      return Response.json(await mekoSettings(db,u.userId));
    }
    const c=await readMekoConnection(db,secret,u.userId);
    if(!c)return Response.json({error:"Connect Meko first."},{status:400});
    if(b.action==="promotion-tools")return Response.json({result:await callMeko(c.key,"__promotion_catalog",{})});
    if(b.action==="list-packs")return Response.json({result:await callMeko(c.key,"datapack_list",{})});
    if(b.action==="select-pack") {
      const pack=(b.datapack||"").trim();
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pack))
        return Response.json({error:"Choose a valid datapack ID."},{status:400});
      await callMeko(c.key,"context_search",{query:"Memnora BlackBox",datapack_id:pack,limit:1});
      await saveMekoConnection(db,secret,u.userId,c.key,pack);
      return Response.json(await mekoSettings(db,u.userId));
    }
    if(b.action==="toggle"&&typeof b.enabled==="boolean") {
      await db.prepare("UPDATE meko_connections SET enabled=? WHERE owner=?").bind(b.enabled?1:0,u.userId).run();
      return Response.json(await mekoSettings(db,u.userId));
    }
    if(typeof b.text!=="string"||!b.text.trim()||b.text.length>12000)return Response.json({error:"Enter up to 12,000 characters."},{status:400});
    const args=c.datapack!=="default"?{datapack_id:c.datapack}:{};
    if(b.action==="search")return Response.json({result:await searchMeko(c.key,c.datapack,b.text.trim(),"memnora-po-box-reader")});
    if(b.action==="save")return Response.json({result:await callMeko(c.key,"memory_add",{text:b.text.trim(),agent_id:"memnora-po-box-writer",run_id:crypto.randomUUID(),...args})});
    return Response.json({error:"Unknown action."},{status:400});
  }catch(e){return Response.json({error:e instanceof Error&&e.message.startsWith("Meko ")?e.message:"Meko request failed."},{status:502});}
}
