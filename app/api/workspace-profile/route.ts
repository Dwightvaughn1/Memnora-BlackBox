import {env} from "cloudflare:workers";
import {getChatGPTUser,isWorkspaceOwner} from "../../chatgpt-auth";
export const dynamic="force-dynamic";
// Identity is supplied by the Sites authentication gateway.

export async function GET() {
  const u=await getChatGPTUser();
  const owner=isWorkspaceOwner(u);
  let extras=false;
  if(owner&&env.DB){
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS workspace_preferences (owner TEXT PRIMARY KEY, extras INTEGER NOT NULL DEFAULT 0)").run();
    const row=await env.DB.prepare("SELECT extras FROM workspace_preferences WHERE owner=?").bind(u!.userId).first<{extras:number}>();
    extras=!!row?.extras;
  }
  return Response.json({signedIn:!!u,owner,extras},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(req:Request) {
  const u=await getChatGPTUser();
  if(!u||!isWorkspaceOwner(u)||!env.DB)return Response.json({error:"Owner access required."},{status:403});
  if(!req.headers.get("content-type")?.includes("application/json")||req.headers.get("origin")!==new URL(req.url).origin)
    return Response.json({error:"Invalid request."},{status:403});
  const b=await req.json() as {extras?:unknown};
  if(typeof b.extras!=="boolean")return Response.json({error:"Invalid setting."},{status:400});
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS workspace_preferences (owner TEXT PRIMARY KEY, extras INTEGER NOT NULL DEFAULT 0)").run();
  await env.DB.prepare("INSERT INTO workspace_preferences(owner,extras) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET extras=excluded.extras").bind(u.userId,b.extras?1:0).run();
  return Response.json({extras:b.extras});
}
