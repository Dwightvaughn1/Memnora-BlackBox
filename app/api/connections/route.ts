import {env} from "cloudflare:workers";
import {getChatGPTUser} from "../../chatgpt-auth";
import {addConnection,connectionRows,removeConnection,replaceConnectionKey,connectionSecret,connectionProviders,keyRows,readProvider,type ConnectionProvider} from "../../../lib/provider-vault";
import {parseKeyInput} from "../../../lib/key-input";
import {defaultModels,checkConnection} from "../../../lib/feedback";
export const dynamic="force-dynamic";
function configuredKey(p:string) {
  return p==="openai"?env.OPENAI_API_KEY:p==="grok"?env.XAI_API_KEY:p==="groq"?env.GROQ_API_KEY:p==="gemini"?env.GEMINI_API_KEY:undefined;
}
export async function GET() {
  const user=await getChatGPTUser();
  if(!user||!env.DB)return Response.json({error:"Sign in first."},{status:401});
  try {
    const connections=await connectionRows(env.DB,user.userId);
    const legacy=[...new Set([...(await keyRows(env.DB,user.userId)).map(r=>r.provider),
      ...(["openai","grok","groq","gemini"] as const).filter(p=>!!configuredKey(p))])];
    return Response.json({connections,legacy,available:!!env.BLACKBOX_VAULT_KEY,defaults:defaultModels},{headers:{"Cache-Control":"no-store"}});
  }catch{return Response.json({error:"Connection storage unavailable."},{status:500});}
}
export async function POST(req:Request) {
  const user=await getChatGPTUser();
  if(!user||!env.DB)return Response.json({error:"Sign in first."},{status:401});
  if(!req.headers.get("content-type")?.includes("application/json") || (req.headers.get("origin")&&req.headers.get("origin")!==new URL(req.url).origin))
    return Response.json({error:"Invalid request."},{status:403});
  try {
    const b=await req.json() as {action?:string;id?:string;name?:string;provider?:ConnectionProvider;model?:string;key?:string;legacy?:string};
    if((b.action==="replace"||b.action==="replace-test")&&typeof b.id==="string") {
      if(!env.BLACKBOX_VAULT_KEY)return Response.json({error:"Key storage unavailable."},{status:503});
      const connection=(await connectionRows(env.DB,user.userId)).find(c=>c.id===b.id);
      if(!connection)return Response.json({error:"Connection not found."},{status:404});
      if(connection.provider==="external")return Response.json({error:"Use the inbox token for external chatbots."},{status:400});
      const parsed=parseKeyInput(b.key||"",connection.provider);
      if(parsed.error)return Response.json({error:parsed.error},{status:400});
      let message="Key replaced.";
      if(b.action==="replace-test") {
        try {
          const result=await checkConnection(connection,parsed.key);
          if(!result.ok)return Response.json({error:result.message+" The saved key was left unchanged."},{status:400});
          message=result.message;
        }catch{return Response.json({error:"Could not reach the provider. The saved key was left unchanged."},{status:503});}
      }
      await replaceConnectionKey(env.DB,env.BLACKBOX_VAULT_KEY,user.userId,b.id,parsed.key);
      return Response.json({ok:true,message});
    }
    if(b.action==="test"&&typeof b.id==="string") {
      const c=(await connectionRows(env.DB,user.userId)).find(x=>x.id===b.id);
      if(!c)return Response.json({error:"Connection not found."},{status:404});
      if(!env.BLACKBOX_VAULT_KEY)return Response.json({error:"Key storage unavailable."},{status:503});
      const key=await connectionSecret(env.DB,env.BLACKBOX_VAULT_KEY,user.userId,c.id);
      try{return Response.json(await checkConnection(c,key));}
      catch{return Response.json({ok:false,message:"Could not reach the provider. Try again."});}
    }
    if(b.action==="delete"&&typeof b.id==="string"){await removeConnection(env.DB,user.userId,b.id);return Response.json({ok:true});}
    if(!env.BLACKBOX_VAULT_KEY)return Response.json({error:"Key storage unavailable."},{status:503});
    if(b.action!=="add"||!b.provider||!connectionProviders.includes(b.provider)||typeof b.name!=="string"||!b.name.trim()||b.name.trim().length>80)
      return Response.json({error:"Enter a name and supported provider."},{status:400});
    if(b.provider==="external") {
      const connection=await addConnection(env.DB,env.BLACKBOX_VAULT_KEY,user.userId,{name:b.name.trim(),provider:"external",model:"External chatbot"},crypto.randomUUID());
      return Response.json({connection});
    }
    const model=(b.model||defaultModels[b.provider]).trim();
    if(!/^[a-zA-Z0-9._:/-]{1,120}$/.test(model))return Response.json({error:"Enter a valid model ID."},{status:400});
    const legacyProvider=b.provider==="xai"?"grok":b.provider;
    const key=b.legacy===legacyProvider && ["openai","grok","groq","gemini"].includes(b.legacy)
      ?(await readProvider(env.DB,env.BLACKBOX_VAULT_KEY,user.userId,b.legacy as "openai"|"grok"|"groq"|"gemini"))||configuredKey(b.legacy):b.key?.trim();
    const parsed=parseKeyInput(key||"",b.provider);
    if(parsed.error)return Response.json({error:parsed.error},{status:400});
    const connection=await addConnection(env.DB,env.BLACKBOX_VAULT_KEY,user.userId,{name:b.name.trim(),provider:b.provider,model},parsed.key);
    return Response.json({connection});
  }catch{return Response.json({error:"Could not update connection."},{status:400});}
}
