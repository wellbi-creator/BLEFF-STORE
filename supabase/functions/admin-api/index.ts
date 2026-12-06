import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"content-type, authorization","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json; charset=utf-8"};
function reply(status:number,body:Record<string,unknown>){return new Response(JSON.stringify(body),{status,headers});}
function b64u(bytes:Uint8Array):string{let s="";for(const b of bytes)s+=String.fromCharCode(b);return btoa(s).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");}
function unb64u(s:string):Uint8Array{const n=s.replace(/-/g,"+").replace(/_/g,"/");const x=atob(n+"=".repeat((4-n.length%4)%4));return Uint8Array.from(x,c=>c.charCodeAt(0));}
async function rpc<T>(url:string,key:string,name:string,payload:Record<string,unknown>):Promise<T>{
 const r=await fetch(url+"/rest/v1/rpc/"+name,{method:"POST",headers:{"Content-Type":"application/json",apikey:key,Authorization:"Bearer "+key},body:JSON.stringify(payload)});
 if(!r.ok)throw new Error("database_operation_failed");return await r.json() as T;
}
async function verify(token:string,secret:string):Promise<Record<string,unknown>|null>{
 const p=token.split(".");
 if(p.length!==3){console.warn("[admin-api] token_rejected:parts");return null;}
 let claims:Record<string,unknown>;
 try{claims=JSON.parse(new TextDecoder().decode(unb64u(p[1])));}
 catch{console.warn("[admin-api] token_rejected:claims_decode");return null;}
 const now=Math.floor(Date.now()/1000);
 if(claims.iss!=="bleff-store-admin"){console.warn("[admin-api] token_rejected:issuer");return null;}
 if(typeof claims.exp!=="number"||claims.exp<=now){console.warn("[admin-api] token_rejected:expiry");return null;}
 if(typeof claims.iat!=="number"||claims.iat>now+30){console.warn("[admin-api] token_rejected:issued_at");return null;}
 if(typeof claims.sub!=="string"||typeof claims.sid!=="string"||typeof claims.jti!=="string"){console.warn("[admin-api] token_rejected:claims_shape");return null;}
 let raw:Uint8Array;
 try{raw=Uint8Array.from(atob(secret),c=>c.charCodeAt(0));}
 catch{console.error("[admin-api] signing_key_decode_failed");return null;}
 if(raw.length!==32){console.error("[admin-api] signing_key_length_invalid",raw.length);return null;}
 const key=await crypto.subtle.importKey("raw",raw,{name:"HMAC",hash:"SHA-256"},false,["verify"]);
 const valid=await crypto.subtle.verify("HMAC",key,unb64u(p[2]),new TextEncoder().encode(p[0]+"."+p[1]));
 if(!valid)console.warn("[admin-api] token_rejected:signature");
 return valid?claims:null;
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return reply(405,{error:"method_not_allowed"});
 let body:Record<string,unknown>;try{const raw=await req.text();if(raw.length>32768)return reply(413,{error:"payload_too_large"});body=JSON.parse(raw);}catch{return reply(400,{error:"invalid_json"});}
 const action=typeof body.action==="string"?body.action:"";
 const allowed=["images.sign_upload","dashboard.summary","categories.list","categories.save","products.list","products.save","products.status","products.delete","orders.list","orders.status","promos.list","promos.save","settings.list","settings.save","support.list","support.status","audit.list","games.list","games.save","product_fields.list","product_fields.save","banners.list","banners.save","product_categories.list","product_categories.save"];
 if(!allowed.includes(action))return reply(400,{error:"unsupported_action"});
 const bearer=req.headers.get("authorization")??"";
 const token=bearer.startsWith("Bearer ")?bearer.slice(7):"";
 const url=Deno.env.get("SUPABASE_URL")??"", service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
 const signing=Deno.env.get("ADMIN_SESSION_SIGNING_KEY")??"";
 if(!url||!service||!signing)return reply(503,{error:"admin_api_not_configured"});
 try{
  const claims=await verify(token,signing);if(!claims)return reply(401,{error:"access_token_invalid"});
  const valid=await rpc<boolean>(url,service,"admin_auth_check_session",{p_session_id:claims.sid,p_admin_user_id:claims.sub,p_access_token_jti:claims.jti});
  if(!valid)return reply(401,{error:"session_revoked"});
  if(action==="images.sign_upload"){
   const p=body.payload&&typeof body.payload==="object"?body.payload as Record<string,unknown>:{};
   const mime=String(p.content_type||"");
   const ext=mime==="image/jpeg"?"jpg":mime==="image/png"?"png":mime==="image/webp"?"webp":"";
   if(!ext)return reply(400,{error:"unsupported_image_type"});
   const rawName=String(p.file_name||"image").slice(0,100);
   const safeName=rawName.replace(/[^a-zA-Z0-9._-]/g,"_").replace(/\\.[^.]*$/,"")||"image";
   const path="products/"+crypto.randomUUID()+"-"+safeName+"."+ext;
   const signed=await fetch(url+"/storage/v1/object/upload/sign/product-images/"+path,{method:"POST",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},body:JSON.stringify({upsert:false})});
   const signedData=await signed.json().catch(()=>({}));
   if(!signed.ok)throw new Error("storage_sign_failed");
   const token=String(signedData.token||"");
   if(!token)throw new Error("storage_sign_failed");
   const publicUrl=url+"/storage/v1/object/public/product-images/"+path;
   const signedUrl=url+"/storage/v1/object/upload/sign/product-images/"+path+"?token="+encodeURIComponent(token);
   return reply(200,{data:{path,token,signedUrl,publicUrl}});
  }
  const productCategories=["product_categories.list","product_categories.save"].includes(action);
  const extra=["games.list","games.save","product_fields.list","product_fields.save","banners.list","banners.save"].includes(action);
  const rpcName=productCategories?"admin_api_dispatch_product_categories":extra?"admin_api_dispatch_extra":"admin_api_dispatch";
  const result=await rpc<unknown>(url,service,rpcName,{p_admin_user_id:claims.sub,p_action:action,p_payload:body.payload&&typeof body.payload==="object"?body.payload:{}});
  return reply(200,{data:result});
 }catch(e){
  const msg=String((e as Error)?.message??"");
  if(msg.includes("admin_forbidden"))return reply(403,{error:"admin_forbidden"});
  if(msg.includes("invalid_order_transition"))return reply(409,{error:"invalid_order_transition"});
  if(msg.includes("supplier_verification_required")||msg.includes("supplier_unverified"))return reply(409,{error:"supplier_verification_required"});
  if(msg.includes("not_found"))return reply(404,{error:"resource_not_found"});
  return reply(400,{error:"admin_operation_failed"});
 }
});
