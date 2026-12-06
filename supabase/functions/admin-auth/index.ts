import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers });
}
function b64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function unb64(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
function constantTimeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i=0;i<Math.max(x.length,y.length);i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}
function base32Decode(input: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits=0, value=0; const out:number[]=[];
  for (const ch of input.replace(/=+$/g,"").toUpperCase()) {
    const n=alphabet.indexOf(ch); if(n<0) throw new Error("invalid_totp_secret");
    value=(value<<5)|n; bits+=5;
    if(bits>=8){out.push((value >>> (bits-8))&255);bits-=8;}
  }
  return new Uint8Array(out);
}
function fromBase64(value:string):Uint8Array {
  const raw=atob(value); return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
async function decryptSeed(value:string,key:CryptoKey):Promise<string>{
  const p=value.split(":"); if(p.length!==3||p[0]!=="v1") throw new Error("invalid_encrypted_totp_secret");
  const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:fromBase64(p[1])},key,fromBase64(p[2]));
  return new TextDecoder().decode(plain);
}
async function totp(secret:string,counter:bigint):Promise<string>{
  const key=await crypto.subtle.importKey("raw",base32Decode(secret),{name:"HMAC",hash:"SHA-1"},false,["sign"]);
  const msg=new Uint8Array(8); let n=counter;
  for(let i=7;i>=0;i--){msg[i]=Number(n&255n);n>>=8n;}
  const mac=new Uint8Array(await crypto.subtle.sign("HMAC",key,msg));
  const off=mac[mac.length-1]&15;
  const bin=((mac[off]&127)<<24)|((mac[off+1]&255)<<16)|((mac[off+2]&255)<<8)|(mac[off+3]&255);
  return String(bin%1000000).padStart(6,"0");
}
async function verifyTotp(secret:string,code:string):Promise<boolean>{
  if(!/^\d{6}$/.test(code)) return false;
  const now=BigInt(Math.floor(Date.now()/30000));
  for(const d of [-1n,0n,1n]) if(constantTimeEqual(await totp(secret,now+d),code)) return true;
  return false;
}
async function rpc<T>(url:string,key:string,name:string,payload:Record<string,unknown>):Promise<T>{
  const r=await fetch(url+"/rest/v1/rpc/"+name,{method:"POST",headers:{
    "Content-Type":"application/json",apikey:key,Authorization:"Bearer "+key
  },body:JSON.stringify(payload)});
  if(!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error("rpc_"+name+"_failed_"+r.status+(detail ? "_"+detail.slice(0,240) : ""));
  }
  const raw = await r.text();
  if(!raw.trim()) return undefined as T;
  return JSON.parse(raw) as T;
}
async function sha256(value:string):Promise<string>{
  return b64(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))));
}
function randomToken(bytes=32):string{return b64(crypto.getRandomValues(new Uint8Array(bytes)));}
function uuid():string{return crypto.randomUUID();}
async function signingKey():Promise<CryptoKey>{
  const raw=fromBase64(Deno.env.get("ADMIN_SESSION_SIGNING_KEY")??"");
  if(raw.length!==32) throw new Error("invalid_session_signing_key");
  return await crypto.subtle.importKey("raw",raw,{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
}
async function signAccess(claims:Record<string,unknown>,key:CryptoKey):Promise<string>{
  const head=b64(new TextEncoder().encode(JSON.stringify({alg:"HS256",typ:"JWT"})));
  const body=b64(new TextEncoder().encode(JSON.stringify(claims)));
  const input=head+"."+body;
  const sig=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(input));
  return input+"."+b64(new Uint8Array(sig));
}
async function verifyAccess(token:string,key:CryptoKey):Promise<Record<string,unknown>|null>{
  const p=token.split("."); if(p.length!==3) return null;
  let claims:Record<string,unknown>;
  try{claims=JSON.parse(new TextDecoder().decode(unb64(p[1])));}catch{return null;}
  if(claims.iss!=="bleff-store-admin"||typeof claims.exp!=="number"||claims.exp<=Math.floor(Date.now()/1000)||
     typeof claims.iat!=="number"||claims.iat>Math.floor(Date.now()/1000)+30||
     typeof claims.sub!=="string"||typeof claims.sid!=="string"||typeof claims.jti!=="string") return null;
  const valid=await crypto.subtle.verify("HMAC",key,unb64(p[2]),new TextEncoder().encode(p[0]+"."+p[1]));
  return valid?claims:null;
}
async function issue(adminId:string,sessionId:string,jti:string,key:CryptoKey){
  const now=Math.floor(Date.now()/1000);
  return await signAccess({iss:"bleff-store-admin",sub:adminId,sid:sessionId,jti,iat:now,exp:now+600},key);
}

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers});
  if(req.method!=="POST") return reply(405,{error:"method_not_allowed"});
  let body:Record<string,unknown>;
  try{const raw=await req.text();if(raw.length>8192)return reply(413,{error:"payload_too_large"});body=JSON.parse(raw);}
  catch{return reply(400,{error:"invalid_json"});}
  const action=body.action;
  if(!["login","refresh","logout","verify"].includes(String(action))) return reply(400,{error:"invalid_action"});
  const url=Deno.env.get("SUPABASE_URL")??"";
  const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
  const ownerId=Deno.env.get("ADMIN_TELEGRAM_ID")??"";
  if(!url||!service||!/^\d{1,20}$/.test(ownerId)||!Number.isSafeInteger(Number(ownerId)))
    return reply(503,{error:"admin_auth_not_configured"});
  let stage="session_signing_key";
  try{
    const key=await signingKey();
    if(action==="login"){
      stage="check_login_lock";
      const code=typeof body.code==="string"?body.code:"";
      if(!/^\d{6}$/.test(code)) return reply(400,{error:"totp_code_required"});
      const locked=await rpc<boolean>(url,service,"admin_enrollment_is_locked",{p_telegram_user_id:Number(ownerId)});
      if(locked) return reply(429,{error:"login_temporarily_locked"});
      stage="lookup_owner";
      const owners=await rpc<Array<{admin_id:string;is_active:boolean;totp_secret_encrypted:string}>>(url,service,"admin_auth_get_owner",{p_telegram_user_id:Number(ownerId)});
      const owner=owners?.[0];
      if(!owner||!owner.is_active||!owner.totp_secret_encrypted) return reply(403,{error:"admin_not_enrolled"});
      stage="decrypt_totp_secret";
      const encryptionSecret=Deno.env.get("ADMIN_TOTP_ENCRYPTION_KEY")??"";
      if(!/^[A-Za-z0-9]{32}$/.test(encryptionSecret)) return reply(503,{error:"totp_encryption_not_configured"});
      const enc=new TextEncoder().encode(encryptionSecret);
      if(enc.length!==32) return reply(503,{error:"totp_encryption_not_configured"});
      const aes=await crypto.subtle.importKey("raw",enc,{name:"AES-GCM"},false,["decrypt"]);
      const seed=await decryptSeed(owner.totp_secret_encrypted,aes);
      stage="verify_totp";
      if(!await verifyTotp(seed,code)){
        await rpc(url,service,"admin_enrollment_record_failure",{p_telegram_user_id:Number(ownerId)});
        return reply(401,{error:"totp_invalid"});
      }
      stage="clear_login_failures";
      await rpc(url,service,"admin_enrollment_clear_failures",{p_telegram_user_id:Number(ownerId)});
      const refresh=randomToken(), jti=uuid(), expires=new Date(Date.now()+30*86400000).toISOString();
      stage="create_admin_session";
      const sessionId=await rpc<string>(url,service,"admin_auth_create_session",{
        p_admin_user_id:owner.admin_id,p_refresh_token_hash:await sha256(refresh),
        p_access_token_jti:jti,p_expires_at:expires
      });
      stage="issue_access_token";
      const access=await issue(owner.admin_id,sessionId,jti,key);
      return reply(200,{accessToken:access,refreshToken:refresh,expiresIn:600,refreshExpiresAt:expires});
    }
    if(action==="refresh"){
      const refresh=typeof body.refreshToken==="string"?body.refreshToken:"";
      if(refresh.length<30||refresh.length>256) return reply(401,{error:"refresh_invalid"});
      const nextRefresh=randomToken(), jti=uuid(), expires=new Date(Date.now()+30*86400000).toISOString();
      const rows=await rpc<Array<{admin_user_id:string;session_id:string}>>(url,service,"admin_auth_rotate_session",{
        p_old_refresh_token_hash:await sha256(refresh),p_new_refresh_token_hash:await sha256(nextRefresh),
        p_new_access_token_jti:jti,p_expires_at:expires
      });
      if(!Array.isArray(rows)||!rows[0]) return reply(401,{error:"refresh_invalid_or_revoked"});
      const access=await issue(rows[0].admin_user_id,rows[0].session_id,jti,key);
      return reply(200,{accessToken:access,refreshToken:nextRefresh,expiresIn:600,refreshExpiresAt:expires});
    }
    const auth=req.headers.get("authorization")??"";
    const token=auth.startsWith("Bearer ")?auth.slice(7):"";
    const claims=await verifyAccess(token,key);
    if(!claims) return reply(401,{error:"access_token_invalid"});
    const valid=await rpc<boolean>(url,service,"admin_auth_check_session",{
      p_session_id:claims.sid,p_admin_user_id:claims.sub,p_access_token_jti:claims.jti
    });
    if(!valid) return reply(401,{error:"session_revoked"});
    if(action==="verify") return reply(200,{authenticated:true,expiresAt:claims.exp});
    const revoked=await rpc<boolean>(url,service,"admin_auth_revoke_session",{
      p_session_id:claims.sid,p_admin_user_id:claims.sub
    });
    return reply(200,{loggedOut:revoked===true});
  }catch(error){
    console.error("[admin-auth] request failed", {
      action: String(action),
      stage,
      error: error instanceof Error ? error.message : String(error),
    });
    return reply(503,{error:"admin_auth_unavailable"});
  }
});
