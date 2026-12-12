import NetworkView from './NetworkView';
import {useState,useMemo} from 'react';
import { Network, Plus, Trash2, X } from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@project/components/ui/button';
import {Input} from '@project/components/ui/input';
import {groupLinks,type Group} from '../lib/friends';
import {request,type Snapshot} from '../lib/offline';
import {account} from '../lib/socialSources';
import ConnectionGraph, {profileTree} from './ConnectionGraph';

export default function FriendsView({db,focusId,onClose,onOpenProfile,refresh}:{
  db:Snapshot;focusId:string|null;onClose:()=>void;onOpenProfile:(id:string)=>void;refresh:()=>Promise<void>
}){
  const {profiles,friends}=db;
  const [map,setMap]=useState(true);
  const [focus,setFocus]=useState(focusId??''),[network,setNetwork]=useState(''),[q,setQ]=useState('');
  const [mutual,setMutual]=useState(false),[add,setAdd]=useState(false),[busy,setBusy]=useState(false);
  const [url,setUrl]=useState(''),[name,setName]=useState(''),[graph,setGraph]=useState<Group>();
  const names=useMemo(()=>new Map(profiles.map(p=>[p.id,p.fullName||'Unnamed'])),[profiles]);
  const groups=useMemo(()=>groupLinks(profiles,friends),[profiles,friends]);
  const [personal,setPersonal]=useState(false);
  const tree=useMemo(()=>focus?profileTree(focus,groups,profiles):undefined,[focus,groups,profiles]);
  const filtered=groups.filter(g=>(!focus||g.profileIds.includes(focus)||g.matchedId===focus)&&(!network||g.networks.includes(network))&&
    (!mutual||g.profileIds.length>1)&&(!q||[g.name,...g.entries.flatMap(f=>[f.url,f.name,names.get(f.profileId)])].join(' ').toLowerCase().includes(q.toLowerCase())));
  async function act(action:string,data:unknown){
    setBusy(true);
    try{await request(action,data);await refresh();setName('');setUrl('');setAdd(false);toast.success('Friend tree updated');}
    catch(e){toast.error(e instanceof Error?e.message:'Save failed');}
    finally{setBusy(false);}
  }
  const identity=account(url);
  const selectClass="bg-card rounded border p-2 text-sm max-w-64";
  if(map)return <NetworkView db={db} initial={focus||null} onList={()=>setMap(false)} onOpen={onOpenProfile} onClose={onClose}/>;
  return <div data-friends className="fixed inset-0 z-50 bg-background p-3 md:p-5 flex flex-col gap-3">
    <div className="holo-panel px-4 py-3 flex flex-wrap gap-3 items-center justify-between">
      <div><h2 className="font-display text-primary flex items-center gap-2"><Network className="w-5 h-5"/>FRIEND TREE</h2>
        <p className="font-mono text-xs text-muted-foreground">{friends.length} links · {groups.filter(g=>g.profileIds.length>1).length} shared connections · {new Set(friends.map(f=>f.platform)).size} platforms</p>
      </div>
      <div className="flex gap-2"><Button variant="outline" onClick={()=>setMap(true)}>Network view</Button><Button disabled={!profiles.length} onClick={()=>setAdd(!add)}><Plus className="w-4 mr-1"/>Add connection</Button>
        <Button variant="outline" aria-label="Close friends" size="icon" onClick={onClose}><X className="h-4 w-4"/></Button></div>
    </div>
    <div className="flex flex-wrap gap-2 items-center">
      <select aria-label="Profile" className={selectClass} value={focus} onChange={e=>setFocus(e.target.value)}>
        <option value="">All profiles</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.fullName} · {p.id.slice(-8)}</option>)}
      </select>
      {tree&&<Button variant="outline" disabled={!tree.nodes.length} onClick={()=>setPersonal(true)}>Profile tree ({tree.nodes.length})</Button>}
      <select aria-label="Platform"  className={selectClass} value={network} onChange={e=>setNetwork(e.target.value)}>
        <option value="">All platforms</option>{[...new Set(friends.map(f=>f.platform))].sort().map(n=><option key={n}>{n}</option>)}
      </select>
      <Button variant={mutual?'default':'outline'} onClick={()=>setMutual(!mutual)}>Mutual only</Button>
      <Input className="flex-1 min-w-44" placeholder="Search names and accounts" value={q} onChange={e=>setQ(e.target.value)}/>
    </div>
    {add&&<div className="border rounded p-3 space-y-2">
      <p>Choose the profile above whose list contains this account. Profiles are linked by account URL, never by name alone.</p>
      <div className="flex flex-wrap gap-2">
        <Input className="flex-1 min-w-40" placeholder="Friend name" value={name} onChange={e=>setName(e.target.value)}/>
        <Input className="flex-1 min-w-48" placeholder="Full social profile URL" value={url} onChange={e=>setUrl(e.target.value)}/>
        <Button disabled={!focus||!identity||busy} onClick={()=>act('link',{profileId:focus,name,...identity})}>Save {identity?.platform} link</Button>
      </div>
      {url&&!identity&&<p className="text-amber-400">Enter a direct account URL.</p>}
    </div>}
    <div className="holo-panel flex-1 overflow-auto">
      {!filtered.length?<div className="max-w-lg text-center mx-auto py-14"><h3 className="text-lg font-semibold">{friends.length?'No matching connections':'Build your friend tree'}</h3>
        <p className="text-muted-foreground">{friends.length?'Try a different profile or platform.':'Add a profile and a connection, or import a workbook with a Friends sheet. Shared accounts appear here automatically.'}</p></div>:
      <table className="w-full text-sm text-left"><thead className="sticky top-0 bg-card text-accent"><tr>{['Connection','Platform and account','Profile lists','Tree'].map(h=><th className="p-3" key={h}>{h}</th>)}</tr></thead>
        <tbody>{filtered.map(g=><tr className="border-t align-top" key={g.key}>
          <td className="p-3"><b>{g.name}</b>{g.profileIds.length>1&&<p className="text-accent text-xs">Mutual × {g.profileIds.length}</p>}
          {g.matchedId&&<button className="block text-primary" onClick={()=>onOpenProfile(g.matchedId!)}>Open profile</button>}</td>
          <td className="p-3" colSpan={2}>{g.entries.map(f=><div className="grid grid-cols-[minmax(130px,1fr)_minmax(110px,0.7fr)_32px] gap-3 items-center mb-2" key={f.id}>
            <div><b className="text-primary">{f.platform}</b><div className="break-all text-xs font-mono">{f.url}</div></div>
            <button className="text-left hover:underline" onClick={()=>onOpenProfile(f.profileId)}>{names.get(f.profileId)}</button>
            <button aria-label="Remove link" className="hover:text-destructive" disabled={busy} onClick={()=>{if(confirm('Remove this '+f.platform+' link from '+names.get(f.profileId)+'?'))act('removeLinks',{ids:[f.id]});}}><Trash2 className="h-4 w-4"/></button>
          </div>)}</td>
          <td className="p-3"><Button size="sm" variant="outline" onClick={()=>setGraph(g)}><Network className="h-4 w-4 mr-2"/>View tree</Button></td>
        </tr>)}</tbody>
      </table>}
    </div>
    {personal&&tree&&<ConnectionGraph personal={tree} profiles={profiles} onClose={()=>setPersonal(false)} onOpenProfile={onOpenProfile}/>}
    {graph&&<ConnectionGraph friend={graph} profiles={profiles} onClose={()=>setGraph(undefined)} onOpenProfile={onOpenProfile}/>}
  </div>;
}
