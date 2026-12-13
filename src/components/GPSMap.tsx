import {levelColor,linkColor,routeLevels} from '../lib/levels';
import LevelKey from './LevelKey';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Minus,Plus,RotateCcw,Maximize2,Minimize2} from 'lucide-react';
import type {Network,Edge} from '../lib/network';
import {distanceToLine,frame,type GeoPoint} from '../lib/geo';
import data from '../lib/basemap.json?raw';

type Shape=[number[],number[][]];
const base=JSON.parse(data) as {land:Shape[];roads:Shape[];places:[number,number,string,number][]};
const palette=['#51edee','#c7a6ff','#66f5ae','#ff94ba','#87c3ff','#d2ed79'];
type Segment={a:GeoPoint;b:GeoPoint;edge:Edge;key:string;gold:boolean};
type View=ReturnType<typeof frame>;
export default function GPSMap({net,coords,membership,selected,common,shared,path,allowed,highlights,distances,tracing,focused,focus,choose,connect,wide,expand,matches,hover,detail}:{
  net:Network;coords:Map<string,GeoPoint>;membership:Map<string,number>;selected:string[];common:string[];shared:Set<string>;path:string[];
  distances:Map<string,number>;highlights:Set<string>;allowed?:Set<string>;tracing:boolean;focused:boolean;focus:()=>void;choose:(id:string)=>void;connect:(a:string,b:string)=>void;
  wide:boolean;expand:()=>void;matches:Set<string>|null;hover:string;detail:string
}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const [size,resize]=useState({w:800,h:500});
  const {w,h}=size;
  const [camera,setCamera]=useState<View|null>(null);
  const [tip,setTip]=useState(''),[showLines,lines]=useState(true);
  const drag=useRef<{x:number;y:number;v:View;moved:boolean}|null>(null);
  const ids=new Set([...selected,...path,...common]);
  const shown=[...coords.values()].filter(p=>!focused||ids.has(p.id));
  const view=camera||frame(shown,w,focused?h-40:h);
  const {x,y,scale,aspect}=view;
  const px=(lon:number)=>w/2+(lon-x)*scale*aspect,py=(lat:number)=>h/2+(y-lat)*scale;
  const points=new Map<string,GeoPoint>();
  for(const p of shown)points.set(p.id,{id:p.id,x:px(p.x),y:py(p.y)});
  const selectedSet=new Set(selected);
  const links:Segment[]=[];
  const pathIndex=routeLevels(selected,path);
  for(const [key,edge] of net.edges){
    const a=points.get(edge.a),b=points.get(edge.b);
    if(!a||!b)continue;
    const route=Math.abs((pathIndex.get(a.id)??NaN)-(pathIndex.get(b.id)??NaN))===1;
    if(focused&&allowed&&!allowed.has(key))continue;
    links.push({a,b,key,edge,gold:focused?route:membership.get(a.id)!==membership.get(b.id)});
  }
  const who=tip||hover;
  const demo=useMemo(()=>[...net.people.values()].some(p=>p.profile?.address?.startsWith('Demo · fictional GPS')),[net]);
  useEffect(()=>{
    const observer=new ResizeObserver(([e])=>resize({w:e.contentRect.width,h:e.contentRect.height}));
    observer.observe(canvas.current!);return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{setCamera(null);setTip('');},[net,focused,tracing,common.length,allowed?.size,path.join('|'),selected.join('|')]);
  useEffect(()=>{
    const el=canvas.current!,dpr=Math.min(2,window.devicePixelRatio||1);
    el.width=w*dpr;el.height=h*dpr;
    const c=el.getContext('2d')!;
    c.scale(dpr,dpr);
    c.fillStyle='#0a2940';c.fillRect(0,0,w,h);
    function layer(shapes:Shape[],fill:string,stroke:string,width:number){
      c.lineWidth=width;c.strokeStyle=stroke;c.fillStyle=fill;
      for(const [[left,bottom,right,top],pts] of shapes){
        if(px(left)>w||px(right)<0||py(top)>h||py(bottom)<0)continue;
        c.beginPath();
        for(const [lon,lat] of pts)c.lineTo(px(lon),py(lat));
        if(fill)c.fill();
        c.stroke();
      }
    }
    layer(base.land,'#19363b','#678e91',1.2);
    if(scale>22)layer(base.roads,'','#476059',.85);
    const boxes:number[][]=[];
    c.font='600 13px system-ui';c.lineWidth=3;
    for(const [lon,lat,label,rank] of base.places){
      const a=px(lon),b=py(lat);
      if(a<0||a>w||b<0||b>h||rank>Math.log2(scale)*1.35)continue;
      const len=c.measureText(label).width;
      if(boxes.some(([i,j,k])=>Math.abs(j-b)<18&&a<i+k+12&&a+len+12>i))continue;
      boxes.push([a,b,len]);
      c.strokeStyle='#0c202b';c.fillStyle='#b6cfce';
      c.strokeText(label,a+6,b);c.fillText(label,a+6,b);c.fillRect(a-1,b-2,3,3);
    }
    links.sort((a,b)=>Number(highlights.has(a.key))-Number(highlights.has(b.key)));
    for(const gold of [false,true])for(const l of links){
      if(l.gold!==gold)continue;
      const hot=l.key===detail||l.a.id===who||l.b.id===who;
      if(!showLines&&!hot)continue;
      const level=gold&&focused?Math.max(pathIndex.get(l.a.id)!,pathIndex.get(l.b.id)!):1;
      c.strokeStyle=l.key===detail?'#ffffff':focused?(gold?linkColor(level,path.length):levelColor(1)):hot?'#ffffff':gold?'#ffc268':'#82dbe943';
      const highlighted=highlights.has(l.key);
      if(highlighted&&!hot){
        const i=distances.get(l.a.id)??0,j=distances.get(l.b.id)??0;
        c.strokeStyle=levelColor(Math.max(i,j));
      }
      const peer=focused&&!highlighted&&!gold&&!selectedSet.has(l.a.id)&&!selectedSet.has(l.b.id);
      if(peer&&!hot)c.strokeStyle=allowed?'#94cdff':'#9bb4ce';
      const branch=focused&&!highlighted&&!peer&&!allowed&&selected.length===2&&!gold&&!shared.has(l.a.id)&&!shared.has(l.b.id);
      c.setLineDash(branch?[4,3]:[]);
      c.globalAlpha=peer&&!allowed&&!hot?.42:branch&&!hot?.48:1;
      c.lineWidth=hot?3.8:highlighted?2.8:peer&&!allowed?1:gold&&focused?3:gold?2:focused?1.6:.65;
      c.beginPath();c.moveTo(l.a.x,l.a.y);c.lineTo(l.b.x,l.b.y);c.stroke();
    }
    c.setLineDash([]);c.globalAlpha=1;
    const radius=focused?(selected.length===2?4:6):Math.max(2.1,Math.min(5,scale*.011));
    for(const p of points.values()){
      if(p.x< -10||p.y< -10||p.x>w+10||p.y>h+10)continue;
      const hot=selectedSet.has(p.id)||p.id===who||matches?.has(p.id);
      c.globalAlpha=matches&&!hot?.25:1;
      c.fillStyle=selectedSet.has(p.id)?levelColor(0):focused?levelColor(distances.get(p.id)??1):hot?'#ffcf74':palette[membership.get(p.id)!%palette.length];
      c.strokeStyle=hot||focused&&selected.length===2&&shared.has(p.id)?'#fff':'#071a23';c.lineWidth=hot?1.8:.85;
      c.beginPath();c.arc(p.x,p.y,hot?7:radius,0,Math.PI*2);c.fill();c.stroke();
      c.globalAlpha=1;
    }
    if(focused)for(const [id,i] of pathIndex){
      const p=points.get(id);if(!p)continue;
      c.fillStyle=levelColor(distances.get(id)??0);c.strokeStyle='#071a23';c.lineWidth=1.5;
      c.shadowColor=levelColor(distances.get(id)??0);c.shadowBlur=7;
      c.beginPath();c.arc(p.x,p.y,10,0,Math.PI*2);c.fill();c.stroke();
      c.shadowBlur=0;c.fillStyle='#071a23';c.font='bold 11px system-ui';c.textAlign='center';c.fillText(String(distances.get(id)??0),p.x,p.y+4,17);
    }
    c.textAlign='left';
    for(const id of new Set([...(focused&&path.length<=10?path:selected),who])){
      const p=points.get(id);if(!p)continue;
      const label=net.people.get(id)!.name;
      c.font='bold 13px system-ui';c.fillStyle='white';c.strokeStyle='#04151f';c.lineWidth=4;
      const lx=p.x+14+c.measureText(label).width>w?p.x-14-c.measureText(label).width:p.x+14;
      c.strokeText(label,lx,p.y-6);c.fillText(label,lx,p.y-6);
    }
  });
  function zoom(factor:number,a=w/2,b=h/2){
    const next=Math.max(1,Math.min(1e7,scale*factor));
    setCamera({aspect,scale:next,x:x+(a-w/2)*(1/scale-1/next)/aspect,y:y-(b-h/2)*(1/scale-1/next)});
  }
  function nearest(a:number,b:number){
    let distance=9,id='';
    for(const p of points.values()){
      const d=Math.hypot(p.x-a,p.y-b);
      if(d<distance){id=p.id;distance=d;}
    }
    return id;
  }
  const missing=focused?ids.size-shown.length:net.ids.length-coords.size;
  const pos=coords.get(who);
  return <div className="gps-layer">
    <canvas ref={canvas} aria-label="Offline map of saved GPS coordinates"
      onWheel={e=>zoom(Math.exp(-Math.max(-120,Math.min(120,e.deltaY))*.002),e.nativeEvent.offsetX,e.nativeEvent.offsetY)}
      onPointerDown={e=>{if(e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,v:view,moved:false};}}
      onPointerMove={e=>{
        const d=drag.current;
        if(!d){setTip(nearest(e.nativeEvent.offsetX,e.nativeEvent.offsetY));return;}
        const dx=e.clientX-d.x,dy=e.clientY-d.y;
        if(Math.hypot(dx,dy)<4&&!d.moved)return;
        d.moved=true;setTip('');setCamera({...d.v,x:d.v.x-dx/(d.v.scale*d.v.aspect),y:d.v.y+dy/d.v.scale});
      }}
      onPointerLeave={()=>setTip('')} onPointerCancel={()=>drag.current=null}
      onPointerUp={e=>{
        const d=drag.current;drag.current=null;if(!d||d.moved)return;
        const a=e.nativeEvent.offsetX,b=e.nativeEvent.offsetY,id=nearest(a,b);
        if(id){choose(id);return;}
        let closest:Segment|undefined,best=6;
        if(showLines)for(const l of links){
          const distance=distanceToLine(a,b,l.a,l.b);
          if(distance<best){best=distance;closest=l;}
        }
        if(closest)connect(closest.a.id,closest.b.id);
      }}/>
    <div className="net-controls">
      <button aria-label="Zoom in" onClick={()=>zoom(1.5)}><Plus/></button>
      <button aria-label="Zoom out" onClick={()=>zoom(1/1.5)}><Minus/></button>
      <button aria-label="Fit locations" onClick={()=>setCamera(null)}><RotateCcw/></button>
      <button aria-pressed={showLines} onClick={()=>lines(!showLines)}>{showLines?'Hide links':'Show links'}</button>
      {selected.length>0&&<button onClick={focus}>{focused?'Show all':'Focus'}</button>}
      <button aria-label={wide?'Show details':'Expand map'} onClick={expand}>{wide?<Minimize2/>:<Maximize2/>}</button>
    </div>
    {!shown.length&&<div className="net-empty">No saved coordinates for this selection.</div>}
    {focused&&pathIndex.size>0&&<LevelKey maxLevel={selected.length===2?shown.reduce((m,p)=>Math.max(m,distances.get(p.id)??0),0):undefined} length={path.length} friends={common.length>0}/>}
    <div className="gps-foot"><span>{pos?net.people.get(who)!.name+' · '+pos.y.toFixed(5)+', '+pos.x.toFixed(5):
      (demo?'Fictional GPS · ':'')+shown.length+' mapped · '+missing+' missing GPS'}</span><span>Natural Earth</span></div>
  </div>;
}
