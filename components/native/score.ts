// Cut v1. All scheduling is in sample frames. A voice writes directly into
// the stereo master; no separate stem buffers or per-note AudioNodes.
export const rate = 48000
export const parts = ['melody','chords','bass','drums'] as const
export type Part = typeof parts[number]
export interface Score { mood:string; genre:string; bpm:number; seed:string; seconds:string; muted:Part[]; loop:boolean }
export function frames(seconds:string){
  const [s,d=''] = seconds.split('.')
  const denom = BigInt(10)**BigInt(d.length)
  return Number((BigInt(s+d)*BigInt(rate)+denom/BigInt(2))/denom)
}
function generator(seed:string){
  let n=2166136261
  for(const c of seed)n=Math.imul(n^c.codePointAt(0)!,16777619)
  return ()=>{
    n=n+0x6d2b79f5|0
    let a=Math.imul(n^n>>>15,n|1)
    a^=a+Math.imul(a^a>>>7,a|61)
    return ((a^a>>>14)>>>0)/4294967296
  }
}
const size=16384
const wave=Float32Array.from({length:size},(_,i)=>Math.sin(i*2*Math.PI/size))
function sin(p:number){return wave[(p|0)&16383]}
type Voice = {part:Part; at:number; length:number; midi:number; gain:number; pan:number; salt:number}
function arrange({mood,genre,seed,bpm,loop}:Score, total:number){
  const rng=generator('cut-v1:'+seed), pick=(n:number)=>Math.floor(rng()*n)
  const air=genre==='ambient', four=genre==='house', retro=genre==='synthwave'
  const minor=mood==='dark'||mood==='calm', drive=mood==='energetic'
  const scale=minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11]
  const tonic=47+pick(7)+(mood==='bright'?3:0)
  const pitch=(degree:number)=>tonic+scale[(degree+70)%7]+12*Math.floor(degree/7)
  const sequence=(minor?[[0,5,2,6],[0,3,5,4],[0,6,5,3]]:[[0,4,5,3],[0,2,3,4],[0,3,5,4]])[pick(3)]
  const motif=[4,2,0,4,6,7,4,2].map(x=>rng()<.55?x:pick(5)*2)
  const beat=rate*60/bpm
  // A partial last measure resolves early. On loops the closing pickup
  // gives the first beat a full beat's room, even for a fractional cut.
  const span=total/beat, count=loop?Math.round(span):Math.ceil(span)
  const bar=span<7?2:4, closing=Math.max(1,count-Math.min(bar,Math.ceil(count/5)))
  const events:Voice[]=[]
  function note(part:Part,at:number,len:number,midi:number,gain:number,pan=0){
    const salt=pick(2147483647)
    if(at>=count||at>=span)return
    if(loop)at+=(span-count)*Math.max(0,(at-(count-bar))/bar)
    events.push({part,at:Math.round(at*beat),length:Math.round(len*beat),midi,gain,pan,salt})
  }
  for(let i=0;i<count;i++){
    const inBar=i%bar, b=Math.floor(i/bar), end=i>=closing, body=i>=Math.min(bar,Math.floor(count/4))&&!end
    const root=end?(loop&&i>closing?4:0):sequence[b%4]
    const len=Math.min(bar, (end?count:closing)-i)
    const swing=genre==='lofi'?.09:0
    if((!inBar&&!end)||i===closing){
      const chord=end&&!loop?[0,2,4,8]:[0,2,4,6]
      chord.forEach((d,j)=>{
        const key=pitch(root+d)-(root+d>=10?12:0)
        note('chords',i+.037*j,len+(air?.85:.28),key,.092,[-.4,.26,-.18,.46][j])
        if(retro||air)note('chords',i+.024*j,len+.18,key+.08,.045,j%2?-.54:.54)
      })
    }
    if(!inBar||i===closing||body&&(four||retro||i%2===0)){
      const bass=pitch(root)-12+(body&&inBar===3?7:0)
      note('bass',i,air?len+.2:four||retro?.86:1.75,bass,.23)
      if(retro&&body)note('bass',i+.5,.38,bass+12,.1)
    }
    if(i===0||i===closing||!end&&(body||i%2===0)){
      const degree=i===closing?0:motif[(i+(b>3?2:0))%8]
      const key=pitch(root+degree)+(root+degree<5?12:0)
      const at=i+(body&&inBar===1?.5+swing:0)
      note('melody',at,air?2.35: end?1.68:1.04,key,.143,-.14)
      note('melody',at+.75,1,key,.036,.68)
      if((drive||retro)&&body&&i%2===0)note('melody',i+.5,.45,pitch(root+4)+12,.095,.2)
    }
    if(i===0||body||loop||i===closing||i%bar===0){
      const level=air?.35:1
      if(i%2===0||four||i===closing)note('drums',i,.39*rate/beat,0,.36*level)
      if(i%2&&(!end||loop))note('drums',i,.24*rate/beat,1,.23*level)
      if(!end||loop)note('drums',i+.5+swing,(four?.16:.09)*rate/beat,2,.085*level,.33)
      if(body&&!air)note('drums',i,.065*rate/beat,2,.045,-.25)
      if(body&&i%4===2&&!four)note('drums',i+.75,.27*rate/beat,0,.22*level)
    }
  }
  return events.sort((a,b)=>a.at-b.at)
}
function synth(v:Voice,L:Float32Array,R:Float32Array,s:Score){
  const {at,midi,part,length,gain,pan}=v, drums=part==='drums',pad=part==='chords',bass=part==='bass',mel=part==='melody'
  const air=s.genre==='ambient', buzz=s.genre==='synthwave'||s.genre==='house'
  const attack=rate*(drums?.001:pad?(air?.24:.061):mel&&air?.09:.009)
  const release=Math.min(length*.38,rate*(pad?.3:.08))
  const harm=buzz?.34:s.mood==='dark'?.09:.16
  const inc=size*440*2**((midi-69)/12)/rate
  let last=0, n=v.salt, filter=0
  // Longer ambient voices overlap; leave room for the transient layer.
  const trim=air?(bass?.54:pad?.8:drums?3.55:1):(mel?1.67:bass||pad?.85:1.25)
  const stop=s.loop?length:Math.min(length,L.length-at)
  for(let j=0;j<stop;j++){
    const x=j/length, p=j*inc
    const env=Math.min(1,j/attack,(length-j)/release)
    let y:number
    if(drums){
      n=Math.imul(n,1664525)+1013904223|0
      const noise=n/2147483648, hi=noise-last
      last=noise
      const t=j/rate
      y=midi===0?sin(size*(49*t+2.6*(1-Math.exp(-54*t))))*Math.exp(-10*t)
       :midi===1?(noise*.74+sin(size*186*t)*.46)*Math.exp(-18*t):hi*.68*(1-x)**3
    }else{
      const decay=pad?.36:bass?.5:air?.9:2.55
      const tone=sin(p+sin(2*p)*.47*(1-x)*(mel?1:.13))+harm*sin(2*p)+harm*.51*sin(3*p)+(buzz?.075*sin(5*p):0)
      filter+=(tone-filter)*(bass?.074:pad?.14:.42)
      y=filter/(1+decay*x*2)
    }
    const k=at+j<L.length?at+j:(at+j)%L.length
    const value=y*gain*env*trim
    L[k]+=value*(1-pan)
    R[k]+=value*(1+pan)
  }
}
const tick=()=>new Promise<void>(r=>setTimeout(r,0))
export async function renderScore(s:Score,progress:(n:number)=>void,signal:AbortSignal){
  const total=frames(s.seconds), voices=arrange(s,total)
  const buffer=new AudioBuffer({length:total,numberOfChannels:2,sampleRate:rate})
  const L=buffer.getChannelData(0),R=buffer.getChannelData(1)
  let t=performance.now()
  for(let i=0;i<voices.length;i++){
    const v=voices[i]
    if(!s.muted.includes(v.part))synth(v,L,R,s)
    if(performance.now()-t>24){
      progress(Math.round(5+75*i/voices.length));await tick();signal.throwIfAborted();t=performance.now()
    }
  }
  const peaks=new Float32Array(360)
  for(let i=0;i<total;i++){
    const fade=s.loop?1:Math.min(1,(total-i-1)/(rate*.23))
    const k=Math.floor(i*peaks.length/total)
    const a=L[i]*1.65*fade,b=R[i]*1.65*fade
    L[i]=a/Math.sqrt(1.12+a*a);R[i]=b/Math.sqrt(1.12+b*b)
    peaks[k]=Math.max(peaks[k],Math.abs(L[i]),Math.abs(R[i]))
    if(i%524288===0){progress(Math.round(80+i/total*19));await tick();signal.throwIfAborted()}
  }
  return {buffer,peaks,score:s}
}
export type Mix=Awaited<ReturnType<typeof renderScore>>
export async function wav(buffer:AudioBuffer,progress:(n:number)=>void){
  const data=buffer.length*4,h=new DataView(new ArrayBuffer(44))
  const text=(offset:number,str:string)=>[...str].forEach((c,i)=>h.setUint8(i+offset,c.charCodeAt(0)))
  text(0,'RIFF');text(8,'WAVEfmt ');text(36,'data')
  for(const [i,n] of [[4,data+36],[16,16],[24,rate],[28,rate*4],[40,data]])h.setUint32(i,n,true)
  for(const [i,n] of [[20,1],[22,2],[32,4],[34,16]])h.setUint16(i,n,true)
  const blocks:BlobPart[]=[h.buffer],L=buffer.getChannelData(0),R=buffer.getChannelData(1)
  for(let offset=0;offset<buffer.length;offset+=480000){
    const n=Math.min(480000,buffer.length-offset),chunk=new DataView(new ArrayBuffer(n*4))
    for(let j=0;j<n;j++){
      chunk.setInt16(j*4,Math.round(L[offset+j]*32767),true)
      chunk.setInt16(j*4+2,Math.round(R[offset+j]*32767),true)
    }
    blocks.push(chunk.buffer);progress(Math.round(100*(offset+n)/buffer.length));await tick()
  }
  return new Blob(blocks,{type:'audio/wav'})
}
