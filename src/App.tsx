import { account, profileAccounts } from './lib/socialSources';
import { snapshot, type Snapshot } from './lib/offline';
export type { Profile } from './lib/offline';
import type { Profile } from './lib/offline';
import { useEffect, useMemo, useState } from 'react';


import { Toaster } from '@project/components/ui/sonner';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Skeleton } from '@project/components/ui/skeleton';
import { Plus, Search, ScanFace, Users,  } from 'lucide-react';
import { toast } from 'sonner';
import ProfileList from './components/ProfileList';
import ProfileDossier from './components/ProfileDossier';
import ProfileForm from './components/ProfileForm';
import ProfileUpload from './components/ProfileUpload';
import FriendsView from './components/FriendsView';

export default function App() {
  useEffect(() => { document.documentElement.classList.add('dark'); }, []);
  return <><Main /><Toaster /></>;
}

function Main() {
  const [db,setDb]=useState<Snapshot|null>(null);
  const [failed,setFailed]=useState(false);
  const profiles=db?.profiles??null;
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [editing, setEditing] = useState<Profile | 'new' | null>(null);
  const [q, setQ] = useState('');
  const [friendsFor, setFriendsFor] = useState<string | null | undefined>(undefined);

  const load = async (selectId?: string) => {
    try {
      const next = await snapshot(); const {profiles}=next;
      const sorted = [...profiles].sort((a, b) => (a.fullName ?? '').localeCompare(b.fullName ?? ''));
      setDb({...next,profiles:sorted}); setFailed(false);
      setSelectedId(cur => selectId ?? (sorted.some(p => p.id === cur) ? cur : null));
    } catch { setFailed(true); toast.error('Cannot read the local database.'); }
  };
  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const source = account(q);
    const t = q.trim().toLowerCase();
    return (profiles ?? []).filter(p => !t || (source && profileAccounts(p).includes(source.url)) || Object.values(p).some(v => String(v ?? '').toLowerCase().includes(t)));
  }, [profiles, q]);
  const selected = profiles?.find(p => p.id === selectedId) ?? null;

  return (
    <div className="min-h-screen p-3 md:p-4 max-w-[1800px] mx-auto">
      {failed&&<div role="alert" className="text-center p-3 text-amber-400">Database unavailable. Start the local server. <Button onClick={()=>load()}>Retry</Button></div>}
      <header className="holo-panel px-4 py-2 mb-4 flex flex-wrap items-center gap-4 justify-between">
        <div className="flex items-center gap-3">
          <ScanFace className="h-7 w-7 text-primary" />
          <div>
            <h1 className="font-display text-lg md:text-xl font-bold text-primary glow-text">CITIZEN PROFILE DATABASE</h1>
            <p className="font-mono text-[11px] text-muted-foreground">OFFLINE · SQLite · {profiles?.length ?? '—'} profiles · {db?.friends.length ?? '—'} links</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {db&&<ProfileUpload db={db} refresh={async () => { setQ(''); await load(); }} />}
          <Button variant="outline" onClick={() => setFriendsFor(null)} className="font-display text-xs"><Users className="h-4 w-4 mr-1" />FRIEND TREE</Button>
          <Button onClick={() => setEditing('new')} className="font-display text-xs"><Plus className="h-4 w-4 mr-1" />NEW PROFILE</Button>
        </div>
      </header>
      <div>
        <aside className={`holo-panel p-2 h-fit max-w-3xl w-full mx-auto`}>
          <div className="relative mb-2">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search names, IDs, accounts and contact details…" className="pl-9 font-mono text-xs bg-background/60" />
          </div>
          {profiles === null ? <div className="space-y-2">{[0, 1, 2].map(i => <Skeleton key={i} className="h-14" />)}</div>
            : profiles.length === 0 ? <div className="text-center py-10"><Button onClick={() => setEditing('new')}><Plus className="h-4 w-4 mr-1" />Create the first profile</Button></div>
            : <ProfileList profiles={filtered} selectedId={selectedId} onSelect={id => setSelectedId(cur => cur === id ? null : id)} />}
        </aside>
        {selected && <ProfileDossier onFriends={() => setFriendsFor(selected.id)} onClose={() => setSelectedId(null)} profile={selected} onEdit={() => setEditing(selected)} onDeleted={() => { setSelectedId(null); load(); }} />}
      </div>
      {friendsFor !== undefined && db && <FriendsView db={db} refresh={load} focusId={friendsFor} onClose={() => setFriendsFor(undefined)}
        onOpenProfile={id => { setFriendsFor(undefined); setSelectedId(id); }} />}
      <ProfileForm open={editing !== null} profile={editing === 'new' ? null : editing} onClose={() => { setEditing(null); }} onSaved={id => { setEditing(null); setQ(''); load(id); }} />
    </div>
  );
}
