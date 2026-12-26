'use client'
import type {NativeRouteProps} from '../native/registry'
import {Header,Footer} from '../Layout'
import {usePathname} from 'next/navigation'
import {uiStringsFor} from '@/lib/ui-strings'
import {AccountArea} from '../AccountArea'

type Props=Pick<NativeRouteProps,'config'> & {route?:NativeRouteProps['route'];currentPath?:string}
export function SiteHeader({config,currentPath}:Props){
 const pathname=usePathname()
 const w=uiStringsFor(config.language)
 return <><a className="skip" href="#main">{w.skip}</a><Header menuLabel={w.menu} brand={<a href="/" className="wordmark"><img width={36} height={36} src={config.brandLogo??undefined} alt=""/><span>{config.brandName}</span></a>} links={config.nav.slice(0,2).map(l=><a key={l.href} href={l.href} aria-current={(currentPath??pathname)===l.href?'page':undefined}>{l.label}</a>)} group={{label:w.menu, links:config.nav.slice(2).map(l=><a key={l.href} href={l.href} aria-current={(currentPath??pathname)===l.href?'page':undefined}>{l.label}</a>)}} actions={<AccountArea/>}/></>
}
export function SiteFooter({config}:Pick<Props,'config'>){
 return <Footer smallprint={config.footerNote}>{config.footerGroups?.map(g=><div key={g.title} className="footlinks"><strong>{g.title}</strong>{g.links.map(l=><a key={l.href} href={l.href}>{l.label}</a>)}</div>)}</Footer>
}
