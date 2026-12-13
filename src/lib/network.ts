import {profileAccounts} from './socialSources.ts';
import type {Profile,Friend} from './offline';

export type Person={id:string;name:string;profile?:Profile;accounts:string[]};
export type Edge={a:string;b:string;records:Friend[]};
export const pair=(a:string,b:string)=>JSON.stringify(a<b?[a,b]:[b,a]);

// Each list entry keeps its original owner. Connectivity is undirected so a
// path can be followed from either end without assuming reciprocal lists.
export function buildNetwork(profiles:Profile[],friends:Friend[],platform=''){
  const people=new Map<string,Person>(), accounts=new Map<string,string>();
  const edges=new Map<string,Edge>(), near=new Map<string,Set<string>>();
  function add(p:Person){
    people.set(p.id,p);near.set(p.id,new Set());
    for(const url of p.accounts) accounts.set(url,p.id);
  }
  for(const p of profiles) add({id:p.id,profile:p,name:p.fullName||p.id,accounts:profileAccounts(p)});
  for(const f of friends){
    if((platform && f.platform!==platform)||!people.has(f.profileId))continue;
    const a=f.profileId,b=accounts.get(f.url)??'account:'+f.url;
    if(a===b)continue;
    if(!people.has(b))add({id:b,name:f.name||f.url,accounts:[f.url]});
    const key=pair(a,b);
    if(!edges.has(key))edges.set(key,{a,b,records:[]});
    edges.get(key)!.records.push(f);
    near.get(a)!.add(b);near.get(b)!.add(a);
  }
  const ids=[...people.keys()].sort((a,b)=>near.get(b)!.size-near.get(a)!.size||people.get(a)!.name.localeCompare(people.get(b)!.name));
  return {people,edges,near,ids};
}
export type Network=ReturnType<typeof buildNetwork>;

export function compare(net:Network,selection:string[]){
  const selected=[...new Set(selection)].filter(id=>net.people.has(id));
  const common=selected.length?net.ids.filter(id=>selected.every(s=>net.near.get(s)!.has(id))):[];
  const path:string[]=[];
  if(selected.length===2){
    const [from,to]=selected,queue=[from],previous=new Map([[from,'']]);
    for(let i=0;i<queue.length&&!previous.has(to);i++){
      for(const next of net.near.get(queue[i])!)if(!previous.has(next)){
        previous.set(next,queue[i]);queue.push(next);
      }
    }
    if(previous.has(to))for(let id=to;id;id=previous.get(id)!)path.unshift(id);
  }
  const shared=new Set(common);
  const exclusive=selected.length===2?selected.map(owner=>net.ids.filter(id=>
    !selected.includes(id)&&!shared.has(id)&&net.near.get(owner)!.has(id))):[];
  // Interleave both sides so the first page includes friends of both people.
  const direct=[...common];
  if(exclusive.length)for(let i=0;i<Math.max(exclusive[0].length,exclusive[1].length);i++){
    for(const side of exclusive)if(i<side.length)direct.push(side[i]);
  }
  return {selected,common,path,exclusive,direct};
}

export function layout(ids:string[],ratio:number){
  const n=ids.length, aspect=Math.max(.7,Math.min(2.1,ratio));
  let radius=0, left=n;
  const slots:number[]=[];
  while(left>0) {
    let count=left<=3?left:Math.min(left,Math.ceil(Math.sqrt(left)*2.8));
    if(left-count===1&&count>5)count--;
    slots.unshift(count);left-=count;
  }
  const points=new Map<string,{x:number;y:number}>();
  let i=0;
  slots.forEach((count,level)=>{
    radius=count===1&&!level?0:Math.max(radius+(level?142:84),count*132/(Math.PI*2));
    for(let j=0;j<count;j++){
      const t=2*Math.PI*(j+(level%2 ? .45 : 0))/count-Math.PI/2;
      points.set(ids[i++],{x:Math.cos(t)*radius*aspect,y:Math.sin(t)*radius});
    }
  });
  return {points,w:Math.max(360,2*radius*aspect+184),h:Math.max(220,2*radius+155)};
}

// Keep the path unobstructed, with each person's friends on their own side.
export function pairLayout(selected:string[],path:string[],contacts:string[],shared:Set<string>,near:Network['near']){
  const chain=path.length?path:selected;
  const points=new Map<string,{x:number;y:number}>();
  const middle=contacts.filter(id=>shared.has(id));
  const sides=selected.map(owner=>contacts.filter(id=>!shared.has(id)&&near.get(owner)!.has(id)));
  const columns=(count:number)=>Math.max(1,Math.ceil(Math.sqrt(count/2)));
  const gap=Math.max((chain.length-1)*170,(columns(middle.length)+1)*155);
  chain.forEach((id,i)=>points.set(id,{x:gap*(i/(chain.length-1)-.5),y:0}));
  let w=gap+200,h=200;
  function place(ids:string[],side:number){
    const cols=columns(ids.length);
    ids.forEach((id,i)=>{
      const row=Math.floor(i/(cols*2)),col=Math.floor(i/2)%cols;
      const x=side?side*(gap/2+col*158):(col-(cols-1)/2)*150;
      // Offset shared contacts from the rows linking opposite branches.
      const y=side?(i%2?1:-1)*(row+1)*117:(i%2?-1:1)*(row+1.5)*117;
      points.set(id,{x,y});w=Math.max(w,Math.abs(x)*2+190);h=Math.max(h,Math.abs(y)*2+150);
    });
  }
  place(sides[0],-1);place(sides[1],1);place(middle,0);
  return {points,w,h};
}

// For a degree filter keep exactly the edges on simple routes of that length.
// An unrestricted view uses the induced graph on the displayed people.
export function shortRoutes(net:Network,selected:string[],common:string[]){
  const [a,b]=selected;
  const options=new Map<number,{path:string[];edges:Set<string>;members:Set<string>;count:number}>();
  if(selected.length!==2)return options;
  function add(degree:number,path:string[]){
    if(!options.has(degree))options.set(degree,{path,edges:new Set(),members:new Set(),count:0});
    const entry=options.get(degree)!;
    entry.count++;
    for(let i=1;i<path.length;i++){
      entry.edges.add(pair(path[i-1],path[i]));
      if(i<path.length-1)entry.members.add(path[i]);
    }
  }
  if(net.near.get(a)!.has(b))add(1,[a,b]);
  for(const id of common)add(2,[a,id,b]);
  for(const x of net.near.get(a)!){
    if(x===b)continue;
    for(const y of net.near.get(x)!){
      if(y!==a&&y!==b&&net.near.get(b)!.has(y))add(3,[a,x,y,b]);
    }
  }
  return options;
}


// A block is on a simple source-to-target path iff it lies on the chain
// between them in the block-cut tree. Extract those blocks in one iterative
// DFS, without listing the potentially exponential number of simple paths.
export function highlightedRoutes(net:Network,selected:string[]){
  const members=new Set<string>(),edges=new Set<string>(),distance=new Map<string,number>();
  const result={members,edges,distance};
  if(selected.length!==2)return result;
  const [source,target]=selected;
  const order=new Map<string,number>(),pending:[string,string][]=[];
  function visit(id:string){
    const index=order.size;
    order.set(id,index);
    return {id,index,low:index,contains:id===target,peers:net.near.get(id)!.values()};
  }
  const stack=[visit(source)];
  while(stack.length){
    const u=stack[stack.length-1],parent=stack.at(-2),next=u.peers.next();
    if(!next.done){
      const v=next.value;
      if(v===parent?.id)continue;
      if(!order.has(v)){
        pending.push([u.id,v]);stack.push(visit(v));
      }else if(order.get(v)!<u.index){
        pending.push([u.id,v]);u.low=Math.min(u.low,order.get(v)!);
      }
      continue;
    }
    stack.pop();
    if(!parent)continue;
    parent.low=Math.min(parent.low,u.low);
    parent.contains ||= u.contains;
    if(u.low<parent.index)continue;
    while(pending.length){
      const [a,b]=pending.pop()!;
      if(u.contains){edges.add(pair(a,b));members.add(a);members.add(b);}
      if(a===parent.id&&b===u.id)break;
    }
  }
  const queue=[source,target];
  for(const id of queue)distance.set(id,0);
  for(let i=0;i<queue.length;i++){
    const id=queue[i];
    for(const v of net.near.get(id)!)if(!distance.has(v)){
      distance.set(v,distance.get(id)!+1);queue.push(v);
    }
  }
  return result;
}

// Exact-length shortcuts are optional. Never publish partial counts or use
// this work budget to limit the complete edge set above.
export function routeOptions(net:Network,selected:string[],common:string[],all:ReturnType<typeof highlightedRoutes>){
  const options=shortRoutes(net,selected,common);
  if(!all.edges.size)return options;
  const [from,to]=selected;
  const extra=new Map<number,{path:string[];edges:Set<string>;members:Set<string>;count:number}>();
  let remaining=50000;
  const path=[from];
  function walk(id:string):boolean{
    for(const v of net.near.get(id)!){
      if(--remaining<0)return false;
      if(path.includes(v)||!all.edges.has(pair(id,v)))continue;
      const d=path.length;
      if(v===to){
        if(d<4)continue;
        if(!extra.has(d))extra.set(d,{path:[...path,to],edges:new Set(),members:new Set(),count:0});
        const opt=extra.get(d)!;
        opt.count++;
        for(let i=1;i<d;i++){opt.members.add(path[i]);opt.edges.add(pair(path[i-1],path[i]));}
        opt.edges.add(pair(id,to));
      }else if(d<6){
        path.push(v);
        if(!walk(v))return false;
        path.pop();
      }
    }
    return true;
  }
  if(walk(from))for(const [d,opt] of extra)options.set(d,opt);
  return options;
}

// Position parallel chains on separate rows. If a component branches, rank
// its nodes by distance from the left endpoint, keeping every node visible.
export function routeLayout(net:Network,selected:string[],visible:string[],allowed:Set<string>,all:Set<string>){
  const [a,b]=selected,points=new Map<string,{x:number;y:number}>();
  const rest=new Set(visible.filter(id=>id!==a&&id!==b&&all.has(id)));
  const groups:string[][]=[];
  for(const start of net.near.get(a)!){
    if(!rest.delete(start))continue;
    const q=[start];
    for(let i=0;i<q.length;i++)for(const v of net.near.get(q[i])!){
      if(rest.has(v)&&allowed.has(pair(q[i],v))){rest.delete(v);q.push(v);}
    }
    groups.push(q);
  }
  if(rest.size)groups.push([...rest]);
  groups.sort((x,y)=>x.length-y.length);
  const sides=selected.map(id=>visible.filter(v=>!all.has(v)&&net.near.get(id)!.has(v)));
  const span=Math.max(460,Math.min(1450,(Math.max(1,...groups.map(g=>g.length))+1)*132));
  points.set(a,{x:-span/2,y:0});points.set(b,{x:span/2,y:0});
  let height=130,width=span+190;
  const offsets=[0,0];
  groups.forEach((group,i)=>{
    const side=i%2,cols=Math.min(10,group.length),rows=Math.ceil(group.length/cols);
    group.forEach((id,k)=>{
      const row=Math.floor(k/cols),count=Math.min(cols,group.length-row*cols);
      const x=span*((k%cols+1)/(count+1)-.5);
      const y=(side?1:-1)*(offsets[side]+row+1)*120;
      points.set(id,{x,y});height=Math.max(height,Math.abs(y)*2+150);
    });
    offsets[side]+=rows;
  });
  sides.forEach((list,j)=>list.forEach((id,i)=>{
    const x=(j?1:-1)*(span/2+143+Math.floor(i/6)*156);
    const y=(i%2?1:-1)*(Math.floor(i%6/2)+.65)*120;
    points.set(id,{x,y});width=Math.max(width,Math.abs(x)*2+180);height=Math.max(height,Math.abs(y)*2+150);
  }));
  return {points,w:width,h:height};
}
