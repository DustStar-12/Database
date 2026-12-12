import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import {mkdtempSync,existsSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import ExcelJS from 'exceljs';
import {openStore} from '../server/store.mjs';
import {makeWorkbook} from '../src/lib/workbook.ts';
import {readExchange} from '../src/lib/profileImport.ts';
import {account} from '../src/lib/socialSources.ts';
import {groupLinks} from '../src/lib/friends.ts';

const dir=()=>mkdtempSync(join(tmpdir(),'profile-test-'));
const input={
  profiles:[
   {id:'P001',fullName:'Sample One',phoneNumber:'0012345678',fbid:'10000000000000001',dateOfBirth:'1995-03-09',latitude:0,longitude:33.123,facebookProfileUrl:'https://facebook.com/sample.one'},
   {id:'P002',fullName:'Sample Two',emailAddress:'sample@example.org',nationality:'Lebanese'},
   {id:'P003',fullName:'Sample Contact',xHandle:'@samplecontact',instagramHandle:'@contact.sample',additionalSocials:JSON.stringify([{platform:'GitHub',value:'https://github.com/examplecontact'}])}
  ],friends:[
    {id:'L1',profileId:'P001',name:'Contact A',...account('instagram.com/contact.sample/')},
    {id:'L2',profileId:'P002',name:'Contact B',...account('twitter.com/samplecontact')},
    {id:'L3',profileId:'P002',name:'Another',...account('facebook.com/some.friend')}
  ]
};
function apply(store,plan){
 const data=plan.items.map(i=>i.payload).filter(Boolean);
 return store.apply('import',{revision:plan.revision,profiles:data.filter(i=>i.data),friends:data.filter(i=>!i.data)});
}
test('Excel to SQLite to Excel, links, opt-in edits and rollback',async()=>{
 const folder=dir();let store=openStore(folder);
 const bytes=await makeWorkbook(input);
 if(process.env.QA_FIXTURE)writeFileSync(process.env.QA_FIXTURE,bytes);
 const initial=readExchange(bytes,store.apply('snapshot'));
 assert.deepEqual(initial.items.map(i=>i.action),Array(6).fill('New'));
 const first=apply(store,initial);assert(existsSync(first.backup));
 assert.throws(()=>apply(store,initial),/changed/);
 store.close();store=openStore(folder);
 const db=store.apply('snapshot');
 assert.equal(db.profiles[0].phoneNumber,'0012345678');
 assert.equal(db.profiles[0].fbid,'10000000000000001');
 assert.equal(db.profiles[0].latitude,0);
 assert.equal(db.profiles[0].dateOfBirth,'1995-03-09');
 assert.equal(db.friends.length,3);
 const tree=groupLinks(db.profiles,db.friends);
 assert.equal(tree.length,2);assert.deepEqual(tree[0].profileIds,['P001','P002']);assert.equal(tree[0].matchedId,'P003');
 const exported=await makeWorkbook(db);
 const repeat=readExchange(exported,db);
 assert.deepEqual(repeat.items.map(i=>i.action),Array(6).fill('Unchanged'));
 const wb=new ExcelJS.Workbook();await wb.xlsx.load(exported);
 const profiles=wb.getWorksheet('Profiles'),friends=wb.getWorksheet('Friends');
 profiles.getCell('A2').value='Updated name';
 profiles.getRow(2).getCell(profiles.getRow(1).values.indexOf('Phone Number')).value=null;
 friends.getCell('D2').value='Updated label';
 friends.addRow(['Sample One','P001','Instagram','Dup','instagram.com/contact.sample/']);
 friends.addRow(['Unknown','P004','X','Unknown','x.com/someone']);
 const edited=await wb.xlsx.writeBuffer();
 const next=readExchange(edited,db);
 assert.deepEqual(next.items.map(i=>i.action),['Update','Unchanged','Unchanged','Update','Unchanged','Unchanged','Skipped','Skipped']);
 const {backup}=apply(store,next);
 const copy=new DatabaseSync(backup,{readOnly:true});
 assert.equal(copy.prepare('SELECT count(*) AS n FROM friends').get().n,3);copy.close();
 const updated=store.apply('snapshot');
 assert.equal(updated.profiles[0].fullName,'Updated name');assert.equal(updated.profiles[0].phoneNumber,'0012345678');
 assert.equal(updated.friends[0].name,'Updated label');
 assert.equal(readExchange(exported,updated).items[0].action,'Skipped');
 assert.throws(()=>store.apply('import',{revision:updated.revision,profiles:[{id:'P009',data:{fullName:'Rollback'}}],friends:[{profileId:'missing',name:'X',url:'x.com/unlinked'}]}));
 assert.deepEqual(store.apply('snapshot'),updated);
 const second=openStore(dir());apply(second,readExchange(await makeWorkbook(updated),second.apply('snapshot')));
 assert.deepEqual(second.apply('snapshot').friends,updated.friends);
 assert.equal(groupLinks(second.apply('snapshot').profiles,second.apply('snapshot').friends)[0].profileIds.length,2);
 second.close();store.close();
});
test('different networks stay separate, profile images and cascading deletion',()=>{
 const s=openStore(dir());
 const {id}=s.apply('save',{data:{fullName:'Test',photoUrl:'data:image/png;base64,iVBORw0KGgo='},rows:[
  {name:'One',url:'x.com/shareduser'},{name:'One',url:'instagram.com/shareduser'},{name:'Three',url:'twitter.com/shareduser'}]});
 const db=s.apply('snapshot');assert.equal(groupLinks(db.profiles,db.friends).length,2);
 assert.equal(s.media(db.profiles[0].photoUrl.slice(7)).mime,'image/png');
 s.apply('remove',{id});assert.equal(s.apply('snapshot').friends.length,0);s.close();
});
