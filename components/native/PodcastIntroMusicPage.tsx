import {Fragment,type ReactNode} from 'react'
import type {NativeRouteProps} from './registry'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {HeroTool,Section,inline} from '../Layout'
import {Composer} from './Composer'
import {uiStringsFor,playerWords} from '@/lib/ui-strings'
import type {Score} from './score'
import type {PageTable} from '@/lib/content'

// Local copy rendering for this page: the kit's paragraph() splits blank-line
// blocks and makes the copy's markdown links live, but the podcast-intro copy
// also carries **bold** spans and "- " bullet blocks, which it leaves literal.
// rich() adds bold; blocks() adds bullet lists on top of the same rules —
// nothing about the words themselves changes.
function rich(t:string):ReactNode[]{
 const out:ReactNode[]=[];let last=0
 for(const m of t.matchAll(/\*\*(.+?)\*\*/g)){
  if(m.index>last)out.push(inline(t.slice(last,m.index)))
  out.push(<strong key={m.index}>{inline(m[1])}</strong>)
  last=m.index+m[0].length
 }
 if(last<t.length)out.push(inline(t.slice(last)))
 return out
}
// sanitizePageContent() sentence-joins each body, so a copy bullet block can
// arrive as one flattened line ("…cause: - Confirm … - Export …"). Split
// paragraph blocks on blank lines as before, then inside each block detect the
// copy's "- " items at sentence boundaries and render them as one list.
function blocks(text:string):ReactNode{
 const parts=text.split(/\n{2,}/).flatMap((b)=>b.replace(/\s+/g,' ').trim().split(/(?<=[.!?])\s+(?=- )/)).map((p)=>p.trim()).filter(Boolean)
 const out:ReactNode[]=[];const bullets:ReactNode[]=[];let k=0
 const flush=()=>{if(bullets.length){out.push(<ul key={`ul${k++}`}>{bullets.splice(0)}</ul>)}}
 for(const p of parts){
  if(p.startsWith('- '))bullets.push(<li key={`li${k++}`}>{rich(p.slice(2))}</li>)
  else{flush();out.push(<p key={`p${k++}`}>{rich(p)}</p>)}
 }
 flush()
 return <>{out}</>
}
// The checked-output table of the presets section: first cell of a row is its
// row header, and the frame scrolls inside its own frame on narrow screens.
function checked(t:PageTable){
 return <div className="ss-scroll"><table>
  {t.caption?<caption>{t.caption}</caption>:null}
  <thead><tr>{t.columns.map(c=><th key={c} scope="col">{c}</th>)}</tr></thead>
  <tbody>{t.rows.map((r,i)=><tr key={i}>{r.cells.map((c,j)=>j===0?<th key={j} scope="row">{c}</th>:<td key={j}>{c}</td>)}</tr>)}</tbody>
 </table></div>
}

// The outro reprise of the page's presets, played by the in-tool sample button:
// the same identity as the 15 s and 30 s presets with drums muted, rendered by
// the real engine rather than a recording.
const workedExample:Score={mood:'calm',genre:'lofi',seconds:'30',bpm:128,seed:'18427',muted:['drums'],loop:false}

// The podcast intro/outro page: the site's composer first, preset to the 15 s
// cue the copy works through (calm / lo-fi / 15 s / 128 BPM / seed 18427), then
// the words of content/podcast-intro-music.json in the site's reading layout.
export default function PodcastIntroMusicPage({route,config,content}:NativeRouteProps){
 const w=uiStringsFor(config.language)
 return <><SiteHeader route={route} config={config}/><main id="main"><article>
 <HeroTool title={content.h1} id="composer" lead={content.heroText}><Composer title={content.h1} w={w} words={playerWords} preset={{mood:'calm',genre:'lofi',duration:'15',bpm:'128',seed:'18427'}} exampleScore={workedExample} sampleNote="Worked example: calm · lo-fi · 30 s · 128 BPM · seed “18427” · drums muted — the outro reprise of the presets below"/></HeroTool>
 {content.sections.map((s,i)=><Fragment key={s.id}>{(s.anchors??[]).map(a=><span key={a} id={a}/>)}<Section id={s.id} title={s.title} band={i%2===0}>{blocks(s.body)}{s.table?checked(s.table):null}</Section></Fragment>)}
 </article></main><SiteFooter config={config}/></>
}
