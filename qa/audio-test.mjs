import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import { createAudio } from '../src/audio.js'
import assert from 'node:assert/strict'
const fallback = createAudio()
assert.equal(fallback.enable(true),false)
fallback.cue('go')
fallback.update(.016,7,1,0,false)
fallback.pause(true)
fallback.destroy()
const src = await readFile(new URL('../src/audio.js',import.meta.url),'utf8')
const browser=await chromium.launch({ ...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'}),headless:true,args:['--mute-audio'] })
try {
  const context=await browser.newContext({offline:true})
  const page=await context.newPage()
  const errors=[],network=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('request',r=>network.push(r.url()))
  await page.addScriptTag({ content: src.replace('export function makeMotor','function makeMotor').replace('export function createAudio()', 'window.createAudio = function createAudio()') })
  const lifecycle=await page.evaluate(async()=>{
    const wait=ms=>new Promise(done=>setTimeout(done,ms))
    const Audio=window.AudioContext
    let count=0, ac
    window.AudioContext=class { constructor(opts) { count++; ac = new Audio(opts); return ac } }
    const snd=window.createAudio()
    snd.cue('go')
    snd.update(.016,22,1,0,false)
    const cold=count
    snd.pause(true)
    const enabled = snd.enable(true)
    await wait(220)
    const before=ac.state
    snd.pause(false)
    await wait(150)
    const running=ac.state
    for (const n of ['tick','go','select','checkpoint','finish','hit','hit','none']) snd.cue(n)
    for (let i=0; i<100; ++i) {
      snd.update(.02,Math.sin(i*.05)*73,1,i/100,i>50)
      if (!(i%7)) { snd.pause(true); snd.pause(false) }
    }
    await wait(100)
    Object.defineProperty(document,'hidden',{value:true,configurable:true})
    document.dispatchEvent(new Event('visibilitychange'))
    await wait(190)
    const hidden=ac.state
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
    await wait(130)
    const restored=ac.state
    snd.enable(false)
    await wait(160)
    const muted=ac.state
    snd.enable(true)
    await wait(80)
    snd.destroy()
    await wait(120)
    snd.destroy()
    snd.cue('finish')
    snd.enable(true)
    const closed=ac.state
    window.AudioContext=Audio
    return {cold,count,enabled,before,running,hidden,restored,muted,closed}
  })
  console.log('Lifecycle',lifecycle)
  assert.deepEqual(lifecycle,{cold:0,count:1,enabled:true,before:'suspended',running:'running',hidden:'suspended',restored:'running',muted:'suspended',closed:'closed'})
  const stats = await page.evaluate(async()=>{
    const AC=window.AudioContext
    const rate=44100
    const ac=new OfflineAudioContext(2,rate*7,rate)
    Object.defineProperty(ac,'state',{value:'running'})
    const resume=ac.resume.bind(ac)
    const suspend=ac.suspend.bind(ac)
    ac.resume=async()=>{}
    ac.suspend=async()=>{}
    window.AudioContext=class { constructor(){return ac} }
    const snd=window.createAudio()
    if (!snd.enable(true)) throw new Error('Offline context unavailable')
    for(let j=0;j<208;++j) {
      const t=j/30
      suspend(t).then(()=>{
        if (j===180) snd.pause(true)
        snd.update(1/30,t<1?0:t<4?(t-1)*24:t<5?73:-7,t>1?1:0,t>4&&t<5?1:0,t>=4,['gt','apex','atlas','torino','regent'][Math.floor(t)%5], t>3?'tunnel':'wet', Math.pow(Math.sin(t*12),10))
        if (j===26) snd.cue('tick')
        if (j===30) snd.cue('go')
        if (j===55) snd.cue('checkpoint')
        if (j===100) snd.cue('select')
        if (j===133) { snd.cue('hit');snd.cue('finish') }
        if (j===181) snd.cue('finish')
        return resume()
      })
    }
    const buffer=await ac.startRendering()
    const a=buffer.getChannelData(0)
    const metrics=(lo,hi)=>{
      const x=a.slice(lo*rate,hi*rate)
      return {rms:Math.sqrt(x.reduce((s,v)=>s+v*v,0)/x.length), peak:x.reduce((s,v)=>Math.max(s,Math.abs(v)),0)}
    }
    snd.destroy()
    window.AudioContext=AC
    return {idle:metrics(.25,.8), drive:metrics(1.7,3.9), maxLoad:metrics(4,5), reverse:metrics(5.25,5.9), muted:metrics(6.1,6.8)}
  })
  console.log('Offline Web Audio channel 1',stats)
  for (const key of ['idle','drive','maxLoad','reverse']) {
    assert(stats[key].rms>.005&&stats[key].peak<.95)
  }
  assert(stats.muted.peak<.001)
  assert.deepEqual(network,[])
  assert.deepEqual(errors,[])
} finally {await browser.close()}

