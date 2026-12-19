'use strict';
const $=id=>document.getElementById(id),view=$('view'),ctx=view.getContext('2d');
const W=1120,H=630,mod=(n,m)=>(n%m+m)%m;
const images=Object.create(null);
let scene=baseScene,seconds=0,playing=false,last=null,frame=0,ready=false;
function sprite(img,layer,x,flip=false,width=layer.w){
  const art=artwork[layer.asset];
 // The staircar artwork faces right. Positive travel moves left on screen.
 const motionFlip=layer.asset==='staircar'&&layer.travel>0;
 const mirrored=Boolean(flip)!==(Boolean(art.flip)!==motionFlip);
 const y=layer.y+(art.bob&&layer.repeat==='single'?6*Math.sin(2*Math.PI*10*(seconds%scene.length)/scene.length):0);
 function paint(left){
  if(!art.crop){ctx.drawImage(img,left,y,width,layer.h);return;}
  if(art.spaced&&layer.repeat==='tile'){
   const w=Math.round(layer.h*art.w/art.h);
   for(let i=0;i<art.spaced;i++){
    const x=Math.round(left+(i+.5)*width/art.spaced-w/2);
    ctx.drawImage(img,...art.crop,x,y,w,layer.h);
   }
   return;
  }
  const count=art.copies??1;
  for(let i=0;i<count;i++){
   const a=i===0?left:Math.round(left+i*width/count);
   const b=i===count-1?left+width:Math.round(left+(i+1)*width/count);
   ctx.drawImage(img,...art.crop,a,y,b-a,layer.h);
  }
 }
 if(!mirrored&&!art.hue){paint(x);return;}
 ctx.save();
 if(art.hue)ctx.filter='hue-rotate('+art.hue+'deg)';
 if(mirrored){ctx.translate(x+width,0);ctx.scale(-1,1);x=0;}
 paint(x);
 ctx.restore();
}
function draw(){
  ctx.fillStyle='#8dc9e8';ctx.fillRect(0,0,W,H);
  for(const l of scene.layers){
   const img=images[artwork[l.asset].base??l.asset];if(!l.visible||!img?.complete||!img.naturalWidth)continue;
   const drift=seconds/scene.length*l.travel;
   if(l.repeat==='single'){sprite(img,l,l.x-drift*l.period);continue}
   if(l.repeat==='tile'){
    // Pixel-align both copies of a continuous tile so subpixel filtering cannot open hairline gaps.
    const off=mod(l.x-drift*l.w*2,l.w*2);
    const first=off-2*l.w;
    for(let j=0; ;j++){
     const left=Math.round(first+j*l.w), right=Math.round(first+(j+1)*l.w);
     if(left>=W)break;
     if(right>0&&right>left)sprite(img,l,left,j%2!==0,right-left);
    }
   }else{
    const off=mod(l.x-drift*l.period,l.period);
    let x=off-Math.ceil(l.w/l.period)*l.period;
    while(x<W){if(x+l.w>=0)sprite(img,l,x);x+=l.period;}
   }
  }
}
function validate(raw){
 const allowed=(o,keys)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));
 const finite=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
 if(!allowed(raw,['format','version','length','loop','rate','layers'])||raw.format!=='parallax-scene-composer'||raw.version!==1||
 !Array.isArray(raw.layers)||raw.layers.length>240||!finite(raw.length,6,120)||typeof raw.loop!=='boolean'||![.5,1,1.5,2].includes(raw.rate))throw Error('Choose a saved Composer scene using the Clay Airport artwork.');
 const layers=raw.layers.map((l,i)=>{
  if(!allowed(l,['asset','name','x','y','w','h','travel','period','repeat','visible','area'])||!Object.hasOwn(artwork,l.asset)||
  typeof l.name!=='string'||l.name.length>64||typeof l.visible!=='boolean'||!['wrap','tile','single'].includes(l.repeat)||
  !finite(l.x,-60000,60000)||!finite(l.y,-2000,2000)||!finite(l.w,2,5000)||!finite(l.h,2,2000)||!finite(l.travel,-12,12)||!finite(l.period,50,120000))
  throw Error('Layer '+(i+1)+' uses unavailable artwork or invalid settings.');
  const {asset,name,x,y,w,h,travel,period,repeat,visible}=l;
  return {asset,name,x,y,w,h,travel,period,repeat,visible};
 });
 return {format:raw.format,version:1,length:raw.length,loop:raw.loop,rate:raw.rate,layers};
}
function clock(t){t=Math.floor(t);return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')}
function paint(){draw();$('seek').value=String(seconds);$('time').value=clock(seconds)+' / '+clock(scene.length);}
function toggle(on){
 if(frame)cancelAnimationFrame(frame);frame=0;last=null;playing=on;
 $('play').textContent=on?'Pause':'Play';
 if(on)frame=requestAnimationFrame(tick);
}
function tick(now){
 if(!playing)return;
 if(last!==null)seconds+=Math.min(.1,(now-last)/1000)*scene.rate;
 last=now;
 if(seconds>=scene.length){
  if(scene.loop)seconds=mod(seconds,scene.length);
  else{seconds=scene.length;toggle(false);paint();return;}
 }
 paint();frame=requestAnimationFrame(tick);
}
function load(s){scene=s;seconds=0;$('seek').max=s.length;paint();}
$('play').onclick=()=>{if(!ready)return;if(!playing&&seconds===scene.length)seconds=0;toggle(!playing);};
$('seek').oninput=e=>{seconds=Number(e.target.value);last=null;paint();};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await view.parentElement.requestFullscreen();}catch{$('notice').textContent='Full screen is unavailable in this browser window.';}};
$('open').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file||!ready)return;
 try{
  if(file.size>250000)throw Error('Scene file is too large.');
  load(validate(JSON.parse(await file.text())));
  $('reset').hidden=false;$('notice').textContent='Local scene loaded. Nothing was uploaded.';
 }catch(err){$('notice').textContent=err instanceof SyntaxError?'That file is not valid JSON.':err.message;}
};
$('reset').onclick=()=>{load(validate(baseScene));$('reset').hidden=true;$('notice').textContent='';};
Promise.all(Object.entries(artwork).filter(([,a])=>!a.base).map(([id,a])=>new Promise((resolve,reject)=>{
 const img=new Image();img.onload=()=>{images[id]=img;resolve();};img.onerror=()=>reject(Error('Unable to load artwork.'));img.src=a.src;
}))).then(()=>{load(validate(baseScene));ready=true;$('play').disabled=false;$('notice').textContent='';if(!matchMedia('(prefers-reduced-motion: reduce)').matches)toggle(true);}).catch(err=>{$('notice').textContent=err.message;});
