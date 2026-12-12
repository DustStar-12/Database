import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { X, User, Network, RotateCcw } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import type { Profile } from '../App';
import type { Group } from '../lib/friends';

export function profileTree(id:string, groups:Group[], profiles:Profile[]) {
  const center=profiles.find(p=>p.id===id);
  const branches=new Map<string,{id:string;label:string;photo?:string;networks:Set<string>;openId?:string}>();
  const people=new Map(profiles.map(p=>[p.id,p]));
  for(const g of groups) for(const link of g.entries) {
    const outgoing=link.profileId===id;
    if (!outgoing && g.matchedId!==id) continue;
    const other=outgoing?g.matchedId:link.profileId;
    const person=other?people.get(other):undefined;
    const key=other??g.key;
    const branch=branches.get(key)??{id:'branch'+branches.size,label:person?.fullName||g.name,photo:person?.photoUrl||undefined,networks:new Set<string>(),openId:other};
    branch.networks.add(link.platform);
    branches.set(key,branch);
  }
  return {name:center?.fullName||'Profile',nodes:[...branches.values()].map(b=>({...b,sub:[...b.networks].join(' / ')}))};
}


type Node = { id: string; label: string; sub?: string; photo?: string; center?: boolean; openId?:string };

export default function ConnectionGraph({ friend, profiles, onClose, onOpenProfile, personal }: {
  friend?: Group; personal?:ReturnType<typeof profileTree>;
  profiles: Profile[]; onClose: () => void; onOpenProfile: (id: string) => void;
}) {
  const W = 1000, H = 640, cx = W / 2, cy = H / 2;
  const branches:Node[]=personal?.nodes ?? friend!.profileIds.map((openId,i)=>{
    const p=profiles.find(x=>x.id===openId);
    return {id:'branch'+i,openId,label:p?.fullName||'Unnamed',sub:[...new Set(friend!.entries.filter(f=>f.profileId===openId).map(f=>f.platform))].join(' / '),photo:p?.photoUrl??undefined};
  });
  const ids=branches.map(n=>n.id);
  const title=personal?.name ?? friend!.name;
  const nodes: Node[]=[{id:'__f',center:true,label:title,openId:friend?.matchedId,sub:personal?'PROFILE':ids.length>1?'MUTUAL CONNECTION':'CONNECTION'},...branches];
  const initial = () => {
    const r = Math.max(170, ids.length * 33);
    const pos: Record<string, { x: number; y: number }> = { __f: { x: cx, y: cy } };
    ids.forEach((id, i) => {
      const a = (i / ids.length) * Math.PI * 2 - Math.PI / 2;
      pos[id] = { x: cx + Math.cos(a) * r * 1.4, y: cy + Math.sin(a) * r };
    });
    return pos;
  };
  const [pos, setPos] = useState(initial);
  const [zoom,setZoom]=useState(Math.min(1,7/ids.length));
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ id: string | null; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopPropagation(), onClose());
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);

  const scale = () => { const r = svg.current!.getBoundingClientRect(); return Math.max(W/r.width,H/r.height)/zoom; };
  const down = (e: React.PointerEvent, id: string | null) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const o = id ? pos[id] : pan;
    drag.current = { id, sx: e.clientX, sy: e.clientY, ox: o.x, oy: o.y, moved: false };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const s = scale(), dx = (e.clientX - d.sx) * s, dy = (e.clientY - d.sy) * s;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    if (d.id) setPos(p => ({ ...p, [d.id!]: { x: d.ox + dx, y: d.oy + dy } }));
    else setPan({ x: d.ox + dx, y: d.oy + dy });
  };
  const up = () => {
    const d = drag.current; drag.current = null;
    if (d?.id && !d.moved) { const profileId=nodes.find(n=>n.id===d.id)?.openId; if(profileId) onOpenProfile(profileId); }
  };

  const arc = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y;
    return `M${a.x},${a.y} Q${mx - dy * 0.25},${my + dx * 0.25} ${b.x},${b.y}`;
  };

  return (
    <div className="fixed inset-0 z-[60] bg-background/95 backdrop-blur-sm p-3 md:p-5 flex flex-col">
      <div className="holo-panel px-4 py-2 flex items-center justify-between gap-3 mb-3">
        <div>
          <h2 className="font-display text-primary glow-text flex items-center gap-2"><Network className="h-5 w-5" />CONNECTION TREE</h2>
          <p className="font-mono text-[11px] text-muted-foreground">{title} · {personal?'CONNECTIONS':friend?.networks.join(' / ')} · {ids.length}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="icon" aria-label="Zoom out" onClick={()=>setZoom(z=>z/1.25)}>−</Button>
          <Button variant="outline" size="icon" aria-label="Zoom in" onClick={()=>setZoom(z=>Math.min(4,z*1.25))}>+</Button>
          <Button variant="outline" size="icon" title="Reset layout"  onClick={() => { setZoom(Math.min(1,7/ids.length)); setPos(initial()); setPan({ x: 0, y: 0 }); }}><RotateCcw className="h-4 w-4" /></Button>
          <Button variant="outline" size="icon" onClick={onClose}><X className="h-4 w-4" /></Button>
        </div>
      </div>
      <div className="holo-panel flex-1 min-h-0 overflow-hidden">
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="w-full h-full touch-none select-none cursor-grab active:cursor-grabbing"
          onPointerDown={e => down(e, null)} onPointerMove={move} onPointerUp={up}>
          <defs>
            <filter id="glow"><feGaussianBlur stdDeviation="4" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
            <radialGradient id="core"><stop offset="0%" stopColor="hsl(var(--accent))" stopOpacity="0.9" /><stop offset="100%" stopColor="hsl(var(--accent))" stopOpacity="0.1" /></radialGradient>
            {nodes.map(n => n.photo && <clipPath key={n.id} id={`c-${n.id}`}><circle r="30" /></clipPath>)}
          </defs>
          <g transform={`translate(${cx},${cy}) scale(${zoom}) translate(${pan.x-cx},${pan.y-cy})`}>
            {[120, 220, 320].map(r => <circle key={r} cx={cx} cy={cy} r={r} fill="none" stroke="hsl(var(--primary))" strokeOpacity="0.08" strokeDasharray="4 8" />)}
            {ids.map((id, i) => {
              const d = arc(pos.__f, pos[id]);
              return (
                <g key={'e' + id}>
                  <path d={d} fill="none" stroke="hsl(var(--primary))" strokeWidth="2" strokeOpacity="0.85" filter="url(#glow)" />
                  <path d={d} fill="none" stroke="hsl(var(--accent))" strokeWidth="2" strokeDasharray="6 14">
                    <animate attributeName="stroke-dashoffset" from="40" to="0" dur={`${1.2 + i * 0.15}s`} repeatCount="indefinite" />
                  </path>
                </g>
              );
            })}
            {nodes.map(n => {
              const p = pos[n.id];
              return (
                <g key={n.id} transform={`translate(${p.x},${p.y})`} style={{ cursor: 'move' }} onPointerDown={e => down(e, n.id)}>
                <motion.g initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }}>
                  {n.center ? <>
                    <circle r="54" fill="url(#core)" opacity="0.4"><animate attributeName="r" values="46;60;46" dur="2.5s" repeatCount="indefinite" /></circle>
                    <circle r="36" fill="hsl(var(--card))" stroke="hsl(var(--accent))" strokeWidth="3" filter="url(#glow)" />
                    <foreignObject x="-14" y="-14" width="28" height="28"><User className="h-7 w-7 text-accent" /></foreignObject>
                  </> : <>
                    <circle r="36" fill="hsl(var(--card))" stroke="hsl(var(--primary))" strokeWidth="2.5" filter="url(#glow)" />
                    {n.photo ? <image href={n.photo} x="-30" y="-30" width="60" height="60" preserveAspectRatio="xMidYMid slice" clipPath={`url(#c-${n.id})`} />
                      : <text textAnchor="middle" dy="7" fontFamily="Orbitron" fontSize="18" fill="hsl(var(--primary))">{n.label.split(' ').map(w => w[0]).slice(0, 2).join('')}</text>}
                  </>}
                  <text y="56" textAnchor="middle" fontFamily="Rajdhani" fontWeight="700" fontSize="16" fill={n.center ? 'hsl(var(--accent))' : 'hsl(var(--foreground))'}>{n.label.length>24?n.label.slice(0,23)+'…':n.label}<title>{n.label}</title></text>
                  <text y="72" textAnchor="middle" fontFamily="JetBrains Mono" fontSize="10" fill="hsl(var(--muted-foreground))">{(n.sub ?? '').toUpperCase()}</text>
                </motion.g></g>
              );
            })}
          </g>
        </svg>
      </div>
      <p className="text-center font-mono text-[11px] text-muted-foreground mt-2">DRAG NODES TO REARRANGE · DRAG BACKGROUND TO PAN · CLICK A PROFILE TO OPEN IT</p>
    </div>
  );
}
