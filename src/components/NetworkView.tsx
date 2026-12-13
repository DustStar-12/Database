import {levelColor,nodeColor,linkColor,routeLevels} from '../lib/levels';
import LevelKey from './LevelKey';
import {lazy,Suspense,useEffect,useMemo,useRef,useState} from 'react';
import {ChevronRight, Crosshair, List, Minus, Network as Icon, Plus, RotateCcw, Search, X} from 'lucide-react';
import {Button} from '@project/components/ui/button';
import {Input} from '@project/components/ui/input';
import {buildNetwork,compare,layout,pair,pairLayout,routeOptions,highlightedRoutes,routeLayout} from '../lib/network';
import type {Snapshot} from '../lib/offline';
import './network.css';

import {analyze,largeNetwork,pageSize} from '../lib/analysis';
import {locations} from '../lib/geo';
const GPSMap=lazy(()=>import('./GPSMap'));
const modes=['Network','GPS map'] as const;
type Mode=typeof modes[number];
import GroupMap from './GroupMap';
import {crossings} from '../lib/atlas';
type Point={x:number;y:number};
const zero={x:0,y:0};
export default function NetworkView({db,initial,onList,onClose,onOpen}:{
  db:Snapshot;initial:string|null;onList:()=>void;onClose:()=>void;onOpen:(id:string)=>void
}){
  const [mode,setMode]=useState<Mode>('Network');
  const [discover,setDiscover]=useState(false);
  const [cross,setCross]=useState(-1),[wide,setWide]=useState(false);
  const [page,setPage]=useState(0),[limit,setLimit]=useState(60);
  const [platform,setPlatform]=useState(''),[query,setQuery]=useState('');
  const [selection,select]=useState<string[]>(initial?[initial]:[]);
  const [depth,setDepth]=useState(0);
  const [trace,setTrace]=useState(false);
  const [focus,setFocus]=useState(!!initial),[hover,highlight]=useState(''),[detail,setDetail]=useState('');
  const [pan,setPan]=useState(zero),[zoom,setZoom]=useState(1),[moved,setMoved]=useState(new Map<string,Point>());
  const [size,resize]=useState({x:900,y:650});
  const panel=useRef<HTMLDivElement>(null);
  useEffect(()=>{panel.current?.scrollTo(0,0);},[detail,selection,platform,query,mode,cross,discover]);
  const svg=useRef<SVGSVGElement>(null);
  const drag=useRef<{id:string;origin:Point;start:Point;active:boolean}|null>(null);
  const net=useMemo(()=>buildNetwork(db.profiles,db.friends,platform),[db,platform]);
  const analysis=useMemo(()=>analyze(net),[net]);
  const {groups,membership,bridges,overlaps}=analysis;
  const links=useMemo(()=>crossings(net,analysis),[net,analysis]);
  const crossing=links.routes[cross];
  const gps=mode==='GPS map';
  const coords=useMemo(()=>locations(net),[net]);
  const large=largeNetwork(net);
  const {people,near,edges,ids}=net;
  const result=useMemo(()=>compare(net,selection),[net,selection]);
  const {selected,common,exclusive,direct}=result;
  const highlights=useMemo(()=>highlightedRoutes(net,selected),[net,selected]);
  const options=useMemo(()=>routeOptions(net,selected,common,highlights),[net,selected,common,highlights]);
  const allRoutes=focus&&!discover&&!trace&&highlights.edges.size>0&&(depth===-1||(depth===0&&highlights.members.size+direct.length<=pageSize));
  const distances=highlights.distance;
  const subset=focus&& !discover?options.get(depth):undefined;
  const path=subset?.path??result.path;

  const contacts=allRoutes?[...new Set([...highlights.members,...direct])]:subset?[...subset.members]:selected.length===2?
    [...direct.filter(id=>highlights.members.has(id)),...direct.filter(id=>!highlights.members.has(id))]:direct;
  const neighbors=new Set(direct),chosen=new Set(selected),shared=new Set(common),route=new Set(path),routeEdges=new Set(path.slice(1).map((id,i)=>pair(path[i],id)));
  const levels=routeLevels(selected,path);
  const allowed=subset?.edges??(trace?routeEdges:undefined);
  const filtered=focus&&selected.length>0;
  const overview=!gps&&ids.length>0&&!filtered&&(large||discover);
  const pathOnly=filtered&&path.length>1&&trace;
  function tracePath(){setDepth(0);setTrace(true);setFocus(true);setPage(0);setDetail('');fit();}
  const pool=pathOnly?[]:filtered?contacts.filter(id=>!route.has(id)):ids;
  const paged=!allRoutes&&!subset&&!gps&&!overview&&pool.length>pageSize&&(large||filtered);
  const slice=paged?pool.slice(page*pageSize,(page+1)*pageSize):pool;
  const visible=gps||overview?[]:filtered?[...new Set([...selected,...path,...slice])]:slice;
  const plan=!gps&&filtered&&selected.length===2&&(allRoutes||subset)?
    routeLayout(net,selected,visible,subset?.edges??highlights.edges,highlights.members):
    !gps&&filtered&&selected.length===2?pairLayout(selected,path,slice,shared,near):layout(visible,size.x/size.y);
  const scale=Math.min(size.x/plan.w,size.y/plan.h)*zoom;
  const point=(id:string)=>moved.get(id)||plan.points.get(id)!;
  const name=(id:string)=>people.get(id)!.name;
  const degree=(id:string)=>near.get(id)!.size;
  const evidence=edges.get(detail);
  const matches=query.trim()?ids.filter(id=>[name(id),id,...people.get(id)!.accounts].join(' ').toLowerCase().includes(query.trim().toLowerCase())):ids;
  const highlighted=query.trim()?new Set(matches):null;
  const platforms=[...new Set(db.friends.map(f=>f.platform))].sort();
  function fit(){setPan(zero);setZoom(1);setMoved(new Map());highlight('');}
  function change(next:Mode){
    setMode(next);setCross(-1);setWide(false);setPage(0);setQuery('');setDetail('');fit();
    setFocus(!discover&&!!selected.length);
  }
  function inspect(ids:string[],next:Mode=mode){
    setDiscover(false);
    setDepth(0);setTrace(false);change(next);select(ids);setFocus(true);
  }
  function showLink(i:number){
    setCross(i);setDetail('');setQuery('');setWide(false);
  }
  function reset(){setDiscover(false);setDepth(0);setTrace(false);setPage(0);setCross(-1);setWide(false);select([]);setFocus(false);setQuery('');setDetail('');fit();}
  function toggle(id:string){
    const next=chosen.has(id)?selected.filter(k=>k!==id):[...selected,id];
    setDepth(0);setTrace(false);select(next);setDetail('');setQuery('');
    highlight('');setPage(0);setCross(-1);setWide(false);
    setDiscover(false);
    if(next.length){setFocus(true);fit();}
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
  const lines=(overview?[]:[...edges]).filter(([,e])=>plan.points.has(e.a)&&plan.points.has(e.b)&&(!filtered||!allowed||allowed.has(pair(e.a,e.b)))).map(([key,e])=>{
    const active=hover&&(e.a===hover||e.b===hover);
    const both=chosen.has(e.a)&&chosen.has(e.b);
    const mutual=chosen.has(e.a)&&shared.has(e.b)||chosen.has(e.b)&&shared.has(e.a);
    const color=detail===key?'#fff':routeEdges.has(key)?linkColor(Math.max(levels.get(e.a)!,levels.get(e.b)!),path.length):both?'#ffb557':mutual?levelColor(1):active?'#44d7f5':'';
    if(highlights.edges.has(key))return {key,...e,color:detail===key?'#fff':levelColor(Math.max(distances.get(e.a)!,distances.get(e.b)!)),peer:false,branch:false};
    const peer=filtered&&!chosen.has(e.a)&&!chosen.has(e.b)&&!routeEdges.has(key);
    const branch=filtered&&selected.length===2&&!peer&&!mutual&&!routeEdges.has(key)&&!subset;
    if(peer)return {key,...e,color:detail===key?'#fff':active?'#96e8ff':subset?'#94cdff':'#9bb4ce',branch:false,peer:!active&&detail!==key&&!subset};
    return {key,...e,color:color||(branch||subset?levelColor(1):''),peer:false,branch:branch&&!active&&key!==detail};
  }).sort((a,b)=>Number(b.peer)-Number(a.peer)||Number(b.branch)-Number(a.branch)||Number(!!a.color)-Number(!!b.color));
  function proof(a:string,b:string,step?:number){
    const edge=edges.get(pair(a,b))!;
    const labels=[...new Set(edge.records.map(f=>f.platform))].join(', ');
    return <button key={a+b} className="net-proof" onClick={()=>setDetail(pair(a,b))}>
      <span>{step&&<b className="net-step" style={{background:levelColor(Math.max(distances.get(a)??0,distances.get(b)??0))}}>{step}</b>}{name(a)} ↔ {name(b)}</span><small>{labels}</small>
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
  function rows(list:string[]){
    return <>{list.slice(0,limit).map(row)}{list.length>limit&&<button className="net-more" onClick={()=>setLimit(limit+60)}>Show more ({list.length-limit} remaining)</button>}</>;
  }
  function groupConnections(){
    return <>
      <h4>Between groups ({links.routes.length})</h4>
      {!links.routes.length&&<p>No recorded links between groups.</p>}
      {links.routes.slice(0,limit).map(({from,to,links},i)=>
        <button key={i} className="net-result" aria-pressed={i===cross} onClick={()=>showLink(i)}>
          {groups[from].title} ↔ {groups[to].title}<small>{links.length} {links.length===1?'pair':'pairs'}</small>
        </button>)}
      {links.routes.length>limit&&<button className="net-more" onClick={()=>setLimit(limit+60)}>More groups</button>}
    </>;
  }
  return <div data-friends className="network-view">
    <header className="net-head">
      <div className="mr-auto"><h2 className="font-display flex gap-2 items-center text-primary"><Icon size={19}/> NETWORK ANALYSIS</h2>
        <p>{db.profiles.length} profiles · {ids.length-db.profiles.length} other accounts · {edges.size} connected pairs</p>
      </div>
      <select aria-label="Filter network by platform" value={platform} onChange={e=>{
        setCross(-1);setWide(false);setPage(0);setDepth(0);setTrace(false);setPlatform(e.target.value);select(selected.filter(id=>people.get(id)?.profile));setDetail('');setFocus(!discover);fit();
      }}><option value="">All platforms</option>{platforms.map(p=><option key={p}>{p}</option>)}</select>
      <Button variant="outline" onClick={onList}><List size={16} className="mr-2"/>List & edit</Button>
      <Button variant="outline" size="icon" aria-label="Close network" onClick={onClose}><X size={17}/></Button>
    </header>
    <nav className="net-tabs" aria-label="Network analysis">
      {modes.map(m=><button key={m} aria-pressed={m===mode} onClick={()=>change(m)}>{m}</button>)}
      <div className="net-tools">
        <button aria-pressed={!discover} onClick={()=>{setDiscover(false);setQuery('');setDetail('');setCross(-1);setWide(false);setFocus(true);fit();}}>Compare</button>
        <button aria-pressed={discover} onClick={()=>{setDiscover(true);setFocus(false);setPage(0);setQuery('');setDetail('');setCross(-1);setWide(false);fit();}}>Discover</button>
      </div>
      <span>{gps?coords.size+' GPS profiles':overview?ids.length+' people · '+groups.length+' groups':visible.length+' of '+ids.length+' visible'}</span>
    </nav>
    <main className={'net-workspace'+(wide&&(overview||gps)?' atlas-wide':'')}>
      <div className="net-plot">
        {gps&&<Suspense fallback={<div className="net-empty">Loading offline map…</div>}>
          <GPSMap net={net} coords={coords} membership={membership} selected={selected} highlights={highlights.edges} distances={distances} allowed={allowed} common={pathOnly?[]:contacts} shared={shared} path={path} tracing={pathOnly}
            focused={filtered} focus={()=>{setDiscover(false);setFocus(!focus);}} choose={toggle} wide={wide} expand={()=>setWide(!wide)}
            matches={highlighted} hover={hover} detail={detail}
            connect={(a,b)=>{inspect([a,b],'GPS map');setDetail(pair(a,b));}}/>
        </Suspense>}
        {overview&&<GroupMap key={platform} net={net} analysis={analysis} links={links} active={cross} onLink={showLink}
          onPerson={toggle} highlights={highlights} selected={selected} hover={hover} matches={highlighted} wide={wide} onWide={()=>setWide(!wide)}/>}
        <svg style={{visibility:gps||overview?'hidden':'visible'}} ref={svg} aria-label="Social network" onPointerDown={e=>start(e)} onPointerMove={move}
          onPointerCancel={()=>{drag.current=null;}} onPointerUp={()=>{
            const d=drag.current;drag.current=null;
            if(d&&!d.active){if(d.id)toggle(d.id);else setDetail('');}
          }} onWheel={e=>adjust(e.deltaY>0?0.86:1.16)}>
          <g transform={'translate('+size.x/2+' '+size.y/2+') scale('+scale+') translate('+pan.x+' '+pan.y+')'}>
            {lines.map(e=>{
              const a=point(e.a),b=point(e.b);
              const line={x1:a.x,x2:b.x,y1:a.y,y2:b.y};
              return <g key={e.key} onPointerDown={ev=>{ev.stopPropagation();setDetail(e.key);}} style={{cursor:'pointer'}}>
                <line {...line} stroke={e.color||'#5292ab'} strokeOpacity={e.peer ? .46 : e.branch ? .4 : e.color ? 0.91 : (selected.length || hover || detail) ? 0.13 : 0.48} strokeWidth={e.peer?1:e.branch?1.3:e.color?2.4:1.15} strokeDasharray={e.branch?"4 3":undefined} vectorEffect="non-scaling-stroke"/>
                <line {...line} stroke="transparent" strokeWidth={8} vectorEffect="non-scaling-stroke"><title>{name(e.a)} ↔ {name(e.b)} · {e.records.map(r=>r.platform).join(', ')}</title></line>
              </g>;
            })}
            {visible.map(id=>{
              const pos=point(id),p=people.get(id)!;
              const chosenHere=chosen.has(id),commonHere=selected.length===2?highlights.members.has(id):shared.has(id)&&selected.length>1;
              const tint=distances.has(id)?levelColor(distances.get(id)!):levels.has(id)?nodeColor(levels.get(id)!,path.length||1):chosenHere?levelColor(0):neighbors.has(id)?levelColor(1):p.profile?'#54d9f3':'#c4a4ff';
              const on=commonHere||chosenHere||neighbors.has(id)||route.has(id)||hover===id||near.get(id)?.has(hover)||evidence?.a===id||evidence?.b===id;
              const label=p.name.length>20?p.name.slice(0,18)+'…':p.name;
              return <g key={id} transform={'translate('+pos.x+' '+pos.y+')'} onPointerDown={e=>start(e,id)}
                onPointerEnter={()=>{if(!drag.current)highlight(id);}} onPointerLeave={()=>highlight('')}
                opacity={highlighted&&!highlighted.has(id)&&!chosenHere ? .23 : selected.length&&!on ? .35 : 1} className="net-node">
                <title>{p.name} · {degree(id)} connections</title>
                {(chosenHere||commonHere||hover===id)&&<circle r="33" fill={tint} opacity=".15"/>}
                <circle r="25" stroke={tint} strokeWidth={chosenHere||commonHere?3:1.6} fill="#0a2031" strokeDasharray={p.profile?undefined:'4 3'}/>
                {p.profile?.photoUrl?<image x="-22" y="-22" width="44" height="44" href={p.profile.photoUrl} preserveAspectRatio="xMidYMid slice" style={{clipPath:'circle(50%)'}}/>:
                  <text textAnchor="middle" y="6" fontSize="17" fontWeight="bold" fill={tint}>{label.split(' ').map(v=>v[0]).slice(0,2).join('')}</text>}
                {filtered&&(route.has(id)||allRoutes&&commonHere||!!subset&&commonHere)&&<g transform="translate(20 -20)"><circle r="12" fill={tint}/><text textAnchor="middle" fontSize="14" fontWeight="bold" y="5" fill="#0a1923">{distances.has(id)?'L'+distances.get(id):levels.get(id)}</text></g>}
                <rect x={-Math.max(42,label.length*3.95+8)} y="29" width={Math.max(84,label.length*7.9+16)} height="22" rx="6" fill="#061421" stroke={tint} strokeOpacity={on ? .55 : .2}/>
                <text textAnchor="middle" y="44" fill={on?tint:'#ddf4fb'} fontSize="15" fontWeight="700">{label}</text>
              </g>;
            })}
          </g>
        </svg>
        {!ids.length&&<div className="net-empty">Create profiles or import your workbook to start.</div>}
        {!gps&&!overview&&<div className="net-controls">
          <button title="Zoom in" aria-label="Zoom in" onClick={()=>adjust(1.28)}><Plus/></button>
          <button title="Zoom out" aria-label="Zoom out" onClick={()=>adjust(.78)}><Minus/></button>
          <button title="Reset view" aria-label="Reset view" onClick={fit}><RotateCcw/></button>
          {!!selected.length&&<button onClick={()=>{fit();setPage(0);setCross(-1);setWide(false);setDetail('');setFocus(!focus);}}><Crosshair/>{filtered?(large?'Groups':'Show all'):'Focus'}</button>}
        </div>}
        {paged&&<div className="net-pages">
          <button disabled={!page} onClick={()=>{setPage(page-1);fit();setDetail('')}}>‹</button>
          {filtered?'Contacts':'Members'} {page+1} / {Math.ceil(pool.length/pageSize)}
          <button disabled={(page+1)*pageSize>=pool.length} onClick={()=>{setPage(page+1);fit();setDetail('')}}>›</button>
        </div>}
        {!gps&&!overview&&!paged&&filtered&&levels.size>0&&<LevelKey maxLevel={selected.length===2?visible.reduce((m,id)=>Math.max(m,distances.get(id)??0),0):undefined} length={path.length} friends={!pathOnly&&contacts.length>0}/>}
        {!gps&&!overview&&!paged&&!(filtered&&levels.size)&&<div className="net-legend"><span>Profile</span><span>Selected / path</span><span>Common</span>{ids.length>db.profiles.length&&<span>Other account</span>}</div>}
      </div>
      <aside className="net-side">
        <div className="net-side-top">
          <div className="flex justify-between items-center"><h3>{discover?'Network findings':selected.length?'Selected ('+selected.length+')':'Compare profiles'}</h3>
          {!!(selected.length||query||detail||crossing)&&<button onClick={reset} className="text-primary text-sm">Clear</button>}</div>
          {!discover&&!!selected.length&&<div className="net-tags">{selected.map(id=><button key={id} style={levels.has(id)?{color:nodeColor(levels.get(id)!,path.length||1),borderColor:nodeColor(levels.get(id)!,path.length||1),background:'#091923'}:undefined} onClick={()=>toggle(id)}>{name(id)} <X size={12}/></button>)}</div>}
          {!discover&&selected.length===2&&<div className="pair-tools">
          <div className="net-pair">
            {highlights.edges.size>0&&<button aria-pressed={allRoutes} onClick={()=>{setDepth(-1);setTrace(false);setFocus(true);setPage(0);setDetail('');fit();}}>All routes</button>}
            <button aria-pressed={filtered&&!pathOnly&&!subset&&!allRoutes} onClick={()=>{setDepth(-2);setTrace(false);setFocus(true);setDetail('');setPage(0);fit();}}>Friends ({direct.length})</button>
            {path.length>0&&<button aria-pressed={pathOnly} onClick={tracePath}>Shortest path</button>}
          </div>
          {options.size>0&&<div className="net-pair degree-picker" aria-label="Connection degree">
            {[1,2,3,4,5,6].filter(d=>options.has(d)).map(d=><button key={d} aria-pressed={filtered&&depth===d}
              title={d+(d===1?' link':' links')+' between the selected people'}
              onClick={()=>{setDepth(depth===d&&filtered?0:d);setTrace(false);setFocus(true);setPage(0);setDetail('');setQuery('');fit();}}>
              {d===1?'1st':d===2?'2nd':d===3?'3rd':d+'th'}
            </button>)}
          </div>}
          </div>}
          <div className="relative"><Search className="absolute left-3 top-3 text-muted-foreground" size={15}/><Input className="pl-9" placeholder="Find a person or account" value={query} onChange={e=>{setDiscover(false);setQuery(e.target.value);setLimit(60)}}/></div>
        </div>
        <div className="net-scroll" ref={panel}>
          {!discover&&selected.length===2&&path.length>0&&!query&&<section className="net-info">
            {allRoutes&&<p>{highlights.edges.size} links on routes · {highlights.members.size} people</p>}
            {!subset&&!pathOnly&&!allRoutes&&<p>Choose All routes for all {highlights.edges.size} connecting links.</p>}
            {subset&&<p>{subset.count+' matching '+(subset.count===1?'route':'routes')+' · '+depth+(depth===1?' link':' links')}</p>}
            <h4>{!subset?'Shortest · ':''}{path.length-1} {path.length===2?'step':'steps'} · {path.length-2} {path.length===3?'intermediary':'intermediaries'}</h4>
            <p className="net-chain">{path.map((id,i)=><span key={id}>{i>0&&' → '}<b style={{color:levelColor(distances.get(id)??0)}}>{i===0?'Start':i===path.length-1?'End':'L'+distances.get(id)} · {name(id)}</b></span>)}</p>
            {gps&&path.some(id=>!coords.has(id))&&<p>Missing GPS for {path.filter(id=>!coords.has(id)).map(name).join(', ')}. These steps remain in the list.</p>}

            {gps&&<button className="net-more" onClick={()=>change('Network')}>View in tree</button>}
          </section>}
          {!discover&&gps&&!!selected.length&&<section className="net-info"><h4>Saved locations</h4>{selected.map(id=>{
            const pos=coords.get(id);
            return <p key={id}>{name(id)}<small>{pos?pos.y.toFixed(5)+', '+pos.x.toFixed(5):'No GPS coordinates'}</small></p>;
          })}</section>}
          {evidence&&<section className="net-info"><button className="float-right" aria-label="Close evidence" onClick={()=>setDetail('')}><X size={16}/></button><h4>Recorded links</h4>
            {evidence.records.map(f=><p key={f.id}>{name(f.profileId)} listed {name(f.profileId===evidence.a?evidence.b:evidence.a)} on {f.platform}<small>{f.url}</small></p>)}</section>}
          {(overview||gps)&&crossing&&!query&&<section className="net-info">
            <button className="float-right" aria-label="Close group links" onClick={()=>showLink(-1)}><X size={16}/></button>
            <h4>{groups[crossing.from].title} ↔ {groups[crossing.to].title}</h4>
            <p>{crossing.links.length} connected {crossing.links.length===1?'pair':'pairs'} · Select a pair for its source.</p>
            {crossing.links.slice(0,limit).map(({a,b})=><div key={pair(a,b)}>{proof(a,b)}
              <button className="net-more" onClick={()=>inspect([a,b])}>{gps?'Focus on map':'Compare pair'}</button></div>)}
            {crossing.links.length>limit&&<button className="net-more" onClick={()=>setLimit(limit+60)}>Show more pairs</button>}
          </section>}
          {!discover&&overview&&selected.length>0&&<button className="net-more" onClick={()=>{setFocus(true);fit();}}>Focus on selection</button>}
          {query?<><h4>Matches ({matches.length})</h4> {rows(matches)}</>:discover?<>
            <h4>Bridge contacts ({bridges.length})</h4>
            <p>Removing a bridge from the map would split its connected network into separate parts.</p>
            {!bridges.length&&<p>No single contact splits this network.</p>}
            {bridges.slice(0,limit).map(([id,count])=><button key={id} className="net-result" onClick={()=>inspect([id])}>{name(id)}<small>{count} parts</small></button>)}
            {bridges.length>limit&&<button className="net-more" onClick={()=>setLimit(limit+60)}>More bridges</button>}
            <h4>Pairs with most shared contacts</h4>
            {overlaps===null?<p>Too many links for automatic ranking. Select two profiles in Compare for an exact result.</p>:!overlaps.length?<p>No saved profiles share contacts.</p>:overlaps.map(({a,b,count})=>
              <button key={pair(a,b)} className="net-result" onClick={()=>inspect([a,b])}>{name(a)} &amp; {name(b)}<small>{count} shared</small></button>)}
            <h4>About groups</h4><p>Groups are estimates based on link density. They change with the platform filter. Unlinked profiles are listed separately.</p>
          </>:<>
          {!selected.length&&<><p>{gps?'Click a line to see both people and their direct friends. Select a dot for its neighbors. Gold lines cross groups. Drag to pan and scroll to zoom.':overview?'Click a gold line to see who connects two groups. Pick a dot to explore a person or search by name.':'Pick a person to explore their contacts. Select a second person to compare. Click a line to see its source.'}</p>
            {(overview||gps)&&groupConnections()}
            <h4>People by connection count</h4>{rows(ids)}</>}
          {selected.length===1&&<><p>{groups[membership.get(selected[0])!]?.title} · {degree(selected[0])} connections. Select another person to compare.</p>
            {people.get(selected[0])?.profile&&<button className="text-primary" onClick={()=>onOpen(selected[0])}>Open profile ›</button>}</>}
          {selected.length===2&&<section className="net-info"><h4>{path.length===2?'Direct connection':path.length?(subset?'Selected path · ':'Shortest path · ')+(path.length-1)+' steps':'No recorded path'}</h4>
            <p>{common.length} shared · {direct.length} distinct contacts outside this pair</p>
            {!gps&&selected.every(id=>coords.has(id))&&<button className="net-more" onClick={()=>change('GPS map')}>Focus on GPS map</button>}
            {path.slice(1).map((id,i)=>proof(path[i],id,i+1))}
            {!path.length&&<p>These people are disconnected in the current platform filter.</p>}</section>}
          {selected.length===2&&highlights.edges.size>0&&<details className="net-routes"><summary>All connecting links ({highlights.edges.size})</summary>
            {[...highlights.edges].slice(0,limit).map(key=>{const e=edges.get(key)!;return proof(e.a,e.b);})}
            {highlights.edges.size>limit&&<button className="net-more" onClick={()=>setLimit(limit+60)}>Show more links</button>}
          </details>}
          {selected.length===2&&<div className="net-lists">
            {exclusive.map((list,i)=><details key={selected[i]}>
              <summary>Friends of {name(selected[i])} only ({list.length})</summary>
              {list.length?rows(list):<p>No exclusive contacts.</p>}
            </details>)}
          </div>}
          {!!selected.length&&<><h4>{selected.length===1?'Direct contacts':'Common contacts'} ({common.length})</h4>
            {!common.length&&<p>{selected.length===1?'No links recorded.':'No contact is directly connected to everyone selected.'}</p>}
            {common.slice(0,limit).map(id=><div className="net-common" key={id}>{row(id)}
              {selected.length>1&&<details><summary>How they connect</summary>{selected.map(s=>proof(s,id))}</details>}</div>)}
            {common.length>limit&&<button className="net-more" onClick={()=>setLimit(limit+60)}>More contacts</button>}
            {selected.length===1&&<><h4>Other people</h4>{rows(ids.filter(id=>!chosen.has(id)&&!shared.has(id)))}</>}
          </>}
          </>}
        </div>
        <p className="net-note">{filtered&&selected.length===2&&!pathOnly?'Solid lines show routes between the pair. Thin lines show other friendships. Dashed lines show side branches. ':gps?'Saved coordinates only. Lines represent recorded connections. ':filtered?'Focus shows links to the selection and path steps. ':paged?'Only links within this page are drawn. ':''}Each line counts once in either direction. A link records a list entry. It does not confirm reciprocity.</p>
      </aside>
    </main>
  </div>;
}
