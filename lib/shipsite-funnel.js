export const eventAliases = Object.freeze({})
let installed = false
export function installShipsiteFunnel(track, mayReport=()=>true) {
 if (installed || typeof document==='undefined') return
 installed=true
 function send(name,node){
  if(!mayReport()) return
  const {shipsiteMoment:moment='',shipsiteOffer:offer='',product='',experiment='',variant=''}=node.dataset
  track(name,{moment,where:moment,offer,product,experiment,variant})
 }
 document.addEventListener('click',event=>{
  const cta=event.target.closest?.('[data-shipsite-cta]')
  if(cta)send('cta_click',cta)
 },true)
 const seen=new WeakSet()
 const observer=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries)if(isIntersecting){
   send('paywall_shown',target)
   observer.unobserve(target)
  }
 })
 function watch(){
  for(const card of document.querySelectorAll('[data-shipsite-paywall]'))if(!seen.has(card)){
   seen.add(card);observer.observe(card)
  }
 }
 watch();new MutationObserver(watch).observe(document.body,{childList:true,subtree:true})
}
