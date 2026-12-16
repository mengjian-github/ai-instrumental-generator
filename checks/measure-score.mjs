import {renderScore,parts} from '../components/native/score.ts'
// Only the PCM storage is browser-specific.
globalThis.AudioBuffer=class {
 constructor({length,numberOfChannels}){this.channels=Array.from({length:numberOfChannels},()=>new Float32Array(length))}
 getChannelData(i){return this.channels[i]}
}
function measure(name,value,min,max,unit,detail=''){
 const ok=value>=min&&value<=max
 if(!ok)process.exitCode=1
 console.log('MEASURE '+JSON.stringify({name,ok,value:+value.toFixed(3),unit,detail:`${min} to ${max} ${detail}`}))
}
for(const [genre,mood,bpm] of [['lofi','calm',90],['ambient','dark',70],['synthwave','bright',108],['house','energetic',124]]){
 const rms=[]
 for(const solo of [null,...parts]){
  const {buffer,peaks}=await renderScore({genre,mood,bpm,loop:false,seed:'meter',seconds:'30',muted:solo?parts.filter(x=>x!==solo):[]},()=>{},new AbortController().signal)
  if(!solo)measure(genre+' peak',20*Math.log10(Math.max(...peaks)),-9,-.2,'dBFS')
  else{
   let energy=0
   for(const channel of buffer.channels)for(const v of channel)energy+=v*v
   rms.push(10*Math.log10(energy/(48000*30*2)))
  }
 }
 measure(genre+' part RMS spread',Math.max(...rms)-Math.min(...rms),0,6,'dB',parts.map((p,i)=>p+' '+rms[i].toFixed(1)).join(', '))
}
