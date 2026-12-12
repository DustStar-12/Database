import * as XLSX from 'xlsx';
import { SECTIONS, type FieldDef } from './fields.ts';
import { account, profileAccounts } from './socialSources.ts';
import { facebookLink } from './normUrl.ts';
import type { Profile, Snapshot } from './offline';

export const fields:FieldDef[]=[...SECTIONS.flatMap(s=>s.fields),{key:'latitude',label:'Latitude'},{key:'longitude',label:'Longitude'}];
const clean=(s:string)=>s.trim().toLowerCase().replace(/[^a-z0-9]/g,'');
const columns=new Map(Object.entries({
  profileid:'id',id:'id',version:'version',name:'fullName',dob:'dateOfBirth',birthdate:'dateOfBirth',phone:'phoneNumber',
  mobile:'phoneNumber',email:'emailAddress',height:'heightCm',weight:'weightKg',facebook:'facebookProfileUrl',
  facebookurl:'facebookProfileUrl',fburl:'facebookProfileUrl',url:'facebookProfileUrl',facebookid:'fbid',plate:'licensePlateNumber',
  instagram:'instagramHandle',x:'xHandle',twitter:'xHandle',tiktok:'tikTokUsername',linkedin:'linkedInProfileUrl',youtube:'youTubeChannel',
  lat:'latitude',lon:'longitude',lng:'longitude',sex:'gender'
}));
for(const f of fields) for(const s of [f.key,f.label]) columns.set(clean(s),f.key);
const friendCols=new Map(Object.entries({linkid:'id',profileid:'profileId',profilename:'owner',platform:'platform',network:'platform',
  friendname:'name',name:'name',accounturl:'url',friendurl:'url',url:'url',handle:'url',version:'version'}));
type Data=Record<string,any>;
type Item={sheet:string;row:number;name:string;action:'New'|'Update'|'Unchanged'|'Skipped';detail:string;payload?:Data};
const validId=/^[a-zA-Z0-9_-]{1,80}$/;
const text=(v:unknown)=>String(v??'').trim();
const normalized=(v:unknown)=>text(v).toLowerCase();
function requireValue(ok:unknown,msg:string):asserts ok { if(!ok)throw Error(msg); }
function parseField(f:FieldDef,v:string){
  if(f.key==='facebookProfileUrl') {
    const url=facebookLink(v);requireValue(url,'Invalid Facebook profile URL');return url;
  }
  if(f.upper) v=v.toUpperCase();
  if(f.type==='date'){
    const d=new Date(v+'T00:00:00Z');
    requireValue(Number.isFinite(+d)&&d.toISOString().slice(0,10)===v&&+d<=Date.now(),'Use a valid Excel date or YYYY-MM-DD');
  }
  if(f.type==='number'||f.type==='year'||['latitude','longitude'].includes(f.key)){
    const n=Number(v);
    requireValue(Number.isFinite(n)&&(f.type==='number'?n>0:f.type==='year'?/^\d{4}$/.test(v):Math.abs(n)<=(f.key==='latitude'?90:180)),'Invalid '+f.label);
    return n;
  }
  requireValue(!f.pattern||f.pattern.test(v),'Invalid '+f.label);
  return f.options?.find(o=>normalized(o)===normalized(v))??v;
}

export function readExchange(bytes:ArrayBuffer,db:Snapshot){
  const wb=XLSX.read(bytes,{cellText:true,cellFormula:true});
  const items:Item[]=[],ignored:string[]=[];
  const profiles=new Map(db.profiles.map(p=>[p.id,p]));
  const owners=new Map<string,string>();
  const seen=new Set<string>(),badIds=new Set<string>();
  const byContact=new Set<string>();
  const signature=(p:Data)=>JSON.stringify(fields.map(f=>normalized(p[f.key])));
  function index(p:Profile){
    profiles.set(p.id,p);
    for(const url of profileAccounts(p))owners.set(url,p.id);
    if(!profileAccounts(p).length){
      byContact.add(signature(p));
      if(p.emailAddress)byContact.add('email:'+normalized(p.emailAddress));
      if(p.fbid)byContact.add('fbid:'+p.fbid);
    }
  }
  db.profiles.forEach(index);
  function sheet(title:string,links:boolean,process:(d:Data,item:Item)=>void){
    const ws=wb.Sheets[title];
    if(!ws?.['!ref'])return;
    const range=XLSX.utils.decode_range(ws['!ref']);
    requireValue(range.e.r<=100000 && range.e.c<256,'Reduce the sheet to 100,000 rows and 256 columns.');
    const header=new Map<string,number>();
    for(let c=range.s.c;c<=range.e.c;c++){
      const h=text(ws[XLSX.utils.encode_cell({r:range.s.r,c})]?.v);
      if(!h)continue;
      const k=clean(h);
      const key=(links?friendCols:columns).get(k) || (!links&&/^extra(platform|account)\d+$/.test(k)?k:'');
      if(!key){ignored.push(title+' / '+h);continue;}
      requireValue(!header.has(key),'Repeated column in '+title+' — '+h);
      header.set(key,c);
    }
    requireValue(links?header.has('profileId')&&header.has('url'):header.has('fullName')||header.has('id'),
      links?'Friends needs Profile ID and Account URL.':'Profiles needs Full Name or Profile ID.');
    for(let r=range.s.r+1;r<=range.e.r;r++){
      const data:Data={};let problem='';
      for(const [key,c] of header){
        const cell=ws[XLSX.utils.encode_cell({r,c})];if(!cell)continue;
        if(cell.f || cell.t==='e'){problem='Replace formulas or errors with values';continue;}
        if(!text(cell.v))continue;
        let v=text(cell.v);
        if(cell.t==='n'){
          if(key==='dateOfBirth')v=XLSX.SSF.format('yyyy-mm-dd',cell.v,{date1904:!!wb.Workbook?.WBProps?.date1904});
          if(['phoneNumber','fbid','id','profileId','licensePlateNumber'].includes(key)){
            if(Math.abs(cell.v)>=1e15)problem='Long identifiers must be formatted as text before entry';
            else if(/^0\d+$/.test(cell.w??''))v=cell.w;
          }
        }
        data[key]=v;
      }
      if(!problem&&!Object.keys(data).length)continue;
      const item:Item={sheet:title,row:r+1,name:data.fullName||data.name||data.url||data.id||'—',action:'Skipped',detail:''};
      try{
        requireValue(!problem,problem);process(data,item);
      }catch(e){item.action='Skipped';item.detail=e instanceof Error?e.message:'Invalid row';delete item.payload;
        if(!links&&data.id)badIds.add(data.id);
      }
      items.push(item);
    }
  }
  const named=(s:string)=>wb.SheetNames.find(n=>clean(n)===s);
  const profileSheet=named('profiles')??(named('friends')?undefined:wb.SheetNames[0]);
  if(profileSheet)sheet(profileSheet,false,(d,item)=>{
    const id=d.id||crypto.randomUUID();
    requireValue(validId.test(id),'Use letters, numbers, underscores or hyphens for Profile ID');
    requireValue(!seen.has(id),'Duplicate profile ID in workbook');
    const old=profiles.get(id);
    const patch:Data={};const changes:string[]=[];
    for(const f of fields)if(d[f.key]){
      const v=parseField(f,d[f.key]);
      const before=(old as Data)?.[f.key];
      if(v!==before){patch[f.key]=v;if(old)changes.push(f.label+' '+(before??'—')+' → '+v);}
    }
    const extras=JSON.parse(old?.additionalSocials||'[]');
    for(let i=1;i<=100;i++){
      const label=d['extraplatform'+i],value=d['extraaccount'+i];
      if(!label&&!value)continue;
      const original=extras[i-1]??{};
      const next={...original,platform:label||original.platform,value:value||original.value};
      requireValue(i<=extras.length+1 && next.platform && next.value,'Fill extra account columns in order with platform and account');
      if(next.platform!==original.platform||next.value!==original.value){
        changes.push('Extra account '+i+' → '+next.platform+' '+next.value);extras[i-1]=next;
        patch.additionalSocials=JSON.stringify(extras);
      }
    }
    const merged={...old,...patch,id} as Profile;
    requireValue(merged.fullName,'Full name required for new profiles');
    item.name=merged.fullName;
    requireValue((merged.latitude==null)===(merged.longitude==null),'Include both coordinates');
    const urls=profileAccounts(merged);
    for(const url of urls)requireValue(!owners.has(url)||owners.get(url)===id,'Existing account on another ID. Use that profile’s exported row.');
    if(!old&&!urls.length)requireValue(!byContact.has(signature(merged)) && !(merged.fbid&&byContact.has('fbid:'+merged.fbid)) &&
      !(merged.emailAddress&&byContact.has('email:'+normalized(merged.emailAddress))),'Possible duplicate. Check ID, email or FBID.');
    seen.add(id);
    if(old&&!Object.keys(patch).length){item.action='Unchanged';return;}
    requireValue(!old||!d.version||d.version===old.version,'Changed since export. Review a fresh export.');
    requireValue(!old||!db.friends.some(f=>f.profileId===id&&urls.includes(f.url)),'Account appears on its own friend list.');
    item.action=old?'Update':'New';item.detail=old?changes.join(' / '):urls.join(', ');
    item.payload={id,version:old?.version,data:patch};index(merged);
  });
  const links=new Map(db.friends.map(f=>[f.id,f]));
  const pairs=new Set(db.friends.map(f=>f.profileId+' '+f.url));
  const seenLinks=new Set<string>();
  const friendsSheet=named('friends');
  if(friendsSheet)sheet(friendsSheet,true,(d,item)=>{
    const id=d.id||crypto.randomUUID();
    requireValue(validId.test(id)&&!seenLinks.has(id),'Invalid or repeated link ID');
    const old=links.get(id);
    const parent=d.profileId||old?.profileId;
    const p=profiles.get(parent);
    requireValue(p&&!badIds.has(parent),'Check Profile ID or resolve the skipped profile first');
    requireValue(!old||old.profileId===parent,'A link cannot be reassigned. Add a new row.');
    const a=account(d.url||old?.url,d.platform||old?.platform);
    requireValue(a,'Enter an account URL or platform and handle');
    requireValue(!d.platform||normalized(d.platform)===normalized(a.platform)||(['twitter','x'].includes(normalized(d.platform))&&a.platform==='X'),'Platform does not match URL');
    const name=d.name||old?.name||a.url;
    item.name=p.fullName+' → '+name;
    seenLinks.add(id);
    requireValue(!profileAccounts(p).includes(a.url),'Self link');
    const pair=parent+' '+a.url;
    if(old?.url===a.url&&old.name===name){item.action='Unchanged';return;}
    requireValue(old?.url===a.url||!pairs.has(pair),'Already linked');
    requireValue(!old||!d.version||old.version===d.version,'Friend changed since export');
    pairs.add(pair);
    item.action=old?'Update':'New';item.detail=old?old.name+' '+old.url+' → '+name+' '+a.url:a.url;
    item.payload={...a,id,profileId:parent,name,version:old?.version};
  });
  requireValue(items.length,'No records found. Enter data below the headers.');
  return {revision:db.revision,items,ignored};
}
