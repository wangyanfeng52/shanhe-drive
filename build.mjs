import {bundle} from './bundle.mjs'
import fs from 'node:fs'
const read=file=>fs.readFileSync(file,'utf8')
const script=await bundle("import './src/main.js'",{minify:true})
const html=read('src/index.html').replace('__STYLE__',()=>read('src/style.css')).replace('__SCRIPT__',()=>script.replace(/<\/script/gi,'<\\/script'))
const out='山河驰迹·长途版.html'
fs.writeFileSync(out,html+'\n<!-- Three.js\n'+read('node_modules/three/LICENSE')+'-->\n')
console.log(out,fs.statSync(out).size,'bytes')

