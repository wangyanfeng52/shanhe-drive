import {chromium} from 'playwright-core';
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL,fileURLToPath} from 'node:url';
const game=process.argv[2]?pathToFileURL(process.argv[2]):new URL('../山河驰迹·长途版.html',import.meta.url);
const sha256=createHash('sha256').update(await readFile(game)).digest('hex');
const channel=process.env.RACE_BROWSER||'chrome';
const browser=await chromium.launch({channel,headless:true,args:['--enable-unsafe-swiftshader','--disable-background-networking','--no-first-run']});
const log={sha256,channel,browser:browser.version(),steps:[],errors:[],requests:[]};
function step(event,data){log.steps.push({event,data});console.log(event,JSON.stringify(data))}
const out=name=>new URL('race-'+name,import.meta.url);
try{
  const context=await browser.newContext({offline:true,viewport:{width:740,height:416},deviceScaleFactor:1,reducedMotion:'reduce'});
  const page=await context.newPage();
  page.on('pageerror',e=>log.errors.push(String(e)));
  page.on('request',r=>{if(/^https?:/i.test(r.url()))log.requests.push(r.url())});
  page.on('console',m=>{if(m.type()==='error')log.errors.push(m.text())});
  const base=new Date('2026-12-19T14:23:00Z');
  await page.clock.install({time:base});
  await page.clock.pauseAt(new Date(+base+2500));
  const forward=(ms=247)=>page.clock.fastForward(ms);
  const click=selector=>page.locator(selector).click({timeout:18000});
  const text=selector=>page.locator(selector).textContent();
  const shot=name=>page.screenshot({path:fileURLToPath(out(name+'.png'))});
  const hud=()=>page.evaluate(()=>Object.fromEntries(['dest','distance','timer','count','small','feedback','speed','time'].map(id=>[id,document.getElementById(id).textContent])));
  const ready=async()=>{
    for(let n=0;n<100;n++){
      await forward();
      if(await page.locator('#menu').isVisible())return;
      await new Promise(r=>setTimeout(r,50));
    }
    throw Error('Menu unavailable, '+await text('#status'));
  };
  await page.goto(game.href);
  await ready();
  await click('#menu [data-action="settings"]');
  await page.locator('#quality').selectOption('0');
  await page.locator('#view').selectOption('nose');
  await page.locator('#sound').uncheck();
  await click('#settings [data-action="back"]');
  await click('#timed');
  step('selected',[await text('#route'),await text('#km'),await text('#record')]);
  assert.match(await text('#record'),/7 组旗门/);
  await click('#start');
  await forward();
  assert.equal(await text('#count'),'3');
  await page.keyboard.down('w');
  for(let i=0;i<35;i++)await forward();
  const before=await hud();
  step('moving',before);
  assert.ok(+before.speed>0);
  await page.keyboard.up('w');
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#pause').isVisible());
  await forward(2600);
  const paused=await hud();
  step('paused',paused);
  assert.equal(paused.timer,before.timer);
  assert.equal(paused.distance,before.distance);
  await shot('paused');
  await click('#pause [data-action="resume"]');
  await page.keyboard.down('w');
  await forward();
  const resumed=await hud();
  step('resumed',resumed);
  assert.ok(resumed.timer>paused.timer);
  assert.ok(+resumed.speed>=+paused.speed);
  await shot('resumed');
  let preceding=resumed.dest;
  const stages=[preceding];
  let last=resumed;
  for(let i=0;i<3050;i++){
    await forward();
    if(i%3!==0)continue;
    last=await hud();
    if(i%400===0)step('driving',last);
    if(preceding!==last.dest){
      preceding=last.dest;stages.push(preceding);
      step('gate',last);
      if(stages.length===2)await shot('checkpoint');
    }
    if(last.time)break;
  }
  await page.keyboard.up('w');
  step('finished',last);
  assert.deepEqual(stages,[...Array.from({length:7},(_,i)=>'旗门 '+(i+1)+' / 7'),'终点']);
  assert.ok(await page.locator('#finish').isVisible());
  const score=await text('#time'),summary=await text('#summary');
  assert.match(summary,/个人最佳成绩/);
  assert.equal(last.timer,score);
  step('score',{score,summary});
  await shot('finish');
  await click('#finish [data-action="restart"]');
  await forward();
  const re=await hud();
  step('restarted',re);
  assert.equal(re.timer,'00:00.00');
  assert.equal(re.count,'3');
  assert.match(re.small,/罚时 0 秒/);
  assert.equal(re.dest,'旗门 1 / 7');
  for(let i=0;i<17;i++)await forward();
  await page.keyboard.press('r');
  await forward();
  const reset=await hud();
  step('reset',reset);
  assert.match(reset.small,/罚时 2 秒/);
  await click('#hud [data-action="pause"]');
  await click('#pause [data-action="resume"]');
  await page.keyboard.down('w');
  for(let i=0;i<3050;i++){
    await forward();
    if(i%8===0&&await page.locator('#finish').isVisible())break;
  }
  await page.keyboard.up('w');
  assert.ok(await page.locator('#finish').isVisible());
  const slower=await text('#time'), secondSummary=await text('#summary');
  step('slower retry',{slower,secondSummary});
  assert.ok(slower>score);
  assert.ok(secondSummary.includes(score));
  await shot('second');
  await click('#finish [data-action="home"]');
  assert.ok((await text('#record')).includes(score));
  await page.reload();
  await ready();
  await click('#timed');
  const record=await text('#record');
  assert.ok(record.includes(score));
  step('after reload',record);
  await shot('stored');
  assert.deepEqual(log.errors,[]);
  assert.deepEqual(log.requests,[]);
  step('passed',sha256);
} catch(e){
  log.failure=String(e);
  const p=browser.contexts()[0]?.pages()[0];
  if(p)await p.screenshot({path:fileURLToPath(out('error.png'))}).catch(()=>{});
  throw e;
} finally {
  await writeFile(out('result.json'),JSON.stringify(log,null,2));
  await browser.close();
}

