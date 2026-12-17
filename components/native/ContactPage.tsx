'use client'
import type {NativeRouteProps} from './registry'
import {useState} from 'react'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {Section,Points,Field,PrimaryAction} from '../Layout'
import {inboxWords as w} from '@/lib/ui-strings'
export default function ContactPage({route,config,content}:NativeRouteProps){
 const [status,setStatus]=useState('')
 const busy=status===w.pending
 // The page closes on the next real route (the composer), outside the document
 // column, so the last section a visitor meets is the site's own job, not the form.
 const closing=content.sections[content.sections.length-1]
 return <><SiteHeader route={route} config={config}/><main id="main" className="inbox"><article>
 <Section title={content.h1} level={1} lead={content.heroText}>
 <form data-shipsite-contact="" onSubmit={async e=>{
 e.preventDefault();if(busy)return
 const form=e.currentTarget, body=Object.fromEntries(new FormData(form))
 if(!String(body.message).trim()){setStatus(w.empty);form.querySelector('textarea')?.focus();return}
 setStatus(w.pending)
 try{const res=await fetch('/api/_site/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(!res.ok||!(await res.json()).ok)throw Error()
 setStatus(w.ok);form.reset()}catch{setStatus(w.failure)}
 }}>
 <Field label={w.email} htmlFor="email"><input required id="email" type="email" name="email" autoComplete="email" maxLength={254}/></Field>
 <Field label={w.message} htmlFor="message"><textarea required name="message" id="message" rows={5} maxLength={5000}/></Field>
 <PrimaryAction type="submit" disabled={busy} aria-busy={busy}>{busy?w.pending:w.send}</PrimaryAction>
 <p data-shipsite-status="" role="status" aria-live="polite">{status}</p>
 </form></Section>
 {content.sections.slice(0,-1).map((s,i)=><Section key={s.id} id={s.id} title={s.title} lead={s.body} band={i%2===0}><Points items={(s.items??[]).map(item=>({...item,text:item.body}))}/></Section>)}
 </article>
 {closing?<Section id={closing.id} title={closing.title} lead={closing.body}><Points items={(closing.items??[]).map(item=>({...item,text:item.body}))}/></Section>:null}
 </main><SiteFooter config={config}/></>
}
