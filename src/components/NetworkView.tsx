import {useEffect,useMemo,useRef,useState} from 'react';
import {ChevronRight, Crosshair, List, Minus, Network as Icon, Plus, RotateCcw, Search, X} from 'lucide-react';
import {Button} from '@project/components/ui/button';
import {Input} from '@project/components/ui/input';
import {buildNetwork,compare,layout,pair} from '../lib/network';
import type {Snapshot} from '../lib/offline';
import './network.css';

type Point={x:number;y:number};
const zero={x:0,y:0};
export default function NetworkView({db,initial,onList,onClose,onOpen}:{
  db:Snapshot;initial:string|null;onList:()=>void;onClose:()=>void;onOpen:(id:string)=>void
}){
  const [platform,setPlatform]=useState(''),[query,setQuery]=useState('');
  const [selection,select]=useState<string[]>(initial?[initial]:[]);
  const [focus,setFocus]=useState(false),[hover,highlight]=useState(''),[detail,setDetail]=useState('');
  const [pan,setPan]=useState(zero),[zoom,setZoom]=useState(1),[moved,setMoved]=useState(new Map<string,Point>());
  const [size,resize]=useState({x:900,y:650});
  const panel=useRef<HTMLDivElement>(null);
  useEffect(()=>{panel.current?.scrollTo(0,0);},[detail,selection,platform,query]);
  const svg=useRef<SVGSVGElement>(null);
  const drag=useRef<{id:string;origin:Point;start:Point;active:boolean}|null>(null);
  const net=useMemo(()=>buildNetwork(db.profiles,db.friends,platform),[db,platform]);
  const {people,near,edges,ids}=net;
  const {selected,common,path}=useMemo(()=>compare(net,selection),[net,selection]);
  const chosen=new Set(selected),shared=new Set(common),route=new Set(path),routeEdges=new Set(path.slice(1).map((id,i)=>pair(path[i],id)));
  const filtered=focus&&selected.length>0;
  const visible=filtered?ids.filter(id=>chosen.has(id)||shared.has(id)||route.has(id)):ids;
  const plan=layout(visible,size.x/size.y);
  const scale=Math.min(size.x/plan.w,size.y/plan.h)*zoom;
  const point=(id:string)=>moved.get(id)||plan.points.get(id)!;
  const name=(id:string)=>people.get(id)!.name;
  const degree=(id:string)=>near.get(id)!.size;
  const evidence=edges.get(detail);
  const matches=ids.filter(id=>[name(id),id,...people.get(id)!.accounts].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const highlighted=query.trim()?new Set(matches):null;
  const platforms=[...new Set(db.friends.map(f=>f.platform))].sort();
  function fit(){setPan(zero);setZoom(1);setMoved(new Map());highlight('');}
  function reset(){select([]);setFocus(false);setQuery('');setDetail('');fit();}
  function toggle(id:string){
    const next=chosen.has(id)?selected.filter(k=>k!==id):[...selected,id];
    select(next);setDetail('');setQuery('');
    if(filtered)fit();
    if(!next.length)setFocus(false);
  }
  useEffect(()=>{
    const el=svg.current!;
    const ro=new ResizeObserver(([e])=>resize({x:Math.max(1,e.contentRect.width),y:Math.max(1,e.contentRect.height)}));
    ro.observe(el);
    return ()=>ro.disconnect();
  },[]);
  useEffect(()=>{
    const fn=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.stopPropagation();if(detail)setDetail('');else if(selection.length)reset();else onClose();}
    };
    window.addEventListener('keydown',fn,true);
    return ()=>window.removeEventListener('keydown',fn,true);
  },[detail,selection,onClose]);
  function start(e:React.PointerEvent,id=''){
    if(e.button!==0)return;
    e.stopPropagation();svg.current!.setPointerCapture(e.pointerId);
    drag.current={id,start:{x:e.clientX,y:e.clientY},origin:id?point(id):pan,active:false};
  }
  function move(e:React.PointerEvent){
    const d=drag.current;if(!d)return;
    const dx=e.clientX-d.start.x,dy=e.clientY-d.start.y;
    if(!d.active&&Math.hypot(dx,dy)<4)return;
    d.active=true;const next={x:d.origin.x+dx/scale,y:d.origin.y+dy/scale};
    if(d.id)setMoved(prev=>new Map(prev).set(d.id,next));else setPan(next);
  }
  function adjust(factor:number){setZoom(z=>Math.min(50,Math.max(.3,z*factor)));}
  const lines=[...edges].filter(([,e])=>plan.points.has(e.a)&&plan.points.has(e.b)).map(([key,e])=>{
    const active=hover&&(e.a===hover||e.b===hover);
    const both=chosen.has(e.a)&&chosen.has(e.b);
    const mutual=chosen.has(e.a)&&shared.has(e.b)||chosen.has(e.b)&&shared.has(e.a);
    const color=detail===key?'#fff':routeEdges.has(key)||both?'#ffb557':mutual&&selected.length>1?'#68ebbe':active||mutual?'#44d7f5':'';
    return {key,...e,color};
  }).sort((a,b)=>Number(!!a.color)-Number(!!b.color));
  function proof(a:string,b:string){
    const edge=edges.get(pair(a,b))!;
    const labels=[...new Set(edge.records.map(f=>f.platform))].join(', ');
    return <button key={a+b} className="net-proof" onClick={()=>setDetail(pair(a,b))}>
      <span>{name(a)} ↔ {name(b)}</span><small>{labels}</small>
    </button>;
  }
  function row(id:string){
    const p=people.get(id)!;
    return <div className="net-row" key={id} onMouseEnter={()=>highlight(id)} onMouseLeave={()=>highlight('')}>
      <button className="net-select" onClick={()=>toggle(id)} aria-pressed={chosen.has(id)}>
        <span className="net-bullet">{chosen.has(id)?'✓':'+'}</span><span className="truncate">{p.name}</span>
        <small>{degree(id)}</small>
      </button>
      {p.profile&&<button aria-label={'Open '+p.name} title="Open profile" onClick={()=>onOpen(id)}><ChevronRight size={16}/></button>}
    </div>;
  }
  return <div data-friends className="network-view">
    <header className="net-head">
      <div className="mr-auto"><h2 className="font-display flex gap-2 items-center text-primary"><Icon size={19}/> FRIEND TREE</h2>
        <p>{db.profiles.length} profiles · {ids.length-db.profiles.length} other accounts · {edges.size} connected pairs</p>
      </div>
      <select aria-label="Filter network by platform" value={platform} onChange={e=>{
        setPlatform(e.target.value);select(selected.filter(id=>people.get(id)?.profile));setDetail('');setFocus(false);fit();
      }}><option value="">All platforms</option>{platforms.map(p=><option key={p}>{p}</option>)}</select>
      <Button variant="outline" onClick={onList}><List size={16} className="mr-2"/>List & edit</Button>
      <Button variant="outline" size="icon" aria-label="Close network" onClick={onClose}><X size={17}/></Button>
    </header>
    <main className="net-workspace">
      <div className="net-plot">
        <svg ref={svg} aria-label="Social network" onPointerDown={e=>start(e)} onPointerMove={move}
          onPointerCancel={()=>{drag.current=null;}} onPointerUp={()=>{
            const d=drag.current;drag.current=null;
            if(d&&!d.active){if(d.id)toggle(d.id);else setDetail('');}
          }} onWheel={e=>adjust(e.deltaY>0?0.86:1.16)}>
          <g transform={'translate('+size.x/2+' '+size.y/2+') scale('+scale+') translate('+pan.x+' '+pan.y+')'}>
            {lines.map(e=>{
              const a=point(e.a),b=point(e.b);
              const line={x1:a.x,x2:b.x,y1:a.y,y2:b.y};
              return <g key={e.key} onPointerDown={ev=>{ev.stopPropagation();setDetail(e.key);}} style={{cursor:'pointer'}}>
                <line {...line} stroke={e.color||'#5292ab'} strokeOpacity={e.color ? 0.91 : (selected.length || hover || detail) ? 0.13 : 0.48} strokeWidth={e.color?2.4:1.15} vectorEffect="non-scaling-stroke"/>
                <line {...line} stroke="transparent" strokeWidth={8} vectorEffect="non-scaling-stroke"><title>{name(e.a)} ↔ {name(e.b)} · {e.records.map(r=>r.platform).join(', ')}</title></line>
              </g>;
            })}
            {visible.map(id=>{
              const pos=point(id),p=people.get(id)!;
              const chosenHere=chosen.has(id),commonHere=shared.has(id)&&selected.length>1;
              const tint=chosenHere?'#ffb557':commonHere?'#68ebbe':route.has(id)?'#ffb557':p.profile?'#54d9f3':'#c4a4ff';
              const on=chosenHere||shared.has(id)||route.has(id)||hover===id||near.get(id)?.has(hover)||evidence?.a===id||evidence?.b===id;
              const label=p.name.length>20?p.name.slice(0,18)+'…':p.name;
              return <g key={id} transform={'translate('+pos.x+' '+pos.y+')'} onPointerDown={e=>start(e,id)}
                onPointerEnter={()=>{if(!drag.current)highlight(id);}} onPointerLeave={()=>highlight('')}
                opacity={highlighted&&!highlighted.has(id)&&!chosenHere ? .23 : selected.length&&!on ? .35 : 1} className="net-node">
                <title>{p.name} · {degree(id)} connections</title>
                {(chosenHere||commonHere||hover===id)&&<circle r="33" fill={tint} opacity=".15"/>}
                <circle r="25" stroke={tint} strokeWidth={chosenHere||commonHere?3:1.6} fill="#0a2031" strokeDasharray={p.profile?undefined:'4 3'}/>
                {p.profile?.photoUrl?<image x="-22" y="-22" width="44" height="44" href={p.profile.photoUrl} preserveAspectRatio="xMidYMid slice" style={{clipPath:'circle(50%)'}}/>:
                  <text textAnchor="middle" y="6" fontSize="17" fontWeight="bold" fill={tint}>{label.split(' ').map(v=>v[0]).slice(0,2).join('')}</text>}
                <rect x={-Math.max(42,label.length*3.95+8)} y="29" width={Math.max(84,label.length*7.9+16)} height="22" rx="6" fill="#061421" stroke={tint} strokeOpacity={on ? .55 : .2}/>
                <text textAnchor="middle" y="44" fill={on?tint:'#ddf4fb'} fontSize="15" fontWeight="700">{label}</text>
              </g>;
            })}
          </g>
        </svg>
        {!ids.length&&<div className="net-empty">Create profiles or import your workbook to start.</div>}
        <div className="net-controls">
          <button title="Zoom in" aria-label="Zoom in" onClick={()=>adjust(1.28)}><Plus/></button>
          <button title="Zoom out" aria-label="Zoom out" onClick={()=>adjust(.78)}><Minus/></button>
          <button title="Reset view" aria-label="Reset view" onClick={fit}><RotateCcw/></button>
          {!!selected.length&&<button onClick={()=>{fit();setFocus(!focus);}}><Crosshair/>{filtered?'Show all':'Focus'}</button>}
        </div>
        <div className="net-legend"><span>Profile</span><span>Selected / path</span><span>Common</span>{ids.length>db.profiles.length&&<span>Other account</span>}</div>
      </div>
      <aside className="net-side">
        <div className="net-side-top">
          <div className="flex justify-between items-center"><h3>{selected.length?'Selected ('+selected.length+')':'Explore connections'}</h3>
          {!!(selected.length||query||detail)&&<button onClick={reset} className="text-primary text-sm">Clear</button>}</div>
          {!!selected.length&&<div className="net-tags">{selected.map(id=><button key={id} onClick={()=>toggle(id)}>{name(id)} <X size={12}/></button>)}</div>}
          <div className="relative"><Search className="absolute left-3 top-3 text-muted-foreground" size={15}/><Input className="pl-9" placeholder="Find a person or account" value={query} onChange={e=>setQuery(e.target.value)}/></div>
        </div>
        <div className="net-scroll" ref={panel}>
          {evidence&&<section className="net-info"><button className="float-right" aria-label="Close evidence" onClick={()=>setDetail('')}><X size={16}/></button><h4>Recorded links</h4>
            {evidence.records.map(f=><p key={f.id}>{name(f.profileId)} listed {name(f.profileId===evidence.a?evidence.b:evidence.a)} on {f.platform}<small>{f.url}</small></p>)}</section>}
          {query?<><h4>Matches ({matches.length})</h4>{matches.map(row)}</>:<>
          {!selected.length&&<><p>Pick two people to see their shortest path. Select more to find contacts they all share. Click a line to inspect its source.</p>
            <h4>People by connection count</h4>{ids.map(row)}</>}
          {selected.length===1&&<><p>Select another person on the map or use search to compare them.</p>
            {people.get(selected[0])?.profile&&<button className="text-primary" onClick={()=>onOpen(selected[0])}>Open profile ›</button>}</>}
          {selected.length===2&&<section className="net-info"><h4>{path.length===2?'Direct connection':path.length?'Shortest path · '+(path.length-1)+' steps':'No recorded path'}</h4>
            {path.slice(1).map((id,i)=>proof(path[i],id))}
            {!path.length&&<p>These people are disconnected in the current platform filter.</p>}</section>}
          {!!selected.length&&<><h4>{selected.length===1?'Direct contacts':'Common contacts'} ({common.length})</h4>
            {!common.length&&<p>{selected.length===1?'No links recorded.':'No contact is directly connected to everyone selected.'}</p>}
            {common.map(id=><div className="net-common" key={id}>{row(id)}
              {selected.length>1&&<details><summary>How they connect</summary>{selected.map(s=>proof(s,id))}</details>}</div>)}
            {selected.length===1&&<><h4>Other people</h4>{ids.filter(id=>!chosen.has(id)&&!shared.has(id)).map(row)}</>}
          </>}
          </>}
        </div>
        <p className="net-note">Each line counts once in either direction. A link records a list entry. It does not confirm reciprocity.</p>
      </aside>
    </main>
  </div>;
}
