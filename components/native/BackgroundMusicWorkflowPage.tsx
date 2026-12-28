import type {NativeRouteProps} from './registry'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {Section,Points,Faq} from '../Layout'
import {uiStringsFor} from '@/lib/ui-strings'

// The podcast-music guide: the words of content/background-music-workflow.json
// in the site's reading layout (the same sections, type and palette as
// /contact/), with the page's one action back to the composer. No tool here.
export default function BackgroundMusicWorkflowPage({route,config,content}:NativeRouteProps){
 const w=uiStringsFor(config.language)
 const cta=content.ctas?.[0]
 return <><SiteHeader route={route} config={config}/><main id="main"><article>
 <Section title={content.h1} level={1} lead={content.heroText}>
 {cta?<p className="ss-closing-action"><a className="ss-primary" href={cta.href}>{cta.label}</a></p>:null}
 </Section>
 {content.sections.map((s,i)=><Section key={s.id} id={s.id} title={s.title} lead={s.body} band={i%2===0}><Points items={(s.items??[]).map(item=>({...item,text:item.body}))}/></Section>)}
 {content.faq?.length?<Section title={w.faq}><Faq items={content.faq}/></Section>:null}
 <p className="ss-hint">Prefer to compose the cue instead of fitting a library file? The <a href="/royalty-free-ai-instrumental-generator/">royalty free AI instrumental generator</a> builds a vocal-free take you can export and rebuild from its seed.</p>
 </article></main><SiteFooter config={config}/></>
}
