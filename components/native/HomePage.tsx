import type {NativeRouteProps} from './registry'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {HeroTool,Section,Points,Closing,Faq} from '../Layout'
import {Composer} from './Composer'
import {uiStringsFor,playerWords} from '@/lib/ui-strings'
import type {PageSection} from '@/lib/content'

export default function HomePage({route,config,content}:NativeRouteProps){
 const w=uiStringsFor(config.language)
 const action = <a className="ss-primary" href="#composer">{w.closingStart}</a>
 // The long middle run (intro → example → verify → the four content sections)
 // needs something to land on in every screen: each block renders its own
 // code-drawn table, diagram or the product's own asset where it has one.
 const block = (s:PageSection,i:number)=>{
   if(s.id==='return-to-tool') return <Closing key={s.id} id={s.id} title={s.title} line={s.body} action={action}/>
   return <Section key={s.id} title={s.title} id={s.id} lead={s.body} band={i%2===0}>
     {s.image?.src?<figure className="ss-media"><img src={s.image.src} alt={s.image.alt||''} loading="lazy" />{s.image.caption?<figcaption>{s.image.caption}</figcaption>:null}</figure>:null}
     {s.table?<div className="ss-scroll"><table><caption>{s.table.caption}</caption><thead><tr>{s.table.columns.map(c=><th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{s.table.rows.map((r,ri)=><tr key={ri}>{r.cells.map((c,ci)=><td key={ci}>{c}</td>)}</tr>)}</tbody></table></div>:null}
     {s.items?.length||s.steps?.length?<Points items={(s.items??s.steps??[]).map(item=>({...item,text:item.body}))} ordered={!!s.steps}/>:null}
   </Section>
 }
 const contentSections = (content.sections??[]).filter(s=>s.id!=='return-to-tool')
 const contentStart = content.intro?2:1
 const lead = content.answer ? <><p>{content.answer}</p><p>{renderCopy(content.heroText)}</p></> : content.heroText
 return <><SiteHeader route={route} config={config}/><main id="main">
 <HeroTool title={content.h1} id="composer" lead={lead}><Composer title={content.h1} w={w} words={playerWords}/></HeroTool>
 {content.intro?<Section id={content.intro.id} title={content.intro.title} lead={content.intro.body}/>:null}
 {content.example?block(content.example,contentStart):null}
 {content.checkByHand?block(content.checkByHand,contentStart+1):null}
 {content.verify?block(content.verify,contentStart+2):null}
 {contentSections.map((s,i)=>block(s,contentStart+3+i))}
 {content.faq?.length?<Section title={w.faq} band={true}><Faq items={content.faq}/></Section>:null}
 {content.sections?.find(s=>s.id==='return-to-tool')?block(content.sections.find(s=>s.id==='return-to-tool')!,contentStart+3+contentSections.length):null}
 </main><SiteFooter config={config}/></>
}


function renderCopy(value: string) {
  const text = String(value ?? "");
  const chunks = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g);
  return chunks.map((chunk, index) => {
    const bold = /^\*\*([^*]+)\*\*$/.exec(chunk);
    if (bold) return <strong key={index}>{bold[1]}</strong>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(chunk);
    if (!link) return chunk;
    const label = link[1];
    const href = link[2];
    if (href.startsWith("https://")) {
      return <a key={index} href={href} data-prose-link="" rel="nofollow noopener" target="_blank">{label}</a>;
    }
    return <a key={index} href={href} data-prose-link="">{label}</a>;
  });
}
