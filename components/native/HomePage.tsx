import type {NativeRouteProps} from './registry'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {HeroTool,Section,Points,Closing,Faq} from '../Layout'
import {Composer} from './Composer'
import {uiStringsFor,playerWords} from '@/lib/ui-strings'
export default function HomePage({route,config,content}:NativeRouteProps){
 const w=uiStringsFor(config.language)
 const action = <a className="ss-primary" href="#composer">{w.closingStart}</a>
 return <><SiteHeader route={route} config={config}/><main id="main">
 <HeroTool title={content.h1} id="composer" lead={content.heroText}><Composer title={content.h1} w={w} words={playerWords}/></HeroTool>
 {content.intro?<Section id={content.intro.id} title={content.intro.title} lead={content.intro.body}/>:null}
 {content.example?<Section id={content.example.id} title={content.example.title} lead={content.example.body} band={true}><Points items={(content.example.steps??[]).map(item=>({...item,text:item.body}))} ordered={true}/></Section>:null}
 {content.verify?<Section id={content.verify.id} title={content.verify.title} lead={content.verify.body}><Points items={(content.verify.steps??[]).map(item=>({...item,text:item.body}))} ordered={true}/></Section>:null}
 {content.faq?.length?<Section title={w.faq} band={true}><Faq items={content.faq}/></Section>:null}
 {content.sections.map((s,i)=>s.id==='return-to-tool'?<div key={s.id}><Closing id={s.id} title={s.title} line={s.body} action={action}/></div>:<Section key={s.id} title={s.title} id={s.id} lead={s.body} band={i%2===0}><Points items={(s.items??s.steps??[]).map(item=>({...item,text:item.body}))} ordered={!!s.steps}/></Section>)}
 </main><SiteFooter config={config}/></>
}
