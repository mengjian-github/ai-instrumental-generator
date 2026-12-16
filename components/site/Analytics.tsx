'use client'
import {useEffect} from 'react'
type Tags={ga4?:string;gtm?:string;clarity?:string;cloudflare?:string;plausible?:{src:string;domain:string}}
let loaded=false
export function Analytics({config}:{config:object}){
 const {analyticsTags}=config as {analyticsTags?:Tags}
 useEffect(()=>{
  if(loaded||!analyticsTags||process.env.NEXT_PUBLIC_BUILD_ENV!=='production'||location.origin!==process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/,''))return
  loaded=true
  const {ga4,gtm,plausible,clarity,cloudflare}=analyticsTags
  const add=(src:string,data:Record<string,string>={})=>{
   const el=document.createElement('script');el.async=true;el.src=src
   Object.assign(el.dataset,data);document.head.appendChild(el)
  }
  const w=window as unknown as Window & {dataLayer:unknown[];gtag:(...args:unknown[])=>void;clarity:((...args:unknown[])=>void)&{q?:unknown[]}}
  if(ga4||gtm)w.dataLayer??=[]
  if(ga4){w.gtag=function(){w.dataLayer.push(arguments)};w.gtag('js',new Date());w.gtag('config',ga4,{client_storage:'none',allow_google_signals:false});add(`https://www.googletagmanager.com/gtag/js?id=${ga4}`)}
  if(gtm){w.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});add(`https://www.googletagmanager.com/gtm.js?id=${gtm}`)}
  if(plausible?.src)add(plausible.src,{domain:plausible.domain})
  if(clarity){w.clarity??=function(){(w.clarity.q??=[]).push(arguments)};add(`https://www.clarity.ms/tag/${clarity}`)}
  if(cloudflare)add('https://static.cloudflareinsights.com/beacon.min.js',{cfBeacon:JSON.stringify({token:cloudflare})})
 },[analyticsTags]);return null
}
