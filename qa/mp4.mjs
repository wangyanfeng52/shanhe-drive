// Minimal two-track MP4 muxer for local H.264/AVCC and AAC access units.
// Video uses the real-time encoder mode, which emits frames in presentation order.
import assert from 'node:assert/strict'
const bytes=(...x)=>Buffer.from(x),ascii=x=>Buffer.from(x,'ascii'),zeros=Buffer.alloc
const u16=x=>bytes(x>>>8,x&255),u24=x=>bytes(x>>>16,x>>>8,x),u32=x=>bytes(x>>>24,x>>>16,x>>>8,x)
const join=(...parts)=>Buffer.concat(parts.flat())
const frame=(tag,...parts)=>{const body=join(...parts);return join(u32(body.length+8),ascii(tag),body)}
const full=(tag,flags,...parts)=>frame(tag,u32(flags),...parts)
const matrix=join(u32(65536),zeros(12),u32(65536),zeros(12),u32(0x40000000))
const name=(s)=>join(ascii(s),bytes(0))
function element(tag,...data){
 const content=join(...data)
 assert.ok(content.length<128)
 return join(bytes(tag,content.length),content)
}
function videoDesc(w,h,avcc){
 const label=ascii('Shanhe Drive')
 return frame('avc1',zeros(6),u16(1),zeros(16),u16(w),u16(h),u32(0x480000),u32(0x480000),u32(0),u16(1),bytes(label.length),label,zeros(31-label.length),u16(24),u16(65535),frame('avcC',avcc),frame('pasp',u32(1),u32(1)))
}
function audioDesc(asc){
 const codec=element(4,bytes(0x40,0x15),u24(0x600),u32(226000),u32(192000),element(5,asc))
 const es=full('esds',0,element(3,u16(2),bytes(0),codec,element(6,bytes(2))))
 return frame('mp4a',zeros(6),u16(1),zeros(8),u16(2),u16(16),zeros(4),u32(48000*65536),es)
}
function track({index,w=0,h=0,rate,delta,config,samples,offset,mediaLen}){
 const picture=index===1,units=samples.length,duration=Math.round(units*delta*1000/rate)
 const tk=full('tkhd',7,zeros(8),u32(index),u32(0),u32(duration),zeros(8),u16(0),u16(0),u16(picture?0:0x100),u16(0),matrix,u32(w*65536),u32(h*65536))
 const md=full('mdhd',0,zeros(8),u32(rate),u32(units*delta),u16(0x55c4),u16(0))
 const hd=full('hdlr',0,u32(0),ascii(picture?'vide':'soun'),zeros(12),name(picture?'Video':'Sound'))
 const mh=picture?full('vmhd',1,zeros(8)):full('smhd',0,zeros(4))
 const di=frame('dinf',full('dref',0,u32(1),full('url ',1)))
 const sd=full('stsd',0,u32(1),picture?videoDesc(w,h,config):audioDesc(config))
 const st=full('stts',0,u32(1),u32(units),u32(delta))
 const keys=samples.flatMap((s,i)=>s.key?[u32(i+1)]:[])
 const sync=picture?full('stss',0,u32(keys.length),keys):zeros(0)
 const sc=full('stsc',0,u32(1),u32(1),u32(units),u32(1))
 const sz=full('stsz',0,u32(0),u32(units),samples.map(x=>u32(x.data.length)))
 const co=full('stco',0,u32(1),u32(offset))
 const tables=frame('stbl',sd,st,sync,sc,sz,co)
 return frame('trak',tk,frame('mdia',md,hd,frame('minf',mh,di,tables)))
}
export function mux({width,height,fps,video,audio}){
 const ftyp=frame('ftyp',ascii('isom'),u32(512),ascii('isomiso2avc1mp41'))
 const v=video.samples,a=audio.samples
 assert.ok(v[0].key&&video.config.length&&audio.config.length>1)
 for(let i=1;i<v.length;i++)assert(v[i].t>v[i-1].t,'Unexpected reordered H.264')
 const data1=join(v.map(s=>s.data)),data2=join(a.map(s=>s.data))
 const duration=Math.round(Math.max(v.length/fps,a.length*1024/48000)*1000)
 const mh=full('mvhd',0,zeros(8),u32(1000),u32(duration),u32(65536),u16(0x100),zeros(10),matrix,zeros(24),u32(3))
 const moov=offset=>frame('moov',mh,
   track({index:1,w:width,h:height,rate:90000,delta:90000/fps,config:video.config,samples:v,offset}),
   track({index:2,rate:48000,delta:1024,config:audio.config,samples:a,offset:offset+data1.length}))
 const table=moov(ftyp.length+moov(0).length+8)
 return join(ftyp,table,frame('mdat',data1,data2))
}
