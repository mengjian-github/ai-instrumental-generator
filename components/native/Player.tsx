'use client'
import { useRef,useEffect,useState } from 'react'
import {type Mix,type Score,parts,rate,wav} from './score'
import type {playerWords} from '@/lib/ui-strings'

function clock(t:number){return `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`}
export function Player({mix,words:w,remix,variation,interrupt=false,sample=false}:{mix:Mix;words:typeof playerWords;remix?:(s:Score)=>void;variation?:()=>void;interrupt?:boolean;sample?:boolean}){
 const {score,buffer,peaks}=mix
 const ctx=useRef<AudioContext|null>(null),source=useRef<AudioBufferSourceNode|null>(null),base=useRef(0)
 const [playing,setPlaying]=useState(false),[at,setAt]=useState(0),[encoding,encode]=useState<number|null>(null),[error,setError]=useState('')
 const length=buffer.length/rate
 function halt(){if(source.current){source.current.onended=null;source.current.stop();source.current.disconnect();source.current=null}}
 function start(pos:number){
  try{
   halt();setError('');const ac=ctx.current??(ctx.current=new AudioContext());void ac.resume().catch(()=>{setPlaying(false);setError(w.playError)})
   const node=ac.createBufferSource();source.current=node;node.buffer=buffer;node.loop=score.loop;node.connect(ac.destination)
   node.onended=()=>{source.current=null;setPlaying(false);setAt(0)}
   base.current=ac.currentTime-pos;node.start(0,pos);setPlaying(true)
  }catch{setPlaying(false);setError(w.playError)}
 }
 useEffect(()=>()=>{halt();void ctx.current?.close();ctx.current=null},[])
 useEffect(()=>{if(sample)start(0)},[sample])
 useEffect(()=>{if(interrupt){halt();setPlaying(false)}},[interrupt])
 useEffect(()=>{
  if(!playing)return
  let id=0;function update(){const t=Math.max(0,(ctx.current?.currentTime??0)-base.current);setAt(score.loop?t%length:Math.min(length,t));id=requestAnimationFrame(update)}
  update();return()=>cancelAnimationFrame(id)
 },[playing,length,score.loop])
 async function download(){
  encode(0);setError('')
  try{
   const blob=await wav(buffer,encode),url=URL.createObjectURL(blob),a=document.createElement('a')
   a.download=`${score.mood}-${score.genre}-${score.bpm}bpm-${score.seconds}s.wav`;a.href=url;a.dataset.shipsiteExport="wav";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
  }catch{setError(w.downloadError)}finally{encode(null)}
 }
 const time=clock(at)+' / '+clock(length)
 return <div className="listen" data-state="result" data-tool-output={sample?undefined:'compose'}>
  <div className="readout"><strong>{sample?w.sample:w.mix}</strong><span>{Number(length.toFixed(8))} {w.seconds} ({buffer.length.toLocaleString('en-US')} {w.frames})</span></div>
  <div className="strip">
   <svg aria-hidden="true" viewBox={`0 0 ${peaks.length*5} 100`} preserveAspectRatio="none">{Array.from(peaks,(peak,i)=>{const h=peak*98;return <rect key={i} x={5*i} y={99-h} height={h} width="3.8" rx="1.8" fill={i/peaks.length<at/length?'var(--text)':'var(--accent)'}/>})}</svg>
   <input aria-label={w.seek} type="range" min="0" max={length} step="0.01" value={at} onChange={e=>{const t=+e.target.value;setAt(t);if(playing)start(t)}}/>
  </div>
  <div className="transport">
   <button type="button" aria-pressed={playing} onClick={()=>{if(playing){halt();setPlaying(false)}else start(at>=length?0:at)}}>{playing?w.pause:w.play}</button><output>{time}</output>
   {variation&&<button className="quiet variation" type="button" onClick={variation}>{w.variation}</button>}
   {!sample&&<button type="button" disabled={encoding!==null} onClick={download}>{encoding===null?w.export:`${w.exporting} ${encoding}%`}</button>}
  </div>
  {error&&<p role="alert">{error}</p>}
  {remix&&<div className="mixer">{parts.map(p=><label key={p}><input type="checkbox" checked={score.muted.includes(p)} onChange={e=>remix({...score,muted:e.target.checked?[...score.muted,p]:score.muted.filter(x=>x!==p)})}/>{w.mute} {w[p].toLowerCase()}</label>)}
   <label><input type="checkbox" checked={score.loop} onChange={e=>remix({...score,loop:e.target.checked})}/>{w.loop}</label>
   {score.muted.length===parts.length&&<p role="alert">{w.silent} <button type="button" className="quiet" onClick={()=>remix({...score,muted:[]})}>{w.restore}</button></p>}
  </div>}
 </div>
}
