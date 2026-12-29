export const providers=["openai","grok","groq","gemini"] as const;
export type Provider=typeof providers[number];
const enc=new TextEncoder();
function base64(bytes:Uint8Array) {return btoa(Array.from(bytes,b=>String.fromCharCode(b)).join("")); }
function bytes(value:string) {return Uint8Array.from(atob(value),c=>c.charCodeAt(0));}
async function vaultKey(secret:string) {
  const raw=bytes(secret);
  if(raw.length!==32)throw new Error("Key storage is unavailable.");
  return crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt","decrypt"]);
}
export async function saveProvider(db:D1Database,secret:string,owner:string,provider:Provider,value:string) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await vaultKey(secret);
  const data=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(owner+":"+provider)},key,enc.encode(value));
  await db.prepare("CREATE TABLE IF NOT EXISTS provider_keys (owner TEXT NOT NULL, provider TEXT NOT NULL, ciphertext TEXT NOT NULL, iv TEXT NOT NULL, updated TEXT NOT NULL, PRIMARY KEY(owner,provider))").run();
  await db.prepare("INSERT INTO provider_keys(owner,provider,ciphertext,iv,updated) VALUES(?,?,?,?,?) ON CONFLICT(owner,provider) DO UPDATE SET ciphertext=excluded.ciphertext,iv=excluded.iv,updated=excluded.updated")
    .bind(owner,provider,base64(new Uint8Array(data)),base64(iv),new Date().toISOString()).run();
}
export async function keyRows(db:D1Database,owner:string) {
  await db.prepare("CREATE TABLE IF NOT EXISTS provider_keys (owner TEXT NOT NULL, provider TEXT NOT NULL, ciphertext TEXT NOT NULL, iv TEXT NOT NULL, updated TEXT NOT NULL, PRIMARY KEY(owner,provider))").run();
  return (await db.prepare("SELECT provider,ciphertext,iv,updated FROM provider_keys WHERE owner=?").bind(owner).all<{provider:Provider;ciphertext:string;iv:string;updated:string}>()).results;
}
export async function readProvider(db:D1Database,secret:string,owner:string,provider:Provider) {
  const row=(await keyRows(db,owner)).find(r=>r.provider===provider);
  if(!row)return "";
  const key=await vaultKey(secret);
  const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(row.iv),additionalData:enc.encode(owner+":"+provider)},key,bytes(row.ciphertext));
  return new TextDecoder().decode(data);
}
export async function deleteProvider(db:D1Database,owner:string,provider:Provider) {
  await keyRows(db,owner);
  await db.prepare("DELETE FROM provider_keys WHERE owner=? AND provider=?").bind(owner,provider).run();
}

export const connectionProviders=["openai","xai","groq","gemini","external"] as const;
export type ConnectionProvider=typeof connectionProviders[number];
export type Connection={id:string;name:string;provider:ConnectionProvider;model:string;created:string};
export async function connectionRows(db:D1Database,owner:string):Promise<Connection[]> {
  await db.prepare("CREATE TABLE IF NOT EXISTS model_connections (id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, ciphertext TEXT NOT NULL, iv TEXT NOT NULL, created TEXT NOT NULL)").run();
  return (await db.prepare("SELECT id,name,provider,model,created FROM model_connections WHERE owner=? ORDER BY created").bind(owner).all<Connection>()).results;
}
export async function addConnection(db:D1Database,secret:string,owner:string,details:Omit<Connection,"id"|"created">,value:string) {
  await connectionRows(db,owner);
  const id=crypto.randomUUID(), created=new Date().toISOString(), iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await vaultKey(secret);
  const data=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(owner+":"+id)},key,enc.encode(value));
  await db.prepare("INSERT INTO model_connections(id,owner,name,provider,model,ciphertext,iv,created) VALUES(?,?,?,?,?,?,?,?)")
    .bind(id,owner,details.name,details.provider,details.model,base64(new Uint8Array(data)),base64(iv),created).run();
  return {id,created,...details};
}
export async function connectionSecret(db:D1Database,secret:string,owner:string,id:string) {
  const row=await db.prepare("SELECT ciphertext,iv FROM model_connections WHERE owner=? AND id=?").bind(owner,id).first<{ciphertext:string;iv:string}>();
  if(!row)throw new Error("Connection not found.");
  const key=await vaultKey(secret);
  const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(row.iv),additionalData:enc.encode(owner+":"+id)},key,bytes(row.ciphertext));
  return new TextDecoder().decode(data);
}
export async function removeConnection(db:D1Database,owner:string,id:string) {
  await connectionRows(db,owner);
  await db.prepare("DELETE FROM model_connections WHERE owner=? AND id=?").bind(owner,id).run();
}

export async function replaceConnectionKey(db:D1Database,secret:string,owner:string,id:string,value:string) {
  const key=await vaultKey(secret),iv=crypto.getRandomValues(new Uint8Array(12));
  const data=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(owner+":"+id)},key,enc.encode(value));
  await db.prepare("UPDATE model_connections SET ciphertext=?,iv=? WHERE owner=? AND id=?")
    .bind(base64(new Uint8Array(data)),base64(iv),owner,id).run();
}

export type MekoSettings={datapack:string;enabled:boolean;connected:boolean};
export async function mekoSettings(db:D1Database,owner:string):Promise<MekoSettings> {
  await db.prepare("CREATE TABLE IF NOT EXISTS meko_connections (owner TEXT PRIMARY KEY,ciphertext TEXT NOT NULL,iv TEXT NOT NULL,datapack TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 0)").run();
  const row=await db.prepare("SELECT datapack,enabled FROM meko_connections WHERE owner=?").bind(owner).first<{datapack:string;enabled:number}>();
  return {datapack:row?.datapack||"default",enabled:!!row?.enabled,connected:!!row};
}
export async function saveMekoConnection(db:D1Database,secret:string,owner:string,value:string,datapack:string) {
  await mekoSettings(db,owner);
  const iv=crypto.getRandomValues(new Uint8Array(12)),key=await vaultKey(secret);
  const data=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(owner+":meko")},key,enc.encode(value));
  await db.prepare("INSERT INTO meko_connections(owner,ciphertext,iv,datapack,enabled) VALUES(?,?,?,?,0) ON CONFLICT(owner) DO UPDATE SET ciphertext=excluded.ciphertext,iv=excluded.iv,datapack=excluded.datapack")
    .bind(owner,base64(new Uint8Array(data)),base64(iv),datapack).run();
}
export async function readMekoConnection(db:D1Database,secret:string,owner:string) {
  const settings=await mekoSettings(db,owner);
  const row=await db.prepare("SELECT ciphertext,iv FROM meko_connections WHERE owner=?").bind(owner).first<{ciphertext:string;iv:string}>();
  if(!row)return null;
  const key=await vaultKey(secret);
  const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(row.iv),additionalData:enc.encode(owner+":meko")},key,bytes(row.ciphertext));
  return {...settings,key:new TextDecoder().decode(data)};
}

export type ToolBox={id:string;name:string;url:string;created:string};
export async function toolBoxes(db:D1Database,owner:string):Promise<ToolBox[]> {
  await db.prepare("CREATE TABLE IF NOT EXISTS tool_boxes (id TEXT PRIMARY KEY,owner TEXT NOT NULL,name TEXT NOT NULL,url TEXT NOT NULL,ciphertext TEXT NOT NULL,iv TEXT NOT NULL,created TEXT NOT NULL)").run();
  return (await db.prepare("SELECT id,name,url,created FROM tool_boxes WHERE owner=? ORDER BY created").bind(owner).all<ToolBox>()).results;
}
export async function addToolBox(db:D1Database,secret:string,owner:string,name:string,url:string,token:string) {
  await toolBoxes(db,owner);
  const id=crypto.randomUUID(),created=new Date().toISOString(),iv=crypto.getRandomValues(new Uint8Array(12));
  const data=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(owner+":tool:"+id)},await vaultKey(secret),enc.encode(token));
  await db.prepare("INSERT INTO tool_boxes(id,owner,name,url,ciphertext,iv,created) VALUES(?,?,?,?,?,?,?)").bind(id,owner,name,url,base64(new Uint8Array(data)),base64(iv),created).run();
  return {id,name,url,created};
}
export async function toolToken(db:D1Database,secret:string,owner:string,id:string) {
  const row=await db.prepare("SELECT ciphertext,iv FROM tool_boxes WHERE owner=? AND id=?").bind(owner,id).first<{ciphertext:string;iv:string}>();
  if(!row)throw new Error("Tool not found.");
  const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(row.iv),additionalData:enc.encode(owner+":tool:"+id)},await vaultKey(secret),bytes(row.ciphertext));
  return new TextDecoder().decode(data);
}
