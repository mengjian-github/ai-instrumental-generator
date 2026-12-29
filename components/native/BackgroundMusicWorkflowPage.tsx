import {Fragment} from 'react'
import type {NativeRouteProps} from './registry'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {HeroTool,Section,Points,Closing,Faq,inline} from '../Layout'
import {Composer} from './Composer'
import {uiStringsFor,playerWords} from '@/lib/ui-strings'
import type {Score} from './score'

// The podcast-music guide: the homepage's composer embedded at the top with
// this page's worked example preset (calm / lo-fi / 60 s / 80 BPM), followed
// by the guide sections of content/background-music-workflow.json. The in-tool
// sample button renders the worked example score (drums and bass muted), so
// the example's checked output is produced by the real engine, not a recording.
const workedExample:Score={mood:'calm',genre:'lofi',seconds:'60',bpm:80,seed:'bed',muted:['drums','bass'],loop:false}
 // A body paragraph starting "- " opens a bullet list; its "- " lines are the items.
 function renderBody(body:string){
  const blocks=body.split(/\n{2,}/).filter(Boolean)
  return blocks.map((block,bi)=>{
   const lines=block.split('\n').filter(Boolean)
   if(lines.every(l=>l.startsWith('- '))) return <ul key={bi}>{lines.map(l=><li key={l.slice(0,32)}>{inline(l.slice(2))}</li>)}</ul>
   return <p key={bi}>{inline(block)}</p>
  })
 }
export default function BackgroundMusicWorkflowPage({route,config,content}:NativeRouteProps){
 const w=uiStringsFor(config.language)
 const action=<a className="ss-primary" href="#composer">{content.ctas?.[0]?.label??w.start}</a>
 return <><SiteHeader route={route} config={config}/><main id="main">
 <HeroTool title={content.h1} id="composer" lead={content.heroText}><Composer title={content.h1} w={w} words={playerWords} preset={{mood:'calm',genre:'lofi',duration:'60',bpm:'80'}} exampleScore={workedExample} sampleNote="Worked example: the 60-second calm lo-fi bed from the recipe below, with drums and bass muted"/></HeroTool>
 {content.sections.map((s,i)=>{
   return <Fragment key={s.id}>{(s.anchors??[]).map(a=><span key={a} id={a}/>)}<Section id={s.id} title={s.title} lead={<div className="ss-lead lead ss-flow">{renderBody(s.body)}</div>} band={i%2===0}><Points items={(s.items??[]).map(item=>({...item,text:item.body}))}/></Section></Fragment>
 })}
 {content.faq?.length?<Section title={w.faq}><Faq items={content.faq}/></Section>:null}
 <Closing title="Set your next cue" line="Everything above renders in your browser — set your next cue in the composer and export the WAV." action={action}/>
 </main><SiteFooter config={config}/></>
}
