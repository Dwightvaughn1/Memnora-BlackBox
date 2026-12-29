import { env } from "cloudflare:workers";
import { readProvider } from "../../../lib/provider-vault";
import { getChatGPTUser } from "../../chatgpt-auth";
import { append, verify, type Run, type EventRecord } from "../../../lib/ledger";
import { evidencePacket, packetHash, reviewInstruction, reviewSchema, parseAssessment, compareReviews, lensVerdict, type Reviewer } from "../../../lib/model-review";
export const dynamic="force-dynamic";

export async function GET() {
  if(!await getChatGPTUser())return Response.json({error:"Sign in first."},{status:401});
  const user=await getChatGPTUser();
  const saved=env.DB?await Promise.all(["openai","grok","groq","gemini"].map(p=>readProvider(env.DB!,env.BLACKBOX_VAULT_KEY||"",user!.userId,p as "openai"|"grok"|"groq"|"gemini").then(Boolean))):[false,false,false,false];
  return Response.json({openai:saved[0]||!!env.OPENAI_API_KEY,grok:saved[1]||!!env.XAI_API_KEY,groq:saved[2]||!!env.GROQ_API_KEY,gemini:saved[3]||!!env.GEMINI_API_KEY},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(req:Request) {
  try {
    const user=await getChatGPTUser();
    if(!user||!env.DB)return Response.json({error:"Sign in to your workspace first."},{status:401});
    if(!req.headers.get("content-type")?.includes("application/json"))return Response.json({error:"JSON required."},{status:400});
    const body=await req.json() as {id?:string;openaiKey?:string;geminiKey?:string;groqKey?:string;grokKey?:string;secondProvider?:string};
    const stored=async (p:"openai"|"grok"|"groq"|"gemini")=>env.BLACKBOX_VAULT_KEY?readProvider(env.DB!,env.BLACKBOX_VAULT_KEY,user.userId,p):"";
    const openaiKey=body.openaiKey?.trim()||await stored("openai")||env.OPENAI_API_KEY||"";
    const geminiKey=body.geminiKey?.trim()||await stored("gemini")||env.GEMINI_API_KEY||"";
    const groqKey=body.groqKey?.trim()||await stored("groq")||env.GROQ_API_KEY||"";
    const grokKey=body.grokKey?.trim()||await stored("grok")||env.XAI_API_KEY||"";
    const second=body.secondProvider==="Gemini"?"Gemini":body.secondProvider==="Groq"?"Groq":"Grok";
    if(!openaiKey||!(second==="Gemini"?geminiKey:second==="Groq"?groqKey:grokKey))return Response.json({error:"Save the OpenAI key and the selected second provider key."},{status:400});
    const row=await env.DB.prepare("SELECT payload FROM runs WHERE id = ? AND owner = ?").bind(String(body.id),user.userId).first<{payload:string}>();
    if(!row)return Response.json({error:"Source record not found."},{status:404});
    const source=JSON.parse(row.payload) as Run;
    if(!await verify(source.events))return Response.json({error:"Source hash chain failed verification."},{status:409});
    const packet=evidencePacket(source);
    const hash=await packetHash(packet);
    const content=JSON.stringify({instruction:reviewInstruction,evidence:packet});
    const openaiModel=env.OPENAI_REVIEW_MODEL||"gpt-4o-mini";
    const geminiModel=env.GEMINI_REVIEW_MODEL||"gemini-2.5-flash";
    async function review(provider:"OpenAI"|"Gemini"|"Groq"|"Grok",model:string):Promise<Reviewer> {
      const start=Date.now();
      try {
        let text="",usage:unknown=null,responseId:string|undefined;
        if(provider==="OpenAI") {
          const r=await fetch("https://api.openai.com/v1/chat/completions",{
            method:"POST",headers:{Authorization:"Bearer "+openaiKey,"Content-Type":"application/json"},
            body:JSON.stringify({model,messages:[{role:"user",content}],response_format:{type:"json_schema",json_schema:{name:"policy_review",strict:true,schema:reviewSchema}}}),
            signal:AbortSignal.timeout(45000)
          });
          if(!r.ok)throw new Error("Provider returned HTTP "+r.status);
          const d=await r.json() as {id?:string;model?:string;usage?:unknown;choices?:{message?:{content?:string;refusal?:string}}[]};
          text=d.choices?.[0]?.message?.content||"";usage=d.usage;responseId=d.id;model=d.model||model;
        } else if(provider==="Grok") {
          const r=await fetch("https://api.x.ai/v1/responses",{
            method:"POST",headers:{Authorization:"Bearer "+grokKey,"Content-Type":"application/json"},
            body:JSON.stringify({model,input:content,store:false,text:{format:{type:"json_schema",name:"policy_review",schema:reviewSchema,strict:true}}}),
            signal:AbortSignal.timeout(45000)
          });
          if(!r.ok)throw new Error("Provider returned HTTP "+r.status);
          const d=await r.json() as {id?:string;model?:string;usage?:unknown;output?:{type?:string;content?:{type?:string;text?:string}[]}[]};
          text=(d.output||[]).filter(o=>o.type==="message").flatMap(o=>o.content||[]).filter(c=>c.type==="output_text").map(c=>c.text||"").join("");
          usage=d.usage;responseId=d.id;model=d.model||model;
        } else if(provider==="Groq") {
          const r=await fetch("https://api.groq.com/openai/v1/chat/completions",{
            method:"POST",headers:{Authorization:"Bearer "+groqKey,"Content-Type":"application/json"},
            body:JSON.stringify({model,messages:[{role:"user",content}],response_format:{type:"json_schema",json_schema:{name:"policy_review",strict:true,schema:reviewSchema}}}),
            signal:AbortSignal.timeout(45000)
          });
          if(!r.ok)throw new Error("Provider returned HTTP "+r.status);
          const d=await r.json() as {id?:string;model?:string;usage?:unknown;choices?:{message?:{content?:string}}[]};
          text=d.choices?.[0]?.message?.content||"";usage=d.usage;responseId=d.id;model=d.model||model;
        } else {
          const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{
            method:"POST",headers:{"x-goog-api-key":geminiKey,"Content-Type":"application/json"},
            body:JSON.stringify({contents:[{role:"user",parts:[{text:content}]}],generationConfig:{responseMimeType:"application/json",responseSchema:{
              type:"OBJECT",properties:{verdict:{type:"STRING",enum:["approve","review","reject"]},reason:{type:"STRING"},evidence_id:{type:"STRING"}},
              required:["verdict","reason","evidence_id"]
            }}}),signal:AbortSignal.timeout(45000)
          });
          if(!r.ok)throw new Error("Provider returned HTTP "+r.status);
          const d=await r.json() as {responseId?:string;modelVersion?:string;usageMetadata?:unknown;candidates?:{content?:{parts?:{text?:string;thought?:boolean}[]}}[]};
          text=(d.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||"").join("");
          usage=d.usageMetadata;responseId=d.responseId;model=d.modelVersion||model;
        }
        const assessment=parseAssessment(text,packet.evidence_id);
        return {provider,model,status:"completed",assessment,latencyMs:Date.now()-start,usage,responseId};
      } catch(e) {
        // Do not persist provider response bodies or credentials.
        const message=e instanceof Error && /^Provider returned HTTP \d+$/.test(e.message)?e.message:"Request failed or returned an invalid assessment.";
        return {provider,model,status:"failed",latencyMs:Date.now()-start,error:message};
      }
    }
    const reviews=await Promise.all([review("OpenAI",openaiModel),second==="Gemini"?review("Gemini",geminiModel):second==="Groq"?review("Groq",env.GROQ_REVIEW_MODEL||"qwen/qwen3.8-27b"):review("Grok",env.GROK_REVIEW_MODEL||"grok-4.7")]);
    const comparison=compareReviews(reviews);
    const events:EventRecord[]=[];
    await append(events,"Evidence lineage","BlackBox",JSON.stringify({sourceRun:source.id,sourceHead:packet.sourceHead}),JSON.stringify({packet,packetHash:hash}));
    for(const r of reviews)await append(events,"Model assessment",r.provider,JSON.stringify({packetHash:hash,content}),JSON.stringify(r));
    await append(events,"Comparison","Trysolidex Lens",JSON.stringify({packetHash:hash}),JSON.stringify({comparison,policyVerdict:lensVerdict(packet.input),note:"Agreement is not proof of correctness. No action executed."}));
    const policyVerdict=lensVerdict(packet.input);
    const aligned=comparison==="agree"&&reviews[0].assessment?.verdict===policyVerdict;
    const decision=aligned?(policyVerdict==="approve"?1:policyVerdict==="reject"?-1:0):0;
    const run:Run={id:crypto.randomUUID(),created:new Date().toISOString(),title:"Independent model review",mode:"consensus",decision,events,
      note:comparison==="incomplete"?"A provider failed. No agreement established.":comparison==="agree"?(aligned?"Both models and the policy lens agree.":"Models agree but differ from the policy lens. Human review is required."):"Models disagreed. Human review is required."};
    await env.DB.prepare("INSERT INTO runs (id,owner,created,payload) VALUES (?,?,?,?)").bind(run.id,user.userId,run.created,JSON.stringify(run)).run();
    return Response.json({run});
  } catch(e) {
    return Response.json({error:e instanceof Error && ["Select a synthetic handoff or audit scenario.","Policy evidence is missing.","The source has no verified policy inputs."].includes(e.message)?e.message:"Could not complete model review."},{status:400});
  }
}
