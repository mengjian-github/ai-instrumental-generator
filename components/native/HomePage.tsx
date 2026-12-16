import type {NativeRouteProps} from './registry'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {HeroTool,Section,Points,Closing,Faq} from '../Layout'
import {Composer} from './Composer'
import {uiStringsFor,playerWords} from '@/lib/ui-strings'
export default function HomePage({route,config,content}:NativeRouteProps){
 const w=uiStringsFor(config.language)
 const action = <a className="ss-primary" href="#composer">{w.start}</a>
 return <><SiteHeader route={route} config={config}/><main id="main">
 <HeroTool title={content.h1} id="composer" lead={content.heroText}><Composer title={content.h1} w={w} words={playerWords}/></HeroTool>
 {content.sections.map((s,i)=>s.id==='return-to-tool'?<div key={s.id}>{content.faq?.length?<Section title={w.faq}><Faq items={content.faq}/></Section>:null}<Closing id={s.id} title={s.title} line={s.body} action={action}/></div>:<Section key={s.id} title={s.title} id={s.id} lead={s.body} band={i%2===0}><Points items={(s.items??s.steps??[]).map(item=>({...item,text:item.body}))} ordered={!!s.steps}/></Section>)}
 </main><SiteFooter config={config}/></>
}
