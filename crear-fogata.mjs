// Generador opcional del bucle de vídeo. Solo se necesita FFmpeg al regenerar el MP4.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
const width=512,height=288,fps=16,frames=fps*6
const encoder=spawn('ffmpeg',['-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',width+'x'+height,'-r',String(fps),'-i','pipe:0','-an','-vcodec','libx264','-preset','medium','-profile:v','main','-pix_fmt','yuv420p','-crf','25','-movflags','+faststart','dist/brasa.mp4'],{stdio:['pipe','inherit','inherit'],windowsHide:true})
let seed=72931
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const grid=Float32Array.from({length:65536},()=>random()*2-1)
const ease=t=>t*t*(3-2*t)
const mix=(a,b,u)=>a+u*(b-a)
const sat=x=>Math.min(1,Math.max(0,x))
function noise(x,y){
 const i=Math.floor(x),j=Math.floor(y),a=ease(x-i),b=ease(y-j)
 const l=i&255,r=(i+1)&255,u=(j&31)*256,v=((j+1)&31)*256
 return mix(mix(grid[u+l],grid[u+r],a),mix(grid[v+l],grid[v+r],a),b)
}
const pixels=Buffer.alloc(width*height*3)
const sparks=Array.from({length:35},()=>[random()*width,random(),random()*20,random()*2+1])
for(let n=0;n<frames;n++){
 const t=n/frames,angle=t*Math.PI*2
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const h=(248-y)/202,u=x/width,idx=3*(y*width+x)
  const drift=noise(u*8,2*h-t*32)*.055+noise(u*12,6*h-t*64)*.021
  const p=u+drift*(.35+h),q=h-t*8
  const field=noise(p*13,q*4)+.48*noise(p*26,q*8)+.22*noise(p*52,q*16)+.09*noise(p*105,q*32)
  const heightMap=.37+.13*Math.cos(p*21+1)+.08*Math.sin(p*53)+.07*Math.sin(angle*3+p*36)
  const heat=heightMap-h+.36*field
  const glow=sat(1.05-h*.83)*(.75+.15*field)
  const flame=sat(heat*4+.08)*sat((h+.055)*14)
  const core=sat(heat*2.7-.16)*flame
  let r=22+122*glow+168*flame+110*core,g=9+31*glow+70*flame+128*core,b=12+4*glow+7*flame+67*core
  const wood=noise(x*.022,y*.39)+.6*noise(x*.11,y*1.1)
  for(const [cx,cy,slope,length,radius] of [[125,231,-.19,158,20],[374,225,.23,163,18],[245,259,.09,172,26]]){
   const dx=x-cx,dy=y-cy-slope*dx
   const cap=Math.max(0,Math.abs(dx)-length+radius)
   const v=Math.sqrt(dy*dy+cap*cap)/radius
   if(v>1+.06*wood)continue
   const lit=sat(.8-.42*dy/radius+.27*wood)
   const ember=sat((wood-.58)*3+noise(x*.07,y*.09)+.15*field)*lit
   const edge=sat((v-.74)*4)*lit
   r=24*lit+211*ember+119*edge;g=11*lit+41*ember+29*edge;b=6*lit+5
  }
  const shade=sat(1-.48*(2*u-1)**2)*sat((height-y)/26)
  pixels[idx]=Math.min(255,r*shade+5)
  pixels[idx+1]=Math.min(255,g*shade)
  pixels[idx+2]=Math.min(255,b*shade)
 }
 for(const [x,phase,drift,speed] of sparks){
  const u=(t*Math.round(speed)+phase)%1
  const px=Math.floor(x+drift*Math.sin(10*u+phase*100)),py=Math.floor(221-u*215)
  if(px<0||px>=width)continue
  for(let k=0;k<3;k++){
   const j=3*((py+k)*width+px),amount=Math.sin(u*Math.PI)*(1-k*.27)
   for(let c=0;c<3;c++)pixels[j+c]=mix(pixels[j+c],[255,172,65][c],amount)
  }
 }
 if(!encoder.stdin.write(Buffer.from(pixels)))await once(encoder.stdin,'drain')
}
encoder.stdin.end()
if((await once(encoder,'close'))[0]!==0)throw Error('Error al crear el vídeo')
