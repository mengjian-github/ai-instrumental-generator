import type {NativeRouteProps} from './registry'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {Container,Section,inline} from '../Layout'
import {policy} from '@/lib/ui-strings'
export default function CookiesPage({route,config,content}:NativeRouteProps){
 return <><SiteHeader config={config} route={route}/><main id="main" className="policy"><article>
 <Container><div className="document-title"><h1>{content.h1}</h1><p>{inline(content.heroText)}</p></div></Container>
 
 {content.sections.map((s,i)=><Section key={s.id} title={s.title} id={s.id} band={!i}><p>{inline(s.body)}</p>{i===0?<a href="/privacy/">{policy.privacy}</a>:null}</Section>)}
 
 <Container><p className="policy-return"><a href="/">{policy.home}</a></p></Container>
 </article></main><SiteFooter config={config}/></>
}
