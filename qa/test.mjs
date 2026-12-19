import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
const game=process.argv[2]||'山河驰迹·长途版.html',base=pathToFileURL(game).href;
const hash=createHash('sha256').update(fs.readFileSync(game)).digest('hex')
const channel=process.env.CHANNEL||'chrome'
const b=await chromium.launch({channel,args:['--enable-unsafe-swiftshader','--disable-background-networking']});
const net=[],errors=[],steps=[];
const log=(msg,data)=>{console.log(msg,data);steps.push({msg,data})}
let p;
function watch(page){
 page.on('request',r=>{if(/^(ws|http)/.test(r.url()))net.push(r.url())})
 page.on('websocket',w=>net.push(w.url()))
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
 page.setDefaultTimeout(35000)
}
const click=k=>p.locator(k).click(),wait=ms=>p.waitForTimeout(ms),visible=k=>p.isVisible(k),text=k=>p.textContent(k);
const press=k=>p.keyboard.press(k)
async function shot(key){
 if(process.env.SKIP_PHOTOS)return;
 await wait(570);await p.screenshot({path:'qa/play-'+key+'.jpg',quality:94})
}
const drive=async()=>{await click('#start');await p.waitForSelector('#hud');await wait(310)}
try{
 p=await b.newPage({offline:true,reducedMotion:'reduce',viewport:{width:1380,height:810},acceptDownloads:true});
 watch(p);let t=Date.now();
 await p.goto(base);await p.waitForSelector('#menu');log('Menu loaded offline/ms',Date.now()-t);
 await shot('home')
 await click('#openGarage')
 for(const [id,name,top] of [['regent','云章 L','265'],['atlas','昆仑 LX','258'],['torino','澜影 S','313'],['gt','雪隼 GT','278'],['apex','赤霄 R','338']]){
   await click('[data-choose='+id+']')
   await p.waitForFunction(name=>document.querySelector('#carName').textContent===name,name)
   assert.equal(await text('#maxSpeed'),top);log('Vehicle',[name,top]);await click('#swatches [data-color="2"]')
 }
 await shot('garage');await p.mouse.move(737,334);await p.mouse.down();await p.mouse.move(969,344,{steps:4});await p.mouse.up();await shot('orbit')
 await click('#equip');await press('e');await p.waitForFunction(()=>document.querySelector('#currentCar').textContent==='澜影 S')
 await press('q');await p.waitForFunction(()=>document.querySelector('#currentCar').textContent==='赤霄 R')
 await click('#routeMap');assert.equal(await p.locator('[data-stop]').count(),8);await click('[data-stop="2"]');await shot('map')
 await click('#depart');await p.waitForSelector('#hud');assert.equal(await text('#dest'),'西海长桥')
 await press('n');assert(await visible('#itinerary'));await click('[data-stop="6"]');await click('#depart');assert.equal(await text('#dest'),'风车草甸')
 await press('Escape');await click('#pause [data-action=home]');log('Free drive from selected stage',true)
 await click('#menu [data-action=settings]');await p.selectOption('#cars','3');await click('#settings [data-action=back]')
 await click('#timed');await press('n');await click('[data-stop="6"]');assert.equal(await text('#depart'),'返回');await click('#depart');await click('#free')
 await click('[data-action=help]:visible');assert(await visible('#help'));await press('Escape');
 for(let i of [1,2,3,0]){
   await click('[data-route="'+i+'"]');
   await p.waitForFunction(i=>document.querySelectorAll('[data-route]')[i].getAttribute('aria-pressed')==='true',i)
   await click('#colors [data-color="'+i+'"]');log('Switched',await text('#route'));await shot('region'+i)
   if(i!==0){
    await drive();await p.keyboard.down('ArrowUp');await wait(1550);await p.keyboard.up('ArrowUp');assert(+(await text('#speed'))>0)
    await shot('drive'+i);await press('Escape');await click('#pause [data-action=home]')
   }
 }
 await click('#menu [data-action=audio]');assert.equal(await p.getAttribute('#menu [data-action=audio]','aria-pressed'),'false');
 await press('m');assert.equal(await p.getAttribute('#menu [data-action=audio]','aria-pressed'),'true');
 await click('#menu [data-action=settings]');await p.selectOption('#quality','2');await click('#settings [data-action=back]');await drive();assert(await visible('#cabin'));assert(await visible('#mirror'));
 await p.keyboard.down('w');await wait(2500);await shot('cabin')
 await p.keyboard.down('a');await wait(220);await p.keyboard.up('a');await p.keyboard.up('w');
 const v=Number(await text('#speed'));assert(v>0);await p.keyboard.down('s');await wait(1100);await p.keyboard.up('s');
 assert(+(await text('#speed'))<v);log('Acceleration, steering, brake',v)
 await press('r');await wait(490);assert.equal(await text('#speed'),'0')
 await p.keyboard.down('s');await wait(1190);await p.keyboard.up('s');assert.equal(await text('#gear'),'R');
 await press('r');await wait(180)
 for(let i=0;i<4;i++){await press('c');await wait(615);assert.equal(await visible('#cabin'),i===3);log('View',await text('#feedback'))}
 await press('p');assert(await visible('#photo'));await click('#hidecar');assert.equal(await text('#hidecar'),'显示车辆')
 await p.locator('#angle').press('ArrowLeft');await shot('hidden');await click('#hidecar');await shot('photo')
 const take=p.waitForEvent('download');await click('#save');const d=await take;const file=await d.path();const h=fs.readFileSync(file);assert.equal(h.toString('ascii',1,4),'PNG');log('Photo exported',[h.readUInt32BE(16),h.readUInt32BE(20)])
 await press('Escape');await press('Escape');assert(await visible('#pause'));await click('#pause [data-action=settings]');await p.selectOption('#quality','0');await click('#settings [data-action=back]');await click('#pause [data-action=resume]');assert(!await visible('#mirror'))
 await click('#hud [data-action=pause]');await click('#pause [data-action=home]');await p.close()
 p=await b.newPage({offline:true,viewport:{width:390,height:844},hasTouch:true,isMobile:true});watch(p);await p.goto(base);await p.waitForSelector('#menu');await shot('phone');
 await p.tap('#openGarage');await p.tap('[data-choose=atlas]');await p.waitForFunction(()=>document.querySelector('#carName').textContent==='昆仑 LX');await p.tap('#equip');await p.tap('#start');await p.waitForSelector('#touch');await wait(250);await shot('touch')
 const gas=await p.locator('[data-key=gas]').boundingBox(),right=await p.locator('[data-key=right]').boundingBox()
 const dev=await p.context().newCDPSession(p)
 const point=(p,id)=>({x:p.x+p.width/2,y:p.y+p.height/2,id})
 const send=(type,points)=>dev.send('Input.dispatchTouchEvent',{type,touchPoints:points})
 await send('touchStart',[point(gas,0)]);await wait(1300)
 await send('touchStart',[point(gas,0),point(right,1)]);await wait(180)
 assert.equal(await p.locator('#touch .held').count(),2);await send('touchEnd',[]);await wait(350)
 assert(+(await text('#speed'))>0);assert.equal(await p.locator('#touch .held').count(),0);log('Two touch controls',await text('#speed'))
 await p.setViewportSize({width:844,height:390});await shot('landscape');
 await p.tap('#hud [data-action=pause]');await p.tap('#pause [data-action=home]');await p.waitForSelector('#menu')
 assert.deepEqual(errors,[]);assert.deepEqual(net,[]);log('PASS',[channel,b.version(),hash])
} catch(e){console.error(e,errors);await shot('error').catch(()=>{});process.exitCode=1}
finally{fs.writeFileSync('qa/game-'+channel+'.json',JSON.stringify({channel,version:b.version(),hash,steps,errors,net},null,2));await b.close()}

