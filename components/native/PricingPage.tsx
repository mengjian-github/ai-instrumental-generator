import type {NativeRouteProps} from './registry'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import {Section,Plans,Faq,inline} from '../Layout'
import {priceWords} from '../../lib/ui-strings'
export default function PricingPage({content:c,config,route}:NativeRouteProps){
 const free=c.ctas?.[0]
 return <><SiteHeader config={config} currentPath="/pricing/"/><main id="main"><div className="pageintro ss-container"><h1>{c.h1}</h1><p>{c.heroText}</p></div>
 {c.sections.map(s=><Section key={s.id} id={s.id} title={s.title}>
 {s.items?<Plans periods={{month:priceWords.month,year:priceWords.year}}>{s.items.map((item,i)=>{
 const [price,...details]=item.body.split(/\. /)
 return <article key={item.title} className="ss-plan tier" data-featured={i===1||i===2?'':undefined} data-billing={i===0?undefined:i%2?'month':'year'}><h3 className="ss-plan-name">{item.title}{(i===1||i===2)&&<b className="ss-plan-rec">{priceWords.rec}</b>}</h3><strong>{price}</strong><ul>{details.map(line=><li key={line}>{line}</li>)}</ul>{i===0&&free?<a className="ss-primary" href={free.href}>{free.label}</a>:(()=>{const planId=['creator','creator-year','studio','studio-year'][i-1];return <a className="ss-primary" href={'/api/pay/checkout?plan='+planId} data-shipsite-checkout data-product={planId}>{priceWords.buy.replace('{plan}',item.title)+(item.title.includes('(yearly)')?'':'')}</a>})()}</article>
 })}</Plans>:<p>{inline(s.body)}</p>}
 {s.table&&<div className="ss-scroll"><table><thead><tr>{s.table.columns.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{s.table.rows.map((r,i)=><tr key={i}>{r.cells.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>}
 </Section>)}<Section className="pricing-manage" id="manage-subscription"><p><a href="/api/pay/portal" data-shipsite-billing-portal="true">{priceWords.manage}</a>{priceWords.manageHint}</p></Section><Section className="pricing-questions" lead={priceWords.save}><Faq items={c.faq??[]}/></Section></main><SiteFooter config={config}/></>
}
