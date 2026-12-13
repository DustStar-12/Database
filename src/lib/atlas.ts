import type {Network,Edge} from './network';
import type {analyze} from './analysis';

export type Analysis=ReturnType<typeof analyze>;
export type Point={x:number;y:number};
export type Crossing={from:number;to:number;links:Edge[]};
export function crossings(net:Network,{groups,membership}:Analysis){
  const pairs=new Map<string,Crossing>();
  const internal=groups.map(()=>[] as Edge[]);
  for(const edge of net.edges.values()){
    const a=membership.get(edge.a)!,b=membership.get(edge.b)!;
    if(a===b){internal[a].push(edge);continue;}
    const from=Math.min(a,b),to=Math.max(a,b),key=from+':'+to;
    if(!pairs.has(key))pairs.set(key,{from,to,links:[]});
    pairs.get(key)!.links.push(edge);
  }
  const routes=[...pairs.values()].sort((a,b)=>b.links.length-a.links.length);
  return {internal,routes};
}

// Walk the strongest remaining connections along a winding grid, keeping
// neighboring groups together without overlapping their boundaries.
export function atlas({groups}:Analysis,{internal,routes}:ReturnType<typeof crossings>,ratio:number){
  const n=groups.length;
  const neighbors=groups.map(()=>[] as number[]);
  for(const {from,to} of routes){neighbors[from].push(to);neighbors[to].push(from);}
  const remaining=new Set(groups.map((_,i)=>i).sort((a,b)=>(neighbors[a].length||Infinity)-(neighbors[b].length||Infinity))),order:number[]=[];
  while(remaining.size){
    const last=order.at(-1);
    const next=(last===undefined?undefined:neighbors[last].find(i=>remaining.has(i)))??remaining.values().next().value!;
    order.push(next);remaining.delete(next);
  }
  const cols=Math.max(1,Math.min(n,Math.round(Math.sqrt(n*Math.max(.4,Math.min(3,ratio))))));
  const rows=Math.max(1,Math.ceil(n/cols));
  const centers:Point[]=[],points=new Map<string,Point>();
  const largest=groups.reduce((v,g)=>Math.max(v,g.members.length),1);
  const sections=order.map((index,k)=>{
    const row=Math.floor(k/cols),col=k%cols;
    const center={x:(row%2?cols-1-col:col)*200+100,y:row*210+96};
    centers[index]=center;
    const group=groups[index],count=group.members.length;
    const radius=37+40*Math.sqrt(count/largest);
    group.members.forEach((id,i)=>{
      const t=i*2.39996323,r=(radius-8)*Math.sqrt(i/count);
      points.set(id,{x:center.x+Math.cos(t)*r,y:center.y+Math.sin(t)*r});
    });
    const lines=internal[index].map(({a,b})=>{
      const p=points.get(a)!,q=points.get(b)!;
      return 'M'+p.x.toFixed(2)+' '+p.y.toFixed(2)+'L'+q.x.toFixed(2)+' '+q.y.toFixed(2);
    }).join('');
    return {index,center,radius,lines,group};
  });
  const radii:number[]=[];
  for(const section of sections)radii[section.index]=section.radius;
  // Keep longer routes in the gutters. Don't draw a line across an unrelated group.
  const paths=routes.map(({from,to},i)=>{
    const a=centers[from],b=centers[to],dx=b.x-a.x,dy=b.y-a.y;
    const side=Math.sign(dx)|| (a.x>cols*100?1:-1);
    if(!dy&&Math.abs(dx)===200){
      return 'M'+(a.x+side*radii[from])+' '+a.y+'H'+(b.x-side*radii[to]);
    }
    if(!dx&&Math.abs(dy)===210){
      const top=dy>0?a:b,bot=dy>0?b:a;
      const r=radii[dy>0?from:to],s=radii[dy>0?to:from];
      return 'M'+(top.x+side*r*.8)+' '+(top.y+r*.6)+' C'+(top.x+side*113)+' '+(top.y+96)+' '+(bot.x+side*90)+' '+(bot.y-100)+' '+(bot.x+side*s*.8)+' '+(bot.y-s*.6);
    }
    const lane=i%5*3,ax=a.x+side*(92+lane),bx=b.x-(dx?side:-side)*(92+lane);
    const y=Math.min(a.y,b.y)-91+lane*.5;
    return 'M'+(a.x+side*radii[from]*.8)+' '+(a.y-radii[from]*.6)+' L'+ax+' '+(a.y-72)+' V'+y+' H'+bx+' V'+(b.y-72)+' L'+(b.x-(dx?side:-side)*radii[to]*.8)+' '+(b.y-radii[to]*.6);
  });
  return {centers,points,sections,paths,w:cols*200,h:rows*210};
}
