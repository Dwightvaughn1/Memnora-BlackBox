import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { providers, saveProvider, keyRows, deleteProvider, type Provider } from "../../../lib/provider-vault";
export const dynamic="force-dynamic";
export async function GET() {
  const user=await getChatGPTUser();
  if(!user||!env.DB)return Response.json({error:"Sign in first."},{status:401});
  try {
    const rows=await keyRows(env.DB,user.userId);
    return Response.json({available:!!env.BLACKBOX_VAULT_KEY,keys:rows.map(r=>({provider:r.provider,updated:r.updated}))},{headers:{"Cache-Control":"no-store"}});
  }catch{return Response.json({error:"Key storage unavailable."},{status:500});}
}
export async function POST(req:Request) {
  const user=await getChatGPTUser();
  if(!user||!env.DB)return Response.json({error:"Sign in first."},{status:401});
  if(!req.headers.get("content-type")?.includes("application/json") || (req.headers.get("origin") && req.headers.get("origin")!==new URL(req.url).origin))
    return Response.json({error:"Invalid request."},{status:403});
  try {
    const body=await req.json() as {action?:string;provider?:Provider;key?:string};
    if(!body.provider||!providers.includes(body.provider))return Response.json({error:"Unknown provider."},{status:400});
    if(body.action==="delete"){await deleteProvider(env.DB,user.userId,body.provider);return Response.json({ok:true});}
    if(body.action!=="save"||typeof body.key!=="string"||body.key.trim().length<12||body.key.length>512||/\s/.test(body.key.trim()))
      return Response.json({error:"Enter the full API key."},{status:400});
    if(!env.BLACKBOX_VAULT_KEY)return Response.json({error:"Key storage is not configured."},{status:503});
    await saveProvider(env.DB,env.BLACKBOX_VAULT_KEY,user.userId,body.provider,body.key.trim());
    return Response.json({ok:true});
  }catch{return Response.json({error:"Could not save or delete the key."},{status:500});}
}
