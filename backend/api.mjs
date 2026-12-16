const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}})
const error=(error,status=400)=>json({error},status)
export async function api(req,env){
 const {pathname:p,origin}=new URL(req.url)
 if(req.method==='GET'){
 switch(p){
 case '/api/auth/config':return json({enabled:false,google:false,providers:[]})
 case '/api/auth/me':return json({user:null})
 case '/api/pay/status':return json({keysBound:false,mode:'test',project:env.SHIPSITE_PROJECT_ID,products:[]})
 case '/api/pay/plan':return json({tier:'free',status:'free',billing_period:null,remaining:0,reset_at:null,paid_access:false,limits:{recipes:0,versions:0,enhanced_monthly:0,batch_lengths:0}})
 case '/api/auth/google/start':case '/api/auth/google/callback':case '/api/pay/return':return Response.redirect(origin+'/',303)
 case '/api/pay/checkout':case '/api/pay/portal':return Response.redirect(origin+'/pricing/',303)
 default:return error('not_found',404)
 }}
 if(req.method!=='POST')return error('method',405)
 if(req.headers.get('origin')&&req.headers.get('origin')!==origin)return error('origin',403)
 if(p==='/api/auth/logout')return json({ok:true})
 if(p==='/api/workflow/tasks')return error('authentication_required',401)
 if(p==='/api/pay/webhook')return error('invalid_signature')
 if(Number(req.headers.get('content-length'))>24000)return error('too_large',413)
 const data=await req.json().catch(()=>null)
 if(!data||typeof data!=='object')return error('invalid_body')
 const now=new Date().toISOString()
 if(p==='/api/_site/contact'){
 const {email,message,name=''}=data
 if(typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email)||typeof message!=='string'||!message.trim()||message.length>5000||typeof name!=='string'||name.length>120)return error('invalid_contact')
 await env.DB.prepare('INSERT INTO shipsite_contact_messages(id,path,payload,created_at) VALUES(?,?,?,?)').bind('msg_'+crypto.randomUUID().replaceAll('-','').slice(0,16),'/contact/',JSON.stringify({name,email,message}),now).run()
 return json({ok:true})
 }
 if(p==='/api/_site/events'){
 const {path,name,props}=data
 if(typeof name!=='string'||!/^[a-z_]{2,48}$/.test(name)||['purchase','checkout_started','refund'].includes(name))return error('invalid_event')
 const clean=Object.fromEntries(Object.entries(props||{}).filter(([k,v])=>/^(retry|probe|reason|tool|capability|operation|plan|tier|where|moment|offer|product|experiment|variant|error|duration_ms|format|source|status|step|value|count)$/.test(k)&&['string','number','boolean'].includes(typeof v)&&String(v).length<120))
 if(req.headers.has('x-shipsite-probe'))clean.probe=true
 await env.DB.prepare('INSERT INTO shipsite_events(id,name,path,props,sid,occurred_at) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),name,/^\/[a-z/]{0,60}$/.test(path)?path:'/',JSON.stringify(clean),'',now).run()
 return json({ok:true})
 }
 return error('not_found',404)
}
