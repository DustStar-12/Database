import {useState} from 'react';
import {Database, Download, FileSpreadsheet, Upload} from 'lucide-react';
import {Button} from '@project/components/ui/button';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@project/components/ui/dialog';
import {readExchange} from '../lib/profileImport';
import {request,snapshot,type Snapshot} from '../lib/offline';

type Plan=ReturnType<typeof readExchange>;
export default function ProfileUpload({db,refresh}:{db:Snapshot;refresh:()=>Promise<void>}){
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false);
  const [plan,setPlan]=useState<Plan>(),[message,setMessage]=useState(''),[error,setError]=useState('');
  const [filter,setFilter]=useState('All'),[page,setPage]=useState(0);
  const [updates,setUpdates]=useState(false);
  const items=plan?.items??[];
  const rows=items.filter(i=>filter==='All'||filter===i.action);
  const ready=items.filter(i=>i.payload&&(i.action==='New'||updates));
  function reset(){setPlan(undefined);setMessage('');setError('');setFilter('All');setPage(0);setUpdates(false);}
  async function run(fn:()=>Promise<void>){
    setBusy(true);setError('');setMessage('');
    try{await fn();}catch(e){setError(e instanceof Error?e.message:'Operation failed');}
    finally{setBusy(false);}
  }
  function previous(){
    try {
      const rows=JSON.parse(localStorage.getItem('profiles')||'[]');
      const friends=JSON.parse(localStorage.getItem('friends')||'[]');
      if(!Array.isArray(rows)||!Array.isArray(friends)||!rows.every(p=>p?.id&&p?.fullName))return;
      const ids=new Set(db.profiles.map(p=>p.id));
      return {profiles:rows.filter(p=>!ids.has(p.id)),friends:friends.filter(f=>!ids.has(f.profileId))};
    } catch {return;}
  }
  const legacy=open?previous():undefined;
  async function migrate(){
    if(!legacy)return;
    const localImage=(s?:string)=>s?.startsWith('data:image/')?s:null;
    const profiles=legacy.profiles.map(p=>{
      const data={...p,photoUrl:localImage(p.photoUrl)};
      if(p.footprintImages) data.footprintImages=JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(p.footprintImages)).map(([k,v])=>[k,localImage(String(v))])));
      if(p.additionalSocials) data.additionalSocials=JSON.stringify(JSON.parse(p.additionalSocials).map(x=>({...x,imageUrl:localImage(x.imageUrl)})));
      return {id:p.id,data};
    });
    const ids=new Set(profiles.map(p=>p.id));
    const friends=legacy.friends.filter(f=>ids.has(f.profileId));
    await request('import',{profiles,friends,revision:db.revision});
    await refresh();setMessage('Copied '+profiles.length+' profiles and '+friends.length+' links. The browser copy is unchanged.');
  }
  function download(empty:boolean){return run(async()=>{
    const {makeWorkbook}=await import('../lib/workbook');
    const current=empty?{profiles:[],friends:[]}:await snapshot();
    const data=await makeWorkbook(current);
    const url=URL.createObjectURL(new Blob([data],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const a=document.createElement('a');a.href=url;a.download=empty?'Profile-template.xlsx':'Profiles-'+new Date().toISOString().slice(0,10)+'.xlsx';
    a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
    setMessage(empty?'Template prepared.':'Export prepared with '+current.profiles.length+' profiles and '+current.friends.length+' links.');
  });}
  function read(file:File){reset();return run(async()=>{
    if(!/\.xlsx?$/i.test(file.name)||file.size>30*1024*1024) throw Error('Choose a .xlsx or .xls file up to 30 MB.');
    const next=readExchange(await file.arrayBuffer(),await snapshot());setPlan(next);
  });}
  function apply(){return run(async()=>{
    if(!plan)return;
    const r=await request<{backup:string}>('import',{revision:plan.revision,
      profiles:ready.filter(i=>i.payload?.data).map(i=>i.payload),
      friends:ready.filter(i=>!i.payload?.data).map(i=>i.payload)});
    const count=ready.length;
    reset();setMessage('Saved '+count+' rows. Before-import backup saved to '+r.backup);await refresh();
  });}
  return <Dialog open={open} onOpenChange={v=>{if(!busy){reset();setOpen(v);}}}>
    <Button variant="outline" onClick={()=>setOpen(true)} className="font-display text-xs"><FileSpreadsheet className="h-4 w-4 mr-2"/>EXCEL & BACKUP</Button>
    <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
      <DialogHeader><DialogTitle>Excel exchange</DialogTitle>
        <DialogDescription>Use the Profiles sheet for personal details and accounts. Use the Friends sheet for connections. Keep IDs with their rows.</DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap gap-2 items-center">
        <label className="relative inline-flex items-center px-4 h-10 rounded-md bg-primary text-primary-foreground font-semibold cursor-pointer focus-within:ring-2">
          <Upload className="mr-2 w-4 h-4"/>Import Excel
          <input aria-label="Import Excel" className="sr-only" type="file" accept=".xlsx,.xls" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)read(f);}}/>
        </label>
        <Button variant="outline" disabled={busy} onClick={()=>download(false)}><Download className="mr-2 w-4 h-4"/>Export Excel</Button>
        <Button variant="outline" disabled={busy} onClick={()=>download(true)}>Blank template</Button>
        <Button variant="outline" disabled={busy} onClick={()=>run(async()=>setMessage('Backup saved to '+(await request<{file:string}>('backup')).file))}><Database className="w-4 h-4 mr-2"/>Create backup</Button>
      </div>
      {!plan&&<div className="rounded-md bg-muted/40 p-4 space-y-2 text-sm">
        <p className="font-mono text-primary">{db.profiles.length} profiles · {db.friends.length} friend links</p>
        <p>Excel files contain unencrypted data. Photos stay in SQLite. A full backup includes images and all friend links.</p>
        <p className="text-muted-foreground break-all">Database file · {db.file}</p>
      </div>}
      {!plan&&!!legacy?.profiles.length&&<div className="rounded border p-3 space-y-2">
        <p>Earlier browser preview found. Copy {legacy.profiles.length} profiles, their friend lists and local images into SQLite. Online image links will be omitted.</p>
        <Button disabled={busy} onClick={()=>run(migrate)}>Copy browser records</Button>
      </div>}
      {busy&&<p role="status">Processing locally…</p>}
      {message&&<p role="status" className="text-primary break-all">{message}</p>}
      {error&&<p role="alert" className="text-amber-400 break-all">{error}</p>}
      {plan&&<>
        <div className="flex flex-wrap gap-1">{['All','New','Update','Unchanged','Skipped'].map(v=><Button key={v} size="sm" variant={v===filter?'default':'outline'} onClick={()=>{setFilter(v);setPage(0);}}>{v} ({v==='All'?items.length:items.filter(i=>i.action===v).length})</Button>)}</div>
        {!!plan.ignored.length&&<p className="text-amber-400 text-sm">Ignored columns · {plan.ignored.join(', ')}</p>}
        <div className="max-h-64 overflow-auto border rounded">
          <table className="w-full text-sm text-left [overflow-wrap:anywhere]"><thead className="sticky top-0 bg-card"><tr>{['Sheet / Row','Record','Action','Changes or issue'].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead>
          <tbody>{rows.slice(page*75,page*75+75).map(i=><tr key={i.sheet+i.row} className="border-t">
            <td className="p-2 whitespace-nowrap">{i.sheet} {i.row}</td><td className="p-2">{i.name}</td>
            <td className={i.action==='Skipped'?'text-amber-400':'text-primary'}>{i.action}</td><td className="p-2">{i.detail}</td></tr>)}</tbody></table>
        </div>
        {rows.length>75&&<div className="flex items-center gap-2"><Button disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button>{page+1} / {Math.ceil(rows.length/75)}<Button disabled={(page+1)*75>=rows.length} onClick={()=>setPage(page+1)}>Next</Button></div>}
        <p className="text-sm">New rows are included. Empty cells and missing rows keep existing data. Skipped rows are excluded. A backup will be saved before import.</p>
        {items.some(i=>i.action==='Update')&&<label className="text-amber-300"><input type="checkbox" checked={updates} disabled={busy} onChange={e=>setUpdates(e.target.checked)}/> Include updates to existing profiles and friend links</label>}
      </>}
      <div className="flex gap-2 justify-end"><Button disabled={busy} variant="outline" onClick={()=>{reset();setOpen(false);}}>Close</Button>
      {plan&&<Button disabled={busy||!ready.length} onClick={apply}>Apply {ready.length} rows</Button>}</div>
    </DialogContent>
  </Dialog>;
}
