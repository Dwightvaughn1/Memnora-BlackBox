import type {ConnectionProvider} from "./provider-vault";
export function parseKeyInput(input:string,provider:ConnectionProvider):{key:string;error?:string} {
  let key=input.trim();
  const variable=provider==="openai"?"OPENAI_API_KEY":provider==="xai"?"XAI_API_KEY":provider==="groq"?"GROQ_API_KEY":"GEMINI_API_KEY";
  if(key.startsWith(variable+"="))key=key.slice(variable.length+1).trim();
  if((key.startsWith('"')&&key.endsWith('"'))||(key.startsWith("'")&&key.endsWith("'")))key=key.slice(1,-1).trim();
  if(key.length<12||key.length>512||/\s|\*|•|…/.test(key))return {key:"",error:"Paste the complete, unmasked API secret."};
  if(provider==="openai"&&(!key.startsWith("sk-")||key.length<24||/^sk-(?:proj-)?sk-/.test(key)))
    return {key:"",error:"Use the complete OpenAI secret beginning with sk-. Do not add a second sk- prefix or use the key ID."};
  return {key};
}
