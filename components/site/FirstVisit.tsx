'use client'

// Records the "first visit" funnel step once per device through the platform
// measurement kit (lib/shipsite-events). The kit handles consent, marks
// automated browsers probe:1, and never sends inputs or identifiers. A
// localStorage guard keeps it to one report per device; the module flag keeps
// it to one per page load (React strict mode invokes effects twice).
import { useEffect } from 'react'
import { track } from '@/lib/shipsite-events'

let sent = false

export function FirstVisit() {
  useEffect(() => {
    if (sent) return
    let seen = false
    try { seen = localStorage.getItem('shipsite_first_visit') === '1' } catch { /* storage blocked */ }
    if (seen) return
    sent = true
    try { localStorage.setItem('shipsite_first_visit', '1') } catch { /* storage blocked */ }
    track('first_visit', { source: 'device' })
  }, [])
  return null
}
