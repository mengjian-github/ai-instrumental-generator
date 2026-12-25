'use client'
import { useState,useRef,useEffect } from 'react'
import {ToolFrame,Fields,Field,PrimaryAction} from '@/components/Layout'
import {type UiStrings,type playerWords} from '@/lib/ui-strings'
import {Player} from './Player'
import {renderScore,type Score,type Mix} from './score'

const presets={mood:['calm','bright','dark','energetic'],genre:['lofi','ambient','house','synthwave'],duration:['15','30','60','custom']} as const
const initial={mood:'calm',genre:'lofi',duration:'30',seconds:'',bpm:'90',seed:''}
type Key=keyof typeof initial
function newSeed(){return crypto.randomUUID().slice(0,8)}
export function Composer({w,words,title,preset}:{w:UiStrings;words:typeof playerWords;title:string;preset?:Partial<typeof initial>}){
 const [form,setForm]=useState({...initial,...preset}),[mix,setMix]=useState<Mix|null>(null),[revision,setRevision]=useState(0)
 const [progress,setProgress]=useState<number|null>(null),[error,setError]=useState(''),[dirty,setDirty]=useState(false)
 const [sample,setSample]=useState(false),[example,setExample]=useState<Mix|null>(null)
 const job=useRef<AbortController|null>(null),more=useRef<HTMLDetailsElement>(null),out=useRef<HTMLDivElement>(null)
 const busy=progress!==null, seconds=form.duration==='custom'?form.seconds:form.duration
 const invalidTime=!/^\d*\.?\d+$/.test(seconds)||Number(seconds)<1||Number(seconds)>120
 const invalidTempo=!(+form.bpm>=40&&+form.bpm<=240)
 const [cached,ready]=useState(false)
 useEffect(()=>{
  if(!('serviceWorker' in navigator))return
  const sw=navigator.serviceWorker
  function verify(){ready(false);sw.controller?.postMessage('verify')}
  function check(event:MessageEvent){
   if(event.source!==sw.controller||!Array.isArray(event.data))return
   const scripts=Array.from(document.scripts).filter(s=>s.src.startsWith(location.origin+'/_next/static/'))
   ready(scripts.length>0&&scripts.every(s=>event.data.includes(new URL(s.src).pathname)))
  }
  sw.addEventListener('controllerchange',verify)
  sw.addEventListener('message',check)
  window.addEventListener('pageshow',verify)
  sw.register('/composer-sw.js').then(verify).catch(()=>ready(false))
  return ()=>{sw.removeEventListener('controllerchange',verify);sw.removeEventListener('message',check);window.removeEventListener('pageshow',verify)}
 },[])
 useEffect(()=>()=>job.current?.abort(),[])
 function change(id:Key,v:string){
  setForm({...form,[id]:v});setError('');if(mix){setMix(null);setDirty(true)}
 }
 function field(id:Key){
  const attrs={id,name:id,'data-tool-input':id,value:form[id],disabled:busy,onChange:(e:React.ChangeEvent<HTMLSelectElement|HTMLInputElement>)=>change(id,e.target.value)}
  const message=id==='seconds'&&invalidTime?w.secondsError:id==='bpm'&&invalidTempo?w.tempoError:''
  return <Field htmlFor={id} key={id} label={w[id]}>{id==='genre'||id==='duration'||id==='mood'?<select {...attrs}>{presets[id].map(value=><option key={value} value={value}>{w[value as keyof UiStrings]??`${value} ${words.seconds}`}</option>)}</select>:<input {...attrs} type={id==='seed'?'text':'number'} step={id==='seed'?undefined:'any'} aria-invalid={!!message} aria-describedby={message?id+'-error':undefined}/>}{message&&<span role="alert" id={id+'-error'}>{message}</span>}</Field>
 }
 async function generate(score?:Score,isSample=false){
  if(busy)return
  if(!isSample&&(invalidTime||invalidTempo)){
   if(!invalidTime&&more.current)more.current.open=true
   document.getElementById(invalidTime?'seconds':'bpm')?.focus();return
  }
  const s:Score=score??{mood:form.mood,genre:form.genre,seconds,bpm:+form.bpm,seed:form.seed||newSeed(),loop:false,muted:[]}
  if(!isSample){setForm({...form,seed:s.seed});if(more.current)more.current.open=false;setMix(null)}
  setSample(isSample);setExample(null);setProgress(0);setDirty(false);setError('')
  const ac=job.current=new AbortController()
  try{
   const rendered=await renderScore(s,setProgress,ac.signal)
   if(ac.signal.aborted)return
   if(isSample)setExample(rendered);else {setRevision(i=>i+1);setMix(rendered)}
   requestAnimationFrame(()=>out.current?.scrollIntoView({block:'nearest'}))
  }catch{if(!ac.signal.aborted)setError(w.renderError)}finally{if(job.current===ac)setProgress(null)}
 }
 const stage=progress===0?w.arrange:(progress??0)<80?w.render:w.mixing
 return <div data-tool="compose" data-capability="compose" data-operation="compose" data-state={busy&&!sample?"working":error&&!sample?"error":mix?"success":"idle"} data-error={error&&!sample?"audio_render":undefined}><ToolFrame label={title}>
  <Fields className="compose-choices">{field('mood')}{field('genre')}{field('duration')}{form.duration==='custom'&&field('seconds')}</Fields>
  <details className="ss-tool-more" ref={more}><summary>{w.more}</summary><Fields className="compose-tuning">{field('bpm')}{field('seed')}</Fields></details>
  {busy?<div className="working"><strong role="status">{stage} {progress}%</strong><progress max={100} value={progress} aria-label={stage}/><button type="button" className="quiet" onClick={()=>job.current?.abort()}>{w.cancel}</button></div>:mix?null:<PrimaryAction data-tool-primary data-tool-run="compose" aria-disabled={invalidTempo||invalidTime} onClick={()=>generate()}>{invalidTime?w.fixSeconds:invalidTempo?w.fixTempo:w.start}</PrimaryAction>}
  {error&&<p role="alert">{error}</p>}{dirty&&<p role="status">{w.changed}</p>}
  {mix&&<div ref={out} className="compose-result"><Player key={revision} mix={mix} words={words} remix={generate} interrupt={sample} variation={()=>generate({...mix.score,seed:newSeed()})}/><p className="ss-hint">{w.feedback} <a href="/contact/">{w.feedbackLink}</a></p></div>}
  {!busy&&!mix&&!example&&<button id="example" data-shipsite-sample="" className="quiet example" type="button" onClick={()=>generate({mood:'bright',genre:'lofi',seconds:'30',bpm:96,seed:'cut',muted:[],loop:false},true)}>▶ {w.hear}</button>}
  {example&&<div ref={out} className="compose-result compose-sample" data-tool-output="example" data-sample="example"><p className="example-spec" role="status">Example result — Mood: {example.score.mood} · Genre: {example.score.genre==='lofi'?'Lo-fi':example.score.genre} · Length: {example.score.seconds} s · Tempo: {example.score.bpm} BPM · Seed: {example.score.seed} · Rendered locally as a 16-bit WAV you can play here.</p><Player sample mix={example} words={{...words,play:w.hear,pause:w.pauseSample}}/><p className="ss-hint">{w.sampleRecipe}</p></div>}
  {!mix&&!example&&<p className="ss-hint">{w.local}{cached&&` ${w.offline}`}</p>}
 </ToolFrame></div>
}
