import {build} from 'esbuild'
import fs from 'node:fs'
import {gzipSync} from 'node:zlib'
export const settings={bundle:true,charset:'utf8',legalComments:'none',loader:{'.webp':'dataurl'},write:false,target:'es2020',plugins:[{
 name:'pack-geometry',
 setup(context){
   context.onLoad({filter:/\.glb$/},args=>({contents:gzipSync(fs.readFileSync(args.path),{level:9,mtime:0}),loader:'base64'}))
 }
}]}
export async function bundle(contents,custom={}){
 const result=await build({...settings,stdin:{contents,resolveDir:process.cwd()},...custom})
 return result.outputFiles[0].text
}
