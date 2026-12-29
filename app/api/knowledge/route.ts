import {env} from "cloudflare:workers";
import {getChatGPTUser} from "../../chatgpt-auth";
import {listKnowledge,saveKnowledge,deleteKnowledge} from "../../../lib/knowledge";
export const dynamic="force-dynamic";
export async function GET() {
  const u=await getChatGPTUser();
  if(!u||!env.DB)return Response.json({error:"Sign in first."},{status:401});
  return Response.json({documents:await listKnowledge(env.DB,u.userId)},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(req:Request) {
  const u=await getChatGPTUser();
  if(!u||!env.DB)return Response.json({error:"Sign in first."},{status:401});
  if(!req.headers.get("content-type")?.includes("application/json")||(req.headers.get("origin")&&req.headers.get("origin")!==new URL(req.url).origin))return Response.json({error:"Invalid request."},{status:403});
  if(Number(req.headers.get("content-length")||0)>8000000)return Response.json({error:"File too large."},{status:413});
  try {
    const b=await req.json() as {action?:string;id?:string;title?:string;text?:string};
    if(b.action==="delete"&&typeof b.id==="string"){await deleteKnowledge(env.DB,u.userId,b.id);return Response.json({ok:true});}
    if(b.action!=="add"||typeof b.title!=="string"||typeof b.text!=="string")throw new Error();
    return Response.json({document:await saveKnowledge(env.DB,u.userId,b.title,b.text)});
  } catch{return Response.json({error:"Could not save document. Check the title and size limit."},{status:400});}
}
