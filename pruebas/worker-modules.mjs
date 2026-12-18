import {build} from 'esbuild'
export async function workerModules(main){
 const {outputFiles}=await build({entryPoints:[main],bundle:true,format:'esm',platform:'browser',external:['cloudflare:workers'],write:false})
 return [{type:'ESModule',path:main,contents:outputFiles[0].text}]
}
