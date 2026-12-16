import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
const html=await readFile('dist/index.html','utf8')
const version=createHash('sha256').update(html).digest('hex').slice(0,20)
const files=['/',...new Set(Array.from(html.matchAll(/(?:src|href)="(\/(?:_next\/static|__shipsite\/static|brand)\/[^" ]+)"/g),m=>m[1]))]
await writeFile('dist/composer-sw.js',`const name='composition-${version}',files=${JSON.stringify(files)}
self.addEventListener('install', event => event.waitUntil((async()=>{
  const cache=await caches.open(name)
  await cache.addAll(files.map(url=>new Request(url,{cache:'reload'})))
  await self.skipWaiting()
})()))
self.addEventListener('activate', event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith('composition-')&&key!==name) await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('message', event=>{
 if(event.data!=='verify')return
 event.waitUntil((async()=>{
   const cache=await caches.open(name)
   if((await Promise.all(files.map(url=>cache.match(url)))).every(Boolean))event.source.postMessage(files)
 })())
})
self.addEventListener('fetch',event=>{
 const {request}=event,url=new URL(request.url)
 if(request.method!=='GET'||url.origin!==location.origin||!files.includes(url.pathname))return
 if(url.pathname==='/'){
   if(request.mode==='navigate')event.respondWith(fetch(request).catch(async()=> (await caches.open(name)).match('/')))
 }else event.respondWith(caches.open(name).then(async cache=>await cache.match(request)||fetch(request)))
})`)
