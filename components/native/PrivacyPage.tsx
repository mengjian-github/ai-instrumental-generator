import type {NativeRouteProps} from './registry'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {Container,Section,Points,inline} from '../Layout'
import {policy} from '@/lib/ui-strings'
export default function PrivacyPage({route,config,content}:NativeRouteProps){
 return <><SiteHeader config={config} route={route}/><main id="main" className="policy"><article>
 <Container><div className="document-title"><h1>{content.h1}</h1><p>{inline(content.heroText)}</p></div></Container>
 
 {content.sections.map((s,i)=><Section key={s.id} title={s.title} id={s.id} lead={s.body} band={i%2===0}><Points items={(s.items??[]).map(item=>({...item,text:item.body}))}/></Section>)}
 <Container><a href="/contact/">{policy.contact}</a></Container>
 <Container><p className="policy-return"><a href="/">{policy.home}</a></p></Container>
 </article></main><SiteFooter config={config}/></>
}
