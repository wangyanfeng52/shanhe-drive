// Local-only boot screen. Neither API traffic nor navigation outside this game is intercepted.
const ROOT = new URL('./', self.location.href)
const SHELL = 'shanhe-shell-2-01'
const covers=['wide.webp','vertical.webp'].map(k=>new URL(k,ROOT).href)
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(SHELL)
  const shell=await fetch(new URL('./index.html',ROOT),{credentials:'omit',cache:'reload'})
  if(!shell.ok||!(await shell.clone().text()).includes('shanhe-game-'))throw new Error('Entry not ready')
  await cache.put(ROOT.href,shell)
  await Promise.all(covers.map(async path=>{
    const control=new AbortController(),timer=setTimeout(()=>control.abort(),5000)
    try{
      const art=await fetch(path,{cache:'force-cache',signal:control.signal})
      if(art.ok)await cache.put(path,art)
    }catch{}finally{clearTimeout(timer)}
  }))
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return
  const url=new URL(event.request.url)
  if(url.origin!==ROOT.origin)return
  const navigation=event.request.mode==='navigate'&&(url.pathname===ROOT.pathname||url.pathname===ROOT.pathname+'index.html')
  if(!navigation&&!covers.includes(url.href))return
  event.respondWith((async()=>{
    try{
      const saved=await (await caches.open(SHELL)).match(navigation?ROOT.href:url.href)
      if(saved)return saved
    }catch{}
    return fetch(event.request)
  })())
})
