import {pair} from '../lib/network';
import {useMemo,useRef,useState} from 'react';
import {Minus,Plus,RotateCcw,Maximize2,Minimize2} from 'lucide-react';
import {atlas,type Analysis,type crossings,type Point} from '../lib/atlas';
import type {Network} from '../lib/network';

const palette=['#53dcf4','#a899ff','#62e1b2','#f58db8','#83b6ff','#c7dd71'];
const origin={x:0,y:0,z:1};
export default function GroupMap({net,analysis,links,active,onLink,onPerson,selected,highlights,hover,matches,wide,onWide}:{
  net:Network;analysis:Analysis;links:ReturnType<typeof crossings>;active:number;onLink:(i:number)=>void;
  highlights:{edges:Set<string>;members:Set<string>};onPerson:(id:string)=>void;selected:string[];hover:string;matches:Set<string>|null;wide:boolean;onWide:()=>void
}){
  const [view,set]=useState(origin),[ratio,resize]=useState(1.3),[tip,pointAt]=useState('');
  const container=useRef<SVGSVGElement|null>(null);
  const observer=useRef<ResizeObserver|null>(null);
  const measure=useMemo(()=> (el:SVGSVGElement|null)=>{
    observer.current?.disconnect();container.current=el;
    if(!el)return;
    observer.current=new ResizeObserver(([e])=>{
      const {width,height}=e.contentRect;
      if(width&&height){resize(width/height);set(origin);}
    });observer.current.observe(el);
  },[]);
  const drag=useRef<{p:Point;view:typeof origin;moved:boolean}|null>(null);
  const map=useMemo(()=>atlas(analysis,links,ratio),[analysis,links,ratio]);
  const {w,h,points,sections}=map;
  const {routes}=links;
  const current=routes[active];
  const ends=new Set(current?.links.flatMap(e=>[e.a,e.b]));
  const who=tip||hover;
  const name=(id:string)=>net.people.get(id)!.name;
  const local=(e:{clientX:number;clientY:number})=>new DOMPoint(e.clientX,e.clientY).matrixTransform(container.current!.getScreenCTM()!.inverse());
  function zoom(factor:number,p={x:w/2,y:h/2}){
    set(v=>{
      const z=Math.max(1,Math.min(40,v.z*factor));
      return z===1?origin:{z,x:p.x-(p.x-v.x)*z/v.z,y:p.y-(p.y-v.y)*z/v.z};
    });
  }
  function centerOn(p:Point,r:number){
    const z=Math.max(1,Math.min(35,Math.min(w,h)/(2.55*r)));
    set({x:w/2-p.x*z,y:h/2-p.y*z,z});
  }
  const labels=view.z>1.5&&view.z*1000/Math.max(w,h)>2.7;
  return <div className="atlas">
    <svg ref={measure} viewBox={'0 0 '+w+' '+h} aria-label="All profiles grouped by connections"
      onWheel={e=>zoom(Math.exp(-Math.max(-120,Math.min(120,e.deltaY))*.002),local(e))}
      onPointerDown={e=>{
        if(e.button!==0)return;
        drag.current={p:local(e),view,moved:false};
      }}
      onPointerMove={e=>{
        const d=drag.current;if(!d)return;
        const p=local(e),dx=p.x-d.p.x,dy=p.y-d.p.y;
        if(!d.moved&&Math.hypot(dx,dy)<4)return;
        d.moved=true;container.current!.setPointerCapture(e.pointerId);
        set({...d.view,x:d.view.x+dx,y:d.view.y+dy});
      }}
      onPointerCancel={()=>drag.current=null}
      onPointerUp={e=>{if(drag.current?.moved)e.preventDefault();drag.current=null;}}
      onPointerLeave={()=>{if(!drag.current?.moved)drag.current=null;pointAt('');}}>
      <g transform={'translate('+view.x+' '+view.y+') scale('+view.z+')'}>
        {sections.map(({index,center,radius,group,lines})=>{
          const color=palette[index%palette.length];
          const lit=!current||current.from===index||current.to===index;
          return <g key={index} opacity={lit?1:.32}>
            <circle cx={center.x} cy={center.y} r={radius} fill="#091d2c" stroke={color} strokeOpacity=".7" strokeWidth="1.4"/>
            <circle cx={center.x} cy={center.y} r={radius-2} fill={color} fillOpacity=".065" onClick={()=>centerOn(center,radius)} className="atlas-section"/>
            {!current&&highlights.edges.size>0&&links.internal[index].filter(e=>highlights.edges.has(pair(e.a,e.b))).map(e=>{
              const a=points.get(e.a)!,b=points.get(e.b)!;
              return <line key={pair(e.a,e.b)} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#20e1fa" strokeWidth={2} pointerEvents="none"/>;
            })}
            <path d={lines} stroke={color} strokeOpacity={view.z>2?.27:.16} strokeWidth=".8" fill="none" pointerEvents="none"/>
          </g>;
        })}
        {routes.map(({from,to,links},i)=>{
          const line={d:map.paths[i],fill:'none',strokeLinecap:'round' as const,strokeLinejoin:'round' as const};
          const chosen=i===active;
          const via=!current&&links.some(e=>highlights.edges.has(pair(e.a,e.b)));
          return <g key={i} onClick={()=>onLink(i)} className="atlas-cross">
            <title>{analysis.groups[from].title} ↔ {analysis.groups[to].title} · {links.length} pairs</title>
            <path {...line} stroke={chosen?'white':via?'#20e1fa':'#ffbb65'} strokeOpacity={current&&!chosen?.16:.96}
              strokeWidth={chosen||via?4:Math.min(6,1.8+Math.log2(links.length))} vectorEffect="non-scaling-stroke"/>
            <path {...line} stroke="transparent" strokeWidth="9" vectorEffect="non-scaling-stroke"/>
          </g>;
        })}
        {sections.map(({index,center,radius,group})=>{
          const color=palette[index%palette.length];
          const lit=!current||current.from===index||current.to===index;
          const r=Math.min(5,radius*.42/Math.sqrt(group.members.length));
          return <g key={index}>
            {group.members.map(id=>{
              const p=points.get(id)!;
              const via=!current&&highlights.members.has(id);
              const hot=via||ends.has(id)||id===who||selected.includes(id)||matches?.has(id);
              return <circle key={id} cx={p.x} cy={p.y} r={hot?r+2:r} fill={via&&!selected.includes(id)?'#20e1fa':hot?'#fff3bd':color}
                opacity={hot?1:matches||!lit?.23:1} stroke={hot?'#ffae41':'#08151f'} strokeWidth={hot?2:.85}
                onPointerEnter={()=>pointAt(id)} onPointerLeave={()=>pointAt('')} onClick={()=>onPerson(id)} className="atlas-person">
                <title>{name(id)} · {group.title}</title>
              </circle>;
            })}
            {labels&&group.members.map(id=>{
              const p=points.get(id)!;
              return <text key={id} x={p.x} y={p.y+r+4.5} fontSize={Math.min(4.5,r)} textAnchor="middle" fill="white" stroke="#08151f" strokeWidth="1.6" paintOrder="stroke" pointerEvents="none">{name(id).slice(0,15)}</text>;
            })}
            <g className="atlas-section" onClick={()=>centerOn(center,radius)} transform={'translate('+center.x+' '+(center.y+radius+14)+')'}>
              <rect x="-68" y="-12" width="136" height="25" rx="8" fill="#071521" stroke={color} strokeOpacity=".4"/>
              <text textAnchor="middle" y="6" fill="#e2f5ff" fontWeight="700" fontSize="19">{group.title} <tspan fill={color}>· {group.members.length}</tspan></text>
            </g>
          </g>;
        })}
      </g>
    </svg>
    <div className="net-controls">
      <button aria-label="Zoom in" onClick={()=>zoom(1.45)}><Plus/></button>
      <button aria-label="Zoom out" onClick={()=>zoom(1/1.45)}><Minus/></button>
      <button aria-label="Fit all groups" title="Fit all groups" onClick={()=>{set(origin);onLink(-1);}}><RotateCcw/></button>
      <button onClick={onWide}>{wide?<Minimize2/>:<Maximize2/>}{wide?'Details':'Expand'}</button>
    </div>
    <div className="atlas-caption">{who&&net.people.has(who)?name(who)+' · '+net.near.get(who)!.size+' contacts':<><b>●</b> Person &nbsp; <strong>━━</strong> Between groups &nbsp; · &nbsp; Click a group to zoom</>}</div>
  </div>;
}
