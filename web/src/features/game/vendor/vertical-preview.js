/* GPL-3.0. OJSK Website viewport Canvas layer, modified 2026-12-26 (optional localized controls).
 * Parser and note skins: Uni-PJSK-Viewer-Frontend, supplied OJskImage bundle.
 * Source / notices: ./source/README.md and ./LICENSE.txt. */
import {createVerticalScoreModel,getVerticalFrame,PREVIEW_LIMITS} from './score-model.js';

const images=new Map();
const NOTE_CROPS=[[30,27,294,132],[42,38,270,110],[42,38,270,110],[42,38,270,110],[42,58,270,70],[31,47,292,92],[42,58,270,70]];
const colors=['#ffeaa1','#a6f0d1','#f1f3ff','#ff8bb8','#b8c1ff','#ffeaa1','#ff8bb8'];
const safeSize=(value,fallback,max=2048)=>Number.isFinite(value)&&value>0?Math.min(max,value):fallback;
const clampTime=value=>Number.isFinite(Number(value))?Math.max(0,Math.min(PREVIEW_LIMITS.duration,Number(value))):0;

function requiredImages(model){
 const names=new Set();
 for(const note of model.notes){
  if(note.kind==='hidden')continue;
  if(note.kind==='relay')names.add(`notes_long_among${note.critical?'_crtcl':''}.png`);
  else names.add(`notes_${note.sprite}.png`);
  if(note.trace)names.add(`notes_friction_among${note.critical?'_crtcl':note.arrow?'_flick':'_long'}.png`);
  if(note.arrow)names.add(`notes_flick_arrow${note.critical?'_crtcl':''}_0${Math.min(6,note.width)}${note.direction===3||note.direction===4?'_diagonal':''}.png`);
 }
 return [...names];
}
function loadImage(name){
 if(images.has(name))return images.get(name);
 const promise=new Promise(resolve=>{
  const image=new Image();image.decoding='async';
  image.onload=()=>resolve(image);image.onerror=()=>resolve(null);
  image.src=new URL(`./skins/custom01/${name}`,import.meta.url).href;
 });
 images.set(name,promise);return promise;
}
function line(ctx,x0,y0,x1,y1,color,width=1){ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}

/** Draw one bounded viewport; exported for offline command-level regressions. */
export function drawVerticalFrame(ctx,model,time,widthInput,heightInput,secondsAhead=4,skin={}){
 const width=safeSize(widthInput,320),height=safeSize(heightInput,350),frame=getVerticalFrame(model,time,secondsAhead);
 const left=32,right=12,top=26,bottom=20,laneWidth=Math.max(1,(width-left-right)/12),judge=height-bottom-(height-top-bottom)*.14,pps=(judge-top)/frame.secondsAhead;
 const y=t=>judge-(t-frame.time)*pps,x=lane=>left+lane*laneWidth;
 ctx.clearRect(0,0,width,height);ctx.fillStyle='#141723';ctx.fillRect(0,0,width,height);
 ctx.fillStyle='#0e111c';ctx.fillRect(left,top,laneWidth*12,height-top-bottom);
 for(let lane=0;lane<12;lane++){
  if(lane%2===0){ctx.fillStyle='rgba(152,164,212,.035)';ctx.fillRect(x(lane),top,laneWidth,height-top-bottom);}
  line(ctx,x(lane),top,x(lane),height-bottom,lane===6?'rgba(132,173,213,.18)':'rgba(143,156,190,.085)');
 }
 line(ctx,x(12),top,x(12),height-bottom,'rgba(143,156,190,.2)');
 ctx.save();ctx.beginPath();ctx.rect(left,top,laneWidth*12,height-top-bottom);ctx.clip();
 for(const grid of frame.grid)line(ctx,left,y(grid.time),width-right,y(grid.time),grid.major?'rgba(173,187,223,.25)':'rgba(131,146,180,.11)',grid.major?1:0.6);
 for(const path of frame.paths){
  const y0=y(path.start),y1=y(path.end),middle=(y0+y1)/2;
  ctx.beginPath();ctx.moveTo(x(path.lane0),y0);
  ctx.bezierCurveTo(x(path.lane0),path.easeIn?middle:y0,x(path.lane1),path.easeOut?middle:y1,x(path.lane1),y1);
  ctx.lineTo(x(path.lane1+path.width1),y1);
  ctx.bezierCurveTo(x(path.lane1+path.width1),path.easeOut?middle:y1,x(path.lane0+path.width0),path.easeIn?middle:y0,x(path.lane0+path.width0),y0);
  ctx.closePath();
  ctx.fillStyle=path.critical?(path.decoration?'rgba(255,223,124,.2)':'rgba(246,218,132,.43)'):(path.decoration?'rgba(125,235,199,.17)':'rgba(125,235,199,.42)');ctx.fill();
  ctx.strokeStyle=path.critical?'rgba(255,232,166,.5)':'rgba(158,255,221,.4)';ctx.lineWidth=.6;ctx.stroke();
 }
 for(const marker of frame.markers){
  const yy=y(marker.time);line(ctx,left,yy,width-right,yy,'rgba(220,105,224,.55)',.8);
  ctx.font='10px system-ui,sans-serif';ctx.textAlign='right';ctx.fillStyle='#e2a7eb';ctx.fillText('×'+marker.speed.toFixed(2).replace(/\.00$/,''),width-right-4,yy-4);
 }
 for(const note of frame.notes){
  if(note.kind==='hidden')continue;
  const yy=y(note.time),xx=x(note.lane)+1,w=Math.max(2,note.width*laneWidth-2),h=Math.max(8,Math.min(18,laneWidth*.76)),center=xx+w/2;
  ctx.globalAlpha=note.time<frame.time-.035?.55:1;
  if(note.kind==='relay'){
   const image=skin[`notes_long_among${note.critical?'_crtcl':''}.png`],d=Math.max(9,Math.min(19,laneWidth*.8));
   if(image)ctx.drawImage(image,center-d/2,yy-d/2,d,d);
   else{ctx.fillStyle=note.critical?'#ffe8a1':'#b8ffe7';ctx.beginPath();ctx.moveTo(center,yy-d/3);ctx.lineTo(center+d/3,yy);ctx.lineTo(center,yy+d/3);ctx.lineTo(center-d/3,yy);ctx.closePath();ctx.fill();}
   continue;
  }
  const image=skin[`notes_${note.sprite}.png`];
  if(image){
   const [sx,sy,sw,sh]=NOTE_CROPS[note.sprite],cap=Math.min(h*.65,w/2),scap=Math.min(68,sw/4);
   ctx.drawImage(image,sx,sy,scap,sh,xx,yy-h/2,cap,h);
   if(w>cap*2)ctx.drawImage(image,sx+sw/2,sy,1,sh,xx+cap,yy-h/2,w-cap*2,h);
   ctx.drawImage(image,sx+sw-scap,sy,scap,sh,xx+w-cap,yy-h/2,cap,h);
  }else{
   ctx.fillStyle=colors[note.sprite]||'#f1f3ff';ctx.fillRect(xx,yy-h/3,w,h*2/3);
   line(ctx,xx,yy-h/3,xx+w,yy-h/3,'rgba(255,255,255,.8)',1);
  }
  if(note.trace){
   const trace=skin[`notes_friction_among${note.critical?'_crtcl':note.arrow?'_flick':'_long'}.png`],d=Math.min(18,laneWidth*.7);
   if(trace)ctx.drawImage(trace,center-d/2,yy-d/2,d,d);
  }
  if(note.arrow){
   const direction=note.direction,arrow=skin[`notes_flick_arrow${note.critical?'_crtcl':''}_0${Math.min(6,note.width)}${direction===3||direction===4?'_diagonal':''}.png`];
   const ah=h*1.9*Math.pow((Math.min(6,note.width)+3)/4,.5),aw=ah*(arrow?arrow.naturalWidth/arrow.naturalHeight:1.1);
   ctx.save();if(direction===4){ctx.translate(center*2,0);ctx.scale(-1,1);}
   if(arrow)ctx.drawImage(arrow,center-aw/2,yy-ah+h*.15,aw,ah);
   else{ctx.strokeStyle=note.critical?'#ffe8a1':'#ff96c3';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(center-5,yy-h);ctx.lineTo(center,yy-h-7);ctx.lineTo(center+5,yy-h);ctx.stroke();}
   ctx.restore();
  }
 }
 ctx.globalAlpha=1;
 line(ctx,left,judge,width-right,judge,'rgba(121,249,221,.8)',1.5);
 ctx.restore();
 ctx.textAlign='left';ctx.font='10px system-ui,sans-serif';ctx.fillStyle='#8b96ae';
 for(const grid of frame.grid)if(grid.major&&y(grid.time)>=top+8&&y(grid.time)<=height-bottom)ctx.fillText(String(grid.measure).padStart(2,'0'),4,y(grid.time)+3);
 ctx.fillStyle='#aab9d1';ctx.fillText('BPM '+Math.round(frame.bpm*100)/100,left,15);
 ctx.textAlign='right';ctx.fillStyle='#c5d4e4';ctx.fillText(frame.time.toFixed(2)+' s',width-right,15);
 return frame;
}

export const PREVIEW_FLOW_STEPS=[0.5,0.75,1,1.25,1.5,2];
const PREVIEW_FLOW_KEY='ojsk-chart-flow-v70';
function nearestFlowStep(speed){
 const numeric=Number(speed);
 if(!Number.isFinite(numeric))return 1;
 return PREVIEW_FLOW_STEPS.reduce((best,step)=>Math.abs(step-numeric)<Math.abs(best-numeric)?step:best,1);
}
export function previewSecondsForFlow(speed){
 return Math.max(1,Math.min(15,4/nearestFlowStep(speed)));
}
export function previewFlowForSeconds(seconds){
 const windowSeconds=Math.max(1,Math.min(15,Number(seconds)||4));
 return nearestFlowStep(4/windowSeconds);
}
export function readPreviewFlow(){
 try{
  if(typeof localStorage==='undefined')return 1;
  const raw=localStorage.getItem(PREVIEW_FLOW_KEY);
  if(raw==null||raw==='')return 1;
  return nearestFlowStep(raw);
 }catch{return 1;}
}
export function writePreviewFlow(speed){
 try{if(typeof localStorage!=='undefined')localStorage.setItem(PREVIEW_FLOW_KEY,String(nearestFlowStep(speed)));}catch{/* private mode or a blocked store stays in memory */ }
}

/** No unbounded canvas or autonomous animation loop. Player supplies chart time. */
export function mountVerticalPreview(container,scoreJson,options={}){
 if(!container||typeof container.append!=='function')throw new Error('缺少谱面预览容器');
 if(options.signal?.aborted)throw new DOMException('Preview cancelled','AbortError');
 const tr=options.translate??((key,value)=>key.replace('{0}',()=>value));
 let model=createVerticalScoreModel(scoreJson);
 const summary={duration:model.duration,noteCount:model.noteCount,warnings:[...model.warnings]},wrapper=document.createElement('div'),surface=document.createElement('div'),canvas=document.createElement('canvas'),footer=document.createElement('div'),status=document.createElement('span');
 wrapper.className='vertical-score-preview';wrapper.style.cssText='height:100%;min-height:160px;display:flex;flex-direction:column;background:#141723;color:#aab9d1;overflow:hidden;';
 surface.style.cssText='position:relative;flex:1;min-height:120px;overflow:hidden;';canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;';
 canvas.tabIndex=0;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',tr('12 道纵向谱面；滚轮或拖动浏览，上下方向键跳转时间'));
 footer.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:22px;padding:3px 7px;font:9px/1.4 system-ui,sans-serif;flex-wrap:wrap;background:#141723;';
 status.setAttribute('role','status');status.textContent=model.warnings.join(' · ');
 const links=document.createElement('span');
 // Vue integration: use the same buildable corresponding-source artifact as the
 // containing page. Never retain the old absent ZIP/README fallback.
 const sourceEntries=[[tr('渲染来源'),'https://github.com/watagashi-uni/Uni-PJSK-Viewer-Frontend']];
 if(typeof options.sourceUrl==='string'){
  try{
   const sourceUrl=new URL(options.sourceUrl,document.baseURI);
   if(sourceUrl.origin===location.origin&&!sourceUrl.search&&!sourceUrl.hash&&!sourceUrl.username&&!sourceUrl.password&&/^\/next\/(?:assets\/frontend-source-[a-f0-9]{12}\.zip|__frontend-source\.zip)$/.test(sourceUrl.pathname))sourceEntries.push([tr('前端源码 ZIP · AGPL-3.0'),sourceUrl.href,'ojsk-website-frontend-source.zip']);
  }catch{/* Missing/invalid source is not replaced with a README or guessed path. */}
 }
 const sourceUi=installSourcePopconfirm(links,sourceEntries,tr);
 const flow=document.createElement('div');
 flow.className='chart-flow70';
 flow.setAttribute('role','group');
 flow.setAttribute('aria-label',tr('音符流速。数字越大，音符移动越快、同屏更少。音乐速度和判定时间不变。'));
 flow.style.cssText='display:flex;align-items:center;gap:6px;min-height:44px;padding:0 8px;background:#141723;color:#d7e6f4;flex:none;';
 const slower=document.createElement('button'),faster=document.createElement('button'),reset=document.createElement('button'),flowValue=document.createElement('span');
 for(const button of [slower,faster,reset])button.style.cssText='min-width:44px;min-height:44px;padding:0 10px;border:1px solid #8fa8bc;border-radius:12px;background:#1d2636;color:#f4f8fc;font:600 14px/1 inherit;';
 slower.type='button';slower.textContent='−';slower.setAttribute('aria-label',tr('放慢音符'));
 faster.type='button';faster.textContent='+';faster.setAttribute('aria-label',tr('加快音符'));
 reset.type='button';reset.textContent=tr('重置');reset.setAttribute('aria-label',tr('恢复默认流速 1 倍'));
 flowValue.style.cssText='flex:1;min-width:0;font:600 13px/1.3 inherit;';
 flow.append(slower,flowValue,faster,reset);
 surface.append(canvas);footer.append(status,links);wrapper.append(surface,flow,footer);container.append(wrapper);
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx){wrapper.remove();throw new Error(tr('浏览器不支持 Canvas 2D 谱面预览'));}
 const motionPreference=options.respectReducedMotion!==false&&typeof globalThis.matchMedia==='function'?globalThis.matchMedia('(prefers-reduced-motion: reduce)'):null;
 let flowSpeed=Number.isFinite(options.speed)?nearestFlowStep(options.speed):Number.isFinite(options.secondsAhead)?previewFlowForSeconds(options.secondsAhead):readPreviewFlow();
 let destroyed=false,pending=0,time=0,lastPaintTime=NaN,reducedMotion=!!motionPreference?.matches,secondsAhead=previewSecondsForFlow(flowSpeed),visible=true,skin={},assetFailure=false,width=320,height=350,pointer=null;
 const paintFlow=()=>{flowValue.textContent=tr('流速 {0}×',flowSpeed.toFixed(2).replace(/0$/,''));reset.hidden=flowSpeed===1;slower.disabled=flowSpeed<=PREVIEW_FLOW_STEPS[0];faster.disabled=flowSpeed>=PREVIEW_FLOW_STEPS[PREVIEW_FLOW_STEPS.length-1];};
 paintFlow();
 const events=[];
 const listen=(target,type,fn,opts)=>{target.addEventListener(type,fn,opts);events.push(()=>target.removeEventListener(type,fn,opts));};
 const paint=()=>{
  pending=0;if(destroyed||!visible)return;
  const rect=surface.getBoundingClientRect();width=safeSize(rect.width,320);height=safeSize(rect.height,350);
  const dpr=Math.max(1,Math.min(2,globalThis.devicePixelRatio||1,2048/width,2048/height));
  const pw=Math.max(1,Math.round(width*dpr)),ph=Math.max(1,Math.round(height*dpr));if(canvas.width!==pw)canvas.width=pw;if(canvas.height!==ph)canvas.height=ph;
  ctx.setTransform(pw/width,0,0,ph/height,0,0);
  const frame=drawVerticalFrame(ctx,model,time,width,height,secondsAhead,skin);
  lastPaintTime=time;
  const text=[...model.warnings,...(frame.dense?[tr('此段音符过密，预览已限制绘制数量')]:[]),...(assetFailure?[tr('部分贴图不可用，已使用备用符号')]:[])].join(' · ');
  if(status.textContent!==text)status.textContent=text;
 };
 const schedule=()=>{if(!destroyed&&!pending&&visible)pending=requestAnimationFrame(paint);};
 const applyFlow=(speed,notify=false)=>{if(destroyed)return;const next=nearestFlowStep(speed),changed=flowSpeed!==next;flowSpeed=next;secondsAhead=previewSecondsForFlow(flowSpeed);writePreviewFlow(flowSpeed);paintFlow();schedule();if(changed&&notify)options.onSpeedChange?.(flowSpeed);};
 const stepFlow=direction=>{const index=PREVIEW_FLOW_STEPS.indexOf(flowSpeed);applyFlow(PREVIEW_FLOW_STEPS[Math.max(0,Math.min(PREVIEW_FLOW_STEPS.length-1,index+(direction<0?-1:1)))],true);};
 listen(slower,'click',()=>stepFlow(-1));
 listen(faster,'click',()=>stepFlow(1));
 listen(reset,'click',()=>applyFlow(1,true));
 const setTime=value=>{if(destroyed)return;const next=clampTime(value);if(next!==time||!canvas.width){time=next;const reduce=reducedMotion||document.documentElement.dataset.motion==='reduced';if(!reduce||Math.floor(time*4)!==Math.floor(lastPaintTime*4)||!canvas.width)schedule();}};
 const seek=value=>{
  const next=Math.max(0,Math.min(model.duration,clampTime(value)));time=next;schedule();
  if(typeof options.onSeek==='function'){
   try{const result=options.onSeek(next);if(result&&typeof result.catch==='function')result.catch(()=>{if(!destroyed)status.textContent=tr('暂时无法跳转，请稍后重试');});}
   catch{status.textContent=tr('暂时无法跳转，请稍后重试');}
  }
 };
 listen(canvas,'wheel',event=>{event.preventDefault();seek(time+event.deltaY/Math.max(20,(height-60)/secondsAhead));},{passive:false});
 listen(canvas,'keydown',event=>{
  const actions={ArrowUp:()=>time+.25,ArrowDown:()=>time-.25,PageUp:()=>time+secondsAhead/2,PageDown:()=>time-secondsAhead/2,Home:()=>0,End:()=>model.duration};
  if(actions[event.key]){event.preventDefault();seek(actions[event.key]());}
 });
 listen(canvas,'pointerdown',event=>{if(event.button!==0)return;pointer={id:event.pointerId,y:event.clientY,time};try{canvas.setPointerCapture(event.pointerId);}catch{}canvas.style.cursor='grabbing';options.onGesture?.('start');});
 listen(canvas,'pointermove',event=>{if(pointer?.id!==event.pointerId)return;seek(pointer.time+(event.clientY-pointer.y)/Math.max(20,(height-60)/secondsAhead));});
 const endPointer=event=>{if(pointer?.id!==event.pointerId)return;const cancelled=event.type==='pointercancel';try{canvas.releasePointerCapture(event.pointerId);}catch{}pointer=null;canvas.style.cursor='grab';options.onGesture?.(cancelled?'cancel':'end');};
 listen(canvas,'pointerup',endPointer);listen(canvas,'pointercancel',endPointer);canvas.style.cursor='grab';
 const resize=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;resize?.observe(surface);if(!resize)listen(globalThis,'resize',schedule);
 const intersection=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{visible=entries.some(entry=>entry.isIntersecting);if(visible)schedule();}):null;intersection?.observe(wrapper);
 if(motionPreference){
  const updateMotion=event=>{reducedMotion=event.matches;schedule();};
  if(typeof motionPreference.addEventListener==='function')listen(motionPreference,'change',updateMotion);
  else if(typeof motionPreference.addListener==='function'){motionPreference.addListener(updateMotion);events.push(()=>motionPreference.removeListener(updateMotion));}
 }
 function destroy(){if(destroyed)return;destroyed=true;if(pending)cancelAnimationFrame(pending);pending=0;for(const remove of events)remove();resize?.disconnect();intersection?.disconnect();options.signal?.removeEventListener('abort',destroy);sourceUi.close();wrapper.remove();skin={};model=null;}
 options.signal?.addEventListener('abort',destroy,{once:true});
 for(const name of requiredImages(model))loadImage(name).then(image=>{if(destroyed)return;if(image)skin[name]=image;else assetFailure=true;schedule();});
 schedule();
 return{setTime,setSpeed(value){applyFlow(value);},setWindow(value){if(!destroyed&&Number.isFinite(value)){flowSpeed=previewFlowForSeconds(value);secondsAhead=Math.max(1,Math.min(15,value));paintFlow();schedule();}},previewSeconds(){return secondsAhead;},flowSpeed(){return flowSpeed;},destroy,...summary};
}

export function sourceControlKind(downloadName){
 return typeof downloadName==='string'&&downloadName!==''?'download':'browse';
}

export function placeSourcePopconfirm(anchor,size,frame){
 const margin=8,gap=8;
 const safeLeft=frame.safeLeft||0,safeTop=frame.safeTop||0,safeRight=frame.safeRight||0,safeBottom=frame.safeBottom||0;
 const minLeft=margin+safeLeft;
 const maxRight=frame.width-margin-safeRight;
 const minTop=margin+safeTop;
 const maxBottom=frame.height-margin-safeBottom;
 const width=Math.min(size.width,Math.max(0,maxRight-minLeft));
 const height=Math.min(size.height,Math.max(0,maxBottom-minTop));
 const maxLeft=Math.max(minLeft,maxRight-width);
 let left=anchor.left+anchor.width/2-width/2;
 left=Math.min(maxLeft,Math.max(minLeft,left));
 const above=anchor.top-gap-height;
 const below=anchor.bottom+gap;
 const aboveFits=above>=minTop&&above+height<=maxBottom;
 const belowFits=below>=minTop&&below+height<=maxBottom;
 let top,placement;
 if(aboveFits){top=above;placement='top';}
 else if(belowFits){top=below;placement='bottom';}
 else if((maxBottom-anchor.bottom)>(anchor.top-minTop)){top=Math.min(maxBottom-height,Math.max(minTop,below));placement='bottom';}
 else {top=Math.min(maxBottom-height,Math.max(minTop,above));placement='top';}
 const within=left>=minLeft-0.5&&top>=minTop-0.5&&left+width<=maxRight+0.5&&top+height<=maxBottom+0.5;
 return {left:Math.round(left),top:Math.round(top),width:Math.round(width),height:Math.round(height),placement,within};
}

export function createSourceConfirmController(download){
 let open=false,saved=null;
 return {
  get open(){return open;},
  activate(detail){open=true;saved=detail;return 'opened';},
  dismiss(){open=false;saved=null;return 'cancelled';},
  confirm(){if(!open||!saved)return 'ignored';const detail=saved;open=false;saved=null;download(detail);return 'downloaded';},
 };
}

export function requestSourceDownload(detail,documentRef=document){
 const anchor=documentRef.createElement('a');
 anchor.href=detail.url;anchor.download=detail.name;anchor.rel='noopener';anchor.style.display='none';
 documentRef.body.append(anchor);anchor.click();anchor.remove();
 return anchor.download;
}

function safeAreaInsets(){
 const probe=document.createElement('div');
 probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
 document.body.append(probe);
 const style=getComputedStyle(probe);
 const insets={safeTop:parseFloat(style.paddingTop)||0,safeRight:parseFloat(style.paddingRight)||0,safeBottom:parseFloat(style.paddingBottom)||0,safeLeft:parseFloat(style.paddingLeft)||0};
 probe.remove();
 return insets;
}

let sourcePopSerial=0;
function installSourcePopconfirm(links,entries,tr){
 const downloadLinks=[];
 for(const [label,url,download] of entries){
  const link=document.createElement('a');link.textContent=label;link.href=url;
  if(sourceControlKind(download)==='download')link.setAttribute('data-source-name',download);
  else{link.target='_blank';link.rel='noopener noreferrer';}
  link.style.cssText='color:#8fa8bc;text-decoration:none;display:inline-block;margin-left:6px;padding:6px 2px;';
  links.append(link);
  if(sourceControlKind(download)==='download')downloadLinks.push(link);
 }
 const portal=typeof document.body?.append==='function'&&typeof document.addEventListener==='function'&&typeof getComputedStyle==='function';
 if(!portal)return {close(){}};
 const pop=document.createElement('div');
 const titleId=`source-popconfirm69-title-${++sourcePopSerial}`;
 pop.className='source-popconfirm69';
 pop.setAttribute('popover','manual');
 pop.setAttribute('role','dialog');
 pop.setAttribute('aria-modal','false');
 pop.setAttribute('aria-labelledby',titleId);
 const title=document.createElement('p');title.id=titleId;title.className='source-popconfirm69-title';title.textContent=tr('下载这份源码？');
 const copy=document.createElement('p');copy.className='source-popconfirm69-copy';copy.textContent=tr('只下载当前这一份 GPL 源码 ZIP。取消不会开始下载。');
 const actions=document.createElement('div');actions.className='source-popconfirm69-actions';
 const cancel=document.createElement('button');cancel.type='button';cancel.className='btn secondary';cancel.textContent=tr('取消');
 const ok=document.createElement('button');ok.type='button';ok.className='btn';ok.textContent=tr('下载');
 const caret=document.createElement('i');caret.className='source-popconfirm69-caret';caret.setAttribute('aria-hidden','true');
 actions.append(cancel,ok);pop.append(caret,title,copy,actions);
 document.body.append(pop);
 const canPopover=typeof pop.showPopover==='function';
 if(!canPopover)pop.classList.add('is-fallback');
 let trigger=null;
 const focus=node=>{try{node?.focus?.({preventScroll:true});}catch{node?.focus?.();}};
 const controller=createSourceConfirmController(detail=>requestSourceDownload(detail));
 const place=()=>{
  if(!trigger?.isConnected){dismiss();return;}
  const frame={width:window.innerWidth,height:window.innerHeight,...safeAreaInsets()};
  const available=Math.max(160,frame.width-16-(frame.safeLeft||0)-(frame.safeRight||0));
  pop.style.width=`${Math.min(268,available)}px`;
  const layout=()=>{
   const anchor=trigger.getBoundingClientRect();
   const box=pop.getBoundingClientRect();
   const placed=placeSourcePopconfirm(anchor,{width:box.width||Math.min(268,available),height:Math.max(box.height,44)},frame);
   pop.dataset.placement=placed.placement;
   pop.style.left=`${placed.left}px`;pop.style.top=`${placed.top}px`;pop.style.right='auto';pop.style.bottom='auto';
   const center=anchor.left+anchor.width/2-placed.left;
   caret.style.left=`${Math.max(16,Math.min(Math.max(box.width,placed.width)-24,center))}px`;
   return placed;
  };
  layout();
  if(!layout().within)layout();
 };
 const hide=()=>{
  if(canPopover&&pop.matches(':popover-open')){try{pop.hidePopover();}catch{}}
  pop.classList.remove('is-open');
 };
 const dismiss=()=>{
  if(!controller.open)return;
  controller.dismiss();hide();
  const link=trigger;trigger=null;focus(link);
 };
 const show=()=>{
  pop.classList.add('is-open');
  if(!canPopover)return;
  try{pop.showPopover();}catch{pop.classList.add('is-fallback');}
 };
 let positioning=false;
 const reveal=link=>{
  const rect=link.getBoundingClientRect();
  if(rect.top>=8&&rect.bottom<=window.innerHeight-8)return;
  const root=document.documentElement;
  const previous=root.style.scrollBehavior;
  root.style.scrollBehavior='auto';
  positioning=true;
  link.scrollIntoView({block:'center',inline:'nearest'});
  root.style.scrollBehavior=previous;
 };
 const open=link=>{
  trigger=link;
  controller.activate({url:link.href,name:link.getAttribute('data-source-name')||'source.zip'});
  reveal(link);show();place();focus(cancel);
  requestAnimationFrame(()=>{positioning=false;});
 };
 const onPointer=event=>{if(!controller.open||pop.contains(event.target)||event.target===trigger)return;dismiss();};
 const onKey=event=>{
  if(!controller.open)return;
  if(event.key==='Escape'){event.preventDefault();dismiss();return;}
  if(event.key!=='Tab')return;
  const items=[cancel,ok];
  const index=items.indexOf(document.activeElement);
  event.preventDefault();
  const step=event.shiftKey?-1:1;
  focus(items[index<0?0:(index+step+items.length)%items.length]);
 };
 const onScroll=event=>{if(!controller.open||positioning||pop.contains(event.target))return;dismiss();};
 const onResize=()=>{if(controller.open)place();};
 document.addEventListener('pointerdown',onPointer,true);
 document.addEventListener('keydown',onKey);
 window.addEventListener('scroll',onScroll,true);
 window.addEventListener('resize',onResize);
 cancel.addEventListener('click',()=>dismiss());
 ok.addEventListener('click',()=>{const link=trigger;controller.confirm();hide();trigger=null;focus(link);});
 const ask=event=>{event.preventDefault();open(event.currentTarget);};
 for(const link of downloadLinks){
  link.addEventListener('click',ask);
  link.addEventListener('auxclick',ask);
  link.addEventListener('keydown',event=>{if(event.key!==' '&&event.key!=='Enter')return;event.preventDefault();open(link);});
 }
 return {close(){controller.dismiss();hide();document.removeEventListener('pointerdown',onPointer,true);document.removeEventListener('keydown',onKey);window.removeEventListener('scroll',onScroll,true);window.removeEventListener('resize',onResize);pop.remove();}};
}
