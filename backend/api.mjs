import {authConfig,authMe,googleStart,googleCallback,authLogout} from './auth.mjs'
import {stripeWebhook} from './stripe-fulfill.mjs'
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}})
const error=(error,status=400)=>json({error},status)
export async function api(req,env){
 const {pathname:p,origin}=new URL(req.url)
 if(req.method==='GET'){
 switch(p){
 case '/api/auth/config':return authConfig(env)
 case '/api/auth/me':return authMe(req,env)
 case '/api/pay/status':return json({keysBound:false,mode:'test',project:env.SHIPSITE_PROJECT_ID,products:[]})
 case '/api/pay/plan':return json({tier:'free',status:'free',billing_period:null,remaining:0,reset_at:null,paid_access:false,limits:{recipes:0,versions:0,enhanced_monthly:0,batch_lengths:0}})
 case '/api/auth/google/start':return googleStart(req,env)
 case '/api/auth/google/callback':return googleCallback(req,env)
 case '/api/pay/return':return Response.redirect(origin+'/',303)
 case '/api/pay/checkout':case '/api/pay/portal':return Response.redirect(origin+'/pricing/',303)
 default:return error('not_found',404)
 }}
 if(req.method!=='POST')return error('method',405)
 if(req.headers.get('origin')&&req.headers.get('origin')!==origin)return error('invalid_origin',403)
 if(p==='/api/auth/logout')return authLogout(req,env)
 if(p==='/api/workflow/tasks')return error('authentication_required',401)
 if(p==='/api/pay/webhook')return stripeWebhook(req,env)
 if(Number(req.headers.get('content-length'))>24000)return error('payload_too_large',413)
 const data=await req.json().catch(()=>null)
 if(!data||typeof data!=='object')return error('invalid_request')
 const now=new Date().toISOString()
 if(p==='/api/_site/contact'){
 const {email,message,name=''}=data
 if(typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email)||typeof message!=='string'||!message.trim()||message.length>5000||typeof name!=='string'||name.length>100||('name' in data&&!name.trim()))return error('invalid_request')
 const id='msg_'+crypto.randomUUID().replaceAll('-','').slice(0,16),ts=Date.now()
 const payload=JSON.stringify({name:name.trim(),email:email.toLowerCase(),message:message.trim()})
 const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,'0')).join('')
 const fingerprint=await hash(req.headers.get('cf-connecting-ip')||'local'),digest=await hash(payload)
 const query=(sql,...values)=>env.DB.prepare(sql).bind(...values)
 const [,duplicates,guard]=await env.DB.batch([
  query('DELETE FROM inbox_guard WHERE ts<=?',ts-86400000),
  query('SELECT 1 FROM inbox_guard WHERE digest=? AND ts>? LIMIT 1',digest,ts-300000),
  query(`INSERT INTO inbox_guard(id,fingerprint,digest,ts)
    SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM inbox_guard WHERE digest=? AND ts>?)
    AND (SELECT COUNT(*) FROM inbox_guard WHERE fingerprint=? AND ts>?)<5
    AND (SELECT COUNT(*) FROM inbox_guard WHERE fingerprint=?)<100`,id,fingerprint,digest,ts,digest,ts-300000,fingerprint,ts-600000,fingerprint),
  query('INSERT INTO shipsite_contact_messages(id,path,payload,created_at) SELECT id,?,?,? FROM inbox_guard WHERE id=?','/contact/',payload,now,id)
 ])
 if(!duplicates.results.length&&!guard.meta.changes)return error('rate_limited',429)
 return json({ok:true},201)
 }
 if(p==='/api/_site/events'){
 const {path,name,props}=data
 if(typeof name!=='string'||!/^[a-z_]{2,48}$/.test(name)||['purchase','checkout_started','refund'].includes(name))return error('invalid_event')
 const clean=Object.fromEntries(Object.entries(props||{}).filter(([k,v])=>/^(retry|probe|reason|tool|capability|operation|plan|tier|where|moment|plan_id|offer_id|offer|product|experiment|variant|error|duration_ms|format|source|status|step|value|count|entrance|referrer|utm_source|utm_medium|utm_campaign|attempt_id|sample_code)$/.test(k)&&['string','number','boolean'].includes(typeof v)&&String(v).length<120))
 if(req.headers.has('x-shipsite-probe'))clean.probe=true
 const id='evt_'+Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,'0')).join('')
 const sid=typeof data.sid==='string'?data.sid.slice(0,64):''
 await env.DB.prepare('INSERT INTO shipsite_events(id,name,path,props,sid,occurred_at) VALUES(?,?,?,?,?,?)').bind(id,name,/^\/[a-z/]{0,60}$/.test(path)?path:'/',JSON.stringify(clean),sid,now).run()
 return json({ok:true})
 }
 return error('not_found',404)
}
