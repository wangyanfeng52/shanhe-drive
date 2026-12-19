import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-networking']})
const p=await b.newPage({offline:true,reducedMotion:'reduce',viewport:{width:1366,height:768}})
p.on('pageerror',e=>console.error(e));p.on('console',m=>console.log(m.text().slice(0,330)))
const click=s=>p.locator(s).click({timeout:25000}),press=k=>p.keyboard.press(k)
const size=async(w,h)=>{await p.setViewportSize({width:w,height:h});await p.waitForTimeout(300)}
const shot=async name=>{await p.waitForTimeout(400);await p.screenshot({path:'qa/screen-'+name+'.jpg',quality:94});console.log(name)}
try{
 await p.goto(pathToFileURL(process.argv[2]||'山河驰迹·长途版.html').href)
 await p.waitForSelector('#menu',{timeout:26000});await shot('home')
 await click('#openGarage');await shot('garage')
 await click('[data-choose=atlas]');await shot('atlas')
 await click('#equip');await click('#routeMap');await shot('map')
 await click('[data-stop="2"]');await click('#depart');await p.waitForSelector('#cabin');await shot('seat')
 await press('c');await shot('drive')
 await press('Escape');await click('#pause [data-action=home]')
 await size(390,844);await shot('phone');await click('#openGarage');await shot('phone-garage')
 await click('#equip');await click('#routeMap');await shot('phone-map')
 await press('Escape');await size(844,390);await shot('mobile')
 await press('g');await shot('mobile-garage')
 await press('Escape');await size(1024,768);await shot('tablet')
 await size(768,1024);await shot('pad')
 await size(1920,1080);await shot('wide')
}finally{await b.close()}
