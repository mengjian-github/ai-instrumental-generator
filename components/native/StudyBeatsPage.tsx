import {Fragment} from 'react'
import type {NativeRouteProps} from './registry'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {HeroTool,Section,Points,Closing,Faq,inline} from '../Layout'
import {Composer} from './Composer'
import {uiStringsFor,playerWords} from '@/lib/ui-strings'

// The study-beats preset-and-guide page: the homepage's engine with this
// page's own lo-fi study settings (calm / lo-fi / 30 s / 80 BPM), no new tool.
export default function StudyBeatsPage({route,config,content}:NativeRouteProps){
 const w=uiStringsFor(config.language)
 const action=<a className="ss-primary" href="#composer">{content.ctas?.[0]?.label??w.start}</a>
 const closing=content.sections[content.sections.length-1]
 return <><SiteHeader route={route} config={config}/><main id="main">
 <HeroTool title={content.h1} id="composer" lead={content.heroText}><Composer title={content.h1} w={w} words={playerWords} preset={{mood:'calm',genre:'lofi',duration:'30',bpm:'80'}}/></HeroTool>
 {content.sections.slice(0,-1).map((s,i)=>{
   const paras=typeof s.body==='string'?s.body.split(/\n{2,}/).filter(Boolean):[]
   const lead=paras.length>1
     ? <div className="ss-lead lead ss-flow">{paras.map(p=><p key={p.slice(0,32)}>{inline(p)}</p>)}</div>
     : s.body
   return <Fragment key={s.id}>{(s.anchors??[]).map(a=><span key={a} id={a}/>)}<Section id={s.id} title={s.title} lead={lead} band={i%2===0}><Points items={(s.items??[]).map(item=>({...item,text:item.body}))}/></Section></Fragment>
 })}
 {content.faq?.length?<Section title={w.faq}><Faq items={content.faq}/></Section>:null}
 <p className="ss-hint">Want a vocal-free cue you can check, export and rebuild for another project? Try the <a href="/royalty-free-ai-instrumental-generator/">royalty free AI instrumental generator</a>.</p>
 {closing?<Fragment>{(closing.anchors??[]).map(a=><span key={a} id={a}/>)}<Closing id={closing.id} title={closing.title} line={closing.body} action={action}/></Fragment>:null}
 </main><SiteFooter config={config}/></>
}
