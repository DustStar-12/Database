import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {buildNetwork,compare,layout,pairLayout} from '../src/lib/network.ts';

const profiles=['A','B','C','D','E','F'].map(id=>({id,fullName:'Name '+id,instagramHandle:'@demo'+id,xHandle:'@demo'+id}));
function link(from,to,platform='X'){
  const url=platform==='X'?'https://x.com/demo'+to.toLowerCase():'https://www.instagram.com/demo'+to.toLowerCase();
  return {profileId:from,url,platform,name:to};
}
const entries=[link('A','B'),link('A','B','Instagram'),link('B','A'),link('C','B','Instagram'),link('D','B'),link('D','E'), link('A','Z'),link('C','Z')];
test('deduplicates records and preserves underlying evidence',()=>{
  const g=buildNetwork(profiles,entries);
  assert.equal(g.edges.size,6);assert.equal(g.people.size,7);
  assert.equal([...g.edges.values()][0].records.length,3);
  assert.deepEqual(compare(g,['A','B']).path,['A','B']);
  assert.deepEqual(compare(g,['A','C']).common,['B','account:https://x.com/demoz']);
  assert.deepEqual(compare(g,['A','C','D']).common,['B']);
  assert.deepEqual(compare(g,['A','E']).path,['A','B','D','E']);
  assert.deepEqual(compare(g,['A','F']).path,[]);
  assert.equal(g.near.get('F').size,0);
});
test('platform filters affect both common contacts and shortest paths',()=>{
  const g=buildNetwork(profiles,entries,'Instagram');
  assert.deepEqual(compare(g,['C','A']).path,['C','B','A']);
  assert.deepEqual(compare(g,['A','C']).common,['B']);
  assert.deepEqual(compare(g,['D','E']).path,[]);
});
test('the whole network fits including standalone profiles',()=>{
  for(const n of [0,1,2,3,5,18,36,200]){
    const ids=Array.from({length:n},(_,i)=>String(i));
    const l=layout(ids,1.5);
    assert.equal(l.points.size,n);
    for(const p of l.points.values()){
      assert(Math.abs(p.x)<l.w/2 && Math.abs(p.y)<l.h/2);
    }
  }
});
import {crossings,atlas} from '../src/lib/atlas.ts';
import {analyze,largeNetwork} from '../src/lib/analysis.ts';
test('discover identifies articulation points, overlaps and isolated profiles',()=>{
  const net=buildNetwork(profiles,entries);
  const result=analyze(net);
  assert.deepEqual(new Map(result.bridges),new Map([['B',2],['D',2]]));
  assert.deepEqual(result.overlaps[0],{a:'A',b:'C',count:2});
  assert.deepEqual(result.groups.at(-1).members,['F']);
  assert.equal(result.groups.reduce((sum,g)=>sum+g.internal+g.external/2,0),net.edges.size);
  assert.equal(result.membership.size,net.ids.length);
  assert.deepEqual(analyze(buildNetwork(profiles,entries,'Instagram')).bridges,[['B',2]]);
});
test('1000 profiles, 5000 links, 25 interconnected communities',()=>{
  const people=Array.from({length:1000},(_,i)=>({id:String(i),fullName:'Test '+i,xHandle:'@demo'+i}));
  const records=people.flatMap((_,i)=>[1,2,3,4,5].map(d=>link(String(i),String(i%40===0&&d===5?(i+40)%1000:i-i%40+(i+d)%40))));
  const net=buildNetwork(people,records);
  assert.equal(net.edges.size,5000);
  assert(largeNetwork(net));
  const a=analyze(net);
  assert.equal(a.membership.size,1000);
  assert(a.groups.length>1);
  assert.equal(a.bridges.length,25);
  const links=crossings(net,a);
  assert.equal(links.routes.flatMap(r=>r.links).length+links.internal.flat().length,5000);
  for(const route of links.routes)for(const edge of route.links){
    assert.deepEqual(new Set([a.membership.get(edge.a),a.membership.get(edge.b)]),new Set([route.from,route.to]));
  }
  for(const ratio of [.5,1,2]){
    const map=atlas(a,links,ratio);
    assert.equal(map.points.size,1000);
    assert.equal(new Set([...map.points.values()].map(p=>JSON.stringify(p))).size,1000);
    for(const {x,y} of map.points.values())assert(x>0&&y>0&&x<map.w&&y<map.h);
  }
  const best=a.overlaps[0];
  assert.equal(compare(net,[best.a,best.b]).common.length,best.count);
  assert(compare(net,['2','501']).path.length>10);
});
import {locations,frame,distanceToLine} from '../src/lib/geo.ts';
test('GPS includes zero coordinates, skips missing pairs and keeps a focused segment selectable',()=>{
 const g=buildNetwork([{id:'a',latitude:0,longitude:0},{id:'b',latitude:33.9,longitude:35.5},{id:'c',latitude:0},{id:'d',latitude:100,longitude:25}],[]);
 const geo=locations(g);
 assert.deepEqual([...geo.keys()],['a','b']);
 const v=frame([...geo.values()],850,480);
 assert.equal(v.x,17.75);
 assert.equal(v.y,16.95);
 assert(Number.isFinite(frame([geo.get('a')],500,500).scale));
 assert.equal(distanceToLine(17.75,16.95,geo.get('a'),geo.get('b')),0);
 assert.equal(distanceToLine(3,4,geo.get('a'),geo.get('a')),5);
});

test('A and E connect four steps apart through B, C and D in mixed directions',()=>{
 const g=buildNetwork(profiles,[link('A','B'),link('D','E'),link('C','B'),link('C','D')]);
 assert.deepEqual(compare(g,['A','E']).path,['A','B','C','D','E']);
 assert.deepEqual(compare(g,['E','A']).path,['E','D','C','B','A']);
 assert.deepEqual(compare(g,['A','E']).common,[]);
});

import {levelColor,routeLevels} from '../src/lib/levels.ts';
test('color levels follow the selected origin, including a path in reverse',()=>{
  const path=['A','B','C','D','E'];
  assert.equal(routeLevels(['A','E'],path).get('A'),0);
  assert.equal(routeLevels(['E','A'],path.slice().reverse()).get('A'),4);
  assert.equal(routeLevels(['A'],[]).get('A'),0);
  assert.equal(routeLevels(['A','E'],[]).size,0);
  assert.equal(new Set(path.map((_,i)=>levelColor(i))).size,5);
  assert.match(levelColor(20),/^hsl/);
});

import {nodeColor,linkColor} from '../src/lib/levels.ts';
test('selected endpoints share colors and links mirror from both ends',()=>{
  for(const length of [1,2,3,4,5,6,21]){
    for(let i=0;i<length;i++){
      assert.equal(nodeColor(i,length),nodeColor(length-1-i,length));
      if(i>0)assert.equal(linkColor(i,length),linkColor(length-i,length));
    }
  }
  assert.deepEqual([0,1,2,3,4].map(i=>nodeColor(i,5)),[0,1,2,1,0].map(levelColor));
  assert.deepEqual([1,2,3,4].map(i=>linkColor(i,5)),[1,2,2,1].map(levelColor));
});

test('pair view includes both friend lists without duplicates, including disconnected pairs',()=>{
  const net=buildNetwork(profiles,[link('A','B'),link('B','A'),link('C','A'),link('C','B'),link('A','D'),link('E','B')]);
  const comparison=compare(net,['A','B']);
  assert.deepEqual(comparison.common,['C']);
  assert.deepEqual(comparison.exclusive,[['D'],['E']]);
  assert.deepEqual(comparison.direct,['C','D','E']);
  const apart=compare(net,['A','F']);
  assert.deepEqual(apart.path,[]);
  assert.deepEqual(new Set(apart.direct),new Set(['B','C','D']));
  for(const selection of [['A','B'],['D','E'],['A','F']]){
    const {selected,path,common,direct}=compare(net,selection);
    const map=pairLayout(selected,path,direct.filter(id=>!path.includes(id)),new Set(common),net.near);
    assert.deepEqual(new Set(map.points.keys()),new Set([...selected,...direct,...path]));
    assert.equal(new Set([...map.points.values()].map(p=>JSON.stringify(p))).size,map.points.size);
  }
});

import {shortRoutes,pair,highlightedRoutes} from '../src/lib/network.ts';
test('a direct pair can also connect through one mutual or two linked friends',()=>{
  const net=buildNetwork(profiles,[link('A','E'),link('C','A'),link('C','E'),link('A','B'),link('D','E'),link('B','D'),link('A','F'),link('F','B')]);
  const {selected,common,direct}=compare(net,['A','E']);
  const options=shortRoutes(net,selected,common);
  assert.deepEqual(options.get(1).path,['A','E']);
  assert.deepEqual(options.get(2).path,['A','C','E']);
  assert.deepEqual([...options.keys()],[1,2,3]);
  assert.deepEqual(options.get(3).path,['A','B','D','E']);
  assert.equal(options.get(3).edges.has(pair('B','F')),false);
  const all=highlightedRoutes(net,selected);
  assert.deepEqual(all.edges,new Set([pair('A','E'),pair('A','C'),pair('C','E'),pair('A','B'),pair('B','D'),pair('D','E'),pair('A','F'),pair('F','B')]));
  assert(all.members.has('F'));
  const tree=pairLayout(selected,['A','E'],['C','B','D','F'],new Set(common),net.near);
  assert.notEqual(tree.points.get('C').y,tree.points.get('B').y);
  const visible=new Set([...selected,...direct]);
  const drawn=[...net.edges.values()].filter(e=>visible.has(e.a)&&visible.has(e.b));
  assert.equal(drawn.length,8);
});

test('all route edges agree with exhaustive simple paths for every five-node graph',()=>{
  const ids=['left','b','u','vx','right'];
  const pairs=ids.flatMap((a,i)=>ids.slice(i+1).map(b=>[a,b]));
  for(let mask=0;mask<1024;mask++){
    const near=new Map(ids.map(id=>[id,new Set()]));
    pairs.forEach(([a,b],i)=>{if(mask&(1<<i)){near.get(a).add(b);near.get(b).add(a);}});
    const expected=new Set();
    function visit(path){
      if(path.at(-1)==='right'){
        for(let i=1;i<path.length;i++)expected.add(pair(path[i-1],path[i]));
        return;
      }
      for(const next of near.get(path.at(-1)))if(!path.includes(next))visit([...path,next]);
    }
    visit(['left']);
    assert.deepEqual(highlightedRoutes({near},['left','right']).edges,expected);
  }
});
