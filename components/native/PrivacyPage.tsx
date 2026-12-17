import type {NativeRouteProps} from './registry'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {Container,Section,Points,inline} from '../Layout'
import {policy} from '@/lib/ui-strings'
export default function PrivacyPage({route,config,content}:NativeRouteProps){
 return <><SiteHeader config={config} route={route}/><main id="main" className="policy"><article>
 <Container><div className="document-title"><h1>{content.h1}</h1><p>{inline(content.heroText)}</p></div></Container>
 
 {content.sections.map((s,i)=><Section key={s.id} title={s.title} id={s.id} lead={s.body} band={i%2===0}>
   <Points items={(s.items??[]).map(item=>({...item,text:item.body}))}/>
   {s.id==='accounts-and-payments'&&<div className="ss-scroll"><table>
     <caption>What the composer asks for</caption>
     <thead><tr><th scope="col">Data</th><th scope="col">On this site</th></tr></thead>
     <tbody>
       <tr><th scope="row">Account or email address</th><td>Not asked for — generating and downloading a track are free.</td></tr>
       <tr><th scope="row">Card details</th><td>Not collected or stored — checkout is not available.</td></tr>
     </tbody>
   </table></div>}
   {s.id==='privacy-requests'&&<div className="ss-scroll"><table>
     <caption>What a contact message leaves with us</caption>
     <thead><tr><th scope="col">What we store</th><th scope="col">Why</th></tr></thead>
     <tbody>
       <tr><th scope="row">Your message and reply address</th><td>So the owner can respond.</td></tr>
       <tr><th scope="row">Hashes of network address and message details</th><td>Compared for up to a day to limit spam and avoid duplicate submissions.</td></tr>
     </tbody>
   </table></div>}
 </Section>)}
 <Container><a href="/contact/">{policy.contact}</a></Container>
 <Container><p className="policy-return"><a href="/">{policy.home}</a></p></Container>
 </article></main><SiteFooter config={config}/></>
}
