import {authConfig,authMe,googleStart,googleCallback,authLogout} from './auth.mjs'
import {stripeWebhook,fulfillStripeEvent} from './stripe-fulfill.mjs'
import {priceFor,amountCents,checkoutMetadata} from './pricing.mjs'
import {settleTrialTask} from './trial-task.mjs'
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}})
const error=(error,status=400)=>json({error},status)
// Stripe key by deployment environment ([env.preview] charges with the owner's
// test key, [env.production] with the live key), never by which key it finds.
const stripeKey=env=>env.SHIPSITE_ENVIRONMENT==='production'?(env.PAYMENT_SECRET_KEY||''):(env.PAYMENT_TEST_SECRET_KEY||'')
const stripeMode=key=>/^(sk|rk)_live_/.test(key)?'live':'test'
const hex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('')
const sha256Hex=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('')
async function sessionUser(req,env){
 const token=(req.headers.get('cookie')||'').match(/(?:^|;\s*)shipsite_session=([^;]*)/)?.[1]
 if(!token)return null
 const row=await env.DB.prepare(`SELECT s.user_sub, s.user_email FROM shipsite_sessions s WHERE s.token_hash=? AND s.expires_at>?`)
  .bind(await sha256Hex(decodeURIComponent(token)),new Date().toISOString()).first()
 return row||null
}
async function stripeApi(env,path,params){
 // A provider that never answers must not hold the request open: the call is
 // bounded, and a timeout takes the same path as any other provider failure.
 const res=await fetch('https://api.stripe.com/v1/'+path,{method:'POST',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+stripeKey(env),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params).toString()})
 const data=await res.json().catch(()=>null)
 if(!res.ok)throw Object.assign(new Error('stripe_error'),{code:'stripe_error',provider:data&&data.error&&data.error.code,status:res.status})
 return data
}
async function stripeGet(env,path){
 const res=await fetch('https://api.stripe.com/v1/'+path,{headers:{Authorization:'Bearer '+stripeKey(env)}})
 const data=await res.json().catch(()=>null)
 if(!res.ok)throw Object.assign(new Error('stripe_error'),{code:'stripe_error',provider:data&&data.error&&data.error.code,status:res.status})
 return data
}
function freePlan(){return {tier:'free',status:'free',billing_period:null,remaining:0,reset_at:null,paid_access:false,limits:{recipes:0,versions:0,enhanced_monthly:0,batch_lengths:0}}}
const planLimits=tier=>tier.startsWith('studio')?{recipes:100,versions:100,enhanced_monthly:0,batch_lengths:4}:{recipes:25,versions:0,enhanced_monthly:0,batch_lengths:1}
async function payPlan(req,env){
 const user=await sessionUser(req,env)
 if(!user)return json(freePlan())
 const ent=await env.DB.prepare(`SELECT tier_id,billing_period FROM shipsite_entitlements WHERE project_id=? AND user_sub=? AND status='active' ORDER BY granted_at DESC LIMIT 1`)
  .bind(env.SHIPSITE_PROJECT_ID,user.user_sub).first()
 if(!ent)return json(freePlan())
 return json({tier:ent.tier_id,status:'active',billing_period:ent.billing_period,remaining:0,reset_at:null,paid_access:true,limits:planLimits(ent.tier_id)})
}
function payStatus(env){
 const key=stripeKey(env)
 let products
 try{products=['creator','creator-year','studio','studio-year'].map(id=>priceFor(env,id,id.endsWith('-year')?'year':'month').priceId)}
 catch{products=['creator','creator-year','studio','studio-year'].map(()=>null)}
 return json({keysBound:!!key,mode:key?stripeMode(key):'test',project:env.SHIPSITE_PROJECT_ID,products})
}
async function payCheckout(req,env){
 const url=new URL(req.url),origin=url.origin
 const plan=url.searchParams.get('plan')||''
 const interval=plan.endsWith('-year')?'year':'month'
 let price
 try{price=priceFor(env,plan,interval)}
 catch(e){return error(e.code||'unknown_plan',400)}
 const key=stripeKey(env)
 if(!key)return Response.redirect(origin+'/pricing/',303)
 let user
 try{user=await sessionUser(req,env)}
 catch{return new Response(null,{status:303,headers:{Location:origin+'/pricing/?checkout_error=1','Cache-Control':'no-store'}})}
 if(!user){
  const back=encodeURIComponent(url.pathname+url.search)
  return new Response(null,{status:303,headers:{Location:'/api/auth/google/start?returnTo='+back,'Cache-Control':'no-store'}})
 }
 const orderId='ord_'+hex(12)
 const now=new Date().toISOString()
 // Nothing here may escape as an unhandled Worker exception (1101): a Stripe,
 // binding or D1 failure redirects the buyer back to pricing with an error flag
 // and leaves no payable order behind.
 try{
  const meta=checkoutMetadata(env,orderId,plan)
  await env.DB.prepare('INSERT INTO shipsite_orders(order_id,project_id,user_sub,user_email,tier_id,billing_period,amount_usd_cents,currency,status,provider_ref,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
   .bind(orderId,env.SHIPSITE_PROJECT_ID,user.user_sub,user.user_email,plan,interval,amountCents(plan),'usd','pending',null,now,now).run()
  let cs
  try{
   cs=await stripeApi(env,'checkout/sessions',{
    mode:'subscription',
    'line_items[0][price]':price.priceId,
    'line_items[0][quantity]':'1',
    customer_email:user.user_email,
    client_reference_id:orderId,
    success_url:origin+'/api/pay/return?session_id={CHECKOUT_SESSION_ID}',
    cancel_url:origin+'/pricing/',
    'metadata[shipsite_project_id]':meta.shipsite_project_id,
    'metadata[order_id]':meta.order_id,
    'metadata[shipsite_tier_id]':meta.shipsite_tier_id
   })
  }catch(e){
   await env.DB.prepare("UPDATE shipsite_orders SET status='failed',updated_at=? WHERE project_id=? AND order_id=? AND status='pending'")
    .bind(now,env.SHIPSITE_PROJECT_ID,orderId).run().catch(()=>null)
   return new Response(null,{status:303,headers:{Location:origin+'/pricing/?checkout_error=1','Cache-Control':'no-store'}})
  }
  // A handoff is counted only for a session that answers for this stored order,
  // in the mode this environment's key charges in, at Stripe's own hosted
  // address: an id, a mode or a URL that does not match never becomes a payable
  // order and never reaches the funnel.
  const trusted=!!cs&&typeof cs.id==='string'&&/^cs_[A-Za-z0-9_]{8,}$/.test(cs.id)
   &&cs.client_reference_id===orderId&&cs.mode==='subscription'&&cs.livemode===(stripeMode(key)==='live')
   &&!!cs.metadata&&cs.metadata.order_id===orderId&&cs.metadata.shipsite_project_id===env.SHIPSITE_PROJECT_ID&&cs.metadata.shipsite_tier_id===plan
   &&typeof cs.url==='string'&&/^https:\/\/checkout\.stripe\.com\//.test(cs.url)
  if(!trusted){
   await env.DB.prepare("UPDATE shipsite_orders SET status='failed',updated_at=? WHERE project_id=? AND order_id=? AND status='pending'")
    .bind(now,env.SHIPSITE_PROJECT_ID,orderId).run().catch(()=>null)
   return new Response(null,{status:303,headers:{Location:origin+'/pricing/?checkout_error=1','Cache-Control':'no-store'}})
  }
  // The session reference is persisted first; only then is the handoff counted.
  let stored
  try{stored=await env.DB.prepare("UPDATE shipsite_orders SET provider_ref=?,updated_at=? WHERE project_id=? AND order_id=? AND status='pending'")
   .bind(cs.id,now,env.SHIPSITE_PROJECT_ID,orderId).run()}catch{stored=null}
  if(!stored||!stored.meta||stored.meta.changes!==1){
   await env.DB.prepare("UPDATE shipsite_orders SET status='failed',updated_at=? WHERE project_id=? AND order_id=? AND status='pending'")
    .bind(now,env.SHIPSITE_PROJECT_ID,orderId).run().catch(()=>null)
   return new Response(null,{status:303,headers:{Location:origin+'/pricing/?checkout_error=1','Cache-Control':'no-store'}})
  }
  // First-party server event for the funnel, written after the stored order and
  // the successful session response. The version id is server truth only, from
  // the validated deployment var; omitted when the var is absent. Measurement
  // only: wrapped so it can never break checkout itself.
  try{
   const startedProps={plan,period:interval,order_id:orderId}
   if(typeof env.SHIPSITE_EVENT_VERSION==='string'&&/^ver_[a-zA-Z0-9_.-]{1,124}$/.test(env.SHIPSITE_EVENT_VERSION))
    startedProps.site_version_id=env.SHIPSITE_EVENT_VERSION
   await env.DB.prepare('INSERT OR IGNORE INTO shipsite_events(id,name,path,props,sid,occurred_at) VALUES(?,?,?,?,?,?)')
    .bind('evs_'+hex(8),'checkout_started','/pricing/',JSON.stringify(startedProps),null,new Date().toISOString()).run()
  }catch{}
  return new Response(null,{status:303,headers:{Location:cs.url,'Cache-Control':'no-store'}})
 }catch(e){
  return new Response(null,{status:303,headers:{Location:origin+'/pricing/?checkout_error=1','Cache-Control':'no-store'}})
 }
}
async function payReturn(req,env){
 const url=new URL(req.url)
 const sid=url.searchParams.get('session_id')
 const done=flag=>new Response(null,{status:303,headers:{Location:'/pricing/?paid='+flag,'Cache-Control':'no-store'}})
 if(!sid)return done(0)
 let cs
 try{cs=await stripeGet(env,'checkout/sessions/'+encodeURIComponent(sid))}catch{return done(0)}
 try{
 if(cs.payment_status!=='paid')return done(0)
 const order=await env.DB.prepare('SELECT order_id,tier_id,amount_usd_cents FROM shipsite_orders WHERE project_id=? AND provider_ref=?')
  .bind(env.SHIPSITE_PROJECT_ID,sid).first()
 if(!order||!cs.metadata||cs.metadata.shipsite_project_id!==env.SHIPSITE_PROJECT_ID||cs.metadata.order_id!==order.order_id
  ||Number(cs.amount_total)!==order.amount_usd_cents)return done(0)
 const event={id:'return_'+cs.id,type:'checkout.session.completed',
  livemode:stripeMode(stripeKey(env))==='live',data:{object:cs}}
 try{await fulfillStripeEvent(event,env)}catch{return done(0)}
 }catch{return done(0)}
 return done(1)
}
async function payPortal(req,env){
 const url=new URL(req.url)
 try{
 const user=await sessionUser(req,env)
 if(!user){
  const back=encodeURIComponent(url.pathname)
  return new Response(null,{status:303,headers:{Location:'/api/auth/google/start?returnTo='+back,'Cache-Control':'no-store'}})
 }
 if(!stripeKey(env))return Response.redirect(url.origin+'/pricing/',303)
 const row=await env.DB.prepare(`SELECT provider_ref FROM shipsite_orders WHERE project_id=? AND user_sub=? AND status IN ('paid','refunded') AND provider_ref IS NOT NULL ORDER BY updated_at DESC LIMIT 1`)
  .bind(env.SHIPSITE_PROJECT_ID,user.user_sub).first()
 if(!row)return Response.redirect(url.origin+'/pricing/',303)
 const cs=await stripeGet(env,'checkout/sessions/'+encodeURIComponent(row.provider_ref)).catch(()=>null)
 if(!cs||!cs.customer)return Response.redirect(url.origin+'/pricing/',303)
 const portal=await stripeApi(env,'billing_portal/sessions',{customer:cs.customer,return_url:url.origin+'/pricing/'}).catch(()=>null)
 if(!portal||!portal.url)return Response.redirect(url.origin+'/pricing/',303)
 return new Response(null,{status:303,headers:{Location:portal.url,'Cache-Control':'no-store'}})
 }catch{
  return new Response(null,{status:303,headers:{Location:url.origin+'/pricing/','Cache-Control':'no-store'}})
 }
}
export async function api(req,env){
 const {pathname:p,origin}=new URL(req.url)
 if(req.method==='GET'){
 switch(p){
 case '/api/auth/config':return authConfig(env)
 case '/api/auth/me':return authMe(req,env)
 case '/api/pay/status':return payStatus(env)
 case '/api/pay/plan':return payPlan(req,env)
 case '/api/auth/google/start':return googleStart(req,env)
 case '/api/auth/google/callback':return googleCallback(req,env)
 case '/api/pay/return':return payReturn(req,env)
 case '/api/pay/checkout':return payCheckout(req,env)
 case '/api/pay/portal':return payPortal(req,env)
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
 if(typeof name!=='string'||!/^[a-z_]{2,48}$/.test(name)||['purchase','checkout_started','refund','trial_task'].includes(name))return error('invalid_event')
 const clean=Object.fromEntries(Object.entries(props||{}).filter(([k,v])=>/^(retry|probe|reason|tool|capability|operation|plan|tier|where|moment|plan_id|offer_id|offer|product|experiment|variant|error|duration_ms|format|source|status|step|value|count|entrance|referrer|utm_source|utm_medium|utm_campaign|sample_code)$/.test(k)|| (k==='attempt_id'&&name==='task_complete'||k==='attempt_id'&&name==='task_error')&&['string','number','boolean'].includes(typeof v)&&String(v).length<120))
 // A browser may claim the release that rendered it; only a well-formed
 // version id survives, anything else is dropped, never trusted.
 const claimedVersion=typeof props==='object'&&props&&typeof props.site_version_id==='string'?props.site_version_id:''
 if(/^ver_[a-zA-Z0-9_.-]{1,124}$/.test(claimedVersion))clean.site_version_id=claimedVersion
 if(req.headers.has('x-shipsite-probe'))clean.probe=1
 const id='evt_'+Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,'0')).join('')
 const sid=typeof data.sid==='string'?data.sid.slice(0,64):''
 await env.DB.prepare('INSERT INTO shipsite_events(id,name,path,props,sid,occurred_at) VALUES(?,?,?,?,?,?)').bind(id,name,/^\/[a-z/]{0,60}$/.test(path)?path:'/',JSON.stringify(clean),sid,now).run()
 if((name==='task_complete'||name==='task_error')&&!clean.probe&&!clean.sample_code&&typeof clean.attempt_id==='string'&&/^[a-z0-9][a-z0-9-]{7,63}$/i.test(clean.attempt_id)){
  let user=null
  try{user=await sessionUser(req,env)}catch{}
  try{await settleTrialTask(env,{projectId:env.SHIPSITE_PROJECT_ID,jobId:clean.attempt_id,ok:name==='task_complete',path:/^\/[a-z/]{0,60}$/.test(path)?path:'/',sid,userSub:user?user.user_sub:null})}
  catch(e){console.error('trial_task settlement failed:',e&&e.message)}
 }
 return json({ok:true})
 }
 return error('not_found',404)
}
