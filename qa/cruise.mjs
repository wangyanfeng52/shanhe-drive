import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright-core'
import {road} from '../src/road.js'
const file=process.argv[2]||'山河驰迹·长途版.html',url=pathToFileURL(file).href
const sha=createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--disable-background-networking']})
try{
 const page=await b.newPage({offline:true,viewport:{width:1000,height:600},reducedMotion:'reduce'})
 const faults=[],network=[],steps=[]
 page.on('console',v=>{if(v.type()==='error')faults.push(v.text().slice(0,340))})
 page.on('pageerror',e=>faults.push(e.message));page.on('request',r=>{if(/^https?:|^wss?:/.test(r.url()))network.push(r.url())})
 const click=selector=>page.locator(selector).click()
 const key=k=>page.keyboard.press(k)
 const leave=async()=>{await key('Escape');await click('#pause [data-action=home]')}
 const check=async on=>{await page.waitForFunction(on=>document.querySelector('#notice').textContent.includes('观景巡航')===on,on)}
 const option=async (manual=false)=>{
  await click('#menu [data-action=settings]')
  if(manual)await page.uncheck('#assist')
  await page.selectOption('#quality','0');await click('#settings [data-action=back]')
 }
 await page.goto(url);await page.waitForSelector('#menu')
 await click('#start');await key('v');await check(true)
 await page.waitForFunction(()=>+document.querySelector('#speed').textContent>=22)
 steps.push('Accelerated with V under assisted steering')
 await key('c');await check(true)
 await key('ArrowDown');await check(false);steps.push('Brake disengaged')
 for(const code of ['a','Space','w','p','r','v']){
   await key('r');await key('v');await check(true);await key(code)
   if(code==='p')await key('p')
   await check(false);steps.push('Disengaged '+code)
 }
 await key('Escape');await click('#cruise');await check(true);await key('Escape')
 await click('#pause [data-action=resume]');await check(false);steps.push('Pause menu works')
 await leave()
 await option()
 const len=road(0).len
 await page.evaluate(len=>{
  const store=JSON.parse(localStorage.getItem('shanhe-long-2')),s=len-17
  store.travel[0]={s,progress:s,meters:s,lapDistance:s,startS:0,laps:0}
  localStorage.setItem('shanhe-long-2',JSON.stringify(store))
 },len)
 await page.reload();await click('#routeMap');await click('#continueTrip');await key('v')
 await page.waitForFunction(()=>document.querySelector('#heading').textContent==='巡航已完成一圈')
 const trip=await page.evaluate(()=>JSON.parse(localStorage.getItem('shanhe-long-2')).travel[0])
 assert.equal(trip.laps,1);assert.ok(trip.s<1&&trip.progress>=len)
 steps.push('One-lap auto pause stored at '+trip.s.toFixed(3))
 await click('#pause [data-action=home]');await click('#routeMap');await click('#continueTrip')
 assert.ok((await page.textContent('#small')).includes('第 2 圈'))
 await leave()
 await click('#timed');await click('#start');await key('v');await key('Escape')
 assert.equal(await page.isVisible('#cruise'),false);await click('#pause [data-action=home]')
 await click('#free');await option(true);await click('#start');await key('v');await check(false)
 await key('Escape');assert.equal(await page.isVisible('#cruise'),false);steps.push('Race and manual are excluded')
 console.log(steps,network,faults)
 assert.deepEqual(network,[]);assert.deepEqual(faults,[])
 fs.writeFileSync('qa/cruise.json',JSON.stringify({sha,steps,trip,network,faults},null,2))
}finally{await b.close()}
