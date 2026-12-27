import {Fragment} from 'react'
import type {NativeRouteProps} from './registry'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {HeroTool,Section,Points,Closing,Faq} from '../Layout'
import {Composer} from './Composer'
import {uiStringsFor,playerWords} from '@/lib/ui-strings'

// The royalty-free instrumental page: the homepage's engine with this
// page's own checked preset (calm / lo-fi / 90 BPM / 30 s / seed 4172),
// no new tool.
export default function RoyaltyFreeInstrumentalPage({route,config,content}:NativeRouteProps){
 const w=uiStringsFor(config.language)
 const action=<a className="ss-primary" href="#composer">{content.ctas?.[0]?.label??w.start}</a>
 const closing=content.sections[content.sections.length-1]
 return <><SiteHeader route={route} config={config}/><main id="main">
 <HeroTool title={content.h1} id="composer" lead={content.heroText}><Composer title={content.h1} w={w} words={playerWords} preset={{mood:'calm',genre:'lofi',duration:'30',bpm:'90',seed:'4172'}}/></HeroTool>
 {content.sections.slice(0,-1).map((s,i)=><Fragment key={s.id}>{(s.anchors??[]).map(a=><span key={a} id={a}/>)}<Section id={s.id} title={s.title} lead={s.body} band={i%2===0}><Points items={(s.items??[]).map(item=>({...item,text:item.body}))}/></Section></Fragment>)}
 {content.faq?.length?<Section title={w.faq}><Faq items={content.faq}/></Section>:null}
 {closing?<Fragment>{(closing.anchors??[]).map(a=><span key={a} id={a}/>)}<Closing id={closing.id} title={closing.title} line={closing.body} action={action}/></Fragment>:null}
 </main><SiteFooter config={config}/></>
}
