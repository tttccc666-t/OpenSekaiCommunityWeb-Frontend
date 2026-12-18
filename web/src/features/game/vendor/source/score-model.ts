/* GPL-3.0. OJSK Website vertical viewport adapter, modified 2026-12-12.
 * The supplied renderer's actual parser remains unmodified in ./upstream/.
 * No fillerSec is added here: callers pass chart-time seconds. */
import {scoreFromCustomScoreJson} from './upstream/customScoreJson';
import {Tap,Directional,DirectionalType,Slide,SlideType} from './upstream/model';

export const PREVIEW_LIMITS=Object.freeze({bytes:8*1024*1024,notes:100000,events:10000,ticks:2147483647,duration:86400,visibleNotes:8000,visiblePaths:4000,grid:200});
const number=(value:unknown):number=>{
 if(typeof value!=='number'&&typeof value!=='string')return NaN;
 if(typeof value==='string'&&value.trim()==='')return NaN;
 return Number(value);
};
const finite=(value:unknown,min:number,max:number):number=>{const n=number(value);return Number.isFinite(n)&&n>=min&&n<=max?n:NaN;};
const integer=(value:unknown,min:number,max:number):number=>{const n=finite(value,min,max);return Number.isInteger(n)?n:NaN;};
const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);

/** Bound and normalize scalars before passing untrusted JSON to the parser. */
export function normalizeScoreJson(input:unknown){
 let raw=input;
 if(typeof raw==='string'){
  if(raw.length>PREVIEW_LIMITS.bytes||new TextEncoder().encode(raw).length>PREVIEW_LIMITS.bytes)throw new Error('谱面 JSON 超过 8 MiB 预览限制');
  try{raw=JSON.parse(raw);}catch{throw new Error('谱面 JSON 无法解析');}
 }
 if(!record(raw)||!Array.isArray(raw.NoteList)||!Array.isArray(raw.MusicScoreEventDataList))throw new Error('谱面缺少 NoteList 或 MusicScoreEventDataList');
 if(raw.NoteList.length>PREVIEW_LIMITS.notes)throw new Error('谱面超过 100000 音符预览限制');
 if(raw.MusicScoreEventDataList.length>PREVIEW_LIMITS.events)throw new Error('谱面事件过多');
 const seen=new Set<number>();let nextId=1,skippedNotes=0,skippedEvents=0;
 for(const note of raw.NoteList){if(!record(note))continue;const id=integer(note.id,0,PREVIEW_LIMITS.ticks);if(Number.isFinite(id)){if(seen.has(id))throw new Error('谱面音符 ID 重复，无法可靠解析连接');seen.add(id);nextId=Math.max(nextId,id+1);}}
 const notes=[];
 for(const note of raw.NoteList){
  if(!record(note)){skippedNotes++;continue;}
  // Maker also emits category 13 for invisible base-6 connection anchors.
  // Preserve them so the upstream parser can retain the complete hold path.
  const tick=finite(note.ticks,0,PREVIEW_LIMITS.ticks),lane=integer(note.laneStart,0,11),end=integer(note.laneEnd,0,11),base=integer(note.noteBaseType,0,14),category=integer(note.category??0,0,13);
  if(![tick,lane,end,base,category].every(Number.isFinite)||end<lane){skippedNotes++;continue;}
  let id=integer(note.id,0,PREVIEW_LIMITS.ticks);if(!Number.isFinite(id)){while(seen.has(nextId))nextId++;id=nextId++;seen.add(id);}
  const previous=integer(note.previousConnectionId??-1,-1,PREVIEW_LIMITS.ticks),next=integer(note.nextConnectionId??-1,-1,PREVIEW_LIMITS.ticks);
  notes.push({id,ticks:Math.round(tick),laneStart:lane,laneEnd:end,noteBaseType:base,category,type:note.type===true||(Number.isFinite(number(note.type))&&number(note.type)!==0)?1:0,direction:integer(note.direction??0,0,2)||0,noteLineType:integer(note.noteLineType??0,0,2)||0,previousConnectionId:Number.isFinite(previous)?previous:-1,nextConnectionId:Number.isFinite(next)?next:-1,isSkip:typeof note.isSkip==='boolean'?note.isSkip:undefined,speedRatio:Number.isFinite(finite(note.speedRatio,0.001,100))?number(note.speedRatio):1});
 }
 if(raw.NoteList.length&&notes.length===0)throw new Error('谱面没有有效的 12 道音符');
 const byId=new Map(notes.map(note=>[note.id,note])),done=new Set<number>();let brokenLinks=0;
 for(const note of notes){
  if((note.nextConnectionId!==-1&&!byId.has(note.nextConnectionId))||(note.previousConnectionId!==-1&&!byId.has(note.previousConnectionId)))brokenLinks++;
  if(done.has(note.id))continue;
  const path=new Set<number>();let current:any=note;
  while(current&&!done.has(current.id)){
   if(path.has(current.id))throw new Error('谱面音符连接形成循环，无法可靠预览');
   path.add(current.id);current=current.nextConnectionId===-1?null:byId.get(current.nextConnectionId);
  }
  for(const id of path)done.add(id);
 }
 const events=[];
 for(const event of raw.MusicScoreEventDataList){
  if(!record(event)){skippedEvents++;continue;}
  const tick=finite(event.ticks,0,PREVIEW_LIMITS.ticks),type=integer(event.eventType,0,3);let value:unknown=event.changeValue;
  if(!Number.isFinite(tick)||!Number.isFinite(type)){skippedEvents++;continue;}
  if(type===0){value=finite(value,1,1000);if(!Number.isFinite(value)){skippedEvents++;continue;}}
  else if(type===3){
   if(typeof value==='string'&&/^\d+(?:\.\d+)?\/\d+(?:\.\d+)?$/.test(value)){
    const [a,b]=value.split('/').map(Number);if(!Number.isFinite(a)||!Number.isFinite(b)||a<=0||a>64||b<=0||b>64){skippedEvents++;continue;}
   }else{value=finite(value,0.0625,256);if(!Number.isFinite(value)){skippedEvents++;continue;}}
  }else{value=finite(value,-100,100);if(!Number.isFinite(value)){skippedEvents++;continue;}}
  events.push({id:Number.isFinite(integer(event.id,0,PREVIEW_LIMITS.ticks))?number(event.id):events.length,ticks:Math.round(tick),eventType:type,changeValue:value});
 }
 // The parser's inverse time mapping needs an explicit origin. Default tempo
 // and signature only fill missing origin events, never override real values.
 if(!events.some(e=>e.ticks===0&&e.eventType===0))events.unshift({id:-2,ticks:0,eventType:0,changeValue:120});
 if(!events.some(e=>e.ticks===0&&e.eventType===3))events.unshift({id:-1,ticks:0,eventType:3,changeValue:4});
 return {json:{NoteList:notes,MusicScoreEventDataList:events},warnings:[...(skippedNotes?[`${skippedNotes} 个无效音符未显示`]:[]),...(skippedEvents?[`${skippedEvents} 个无效事件未显示`]:[]),...(brokenLinks?[`${brokenLinks} 个音符连接不完整`]:[])]};
}

const lowerBound=(list:any[],value:number,key=(x:any)=>x.time):number=>{let a=0,b=list.length;while(a<b){const m=(a+b)>>>1;if(key(list[m])<value)a=m+1;else b=m;}return a;};
const upperBound=(list:any[],value:number,key=(x:any)=>x.time):number=>{let a=0,b=list.length;while(a<b){const m=(a+b)>>>1;if(key(list[m])<=value)a=m+1;else b=m;}return a;};

function spriteInfo(note:any){
 const slide=note instanceof Slide,directional=note instanceof Directional;
 const critical=note.isCritical(),trace=note.isTrend(),invisible=note.isNone();
 const direction=directional?note.type:note.directional?.type??0;
 let sprite=2;
 if(trace)sprite=critical?5:directional?6:4;
 else if(critical)sprite=0;
 else if(directional)sprite=3;
 else if(slide)sprite=note.type===SlideType.END&&note.directional?3:1;
 const arrow=[DirectionalType.UP,DirectionalType.UPPER_LEFT,DirectionalType.UPPER_RIGHT].includes(direction)&&(directional||(slide&&note.type===SlideType.END));
 let kind=invisible?'hidden':'note';
 if(slide){
  if(note.decoration){kind=note.tap&&!note.tap.isNone()?'note':'hidden';if(note.tap){const tap=spriteInfo(note.tap);sprite=tap.sprite;}}
  else if(note.type===SlideType.INVISIBLE)kind='hidden';
  else if(note.type===SlideType.RELAY)kind='relay';
 }
 return{kind,sprite,critical,trace,arrow,direction,decoration:slide&&note.decoration};
}

/** Small interval max-tree: a one-hour hold does not force every ended segment
 * before the viewport to be scanned on each frame. */
function makeIntervalIndex(paths:any[]){
 let size=1;while(size<paths.length)size*=2;
 const max=new Float64Array(size*2);max.fill(-Infinity);
 for(let i=0;i<paths.length;i++)max[size+i]=paths[i].end;
 for(let i=size-1;i>0;i--)max[i]=Math.max(max[i*2],max[i*2+1]);
 return{size,max};
}
function visiblePaths(model:any,from:number,to:number,limit:number){
 const output:any[]=[];let dense=false;
 const stop=upperBound(model.paths,to,p=>p.start),{size,max}=model.pathIndex;
 const visit=(node:number,left:number,right:number)=>{
  if(left>=stop||max[node]<from||dense)return;
  if(right-left===1){if(left<model.paths.length){if(output.length>=limit){dense=true;return;}output.push(model.paths[left]);}return;}
  const middle=(left+right)>>>1;visit(node*2,left,middle);visit(node*2+1,middle,right);
 };
 if(stop)visit(1,0,size);
 return{paths:output,dense};
}

export function createVerticalScoreModel(input:unknown){
 const {json,warnings}=normalizeScoreJson(input),score=scoreFromCustomScoreJson(json);
 const notes:any[]=[],paths:any[]=[];let duration=0;
 for(const note of score.notes){
  const time=score.getTime(note.bar);
  if(!Number.isFinite(time)||time<0||time>PREVIEW_LIMITS.duration)throw new Error('谱面时长超出 24 小时预览范围');
  duration=Math.max(duration,time);
  notes.push({time,lane:note.lane-2,width:note.width,bar:note.bar.toNumber(),speed:note.speed,...spriteInfo(note)});
  if(!(note instanceof Slide)||!note.next||note.type===SlideType.END)continue;
  // Follow only path anchors; visible relay attachments do not distort a hold.
  if(note.head!==note&&!note.isPath())continue;
  let next=note.next;while(next&&!next.isPath())next=next.next;
  if(!next)continue;
  const end=score.getTime(next.bar);if(!Number.isFinite(end)||end<=time)continue;
  paths.push({start:time,end,lane0:note.lane-2,lane1:next.lane-2,width0:note.width,width1:next.width,critical:note.isCritical(),decoration:note.decoration,easeIn:note.directional?.type===DirectionalType.DOWN,easeOut:[DirectionalType.LOWER_LEFT,DirectionalType.LOWER_RIGHT].includes(note.directional?.type)});
 }
 notes.sort((a,b)=>a.time-b.time||a.lane-b.lane);paths.sort((a,b)=>a.start-b.start||a.end-b.end);
 const markers=score.events.filter(e=>e.speed!==null).map(e=>({time:score.getTime(e.bar),speed:e.speed})).filter(e=>Number.isFinite(e.time));
 // The supplied model's inverse time query walks/merges every previous event.
 // Build a numeric timeline once so seeking/painting stays logarithmic even
 // with thousands of tempo/signature changes; retain its exact time values.
 const clock=score.events.map(event=>{
  const [time,merged]=score.getTimedEvent(event.bar),bpm=merged.bpm?.toNumber()??120,beats=merged.barLength?.toNumber()??4;
  if(![time,bpm,beats].every(Number.isFinite)||bpm<=0||beats<=0)throw new Error('谱面时间轴无法可靠解析');
  return{time,bar:merged.bar.toNumber(),bpm,beats,secondsPerBar:beats*60/bpm};
 });
 return{notes,paths,pathIndex:makeIntervalIndex(paths),score,duration,noteCount:json.NoteList.length,warnings,markers,clock};
}

export function getVerticalFrame(model:any,timeInput:number,secondsAheadInput=4){
 const time=Number.isFinite(timeInput)?Math.max(0,Math.min(PREVIEW_LIMITS.duration,timeInput)):0;
 const secondsAhead=Number.isFinite(secondsAheadInput)?Math.max(1,Math.min(15,secondsAheadInput)):4;
 const from=Math.max(0,time-secondsAhead*.18),to=time+secondsAhead;
 const first=lowerBound(model.notes,from),last=upperBound(model.notes,to);
 const denseNotes=last-first>PREVIEW_LIMITS.visibleNotes;
 const notes=model.notes.slice(first,Math.min(last,first+PREVIEW_LIMITS.visibleNotes));
 const paths=visiblePaths(model,from,to,PREVIEW_LIMITS.visiblePaths);
 const markerFirst=lowerBound(model.markers,from),markerLast=upperBound(model.markers,to),markers=model.markers.slice(markerFirst,Math.min(markerLast,markerFirst+PREVIEW_LIMITS.grid));
 const grid:any[]=[];
 const eventAt=(t:number)=>model.clock[Math.max(0,upperBound(model.clock,t)-1)];
 const fromEvent=eventAt(from),currentEvent=eventAt(time);
 let bar=Math.max(0,Math.floor(fromEvent.bar+(from-fromEvent.time)/fromEvent.secondsPerBar));
 for(let count=0;count<PREVIEW_LIMITS.grid;count++,bar++){
  const start=model.score.getTime(bar);if(start>to)break;
  if(start>=from)grid.push({time:start,measure:bar+1,major:true});
  const beats=model.score.getEvent(bar).barLength?.toNumber()??4;
  if(!Number.isFinite(beats)||beats<=0)continue;
  const beatStep=60/(model.score.getEvent(bar).bpm?.toNumber()??120);
  if(beatStep<secondsAhead/35)continue;
  for(let beat=1;beat<Math.ceil(beats)&&grid.length<PREVIEW_LIMITS.grid;beat++){
   const t=model.score.getTime(bar+beat/beats);if(t>=from&&t<=to)grid.push({time:t,major:false});
  }
  if(grid.length>=PREVIEW_LIMITS.grid)break;
 }
 return{time,secondsAhead,from,to,notes,paths:paths.paths,markers,grid,dense:denseNotes||paths.dense||markerLast-markerFirst>PREVIEW_LIMITS.grid,bpm:currentEvent.bpm};
}
