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
  return {selected,common,path};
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
