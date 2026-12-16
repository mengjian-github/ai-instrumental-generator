import { chromium, webkit } from 'playwright'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const base=process.env.SHIPSITE_URL.replace(/\/$/,'')
const type=process.env.SHIPSITE_BROWSER
const browser=await ({chromium,webkit})[type].launch()
const controls=[],downloads=[],overflow=[],consoleErrors=[],failedRequests=[]
const report={controls,downloads,overflow,consoleErrors,failedRequests}
let step='navigation'
try{
 for(const phone of type==='chromium'?[false,true]:[false]){
 const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1440,height:900},hasTouch:phone,isMobile:phone,acceptDownloads:true})
 page.setDefaultTimeout(15000)
 if(phone) await page.addInitScript(()=>{delete Navigator.prototype.gpu})
 await page.addInitScript(()=>{
  const old=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(...args){window.liveSource=this;return old.apply(this,args)}
 })
 page.on('console',m=>{if(m.type()==='error'&&!/\[Report Only\]|delivered in report-only mode/i.test(m.text()))consoleErrors.push(m.text())})
 page.on('pageerror',e=>consoleErrors.push(e.message))
 page.on('requestfailed',r=>{if(r.url().startsWith(base+'/'))failedRequests.push([r.url(),r.failure().errorText])})
 page.on('response',r=>{if(r.url().startsWith(base+'/')&&r.status()>=400)failedRequests.push([r.url(),r.status()])})
 const ok=(name,detail)=>controls.push({name:(phone?'phone ':'')+name,ok:true,detail})
 const $=s=>page.locator(s)
 async function width(){const d=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(d>0)overflow.push([page.url(),d])}
 async function go(path){step=path;await page.waitForTimeout(1600);await page.waitForLoadState('networkidle');const r=await page.goto(base+path);assert.equal(r.status(),200);await page.waitForTimeout(300);await page.waitForLoadState('networkidle');await width()}
 await go('/')
 const play=$('.transport button').first(),seek=$('.strip input'),mix=$('[data-tool-output]'),run=$('[data-tool-primary]')
 async function playback(sample){
  step=sample?'sample':'preview'
  if(!sample)await play.click()
  await page.waitForFunction(()=>window.liveSource?.context.state==='running'&&Number(document.querySelector('.strip input').value)>0.06)
  assert.match(await play.innerText(),/Pause/i)
  await seek.press('Home');await seek.press('ArrowRight');await seek.click({position:{x:Math.floor((await seek.boundingBox()).width*.55),y:10}})
  const time=+await seek.inputValue();assert(time>12)
  await page.waitForTimeout(220);assert(+await seek.inputValue()>time)
  await play.click();assert.doesNotMatch(await play.innerText(),/Pause/i)
  const still=await seek.inputValue();await page.waitForTimeout(150);assert.equal(await seek.inputValue(),still)
  await play.press('Enter');await page.waitForTimeout(250);assert(+await seek.inputValue()>+still);await play.click()
  ok(step,'AudioContext running, pause/resume and seek at '+time)
 }
 step='sample';await $('#example').click();await playback(true);assert.equal(await $('#mood').inputValue(),'calm')
 step='settings';await $('#mood').selectOption('energetic');await $('#genre').selectOption('house');await $('#duration').selectOption('custom');await $('#seconds').fill('121');await run.press('Enter');assert(await $('#seconds').evaluate(el=>el===document.activeElement))
 const seconds=phone?30.375:120
 await $('#seconds').fill(String(seconds));await $('.ss-tool-more summary').click();await $('#bpm').fill('123');await $('#seed').fill('crosscut');ok(step,'invalid duration then custom cut at 123 BPM')
 if(!phone){step='cancel';await run.click();await $('.working button').click();await run.waitFor();assert.equal(await mix.count(),0);ok(step,'cancelled full render')}
 step='generate';const t=Date.now();await run.click();await mix.waitFor();await page.waitForTimeout(400)
 assert((await mix.innerText()).includes((seconds*48000).toLocaleString('en-US')));ok(step,seconds+'s in '+(Date.now()-t)+'ms');await width()
 if(!phone){const outside=await page.evaluate(()=>Array.from(document.querySelectorAll('[data-tool=compose] select,[data-tool=compose] button,.mixer label,.strip,.readout')).filter(el=>{const b=el.getBoundingClientRect();return b.bottom>innerHeight||b.top<0}).map(e=>e.innerText));assert.deepEqual(outside,[]);ok('fit','all controls inside 1440x900')}
 await playback(false)
 step='download';const [dl]=await Promise.all([page.waitForEvent('download'),$('.transport button').last().click()]);const b=await readFile(await dl.path());assert.match(dl.suggestedFilename(),/energetic-house-123bpm/);assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WAVE');assert.equal(b.readUInt32LE(24),48000);assert.equal(b.length,44+seconds*48000*4);assert(b.subarray(44).some(x=>x!==0));downloads.push({name:dl.suggestedFilename(),ok:true,type:'RIFF/WAVE',bytes:b.length})
 step='variation';const peaks=()=>$('.strip svg').innerHTML();const prev=await peaks();await $('[data-tool=compose] button.quiet').first().click();await mix.waitFor();assert.notEqual(await peaks(),prev);assert.notEqual(await $('#seed').inputValue(),'crosscut');ok(step,'new seed and peaks')
 await $('#duration').selectOption('15');await run.click();await mix.waitFor()
 const boxes=$('.mixer input');assert.equal(await boxes.count(),5)
 for(const i of [4,0,1,2,3]){step='mix '+i;const prev=await peaks();const field=boxes.nth(i);if(i%2)await field.press('Space');else await field.click();await mix.waitFor();assert(await field.isChecked());assert.notEqual(await peaks(),prev);ok(step,await $('.mixer label').nth(i).innerText())}
 assert.equal(await $('.strip rect:not([height="0"])').count(),0);await $('.mixer button').click();await mix.waitFor();assert.equal(await $('.mixer :checked').count(),1);assert(await $('.strip rect:not([height="0"])').count()>0);ok('restore','sound restored')
 for(const path of ['/privacy/','/terms/','/cookies/','/refund/','/pricing/'])await go(path)
 if(await $('.ss-plan-periods').count())for(const v of ['year','month']){await $('.ss-plan-periods label').filter({has:$(`[value=${v}]`)}).click();assert(await $(`[data-billing=${v}]`).first().isVisible());ok(v,'pricing switched')}
 await go('/contact/');if(!phone){step='contact';await $('#email').fill('playwright@example.org');await $('#message').fill('QA: testing the instrumental WAV support form. No reply necessary.');const [res]=await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/_site/contact')),$('form[data-shipsite-contact] button').click()]);assert(res.ok());await page.waitForFunction(()=>document.querySelector('#message').value==='');ok('send',await $('[data-shipsite-status]').innerText())}
 await page.waitForTimeout(1800);await page.waitForLoadState('networkidle');await page.close()
 }
}catch(e){console.error(e);controls.push({name:step,ok:false,detail:String(e).slice(0,220)});process.exitCode=1}
finally{await browser.close();if(overflow.length||consoleErrors.length||failedRequests.length)process.exitCode=1;console.log('VERIFY_LIVE '+JSON.stringify(report))}
