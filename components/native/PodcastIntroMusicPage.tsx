import type {ReactNode} from 'react'
import type {NativeRouteProps} from './registry'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {Section,inline} from '../Layout'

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

// The podcast intro/outro landing variant: the words of
// content/podcast-intro-music.json in the site's reading layout — the same
// header, footer, sections, type and palette as /background-music-workflow/.
// No tool, sign-in, upload or price on this page; the copy's own links (the
// guide, the terms) are the actions.
export default function PodcastIntroMusicPage({route,config,content}:NativeRouteProps){
 return <><SiteHeader route={route} config={config}/><main id="main"><article>
 <Section title={content.h1} level={1} lead={content.heroText}/>
 {content.sections.map((s,i)=><Section key={s.id} id={s.id} title={s.title} band={i%2===0}>{blocks(s.body)}</Section>)}
 </article></main><SiteFooter config={config}/></>
}
