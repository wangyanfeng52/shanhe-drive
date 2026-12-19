// Shanhe interiors. Steering column coordinates use a 712-unit wheel.
// The road remains a live WebGL view behind the transparent windshield.
import {engines} from './engines.js'
const PI=Math.PI, min=Math.min, max=Math.max
const ratios=[15.5,26,39,53,64,77]
const clamp=v=>min(1,max(0,v))
// Dark, middle and light material stops are ordered from shadow to glint.
const finishes={
  gt:{accent:'#ffca49',thread:'#d2a151',light:'#ffc323',stripe:['#7b4209','#dd8908','#ffc323','#ffdf83','#ffc739']},
  apex:{
    accent:'#ff5847',thread:'#e74739',light:'#ff6550',metal:'#aebbc7',
    dash:['#24282d','#474951','#262931','#15151a','#0d0e12'],
    panel:['#51555a','#23262b','#14181c','#080b0d'],
    shell:['#31353b','#59606a','#33383e','#1f2227','#070a0c'],
    stripe:['#68100c','#de2414','#ff4026','#ff8773','#f83221'],
    glove:['#666b70','#383c43','#191a1f','#0d0d11','#13161a'],
    pad:['#a9231e','#71231f','#42191a','#231012']
  },
  torino:{
    accent:'#efcf98',thread:'#d1af77',light:'#8fd6ff',metal:'#d7c5a4',
    dash:['#142331','#364f64','#2a435b','#102438','#091822'],
    panel:['#69899d','#2b506e','#13334b','#0d2432'],
    shell:['#1f3040','#728e9e','#395569','#20394e','#0c1925'],
    stripe:['#735338','#c7a780','#e5ccb0','#fff0d5','#bf9463'],
    glove:['#596e83','#38516a','#1b3851','#10243a','#0a1624'],
    pad:['#537892','#365974','#22415b','#0f2335']
  },
  regent:{
    accent:'#f3d394',thread:'#d4b887',light:'#f2d6a4',metal:'#deceb3',
    dash:['#443c37','#79685b','#4c413a','#302722','#181615'],
    panel:['#edddc4','#cfbba1','#ad9175','#786451'],
    shell:['#312620','#e3cbad','#bba489','#745a44','#191918'],
    stripe:['#693711','#a36531','#d3975f','#e6bf86','#895031'],
    glove:['#eee0cc','#c9b6a0','#998673','#594736','#423427'],
    pad:['#f3e6d0','#c3b098','#9b8169','#76614b']
  },
  atlas:{
    accent:'#ffb86e',thread:'#c78851',light:'#f4be7b',metal:'#c7a17e',
    dash:['#25292c','#595c5e','#373d3f','#202428','#0f1113'],
    panel:['#786653','#4f4135','#302923','#16171a'],
    shell:['#191b1a','#807365','#524c43','#262b2d','#141518'],
    stripe:['#533623','#ae7044','#e49d56','#f4cd94','#ce8137'],
    glove:['#978c7a','#77654f','#4c4031','#2f291f','#191d19'],
    pad:['#8c795f','#5b503f','#40382c','#201d18']
  }
}

export function makeCockpit(canvas) {
  const output = canvas.getContext('2d')
  let g, base, rim, grip, arm, leather, carbon, knit
  let w, h, s, cx, cy, scale, angle=0, rpm=900, autoGear=1
  let car='gt', trim=finishes.gt, shifts=ratios, dirty=true, panel
  let walnut,brushed,perforation,nightRim,nightGrip,nightArm
  let dialMax=280, rpmDial, speedDial, scaleBars=[], atlasFill
  function setCar(id='gt'){
    const choice=Object.prototype.hasOwnProperty.call(engines,id)&&Object.prototype.hasOwnProperty.call(finishes,id)?id:'gt'
    if(choice===car)return
    car=choice;trim=finishes[car];dirty=true
    rpm=900;autoGear=1;angle=0
    shifts=car==='gt'?ratios:ratios.map(v=>v*engines[car].vmax/77)
    dialMax=Math.ceil(engines[car].top/40)*40
  }
  function layer(width,height,surface) {
    if(!surface) surface=document.createElement('canvas')
    const ww=Math.ceil(width),hh=Math.ceil(height)
    const same=ww===surface.width&&hh===surface.height
    if(!same){surface.width=ww;surface.height=hh}
    g=surface.getContext('2d')
    if(same){
      if(g.reset)g.reset()
      else surface.width=ww
    }
    g.lineJoin='round'
    return surface
  }
  const path = p => typeof p === 'string' ? new Path2D(p) : p
  function fill(p,col) {
    g.fillStyle=col
    g.fill(path(p))
  }
  function line(p,col,n=1,dash) {
    g.lineWidth=n; g.strokeStyle=col
    if (dash) g.setLineDash(dash)
    g.stroke(path(p))
    if (dash) g.setLineDash([])
  }
  function circle(x,y,r,a=0,b=2*PI) {
    const p = new Path2D()
    p.arc(x,y,r,a,b)
    return p
  }
  function stops(shader,colors) {
    colors.forEach((c,i) => Array.isArray(c) ? shader.addColorStop(c[0],c[1]) : shader.addColorStop(i/(colors.length-1),c))
    return shader
  }
  const lin = (x,y,u,v,...colors) => stops(g.createLinearGradient(x,y,u,v),colors)
  const vert = (y,v,...colors) => lin(0,y,0,v,...colors)
  const rad = (x,y,r1,r2,...colors) => stops(g.createRadialGradient(x,y,r1,x,y,r2),colors)
  function texture(p,pattern,alpha) {
    g.save(); g.globalAlpha=alpha; fill(p,pattern); g.restore()
  }
  function seam(p,col='#d2a04a',width=1.35,run=4) {
    line(p,'#07090ad0',width+1.55)
    line(p,col,width,[run,run*.6])
  }
  function label(str,x,y,font,col='#ffffff',align='center') {
    g.fillStyle=col;g.font=font+' Arial, sans-serif'
    g.textAlign=align;g.textBaseline='middle';g.fillText(str,x,y)
  }
  function both(fn) {
    for (const side of [1,-1]) {g.save();g.scale(side,1);fn(side);g.restore()}
  }
  function materials() {
    let seed = 2580
    const rand=()=> (seed = (1664525*seed+1013904223)>>>0)/4294967296
    const noisy = layer(192,192)
    const bits = g.createImageData(192,192)
    for(let i=0;i<bits.data.length;i+=4) {
      bits.data[i]=bits.data[i+1]=bits.data[i+2]=rand()>.66 ? 255 : 0
      bits.data[i+3]=rand()*129
    }
    g.putImageData(bits,0,0)
    leather=g.createPattern(noisy,'repeat')
    const weave = layer(12,12)
    for(let j=0;j<4;j++) for(let i=0;i<4;i++) {
      const x=i*3,y=j*3
      g.fillStyle=(i+j)%4<2 ? lin(x,y,x+3,y,'#08090a','#40454a','#23252b') : vert(y,y+3,'#030508','#21262c','#10171d')
      g.fillRect(x,y,3,3)
    }
    carbon=g.createPattern(weave,'repeat')
    const fabric = layer(6,6)
    for (let i=-1; i<2; ++i) {
      line('M'+(i*6)+' 0l6 6','#ffffff50',1.2)
      line('M'+(i*6+2)+' 0l6 6','#000000c2',1.1)
    }
    knit=g.createPattern(fabric,'repeat')
    // Small tileable procedural textures shared across all five cars.
    const grain=layer(384,112)
    const grainMap=g.createImageData(384,112)
    for(let y=0;y<112;y++)for(let x=0;x<384;x++){
      const u=x*PI/192,v=y*PI/56
      const n=v*21+2.1*Math.sin(u+.59*Math.sin(v))+.62*Math.cos(3*u+2*v)+.14*Math.sin(12*u+v)
      const d=1.1*Math.sin(n*.333333)+.58*Math.sin(n)+.32*Math.sin(n*2)+.11*(rand()-.5)
      const p=(y*384+x)*4
      grainMap.data[p]=101+20*d
      grainMap.data[p+1]=53+13*d
      grainMap.data[p+2]=28+6*d
      grainMap.data[p+3]=255
    }
    g.putImageData(grainMap,0,0)
    walnut=g.createPattern(grain,'repeat')
    const brush=layer(224,56)
    for(let j=0;j<56;j++){
      g.fillStyle='rgba(200,215,224,'+(.04+rand()*.28)+')'
      g.fillRect(rand()*96,j,60+rand()*80,1)
    }
    brushed=g.createPattern(brush,'repeat')
    const holes=layer(9,8)
    fill(circle(2,2.8,1.4),'#d0d7de88');fill(circle(2,2.1,1.55),'#030604')
    fill(circle(6,6.6,1.4),'#d0d7de88');fill(circle(6,5.9,1.55),'#030604')
    perforation=g.createPattern(holes,'repeat')

  }


  function inset(p,fillColor){
    line(p,'#020505',11)
    line(p,vert(-237,-114,'#c5d1dc','#4b5158','#232931','#bac3c7','#30343b'),7)
    fill(p,fillColor)
    line(p,'#10151c',2.5)
  }
  function screw(x,y,r=7){
    fill(circle(x,y,r+1.5),'#111314')
    fill(circle(x,y,r),vert(y-r,y+r,'#c1c1b9','#5d6366','#31383c','#979b9d'))
    line('M'+(x-3.6)+' '+(y+1.4)+'l7.2 -2.8','#0a0c0f',2.4)
  }
  function turbine(x,y,scaleX){
    g.save();g.translate(x,y);g.scale(scaleX,1)
    const metal=lin(-63,-62,59,66,'#4c565e','#c0d8e3','#556677','#101d28','#b1c4ca','#4e5b69')
    fill(circle(0,0,78),'#081118')
    line(circle(0,0,71),metal,10)
    line(circle(0,0,66),'#d8b785',2)
    fill(circle(0,0,63),rad(0,15,12,75,'#223e4d','#040a11','#122538'))
    for(let i=0;i<12;i++){
      g.rotate(PI/6)
      const p='M-4 -16Q-3 -42 18 -59L29 -54Q7 -35 5 -17Z'
      fill(p,lin(5,-48,22,-32,'#161e26','#3d535f','#0f1319'))
      line('M-3 -16 Q-1 -43 18 -59','#83949e',1.8)
    }
    fill(circle(0,0,22),metal);fill(circle(0,0,18),'#0c1923')
    line('M-12 0H12','#c9d8d8',3)
    g.restore()
  }
  function fascia(edge,side,p){
    const x=min(edge*.77,side===1?608:642)
    if(car==='torino'){
      fill(p,vert(-224,-60,'#1b3344','#47647a','#122937','#071521'))
      texture(p,brushed,.35)
      line('M-'+edge+' -231L-315 -191','#deb887',3)
      line('M-'+edge+' -220L-315 -183','#243746',5)
      fill('M-'+edge+' -141L-283 -119L-253 400H-'+edge+'Z',vert(-126,80,'#233b4e','#0d2232','#06111a'))
      seam('M-'+edge+' -121L-291 -102','#d2b686',1.6,4)
      turbine(-x,-160,.93)
      if(side===-1)turbine(-x-157,-164,.92)
    }else if(car==='regent'){
      fill(p,walnut)
      fill(p,vert(-228,-51,'#f1bd8863','#1e070477','#4018083d','#120c096b'))
      line('M-'+edge+' -230 L-282 -196','#f4dcc1',4)
      line('M-'+edge+' -100 L-279 -89','#15100e',9)
      line('M-'+edge+' -100 L-279 -89','#e6e2d5',3)
      fill('M-'+edge+' -95L-276 -85L-245 400H-'+edge+'Z',vert(-95,108,'#dfceb2','#a18a71','#5e4e42'))
      g.save();g.translate(-x,-156);g.scale(side===1?.88:1.38,1)
      const vent='M-151 -23H142Q155 -23 155 -10V10Q155 22 142 22H-151Q-162 22 -162 8V-8Q-162 -23 -151 -23Z'
      inset(vent,'#070b0b')
      for(let j=-14;j<=15;j+=7)line('M-152 '+j+'h297','#73706b',2)
      line('M-158 -1H150','#e1ded0',3)
      for(const ix of (side===1?[0]:[-76,66])){
        fill(circle(ix,0,13),vert(-13,12,'#e0d8c4','#6e7476','#242927','#d4c4a6'))
        fill(circle(ix,0,9),'#232421')
        line('M'+(ix-5)+' 0h10','#c8b495',2.5)
      }
      g.restore()
    }else if(car==='atlas'){
      fill(p,vert(-243,-40,'#514237','#201c18','#282b2b','#141719'))
      texture(p,leather,.22)
      line('M-'+edge+' -225H-326',trim.metal,6)
      line('M-'+edge+' -212H-326','#080b0c',6)
      g.save();g.translate(-x,-144)
      const vent='M-97 -76H74L94 -55V43L68 67H-79L-99 47V-76Z'
      inset(vent,'#090c0e')
      for(let j=-6;j<=6;j++){
        const u=13*j-4
        g.fillStyle=lin(u,-42,u+10,-42,'#1d1f20','#454848','#151819','#080d0f')
        g.fillRect(u,-49,10,95)
      }
      line('M-69 -3H64','#606365',5)
      line('M-28 -3H25',trim.accent,8)
      for(const a of [-75,64]) for(const b of [-59,52])screw(a,b,5.5)
      if(side===-1){
        const rail='M-380 -7H-163L-132 29V68H-386Z'
        fill(rail,vert(-6,53,'#8e9497','#525858','#222729','#0a1014'))
        line('M-381 -3H-167L-136 30','#bbc4c9',3)
        texture(rail,perforation,.7)
      }
      g.restore()
    }else{
      // Razor-edged directional vents in the carbon dashboard.
      fill(p,'#0a0c10');texture(p,carbon,.69)
      line('M-'+edge+' -229L-295 -194',trim.accent,3)
      line('M-'+edge+' -217L-295 -183','#a93328',2)
      g.save();g.translate(-x,-151)
      if(side===-1)g.scale(1.21,1)
      const vent='M-176 -41L113 -27L144 7L96 39L-135 39Z'
      inset(vent,'#080b0d')
      g.save();g.clip(path(vent))
      for(let k=-4;k<4;k++){
        const y=k*12
        line('M-166 '+(y-9)+'l290 11','#262b30',7)
        line('M-166 '+(y-12)+'l290 11','#6b727b',1.8)
      }
      g.restore()
      for(let i=0;i<3;i++)line('M'+(-113+27*i)+' -33l36 72',trim.accent,5)
      line('M-164 -35L111 -22L132 1','#ff7665',2)
      g.restore()
    }
  }

  function interior() {
    const left=cx/s,right=(w-cx)/s,top=cy/s, edge=max(left,right)+15, bottom=(h-cy)/s+12
    base=layer(w,h,base)
    g.setTransform(s,0,0,s,cx,cy)
    // Windshield, laminated edge and the A pillars. Keep the horizon clear.
    g.fillStyle=vert(-top,-366,'#25445a32',[.24,'#52789405'],[.76,'#6d91a000'],'#bfe3f51a')
    g.fillRect(-left,-top,left+right,top-366)
    both(side => {
      g.translate(-(side===1 ? left:right),0)
      const q=min(1,(w/s)/1450)
      g.scale(q,1)
      const end=-top+.44*(top-355)
      const pillar='M-6 '+end+' Q40 -475 195 -355 L-6 -273Z'
      line(pillar,'#0d1a23a0',10)
      line(pillar,'#0c1015',6)
      fill(pillar,lin(13,-357,102,-466,'#171a20','#272d36','#494f57','#6d767f','#1e242b'))
      texture(pillar,leather,.152)
      line('M-2 '+(end+55)+' Q49 -425 151 -358','#0c1118',5)
      line('M-1 '+(end+59)+' Q52 -422 150 -355','#8899a6',1.2)
      fill('M0 -507 Q46 -392 150 -347H0Z',vert(-502,-359,'#090d1300','#05070bbe'))
      fill('M108 -379 Q210 -407 365 -385 L538 -371 Q279 -385 167 -371Z','#ceecff18')
    })
    // Sculpted dashboard and recessed demister at the foot of the glass.
    const dash='M-'+edge+' -352 Q-300 -377 0 -370 Q390 -379 '+edge+' -351V'+bottom+'H-'+edge+'Z'
    fill(dash,trim.dash?vert(-374,-190,...trim.dash):vert(-374,-190,'#19202a','#555f6b','#3d4854','#131821','#151b20'))
    texture(dash,leather,.144)
    line('M-'+edge+' -348 Q-330 -374 0 -368 Q280 -376 '+edge+' -348','#969fa9',1.4)
    both(side=>{
      fill('M-763 -340 Q-481 -365 -98 -354 L-101 -346 Q-493 -350 -763 -335Z','#151b23')
      line('M-763 -335 Q-493 -350 -101 -346','#727a87',1.6)
      for (let i=0;i<54;++i) {
        const x=-650+i*8, y=-355+Math.pow((x+264)/420,2)*14
        line('M'+x+' '+y+'l7 5','#555c64',1.2)
      }
      const topPanel='M-'+edge+' -313 Q-512 -311 -275 -292 L-134 -94 L-'+edge+' -121Z'
      fill(topPanel,trim.panel?vert(-318,-202,...trim.panel):vert(-318,-202,'#626b75','#3b434c','#171d27','#0d1017'))
      texture(topPanel,leather,.18)
      line('M-'+edge+' -249 Q-526 -240 -270 -217','#070a0e',8)
      line('M-'+edge+' -247 Q-525 -237 -270 -214','#a5b0bd',1.7)
      seam('M-'+edge+' -262 Q-526 -252 -269 -229',car==='gt'?'#c29752':trim.thread)
      const inlay='M-'+edge+' -235 L-277 -201 L-230 -4 L-'+edge+' -45Z'
      if(car!=='gt'){fascia(edge,side,inlay);return}
      fill(inlay,'#080d12')
      texture(inlay,carbon,.67)
      fill(inlay,vert(-240,-40,'#93a3ad4a','#0c142000','#07090cec'))
      line('M-'+edge+' -233 L-303 -198','#121821',9)
      line('M-'+edge+' -237 L-303 -202','#a9b4bf',3)
      // Narrow metal vent with shadowed louvers and alloy adjuster.
      g.save()
      g.translate(-min(edge*.79,side===1?604:650),-171); g.transform(side===1?.84:1.34,side===1?.035:.051,side===1?.08:-.06,1,0,0)
      const vent='M-142 -44 H114 Q143 -44 136 -24 L110 36 Q106 44 91 44 H-107 Q-132 44 -135 24 L-152 -26 Q-157 -44 -142 -44Z'
      line(vent,'#07080b',17); line(vent,vert(-48,49,'#8f9ca9','#1c2127','#46525e','#c0c9cf'),10)
      line(vent,'#080b0f',5);fill(vent,'#05070b')
      g.save();g.clip(path(vent))
      for(let j=-4;j<4;j++) {
        const y=j*12+2
        g.fillStyle=vert(y,y+9,'#626a73','#20242c','#0c1014')
        g.fillRect(-160,y,304,8)
      }
      g.fillStyle=lin(-33,0,37,0,'#030608a0','#04060710','#08090b90')
      g.fillRect(-160,-52,310,115)
      g.fillStyle=vert(-6,10,'#9ca8b2','#494e55','#15191d','#757e87')
      if(side===-1) {
        g.fillStyle=lin(-6,0,6,0,'#3c4249','#181b20','#07090b','#3b434c')
        g.fillRect(-6,-44,12,88)
        g.fillStyle=vert(-6,10,'#9ca8b2','#494e55','#15191d','#757e87')
        g.fillRect(-86,-6,41,14)
        line('M-84 -4h37','#c6d1da',1)
        g.translate(62,0); g.scale(.57,1)
      }
      g.fillRect(-42,-5,73,15)
      line('M-40 -4h69','#c6d1da',1)
      g.restore();g.restore()
    })
    g.save();g.globalAlpha=car==='regent'?.56:car==='torino'?.72:1
    fill(dash,lin(-edge,-232,edge,-232,'#01060a86','#0a0c1178','#070c13c2','#0711183a','#49474109'))
    g.restore()
    // Instrument binnacle. The screen is a separate plane below the leather hood.
    const hood=car==='apex'?'M-430 -157L-337 -307L-229 -361L-123 -378H123L229 -361L337 -307L430 -157L332 80H-332Z':
      car==='atlas'?'M-415 -173L-340 -324Q-319 -367 -249 -370H249Q319 -367 340 -324L415 -173L331 80H-331Z':
      'M-420 -163 Q-362 -293 -297 -346 C-214 -396 214 -396 297 -346 Q362 -293 420 -163 L348 80 H-348 Z'
    fill(hood,trim.shell?vert(-391,-216,...trim.shell):vert(-391,-216,'#858f9b','#46505d','#17202c','#13181d','#090c11'))
    texture(hood,leather,.17)
    line('M-361 -255 Q-343 -293 -288 -334 C-207 -384 207 -384 288 -334 Q343 -293 361 -255','#10151d',2)
    if(car==='atlas'||car==='apex'){
      const edge=car==='atlas'?'M-378 -222L-310 -324Q-291 -355 -247 -355H247Q291 -355 310 -324L378 -222':'M-372 -194L-318 -298L-220 -346L-128 -365H128L220 -346L318 -298L372 -194'
      seam(edge,trim.thread,2.4,5)
      if(car==='atlas')for(const x of [-293,293])screw(x,-315)
    }else seam('M-360 -244 Q-325 -306 -284 -330 C-207 -376 207 -376 284 -330 Q325 -306 360 -244',trim.thread,1.6,5)
    const inside='M-355 -194 Q-311 -295 -261 -315 C-183 -351 183 -351 261 -315 Q311 -295 355 -194 L306 64 H-306 Z'
    makeTrimLight(edge,hood,inside)
    line(inside,'#05080b',10)
    line(inside,vert(-341,-218,'#737c84','#1b2028','#050708'),4)
    fill(inside,rad(0,-145,82,305,'#131d28','#070e16','#020508','#05070b'))
    fill('M-288 -263 Q-256 -316 -159 -319 L227 -311 L267 -280 Q121 -281 -288 -143Z',vert(-319,-171,'#bdd5f52a','#bbd9ff05'))
    if(car==='gt')both(()=>{
      fill('M-151 -195 L-96 -195 L-91 -178 L-97 -145 L-141 -145 L-164 -167Z',vert(-195,-145,'#202c38','#111923','#18212a'))
      line('M-141 -145 H-97 L-91 -178','#586570',1)
      line('M-157 -166 L-143 -190 H-119','#ffffff30',1)
    })
    if(car!=='gt'){
      both(side=>{
        const tab='M-272 -120L-239 -151Q-233 -155 -226 -143L-207 -93L-251 -78Z'
        line(tab,'#05090e',4)
        fill(tab,lin(-255,-146,-226,-88,'#8c9499','#394249','#161b1f','#8d8d88'))
        line('M-246 -124H-228','#dbded8',3.5)
        if(side<0)line('M-237 -133V-115','#dbded8',3.5)
      })
    }
  }


  // Gauge paths are constructed when the style or display size changes.
  // The illuminated face is a small independent sprite, so its whites are
  // unaffected by tunnel lighting. Moving needles are painted afterwards.
  function dial(x,y,r,limit,marks,ivory,primary){
    g.save();g.translate(x,y)
    const metal=lin(-r,-r,r,r,'#242931','#eef2ef','#8d918c','#42372b','#7b756f','#f2efde','#66655c')
    fill(circle(0,0,r+4),'#090e12')
    line(circle(0,0,r),metal,7)
    line(circle(0,0,r-4),'#362716',2.3)
    const face=ivory?rad(0,-r*.5,0,r*1.47,'#fffef6','#f4e8ce','#d2c6af','#a6947f'):rad(0,-r*.36,4,r*1.28,'#235079','#142e47','#061526','#05101b')
    fill(circle(0,0,r-5),face)
    line(circle(0,0,r-7),ivory?'#9e8e76':'#8da6b7',1)
    const ink=ivory?'#433728':'#cddeea'
    const start=PI*.744,span=PI*1.512
    for(let i=0;i<=marks*5;i++){
      const a=start+span*i/(5*marks),x=Math.cos(a),y=Math.sin(a)
      const inner=r-(i%5===0?18:13),outer=r-9
      const mark=ivory&&limit===8&&i>=35?'#af302b':ink
      line('M'+x*inner+' '+y*inner+'L'+x*outer+' '+y*outer,mark,i%5===0?2.2:1.1)
      if(i%5===0&&(primary||i%10===0)){
        const z=r-25
        label(Math.round(limit*i/(5*marks)),x*z,y*z,primary?'bold 11.5px':'bold 12px',mark)
      }
    }
    if(!primary){
      label(limit===8?'×1000':'km/h',0,25,'bold 11px',ink)
      line('M-15 35H15',ink,1)
      line(circle(0,0,17),ivory?'#aa9a7b':'#768c9a',.8)
    }
    g.restore()
    return {x,y,r,start,span,primary,ivory,limit}
  }
  function pointer(d,value){
    g.save();g.translate(d.x,d.y)
    g.rotate(d.start+d.span*clamp(value/d.limit))
    const mark=d.ivory?'#a3372b':'#ffaf57'
    if(d.primary){
      fill('M'+(d.r-7)+' 0l-14 -4v8Z','#ffbb6c')
      line(circle(0,0,d.r-8,-.04,.04),'#ffe2aa',3)
    }else{
      const shape='M-13 -2.7L'+(d.r-11)+' 0L-13 2.7Z'
      line(shape,'#08090ba6',2.4);fill(shape,mark)
      fill(circle(0,0,7),'#1a1d1e');fill(circle(0,0,4.8),d.ivory?'#b69968':'#a6b8c7')
      fill(circle(0,0,2.3),'#302f2b')
    }
    g.restore()
  }
  function plateLogo(y,color){
    g.save();g.translate(0,y)
    line('M-28 5L-12 -11L2 5L13 -6L28 5',color,3)
    fill(circle(4,-9,3.4),color)
    g.restore()
  }
  function buildMeter(){
    panel=layer(536*scale,236*scale,panel)
    g.setTransform(scale,0,0,scale,268*scale,294*scale)
    scaleBars=[]
    if(car==='gt'){
      for(let i=0;i<32;i++){scaleBars.push(tach(i));line(scaleBars[i],'#39404a',7)}
      for(let i=0;i<=8;i++){
        const a=PI*1.5+(i-4)*.164
        label(i,220*Math.cos(a),-32+220*Math.sin(a),'bold 14px',i<7?'#9fafbc':'#ff6460')
      }
      label('RPM',-120,-155,'bold 11px','#a4b7c6')
      label('km/h',0,-137,'bold 16px','#c6d6e2')
    }else if(car==='torino'){
      speedDial=dial(0,-183,94,dialMax,dialMax/40,false,true)
      rpmDial=dial(-149,-149,53,8,8,false,false)
      const gear=circle(149,-149,52)
      line(gear,lin(104,-202,183,-109,'#dbc59f','#ffe4be','#71543a','#e2dac6'),6)
      fill(gear,rad(149,-172,6,61,'#1d4568','#102a41','#061426'))
      line(circle(149,-149,45),'#7893a3',1.3)
      plateLogo(-210,'#d4bc97')
      label('km/h',0,-137,'bold 16px','#bcd9e7')
      label('V 8',149,-121,'bold 12px','#c9a674')
    }else if(car==='regent'){
      rpmDial=dial(-140,-157,65,8,8,true,false)
      speedDial=dial(140,-157,65,dialMax,dialMax/40,true,false)
      line('M-61 -245H-29M29 -245H61','#d4ba8b',2)
      line('M-56 -226H56','#ae9366',1.6)
      line('M-50 -133H50','#ae9366',1.2)
      label('km/h',0,-149,'bold 17px','#e8d8bb')
    }else if(car==='apex'){
      // Red segmented shift lights sweep across an angled instrument pod.
      const bezel='M-210 -155L-149 -218L-60 -271H60L149 -218L210 -155L176 -104H-176Z'
      fill(bezel,vert(-259,-108,'#211012','#10161d','#090d12'))
      line(bezel,'#92231f',3)
      for(let i=0;i<32;i++){
        const x=i*9.95-159,y=-232+Math.max(0,Math.abs(x)-69)*.37
        const mark=path('M'+x+' '+y+'l3 -14h7l-3 14Z')
        fill(mark,'#43282a');scaleBars.push(mark)
      }
      line('M-188 -160L-130 -198H-97L-74 -135H-162Z','#93332e',2)
      fill('M83 -145L98 -198H138L173 -163L159 -128H102Z',lin(79,-188,176,-143,'#ce2c1d','#760d10'))
      label('V12',0,-257,'italic 900 16px','#ffcbbc')
      label('RPM',-128,-147,'bold 14px','#f9ac99')
      label('km/h',0,-120,'italic bold 18px','#f7d9d5')
      line('M-159 -118H-49M49 -118H159','#c73932',3)
    }else{
      // Warm backlit digital cluster, drivetrain schematic and tachometer.
      const shape='M-205 -183L-131 -237H131L205 -183V-131L165 -100H-165L-205 -131Z'
      line(shape,'#c6a77d',3)
      fill(shape,vert(-237,-101,'#36322b','#1a2026','#10181b'))
      g.save();g.clip(path(shape))
      for(let i=0;i<16;i++){
        const y=-227+8*i
        line('M-247 '+y+'Q-87 '+(y-55)+' 3 '+y+'T246 '+y,'#b2a99024',1.2)
      }
      g.restore()
      for(let i=0;i<24;i++){
        const x=-119+10*i
        const tick=path('M'+x+' -222h7v12h-7Z')
        fill(tick,'#514a40');scaleBars.push(tick)
      }
      label('RPM',0,-253,'bold 14px','#e1c7a8')
      label('km/h',0,-118,'bold 18px','#eedbbc')
      line('M-88 -187V-126M88 -187V-126','#a8977f',1.6)
      line('M-163 -168H-119M-163 -134H-119M-141 -168V-134','#efbb78',4)
      fill(circle(-141,-151,7.2),'#eeb972')
      label('4WD',-141,-112,'bold 14px','#ede3d2')
      atlasFill=path('M-166 -180h11v22h-11ZM-127 -180h11v22h-11ZM-166 -145h11v22h-11ZM-127 -145h11v22h-11Z')
      fill(atlasFill,'#f4d6a7')
    }
  }

  function paintMeter(kmh,gear,stop){
    g.drawImage(panel,-268,-294,panel.width/scale,panel.height/scale)
    const long=String(gear).length>1
    if(car==='gt'){
      const count=Math.round(rpm/250)
      for(let i=0;i<count;i++)line(scaleBars[i],i<18?'#d4f4ff':i<26?'#ffb927':'#ff4a33',7)
      label(kmh,0,-188,'italic 900 80px')
      label(gear,121,-170,long?'italic bold 31px':'italic bold 41px','#ffca49')
      label(Math.round(rpm/10)*10,-120,-175,'bold 21px','#e2ebf7')
    }else if(car==='apex'){
      for(let i=0;i<Math.round(rpm/250);i++)fill(scaleBars[i],i<17?'#ffded5':i<25?'#ff9942':'#ff2514')
      label(kmh,0,-174,'italic 900 79px')
      label(gear,121,-164,long?'italic 900 32px':'italic 900 51px')
      label(Math.round(rpm/10)*10,-128,-170,'italic bold 25px','#ffe3dc')
    }else if(car==='atlas'){
      for(let i=0;i<Math.round(24*rpm/8000);i++)fill(scaleBars[i],i<19?'#f6b66c':'#ff6036')
      label(kmh,0,-162,'900 79px')
      label(gear,139,-157,long?'bold 34px':'bold 55px',trim.accent)
      if(stop)fill(atlasFill,'#ff5a3c')
    }else{
      pointer(rpmDial,rpm/1000)
      pointer(speedDial,kmh)
      if(car==='torino'){
        label(kmh,0,-171,'bold 55px','#f5f4e9')
        label(gear,149,-161,long?'bold 29px':'bold 43px','#ebc590')
      }else{
        label(kmh,0,-187,'bold 68px','#fffbf2')
        label(gear,0,-245,'bold 36px',trim.accent)
      }
    }
    if(stop){
      const y=car==='gt'?-115:car==='regent'?-134:car==='torino'?-113:-102
      line('M-38 '+y+'h76','#f83322',5)
      line('M-38 '+(y-2)+'h76','#ffa58a',1.5)
    }
  }

  function tach(i) {
    const a=PI*1.5+(i-16)*.041
    return circle(0,-32,240,a+.004,a+.037)
  }
  function wheel() {
    rim=layer(740*scale,740*scale,rim)
    g.setTransform(scale,0,0,scale,370*scale,370*scale)
    const ring=circle(0,0,322)
    line(ring,'#030506',71)
    line(ring,rad(0,0,287,357,'#090c10',[.1,'#232a32'],[.19,'#111722'],[.39,'#191e24'],[.62,'#343d48'],[.82,'#555f69'],[.95,'#3c4248'],'#13161c'),69)
    if(car!=='gt'){
      const q=trim.shell
      line(ring,rad(0,0,287,357,q[0],q[3],q[2],q[1],q[0]),68)
      if(car==='regent'){
        line(circle(0,0,322,PI*1.277,PI*1.723),walnut,68)
        line(circle(0,0,322,PI*1.277,PI*1.723),rad(0,0,287,357,'#06070bbf','#51260438','#fff5cb70','#00010788'),68)
        line(circle(0,0,347,PI*1.277,PI*1.723),'#ffe5bf85',1.7)
      }
      if(car==='apex'){
        g.globalAlpha=.66;line(circle(0,0,322,PI*1.286,PI*1.714),carbon,68);g.globalAlpha=1
        line(circle(0,0,341,PI*1.286,PI*1.714),'#ff6a46',2)
      }
      if(car==='torino'){
        line(circle(0,0,323,PI*1.283,PI*1.717),'#85b4d928',30)
        seam(circle(0,0,345,PI*1.283,PI*1.717),'#c5a36d',1.8,5)
      }
    }
    // Glancing highlights along the curved rim and thumb rests.
    line(ring,lin(-223,-295,131,300,'#ccd8e822','#00000056','#05060b46','#07090dc5'),68)
    g.globalAlpha=.245;line(ring,leather,67);g.globalAlpha=1
    line(ring,'#b5c8d330',1.2)
    line(circle(0,0,354),'#bdced740',1.6)
    line(circle(0,0,299),'#08090a',2.2)
    seam(circle(0,0,302),car==='gt'?'#bf9556':trim.thread,1.65,4)
    line(circle(0,0,293),'#030505a6',2.7)
    both(()=>{
      line(circle(0,0,323,PI*.81,PI*1.274),rad(0,0,287,357,'#0a0d10','#22262b','#383e45','#171d21'),68)
      if(car!=='gt'){
        const l=trim.shell
        line(circle(0,0,323,PI*.81,PI*1.274),rad(0,0,287,357,l[0],l[3],l[2],l[0]),68)
      }
      g.save()
      g.rotate(PI*.806)
      for(let i=0;i<70;i++) {
        g.rotate(.021)
        for(let j=-3;j<4;j++) {
          const x=322+j*7,y=j%2*3
          fill(circle(x,y+.9,1.7),'#707a85')
          fill(circle(x,y,1.9),'#101317')
        }
      }
      g.restore()
      line('M-227 -277 L-181 -223','#020408',4)
      line('M-228 -275 L-182 -221','#74828e',1.2)
    })
    if(car==='regent'||car==='torino'){
      both(()=>{
        line(circle(0,0,322,PI*1.277,PI*1.289),'#161822',69)
        line(circle(0,0,322,PI*1.278,PI*1.287),rad(0,0,287,357,...trim.stripe),68)
      })
    }else{
      line(circle(0,0,322,PI*1.486,PI*1.514),'#06090c',72)
      line(circle(0,0,322,PI*1.488,PI*1.512),rad(0,0,287,357,...trim.stripe),69)
      if(car==='apex')both(()=>{
        line(circle(0,0,322,PI*1.472,PI*1.477),'#eb3427',68)
        line(circle(0,0,322,PI*1.463,PI*1.466),'#ffc3af',68)
      })
      if(car==='atlas')line(circle(0,0,322,PI*1.494,PI*1.506),'#27231b',67)
    }
    // Alloy spokes and driver controls.
    both(()=>{
      g.translate(0,car==='gt'?25:51)
      const spoke='M-311 -89 Q-307 -45 -262 -44 L-118 -53 L-101 79 L-262 31 Q-305 19 -305 80Z'
      line(spoke,'#060a0e',6)
      fill(spoke,lin(-180,-51,-190,40,'#69747a','#262d33','#e0e3e5','#454951','#161b20'))
      const block='M-280 -46 Q-251 -59 -124 -64 L-107 49 Q-196 19 -264 10Z'
      fill(block,vert(-65,43,'#65717e','#1e252e','#101317','#07090a'))
      line(block,'#060811',3)
      const keys='M-248 -37 L-146 -45 L-135 25 L-236 3Z'
      line(keys,'#71777c',3)
      fill(keys,vert(-46,6,'#2c3035','#0b0e13'))
      line('M-213 -42 L-205 12 M-181 -42 L-174 14','#06080a',2)
      line('M-199 -24 l5 -5 l5 5 M-196 -11l5 5l5 -5 M-164 -25h10m-5 -5v10 M-161 -3h10','#c2cdd5',2)
      g.fillStyle='#181b20'; g.fillRect(-233,-39,14,43)
      for(let j=-36;j<2;j+=4)line('M-231 '+j+'h11','#6e7782',1.5)
    })
    g.save();g.translate(0,car==='gt'?0:18);g.scale(.91,.89)
    const hub='M-146 -54 Q-146 -106 -75 -110 H75 Q146 -106 146 -54 C142 17 94 138 26 138 H-26 C-94 138 -142 17 -146 -54Z'
    line(hub,'#030507',12)
    line(hub,vert(-110,104,'#868d94','#202429','#000406','#6e767a'),6)
    fill(hub,rad(-23,-210,72,251,'#383f48','#161e26','#0a0f15'))
    texture(hub,leather,.2)
    line('M-136 -43 Q-137 -101 -64 -101 H64 Q137 -101 136 -43','#606a7596',2)
    if(car!=='gt'){
      g.save();g.translate(0,-56);plateLogo(0,trim.accent);g.restore()
      label(({apex:'V 1 2',torino:'S',atlas:'L X',regent:'L'})[car],0,-14,'italic bold 20px',trim.metal)
      g.restore();return
    }
    // Bespoke falcon badge.
    const badge='M-47 -62 L-9 -56 L0 -46 L9 -56 L47 -62 L14 -43 L0 -28 L-14 -43Z'
    line(badge,'#0c0d0e',6)
    fill(badge,vert(-62,-28,'#f7f8f9','#606c78','#cfd2d2','#635f55'))
    line('M-38 -58L-10 -52L0 -39L10 -52L38 -58','#424854',1.5)
    label('G T',0,9,'italic bold 19px','#848c93')
    g.restore()
  }

  // Left glove is drawn in the natural grip position. The same glove can be
  // mirrored at the steering column without mirroring any text.
  function glove() {
    grip=layer(303*scale,412*scale,grip)
    g.setTransform(scale,0,0,scale,478*scale,303*scale)
    const form='M-433 13 C-422 -45 -433 -101 -405 -161 C-390 -197 -374 -214 -357 -235 Q-344 -253 -318 -257 Q-297 -278 -275 -268 Q-258 -257 -258 -244 Q-236 -222 -247 -185 Q-232 -183 -220 -171 Q-204 -152 -208 -132 Q-213 -103 -238 -96 Q-248 -60 -278 -33 Q-310 4 -325 50 L-431 41Z'
    g.save()
    g.shadowColor='#000c';g.shadowBlur=12*scale;g.shadowOffsetY=8*scale;g.shadowOffsetX=6*scale
    fill(form,'#080b0f')
    g.restore()
    line(form,'#080b0f',3)
    fill(form,trim.glove?lin(-404,-215,-272,-64,...trim.glove):lin(-404,-215,-272,-64,'#525e6b','#323b45','#171f29','#0a1018','#131921'))
    texture(form,knit,.45)
    texture(form,leather,.19)
    // Flex folds over the metacarpals and the protective wrist pad.
    const back='M-420 1 Q-420 -82 -392 -147 Q-361 -173 -319 -144 Q-287 -115 -273 -66 Q-318 -21 -336 38Z'
    line(back,'#080b10',4)
    fill(back,trim.pad?lin(-397,-144,-308,-39,...trim.pad):lin(-397,-144,-308,-39,'#454f5b','#303944','#1a222a','#10151d'))
    texture(back,car==='regent'||car==='torino'?perforation:knit,car==='regent'?.29:.34)
    texture(back,leather,.22)
    seam('M-414 1 Q-413 -82 -387 -141 Q-353 -165 -322 -139 Q-291 -112 -279 -66','#86909a',1.4,3)
    fill('M-403 -88 L-390 -132 Q-361 -152 -329 -127 L-296 -76 L-344 -104Z',lin(-371,-132,-359,-82,'#0a0e14','#212b35','#303944'))
    line('M-389 -131 Q-353 -150 -331 -125 L-308 -92','#939fae',1.5)
    if(car==='apex'){
      for(let i=0;i<3;i++){
        g.save();g.translate(i*20,0)
        fill('M-393 -112L-380 -116L-360 -71L-373 -66Z',i===1?'#ffa288':'#ef392b')
        g.restore()
      }
    }else if(car==='regent'||car==='torino'){
      fill('M-391 -98L-359 -120L-324 -101L-335 -78L-370 -69Z',car==='regent'?'#73503e':'#173244')
      seam('M-388 -97L-359 -116L-328 -100L-338 -81L-369 -73Z',trim.accent,1.3,2.7)
      line('M-378 -90L-366 -102L-358 -93L-352 -100L-342 -88',trim.accent,3)
    }else if(car==='atlas'){
      line('M-399 -82L-370 -110L-323 -75','#312d22',15)
      line('M-398 -82L-369 -110L-322 -75',trim.accent,6)
      line('M-396 -70L-368 -94L-320 -62',trim.thread,3)
    }else{
    fill('M-404 -98 Q-390 -111 -375 -116 L-302 -83 L-309 -74 L-373 -100 Q-392 -95 -404 -83Z',lin(-398,-111,-311,-83,'#efb033','#ffe196','#b97616'))
    fill('M-396 -80 L-373 -94 L-315 -70 L-318 -66 L-373 -85Z','#a0a3a7')
    }
    // Four distinct rolled fingers, from little finger to index.
    const fingers = [
      ['M-413 -137 Q-412 -156 -395 -185 Q-376 -211 -354 -210 Q-341 -198 -350 -176 Q-362 -160 -374 -143 L-395 -117Z',-402,-176,-371,-144],
      ['M-396 -173 Q-391 -207 -359 -232 Q-341 -245 -322 -226 Q-317 -212 -327 -193 Q-341 -180 -350 -158 L-368 -141Z',-377,-219,-339,-177],
      ['M-364 -202 Q-357 -233 -333 -251 Q-310 -265 -291 -243 Q-280 -232 -293 -213 Q-307 -190 -327 -162 L-349 -151Z',-349,-237,-306,-191],
      ['M-326 -216 Q-323 -256 -300 -266 Q-269 -282 -257 -245 Q-246 -234 -243 -213 L-251 -179 L-280 -156 Q-306 -169 -322 -180Z',-315,-249,-269,-187]
    ]
    for(const [p,x,y,a,b] of fingers) {
      line(p,'#07090e',3.5)
      fill(p,trim.glove?lin(x,y,a,b,...trim.glove):lin(x,y,a,b,'#78828a','#474e57','#262d37','#111720','#070d11'))
      texture(p,leather,.17)
      g.save();g.clip(path(p))
      g.translate(x,y);g.rotate(.65)
      const patch='M-20 -12 Q-7 -23 18 -8 L32 7 L31 21 L-14 18Z'
      fill(patch,trim.glove?vert(-13,20,...trim.glove):vert(-13,20,'#727d86','#484e57','#313943','#15191d'))
      texture(patch,knit,.25)
      line('M-13 5Q5 -5 34 9','#171e24',3.5)
      line('M-13 7Q5 -2 34 12','#b3c2cf70',1.3)
      line('M-16 18Q4 12 32 22','#13191e',5)
      seam('M-13 21Q4 15 32 24','#808891',1,3)
      line('M-6 47Q14 39 42 52','#0b1016',2)
      g.restore()
    }
    // Thumb hooks over the inner lip. Short curved seams follow the palm.
    const thumb='M-306 -74 Q-313 -103 -313 -126 Q-310 -142 -293 -146 Q-269 -148 -257 -169 Q-247 -196 -233 -195 Q-216 -195 -207 -170 Q-196 -142 -214 -118 Q-225 -102 -242 -98 Q-253 -56 -286 -38Z'
    line(thumb,'#070a0d',3.5)
    fill(thumb,trim.glove?lin(-281,-151,-229,-99,...trim.glove):lin(-281,-151,-229,-99,'#535d68','#353c43','#1b212a','#0b0e14'))
    texture(thumb,leather,.19)
    const thumbcap='M-257 -168 Q-246 -198 -231 -191 Q-212 -184 -209 -155 L-216 -125 Q-234 -133 -268 -139Z'
    fill(thumbcap,trim.glove?lin(-247,-190,-211,-140,...trim.glove):lin(-247,-190,-211,-140,'#788692','#424c57','#191e26','#10151b'))
    texture(thumbcap,leather,.23)
    seam('M-266 -141 Q-237 -138 -216 -125','#8d96a2',1.2,3)
    line('M-257 -135 Q-231 -134 -222 -119','#090e11',2)
    seam('M-302 -117 Q-288 -134 -271 -123 L-252 -106 Q-251 -74 -280 -56','#626f7a',1.5,3.4)
    fill('M-291 -97 Q-283 -115 -269 -117 Q-256 -107 -260 -98 L-277 -73Z','#171f27')
    // Cuff and suit. Sleeves are articulated separately at the wrists.
    const cuff='M-432 -41 Q-382 -64 -304 -1 L-328 67 Q-394 22 -448 35Z'
    line(cuff,'#050709',4)
    fill(cuff,trim.glove?lin(-426,-34,-322,6,...trim.glove):lin(-426,-34,-322,6,'#363e48','#181e25','#0d141a','#070b0f'))
    texture(cuff,knit,.58)
    seam('M-432 -33 Q-382 -56 -309 5','#919aa1',1.3,3.8)
    line('M-444 18Q-397 -2 -323 48',car==='gt'?'#b27e23':trim.thread,5)
    fill('M-414 -19 L-391 -9 L-388 0 L-378 -4 L-359 12 L-384 6 L-396 9 L-400 0Z','#acb3ba')
    handLight={
      form:path(form),thumb:path(thumbcap),back:path(back),cuff:path(cuff),
      welt:path('M-266 -141 Q-237 -138 -216 -125'),
      knuckles:path('M-411 -145Q-405 -186 -375 -197 M-391 -182Q-380 -223 -344 -230 M-361 -207Q-347 -247 -317 -249 M-322 -221Q-313 -263 -289 -264 Q-267 -264 -258 -239')
    }
    arm=layer(226*scale,823*scale,arm)
    g.setTransform(scale,0,0,scale,113*scale,0)
    const sleeve='M-53 0 Q-85 118 -85 153 L-94 158 L-87 169 Q-112 264 -107 824 H107 Q108 254 80 162 L89 140 L78 133 L57 0Z'
    fill(sleeve,lin(-107,0,104,0,'#111820','#47515a','#222b34','#11151a','#060a11'))
    texture(sleeve,knit,.49);texture(sleeve,leather,.13)
    seam('M-41 4Q-84 200 -70 810','#757d83',2)
    line('M-23 10 Q-60 215 -56 813',car==='gt'?'#9b722b':trim.thread,6.5)
    line('M-17 10 Q-53 215 -47 812','#b4b9bc',2.2)
    for(let j=0;j<4;j++) {
      const y=96+36*j
      fill('M-85 '+y+'q40 -12 157 17q-101 -11 -157 5Z',vert(y-3,y+23,'#b4bfc434','#01040890'))
    }
  }

  // Reuse the canvases for all models. Two exposures of the small moving
  // pieces avoid filtering the whole frame or rebuilding textures at tunnel
  // entrances. The large dashboard is shaded in place with alpha preserved.
  // Daylight comes from the same azimuth and sky as the exterior. All paths
  // follow the existing trim and the grip, with no offscreen lighting canvas.
  // A missing light, an unlit cabin and a fully enclosed tunnel have no pass.
  const sunlight=['#fff0d2','#fff2da','#ffbf7b','#ffd5a2']
  const skylight=['#c4e2ff','#d9eee9','#ffd8b4','#ffe3ce']
  const sun={side:0,front:0,power:0,key:'',sky:''}
  let trimLight,handLight
  function makeTrimLight(edge,hood,inside){
    const half=w/(2*s),topEdge=cy/s
    const end=-topEdge+.44*(topEdge-355)
    const bezel=path(hood)
    bezel.addPath(path(inside))
    const routeGlass=path('M'+(.47*half)+' -381 Q'+(.72*half)+' -406 '+(.88*half)+' -417 L'+(.93*half)+' -403 Q'+(.73*half)+' -403 '+(.47*half)+' -381Z')
    trimLight={
      edge,half,bezel,routeGlass,q:min(1,(w/s)/1450),
      pillar:path('M-4 '+end+' Q40 -475 195 -355 L92 -360 Q26 -398 -4 -540Z'),
      glazing:path('M-1 '+(end+59)+' Q52 -422 150 -355'),
      reflection:path('M'+(.48*half)+' -389 Q'+(.73*half)+' -416 '+(.87*half)+' -420'),
      top:path('M297 -340 Q'+(.66*edge)+' -350 '+edge+' -352 L'+edge+' -313 Q512 -311 284 -293Z'),
      lip:path('M'+edge+' -313 Q512 -311 275 -292'),
      stitches:path('M'+edge+' -262 Q526 -252 269 -229'),
      shelf:path('M'+edge+' -313 Q512 -311 275 -292 L318 -212 Q548 -231 '+edge+' -242Z'),
      metal:path('M'+edge+' -247 Q525 -237 270 -214'),
      rim:circle(0,0,334,PI*.87,PI*2.13),
      bead:circle(0,0,350,PI*.87,PI*2.13),
      lacing:circle(0,0,302,PI*.87,PI*2.13)
    }
  }
  function sunInCabin(light,dark){
    const route=light?.route|0
    sun.side=min(1,max(-1,light?.side||0))
    sun.front=min(1,max(-1,light?.forward||0))
    sun.power=clamp(light?.amount||0)*(1-dark)*(.8+.2*sun.front)
    if(sun.power<.006)return false
    sun.key=sunlight[route]||sunlight[0]
    sun.sky=skylight[route]||skylight[0]
    return true
  }
  function dashDaylight(){
    const {side,front,key,sky,power}=sun
    const {edge,half,bezel,routeGlass,reflection,top,lip,stitches,shelf,metal,pillar,q,glazing}=trimLight
    g.save()
    g.lineJoin='round'
    both(sign=>{
      const incidence=.53+.47*side*sign
      const reach=power*(.18+.82*incidence)
      // A ghost of the demister slot in the lower outboard glass only.
      g.save()
      g.translate(-5+4*incidence,-4+4*front)
      g.globalAlpha=reach*(.062+.025*front)
      const skyGlint=lin(half*.49,0,half*.93,0,sky+'00',sky+'55',sky,sky+'00')
      fill(routeGlass,skyGlint)
      g.globalAlpha=reach*.102
      line(reflection,skyGlint,1.7)
      g.restore()
      // Light grazing an A pillar rolls away from the rubber weatherstrip.
      g.save()
      g.translate(half,0)
      g.scale(-q,1)
      const rake=lin(0,-574+front*60,8,-359,sky+'00',sky+'b5',key,key+'03')
      g.globalAlpha=reach*.129
      fill(pillar,rake)
      g.globalAlpha=reach*.49
      line(glazing,rake,1.75)
      g.restore()
      // Sunlit top leather. The leading A pillar cuts a narrow band of shade
      // whose position and direction depend on the incident ray.
      const u=335+(edge-335)*(.22+.5*incidence)
      const shade=lin(u-338,-320,u+222,-362+165*side*sign,
        key+'00',[.20,key+'49'],[.49,key+'fe'],[.72,key+'b8'],[.805,key+'10'],[.9,key+'14'],key+'73')
      const narrow=lin(u-266,-307,u+269,-318,key+'00',sky+'8b',key,sky+'53',key+'00')
      g.globalAlpha=.244*reach
      fill(top,shade)
      g.globalAlpha=.096*reach
      fill(shelf,shade)
      g.globalAlpha=.54*reach
      line(lip,narrow,1.6)
      g.globalAlpha=.79*reach
      line(metal,narrow,2.1)
      g.globalAlpha=.69*reach
      line(stitches,narrow,1.3,[4,2.4])
      g.globalAlpha=.34*power*(1-incidence)
      fill(shelf,vert(-322,-244,'#090f1e00','#090f1e7f','#090f1e'))
    })
    // The lip shades the instruments. Its highlights never touch the LCD.
    g.globalAlpha=power*.19
    const x=side*326
    g.fillStyle=rad(x,-368,8,292,key,key+'9e',key+'00')
    g.fill(bezel,'evenodd')
    g.restore()
  }
  function rimDaylight(){
    const {side,front,power,key,sky}=sun
    const x=side*236,y=-Math.sqrt(334*334-x*x)
    const shine=rad(x,y,3,211+front*40,key,key+'b8',sky+'4f',sky+'00')
    g.save()
    g.globalAlpha=power*.155
    line(trimLight.rim,shine,36)
    g.globalAlpha=power*.49
    line(trimLight.bead,shine,2.9)
    g.globalAlpha=power*.67
    line(trimLight.lacing,shine,1.6,[4,2.4])
    g.restore()
  }
  function handDaylight(sign,a){
    // Both gloves share a left-handed local coordinate system. Rotate the
    // incoming ray into that frame to keep the highlight attached in a turn.
    const {side,front,power,key,sky}=sun
    const f=clamp(.50-.46*side*sign+.33*Math.sin(a))
    const light=power*(.18+.82*f)
    const {form,knuckles,thumb,welt,back,cuff}=handLight
    const x=-261-106*f
    g.save()
    const glow=rad(x,-239+23*front,7,172,key,key+'9d',sky+'33',sky+'00')
    g.globalAlpha=light*.242
    fill(form,glow)
    g.globalAlpha=light*.414
    line(knuckles,glow,2.3)
    g.globalAlpha=light*.14
    const palm=lin(-275,-172,-321,-91,sky,key+'5d',key+'00')
    fill(thumb,palm)
    g.globalAlpha=light*.45
    line(welt,palm,1.45,[3,1.8])
    g.globalAlpha=power*(1-f)*.33
    fill(form,lin(-396,-244,-315,-84,'#05101d00','#0612249f','#040811'))
    g.globalAlpha=light*.12
    fill(back,lin(-384,-143,-349,-48,key,key+'00'))
    g.globalAlpha=power*.29
    fill(cuff,vert(-42,25,'#04081500','#0408165f','#040816'))
    g.restore()
  }
  function shade(source,target){
    target=layer(source.width,source.height,target)
    g.drawImage(source,0,0)
    g.globalCompositeOperation='source-atop'
    g.fillStyle='#050b16a6'
    g.fillRect(0,0,source.width,source.height)
    g.globalCompositeOperation='source-over'
    return target
  }
  function sprite(day,night,x,y,dark){
    if(dark<.999)g.drawImage(day,x,y,day.width/scale,day.height/scale)
    if(dark>.001){
      g.globalAlpha=dark
      g.drawImage(night,x,y,night.width/scale,night.height/scale)
      g.globalAlpha=1
    }
  }
  function bake(){
    if(!leather)materials()
    interior();buildMeter();wheel();glove()
    nightRim=shade(rim,nightRim)
    nightGrip=shade(grip,nightGrip)
    nightArm=shade(arm,nightArm)
    dirty=false
  }
  function resize(widthCSS,heightCSS,pixelRatio=1) {
    const ratio=min(2,max(.5,pixelRatio||1))
    const ww=max(1,Math.round(widthCSS*ratio)),hh=max(1,Math.round(heightCSS*ratio))
    if(ww===w&&hh===h){if(dirty)bake();return}
    w=canvas.width=ww; h=canvas.height=hh
    const small=heightCSS<=480&&widthCSS>heightCSS
    s=min(h/(small?884:1024),w/824)
    scale=min(2.5,max(s*1.2,.8))
    cx=w*.5; cy=h*(small?.671:.706)+s*356
    bake()
  }
  function draw(speedMps=0,steer=0,braking=false,dt=.016,gear,dark=0,light) {
    if (!base) resize(canvas.clientWidth||innerWidth,canvas.clientHeight||innerHeight,devicePixelRatio)
    if(dirty)bake()
    dark=clamp(dark||0)
    const v=Math.abs(speedMps)
    while(autoGear<6 && v>shifts[autoGear-1]) autoGear++
    while(autoGear>1 && v<shifts[autoGear-2]*.84) autoGear--
    const display=speedMps<-.12 ? 'R' : (gear ?? autoGear)
    const revs=min(7600,885+5600*v/(shifts[Number(display)-1]||shifts[autoGear-1]))
    const step=min(.2,max(0,dt))
    rpm+=(revs-rpm)*(1-Math.exp(-14*step))
    angle+=((.61-.08*clamp(v/70))*max(-1,min(1,steer))-angle)*(1-Math.exp(-28*step))
    g=output
    g.setTransform(1,0,0,1,0,0)
    g.globalCompositeOperation='copy'
    g.drawImage(base,0,0)
    if(dark>.001){
      g.globalCompositeOperation='source-atop'
      g.globalAlpha=dark
      g.fillStyle='#050b16a6'
      g.fillRect(0,0,w,h)
      g.globalAlpha=1
    }
    g.globalCompositeOperation='source-over'
    g.setTransform(s,0,0,s,cx,cy)
    const lit=sunInCabin(light,dark)
    if(lit)dashDaylight()
    paintMeter(Math.round(v*3.6),display,braking&&speedMps>=-.12)
    g.save();g.rotate(angle)
    sprite(rim,nightRim,-370,-370,dark)
    g.restore()
    if(lit)rimDaylight()
    both(side=>{
      const a=angle*side
      g.rotate(a)
      // The wrist follows the grip but the forearm remains directed towards
      // the seat. This prevents a raised hand from floating above the wheel.
      g.save()
      g.translate(-382,7)
      g.rotate(.25-a*.7)
      sprite(arm,nightArm,-113,0,dark)
      g.restore()
      sprite(grip,nightGrip,-478,-303,dark)
      if(lit)handDaylight(side,a)
    })
    g.setTransform(1,0,0,1,0,0)
  }
  return {draw,resize,setCar}
}


