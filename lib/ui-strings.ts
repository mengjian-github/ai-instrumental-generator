// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.
//
// The site's to write and extend: the starter ships it empty.

/** Every string the site's code uses, in the primary language. */
const primary = {
  mood:'Mood',genre:'Genre',duration:'Duration',seconds:'Custom seconds',bpm:'Tempo (BPM)',seed:'Seed',
  calm:'Calm',bright:'Bright',dark:'Dark',energetic:'Energetic',lofi:'Lo-fi',ambient:'Ambient',house:'House',synthwave:'Synthwave',custom:'Custom',
  more:'More options',start:'Generate instrumental',closingStart:'Set Mood, Genre and Duration — Generate instrumental',hear:'Hear the example',pauseSample:'Pause example',cancel:'Cancel',
  fixSeconds:'Enter a duration',fixTempo:'Check tempo',secondsError:'Enter 1 to 120 seconds, including decimals.',tempoError:'Enter a tempo from 40 to 240 BPM.',
  changed:'Settings changed. Generate again to hear this version.',renderError:'Could not render audio. Try a shorter duration or reload the page.',
  arrange:'Arranging parts',render:'Synthesizing audio',mixing:'Mixing tracks',local:'Composed in your browser using music rules, not a trained model.',offline:'Ready for offline use.',
  skip:'Skip to content',menu:'Menu',contact:'Contact',faq:'Frequently asked questions',
  feedback:'Happy with this cut? Tell the owner what worked or what to improve.',feedbackLink:'Send feedback',
  sampleRecipe:'Reproducible example: Bright mood, Lo-fi genre, 30 seconds, 96 BPM, seed “cut”. Choose the same settings to hear it again.',
  // toolErrorTooLarge: "This file is over {limit}. Trim it or pick a smaller one.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}

export const playerWords = {
 play:'Play preview', pause:'Pause preview',export:'Export WAV', seek:'Seek preview',loop:'Seamless loop',mute:'Mute',restore:'Restore tracks',silent:'All tracks are muted. Preview and WAV will be silent.',
 melody:'Melody',chords:'Chords',bass:'Bass',drums:'Drums',exporting:'Encoding WAV',playError:'Could not play this track. Check your browser audio and try again.',downloadError:'Could not encode this mix. Try a shorter duration.', variation:'Regenerate variation',sample:'Sample track',mix:'Your mix', seconds:'seconds',frames:'frames'
}
// The Creator entry offer, as rendered on /pricing/: the card's button, terms
// and checkout link reuse it verbatim; no other price or tier is sold here.
export const paywallWords={
 saveRecipe:'Save these settings',
 batch:'Batch delivery',
 title:'Pick up your sound on the next edit without rebuilding your setup.',
 bullet1:'Save settings for the next episode.',
 bullet2:'25 saved recipes.',
 bullet3:'100 jobs per month.',
 workaround:'The free download still works — nothing changes on this result.',
}
export const inboxWords={email:'Reply email',message:'Message',send:'Send message',pending:'Sending…',ok:'Message received. We’ll reply by email.',failure:'We couldn’t save your message. Check your email and try again.',empty:'Enter a message first.',contact:'Contact',index:'On this page'}
export const policy={home:'AI Instrumental Generator',contact:'Send a privacy request',privacy:'Privacy Policy',billing:'Contact billing support',soon:'Coming soon',period:'Billing period'}
export const priceWords={save:'Yearly billing is about 17% less than monthly.',month:'Monthly',year:'Yearly · Save 17% versus monthly',soon:'Coming soon',rec:'Recommended',buy:'Get {plan}',manage:'Manage or cancel subscription',manageHint:' — already a subscriber? Sign in and open the Stripe customer portal to update your payment method or cancel anytime.'}
