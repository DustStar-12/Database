import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {buildNetwork,compare,layout} from '../src/lib/network.ts';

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
