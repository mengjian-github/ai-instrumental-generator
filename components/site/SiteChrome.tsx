'use client'
import {Analytics} from './Analytics'
import type {NativeRouteProps} from '../native/registry'
import {Header,Footer} from '../Layout'
import {usePathname} from 'next/navigation'
import {uiStringsFor} from '@/lib/ui-strings'

type Props=Pick<NativeRouteProps,'config'> & {route?:NativeRouteProps['route'];currentPath?:string}
export function SiteHeader({config,currentPath}:Props){
 const pathname=usePathname()
 const w=uiStringsFor(config.language)
 return <><Analytics config={config}/><a className="skip" href="#main">{w.skip}</a><Header menuLabel={w.menu} brand={<a href="/" className="wordmark"><img width={36} height={36} src={config.brandLogo??undefined} alt=""/>{config.brandName}</a>} links={config.nav.map(l=><a key={l.href} href={l.href} aria-current={(currentPath??pathname)===l.href?'page':undefined}>{l.label}</a>)}/></>
}
export function SiteFooter({config}:Pick<Props,'config'>){
 return <Footer smallprint={config.footerNote}>{config.footerGroups?.map(g=><div key={g.title} className="footlinks"><strong>{g.title}</strong>{g.links.map(l=><a key={l.href} href={l.href}>{l.label}</a>)}</div>)}</Footer>
}
