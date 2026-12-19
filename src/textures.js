import * as T from 'three'
import {rng,tau,clamp} from './road.js'
export function canvas(w,h=w){let c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')}
export function tex(c,wrap=false){let t=new T.CanvasTexture(c.canvas);t.colorSpace=T.SRGBColorSpace;if(wrap)t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t}
export {pavement,gravel,wetness} from './pavement.js'
export function soil(){
 const c=canvas(512),r=rng(3622);c.fillStyle='#e2e3d9';c.fillRect(0,0,512,512);
 for(let i=0;i<25000;i++){
 c.fillStyle=r()<.5?'rgba(62,60,45,.12)':'rgba(255,255,253,.3)';
 let d=r()**5*20+2;c.fillRect(r()*535-22,r()*535-22,d,r()*d)
 }
 const dat=c.getImageData(0,0,512,512),a=dat.data;
 for(let i=0;i<a.length;i+=4){let v=(r()+r()-1)*70;a[i]+=v;a[i+1]+=v;a[i+2]+=v}
 c.putImageData(dat,0,0);return tex(c,true)
}
function branch(c,x,y,xx,yy,w,color){c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.stroke()}
function dot(c,x,y,w,h,col){c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fill()}
const palettes=[
 ['#163332','#1d4536','#315937','#456b38','#689445','#9aaa49'],
 ['#183c34','#245634','#326a35','#4c8734','#7ca83b','#a3c449'],
 ['#682c24','#91331c','#b73b13','#ee591a','#ff8125','#ffb137'],
 ['#694025','#9b571b','#cb7e16','#efa81e','#ffca34','#ffe377']
]
export function flora(type){
 const c=canvas(512,768),r=rng(type*31+35),a=palettes[type];
 c.lineCap='round';branch(c,256,768,256,238,21,'#42352c');branch(c,252,768,252,260,7,'#755a3d');
 if(type===0){
  branch(c,256,530,256,9,5,'#26361f')
  for(let i=0;i<268;i++){
    let y=647-i*2.36,side=r()>.5?1:-1,w=(y*.302+4)*(.3+r()*.8),dy=(.09+r()*.25)*w;
    let x=256+side*w;
    branch(c,256,y-24,x,y+dy,3,'#27361c');
    for(let j=0;j<45;j++){
      let t=j/45,k=256+t*side*w,l=y-24+(dy+24)*t,sz=7+w*.1;
      let col=a[Math.floor(clamp(r()*2.6+t*1.6-(side>0?.5:0),0,5))];
      branch(c,k,l,k+side*sz*.7,l+sz*(r()*1.65-.28),2+r()*3,col);
      for(let m=0;m<6;m++){let u=r()*sz,v=r()*sz*1.15;branch(c,k+u*side,l+v,k+(u+r()*7)*side,l+v-6,1.6+r()*2,col)}
    }
  }
 }else{
  let clusters=[];
  for(let i=0;i<82;i++){
   let y=126+r()*360,x=256+(r()*2-1)*(183-Math.abs(320-y)*.43);
   branch(c,256,y+146,x,y,6+r()*6,'#442e24');
   branch(c,x,y,x+(r()-.5)*66,y-44,4,'#583d27');
   clusters.push([x,y,45+r()*52])
  }
  for(let [x,y,s] of clusters.sort((a,b)=>b[1]-a[1])){
    dot(c,x,y,s*.74,s*.72,a[1]);
    for(let j=0;j<670;j++){
      let phi=r()*tau,d=Math.sqrt(r()),dx=Math.cos(phi)*d,dy=Math.sin(phi)*d;
      const color=a[Math.floor(clamp(1.32+r()*2.1-dy*1.48-dx*.65+(270-x)/160,0,5))];
      const xx=x+dx*s,yy=y+dy*s;dot(c,xx,yy,2+r()*5,3+r()*6,color);
      if(j%4===0)dot(c,xx-7,yy-6,3,2,color)
    }
  }
 }
 return tex(c)
}
export function grasses(type){
 const c=canvas(512,160),r=rng(520+type);
 const flowers=[['#ffb817','#ffe359','#fff9ca','#fe9127'],['#b9a2ff','#9074ee','#eeeaff','#fbdedb'],['#fffdec','#ffdf86','#ff8f41','#fffcca'],['#ffc46b','#ffd37a']];
 for(let i=0;i<1550;i++){
   let x=r()*512,y=160-(.22+r()*.7)*(110-Math.abs(256-x)*.18);
   const colors=type===3?['#b98655','#946034','#e1b858','#ffeeae']:['#52682c','#647e32','#8eae46','#bfd15c','#d3da69'];
   branch(c,x,166,x+r()*60-30,y,1+r()*2.5,colors[Math.floor(r()*colors.length)])
 }
 for(let i=0;i<(type===3?4:130);i++){
  let x=r()*486+13,y=15+r()*97;
  branch(c,x+10,164,x,y,2,'#74903e');const col=flowers[type][Math.floor(r()*flowers[type].length)];
  let size=r()*4+3;
  for(let j=0;j<5;j++)dot(c,x+Math.cos(j*1.26)*size,y+Math.sin(j*1.26)*size,size*.86,size*.86,col);
  dot(c,x,y,size*.8,size*.68,'#e88b1c')
 }
 return tex(c)
}

export function wall(){
 const c=canvas(1024,768),r=rng(41503)
 c.fillStyle='#515660';c.fillRect(0,0,1024,768)
 for(let i=0;i<150;i++){
   c.fillStyle='rgba(10,15,20,'+(r()*.21)+')';c.fillRect(r()*1024,0,2+5*r(),768)
 }
 for(let y of [0,607]){
   c.fillStyle='#b8c1c2';c.fillRect(0,y,1024,161)
   for(let i=0;i<9;i++)for(let j=0;j<25;j++){
    c.fillStyle='rgba(30,40,45,'+(.04+r()*.083)+')';c.fillRect(j*42,y+i*19,41,18)
   }
   c.fillStyle='#16727a';c.fillRect(0,y+53,1024,51)
   c.fillStyle='#ecb134';c.fillRect(0,y+37,1024,8);c.fillRect(0,y+113,1024,8)
   for(let x=34;x<1024;x+=168){
    c.beginPath();c.moveTo(x,y+59);c.lineTo(x+24,y+78);c.lineTo(x,y+98)
    c.lineWidth=8;c.strokeStyle='#deded6';c.stroke()
   }
 }
 c.fillStyle='#0e1720';for(let y of [165,188,577,600])c.fillRect(0,y,1024,4)
 c.fillRect(0,0,7,768);return tex(c,true)
}
