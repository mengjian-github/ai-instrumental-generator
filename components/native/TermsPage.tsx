import type {NativeRouteProps} from './registry'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {Container,Section,inline} from '../Layout'
import {policy} from '@/lib/ui-strings'
export default function TermsPage({route,config,content}:NativeRouteProps){
 return <><SiteHeader config={config} route={route}/><main id="main" className="policy"><article>
 <Container><div className="document-title"><h1>{content.h1}</h1><p>{inline(content.heroText)}</p></div></Container>
 <Container><nav className="policy-index">{content.sections.map(s=><a key={s.id} href={'#'+s.id}>{s.title}</a>)}</nav></Container>
 {content.sections.map(s=><Section key={s.id} title={s.title} id={s.id} lead={s.body}/> )}
 
 <Container><p className="policy-return"><a href="/">{policy.home}</a></p></Container>
 </article></main><SiteFooter config={config}/></>
}
