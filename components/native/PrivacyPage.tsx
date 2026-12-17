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
   {s.id==='accounts-and-payments'&&<figure>
     <svg viewBox="0 0 1200 300" role="img" aria-label="Diagram: you choose mood, genre, length, tempo and seed; your browser composes the track on your device; the WAV stays on your device. An account, a payment method and your email address are not asked for.">
       <defs>
         <marker id="privacy-flow-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
           <path d="M0 0 L10 5 L0 10 z" fill="var(--accent)"/>
         </marker>
       </defs>
       <rect x="20" y="24" width="330" height="112" rx="18" fill="var(--surface)" stroke="var(--line)" strokeWidth="2"/>
       <text x="185" y="72" textAnchor="middle" fontSize="21" fontWeight="700" fill="var(--text)">You choose</text>
       <text x="185" y="102" textAnchor="middle" fontSize="16" fill="var(--secondary)">mood · genre · length · tempo · seed</text>
       <line x1="356" y1="80" x2="428" y2="80" stroke="var(--accent)" strokeWidth="3" markerEnd="url(#privacy-flow-arrow)"/>
       <rect x="435" y="24" width="330" height="112" rx="18" fill="var(--surface)" stroke="var(--line)" strokeWidth="2"/>
       <text x="600" y="72" textAnchor="middle" fontSize="21" fontWeight="700" fill="var(--text)">Your browser composes</text>
       <text x="600" y="102" textAnchor="middle" fontSize="16" fill="var(--secondary)">the track is made on your device</text>
       <line x1="771" y1="80" x2="843" y2="80" stroke="var(--accent)" strokeWidth="3" markerEnd="url(#privacy-flow-arrow)"/>
       <rect x="850" y="24" width="330" height="112" rx="18" fill="var(--surface)" stroke="var(--line)" strokeWidth="2"/>
       <text x="1015" y="72" textAnchor="middle" fontSize="21" fontWeight="700" fill="var(--text)">WAV stays on your device</text>
       <text x="1015" y="102" textAnchor="middle" fontSize="16" fill="var(--secondary)">saved only where you download it</text>
       <text x="600" y="186" textAnchor="middle" fontSize="16" fill="var(--secondary)">Not asked for, to generate or download a track:</text>
       <rect x="140" y="206" width="280" height="56" rx="28" fill="none" stroke="var(--line)" strokeWidth="2"/>
       <text x="280" y="241" textAnchor="middle" fontSize="18" fill="var(--text)">No account</text>
       <rect x="460" y="206" width="280" height="56" rx="28" fill="none" stroke="var(--line)" strokeWidth="2"/>
       <text x="600" y="241" textAnchor="middle" fontSize="18" fill="var(--text)">No payment method</text>
       <rect x="780" y="206" width="280" height="56" rx="28" fill="none" stroke="var(--line)" strokeWidth="2"/>
       <text x="920" y="241" textAnchor="middle" fontSize="18" fill="var(--text)">No email address</text>
     </svg>
     <figcaption>Generating and downloading a track are free: no account, payment method or email address is asked for.</figcaption>
   </figure>}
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
