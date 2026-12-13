import type {Network} from './network';

export const pageSize=36;
export const largeNetwork=(n:Network)=>n.ids.length>60||n.edges.size>200;

// Local modularity improvement on the undirected, deduplicated graph.
// Use stable traversal and bounded passes so filtering stays predictable.
function communities({ids,near,edges}:Network){
  const labels=new Map(ids.map(id=>[id,id]));
  const totals=new Map(ids.map(id=>[id,near.get(id)!.size]));
  for(let pass=0;pass<16;pass++){
    let changed=false;
    for(const id of ids){
      const neighbors=near.get(id)!,d=neighbors.size;
      if(!d)continue;
      const old=labels.get(id)!,votes=new Map<string,number>();
      for(const peer of neighbors){
        const group=labels.get(peer)!;
        votes.set(group,(votes.get(group)||0)+1);
      }
      totals.set(old,totals.get(old)!-d);
      const score=(group:string)=>(votes.get(group)||0)-d*totals.get(group)!/(2*edges.size);
      let best=old;
      for(const group of votes.keys())if(score(group)>score(best)+1e-10)best=group;
      if(best!==old){labels.set(id,best);changed=true;}
      totals.set(best,totals.get(best)!+d);
    }
    if(!changed)break;
  }
  const sets=new Map<string,string[]>(),isolated:string[]=[];
  for(const id of ids){
    if(!near.get(id)!.size){isolated.push(id);continue;}
    const label=labels.get(id)!;
    if(!sets.has(label))sets.set(label,[]);
    sets.get(label)!.push(id);
  }
  const groups=[...sets.values()].sort((a,b)=>b.length-a.length).map((members,i)=>({
    title:'Group '+(i+1),members,internal:0,external:0
  }));
  if(isolated.length)groups.push({title:'Unlinked',members:isolated,internal:0,external:0});
  const membership=new Map<string,number>();
  groups.forEach((g,i)=>g.members.forEach(id=>membership.set(id,i)));
  for(const {a,b} of edges.values()){
    const x=membership.get(a)!,y=membership.get(b)!;
    if(x===y)groups[x].internal++;
    else {groups[x].external++;groups[y].external++;}
  }
  return {groups,membership};
}

// Iterative low-link DFS finds articulation points even on long chains.
function bridges({ids,near}:Network){
  const order=new Map<string,number>(),low=new Map<string,number>(),cuts=new Map<string,number>();
  function visit(id:string){
    order.set(id,order.size+1);low.set(id,order.get(id)!);
    return {id,children:0,peers:near.get(id)!.values()};
  }
  for(const root of ids){
    if(order.has(root))continue;
    const stack=[visit(root)];
    while(stack.length){
      const frame=stack[stack.length-1],{id}=frame,parent=stack.at(-2)?.id;
      const next=frame.peers.next();
      if(!next.done){
        const other=next.value;
        if(!order.has(other)){frame.children++;stack.push(visit(other));}
        else if(other!==parent)low.set(id,Math.min(low.get(id)!,order.get(other)!));
        continue;
      }
      stack.pop();
      if(parent===undefined){
        if(frame.children>1)cuts.set(id,frame.children);
      }else{
        low.set(parent,Math.min(low.get(parent)!,low.get(id)!));
        if(parent!==root&&low.get(id)!>=order.get(parent)!)cuts.set(parent,(cuts.get(parent)||1)+1);
      }
    }
  }
  return [...cuts].sort((a,b)=>b[1]-a[1]);
}

// Rank saved profile pairs by shared neighbors, one source at a time.
// Avoid a quadratic allocation or a long wait on very dense imports.
function overlaps(net:Network){
  const {near,people,ids}=net;
  let work=0;
  for(const n of near.values())work+=n.size*n.size;
  if(work>10000000)return null;
  let top:{a:string;b:string;count:number}[]=[];
  for(const a of ids){
    if(!people.get(a)!.profile)continue;
    const counts=new Map<string,number>();
    for(const id of near.get(a)!)for(const b of near.get(id)!){
      if(a<b&&people.get(b)!.profile)counts.set(b,(counts.get(b)||0)+1);
    }
    for(const [b,count] of counts)top.push({a,b,count});
    top.sort((a,b)=>b.count-a.count);
    top=top.slice(0,10);
  }
  return top;
}
export function analyze(net:Network){
  return {...communities(net),bridges:bridges(net),overlaps:overlaps(net)};
}
