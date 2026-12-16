'use client'

import { useEffect } from 'react'
import config from '@/lib/site-config.json'

type Tags = {
  ga4?: string
  gtm?: string
  clarity?: string
  cloudflare?: string
  plausible?: { src: string; domain: string }
}
const siteConfig = config as typeof config & { analyticsTags?: Tags }
let loaded = false

declare global {
  interface Window {
    dataLayer: unknown[]
    gtag: (...args: unknown[]) => void
    clarity: ((...args: unknown[]) => void) & { q?: unknown[] }
  }
}

export function Analytics() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== 'production' || loaded) return
    const tags = siteConfig.analyticsTags
    if (!tags) return
    loaded = true
    const { ga4, gtm, clarity, cloudflare, plausible } = tags

    function append(src: string, attributes: Record<string, string> = {}) {
      const script = document.createElement('script')
      script.async = true
      script.src = src
      for (const [key, value] of Object.entries(attributes)) script.setAttribute(key, value)
      document.head.appendChild(script)
    }

    if (ga4 || gtm) window.dataLayer = window.dataLayer || []
    if (ga4) {
      window.gtag = function () { window.dataLayer.push(arguments) }
      window.gtag('js', new Date())
      window.gtag('set', { client_storage: 'none', allow_google_signals: false })
      window.gtag('config', ga4)
      append(`https://www.googletagmanager.com/gtag/js?id=${ga4}`)
    }
    if (gtm) {
      window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })
      append(`https://www.googletagmanager.com/gtm.js?id=${gtm}`)
    }
    if (clarity) {
      window.clarity = window.clarity || function () {
        (window.clarity.q = window.clarity.q || []).push(arguments)
      }
      append(`https://www.clarity.ms/tag/${clarity}`)
    }
    if (cloudflare) {
      append('https://static.cloudflareinsights.com/beacon.min.js', {
        'data-cf-beacon': JSON.stringify({ token: cloudflare }),
      })
    }
    if (plausible?.src && plausible.domain) {
      append(plausible.src, { 'data-domain': plausible.domain })
    }
  }, [])
  return null
}
