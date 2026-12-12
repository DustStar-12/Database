import { DatabaseSync } from 'node:sqlite';
import { randomUUID, createHash } from 'node:crypto';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { account, profileAccounts } from '../src/lib/socialSources.ts';
import { facebookLink } from '../src/lib/normUrl.ts';
import { SECTIONS } from '../src/lib/fields.ts';

const digest = value => createHash('sha256').update(value).digest('hex');
const valid = (ok, reason) => { if (!ok) throw Error(reason); };
const fields = SECTIONS.flatMap(s => s.fields);
const idOK = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id);
const row = r => ({...JSON.parse(r.data), id:r.id, version:r.version});

export function openStore(dir) {
  mkdirSync(dir, {recursive:true});
  const file = join(dir,'profiles.sqlite');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  valid(db.prepare('PRAGMA user_version').get().user_version <= 1, 'A newer app is required for this database.');
  db.exec('CREATE TABLE IF NOT EXISTS profiles(id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data)), version TEXT NOT NULL);' +
    'CREATE TABLE IF NOT EXISTS accounts(url TEXT PRIMARY KEY, profileId TEXT REFERENCES profiles(id) ON DELETE CASCADE);' +
    'CREATE TABLE IF NOT EXISTS friends(id TEXT PRIMARY KEY, profileId TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, platform TEXT NOT NULL, url TEXT NOT NULL, name TEXT NOT NULL, version TEXT NOT NULL, UNIQUE(profileId,url));' +
    'CREATE INDEX IF NOT EXISTS friend_url ON friends(url); CREATE INDEX IF NOT EXISTS account_owner ON accounts(profileId);'+
    'CREATE TABLE IF NOT EXISTS images(hash TEXT PRIMARY KEY, mime TEXT NOT NULL, bytes BLOB NOT NULL);'+
    'CREATE TABLE IF NOT EXISTS state(revision INTEGER NOT NULL); INSERT INTO state SELECT 0 WHERE NOT EXISTS(SELECT 1 FROM state); PRAGMA user_version=1;');
  const stmts = new Map();
  function sql(query) {
    if (!stmts.has(query)) stmts.set(query,db.prepare(query));
    return stmts.get(query);
  }
  const revision = () => sql('SELECT revision FROM state').get().revision;
  function snapshot() {
    return { revision:revision(), profiles:sql('SELECT * FROM profiles').all().map(row), friends:sql('SELECT * FROM friends').all(), file };
  }
  function image(value) {
    if (!value) return null;
    if (/^\/media\/[a-f0-9]{64}$/.test(value) && sql('SELECT 1 FROM images WHERE hash=?').get(value.slice(7))) return value;
    const m = /^data:image\/(jpeg|png|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(value);
    valid(m && value.length < 12e6,'Use a local JPEG, PNG, WebP or GIF up to 8 MB.');
    const bytes = Buffer.from(m[2],'base64'), hash = digest(bytes);
    sql('INSERT OR IGNORE INTO images VALUES(?,?,?)').run(hash,'image/'+m[1],bytes);
    return '/media/'+hash;
  }
  function saveProfile({id=randomUUID(),version,data}) {
    valid(idOK(id),'Invalid profile ID.');
    const old = sql('SELECT * FROM profiles WHERE id=?').get(id);
    valid((old?.version ?? null)===(version ?? null),'Profile changed. Reload and review again.');
    const p = old ? JSON.parse(old.data) : {};
    for (const key of [...fields.map(f=>f.key),'latitude','longitude','photoUrl','footprintImages','additionalSocials']) {
      if (Object.hasOwn(data,key)) p[key]=data[key] ?? null;
    }
    valid(typeof p.fullName==='string' && p.fullName.trim(),'Full name is required.');
    p.fullName=p.fullName.trim();
    if (p.facebookProfileUrl) {
      p.facebookProfileUrl=facebookLink(p.facebookProfileUrl);
      valid(p.facebookProfileUrl,'Invalid Facebook URL.');
    }
    for (const f of fields) {
      const v=p[f.key];
      if (v==null) continue;
      valid(f.type==='year' ? Number.isInteger(v) && v>=1000 && v<=9999 :
        f.type==='number' ? Number.isFinite(v) && v>0 :
        typeof v==='string' && v.length<=32000 && (!f.pattern || f.pattern.test(v)), 'Check '+f.label+'.');
    }
    valid((p.latitude==null && p.longitude==null) || (Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && Math.abs(p.latitude)<=90 && Math.abs(p.longitude)<=180),'Check both coordinates.');
    p.photoUrl=image(p.photoUrl);
    const pics=JSON.parse(p.footprintImages || '{}');
    for (const k of Object.keys(pics)) pics[k]=image(pics[k]);
    p.footprintImages=Object.keys(pics).length ? JSON.stringify(pics) : null;
    const extras=JSON.parse(p.additionalSocials || '[]');
    valid(Array.isArray(extras) && extras.length<=100,'Check additional accounts.');
    for (const x of extras) {
      valid(typeof x.platform==='string' && x.platform.trim() && typeof x.value==='string','Check account details.');
      if(x.imageUrl) x.imageUrl=image(x.imageUrl);
    }
    p.additionalSocials=extras.length ? JSON.stringify(extras) : null;
    const urls=profileAccounts(p);
    for(const url of urls) {
      const owner=sql('SELECT profileId FROM accounts WHERE url=?').get(url);
      valid(!owner || owner.profileId===id,'An account already belongs to another profile. Check '+url);
      valid(!sql('SELECT 1 FROM friends WHERE profileId=? AND url=?').get(id,url),'A friend link cannot point to the same profile.');
    }
    const fingerprint=digest(JSON.stringify([...fields.map(f=>p[f.key]??null),p.latitude,p.longitude,extras.map(x=>[x.platform,x.value])]));
    sql('INSERT INTO profiles VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,version=excluded.version').run(id,JSON.stringify(p),fingerprint);
    sql('DELETE FROM accounts WHERE profileId=?').run(id);
    for (const url of urls) sql('INSERT INTO accounts VALUES(?,?)').run(url,id);
    return id;
  }
  function saveLink({id=randomUUID(),profileId,name,url,platform,version},skip=false){
    const a=account(url,platform);
    valid(idOK(id) && idOK(profileId) && a && typeof name==='string','Invalid friend link.');
    const old=sql('SELECT * FROM friends WHERE id=?').get(id);
    valid((old?.version??null)===(version??null) && (!old || old.profileId===profileId),'Friend link changed. Reload and review again.');
    valid(sql('SELECT 1 FROM profiles WHERE id=?').get(profileId),'Missing profile for friend link.');
    const other=sql('SELECT id FROM friends WHERE profileId=? AND url=?').get(profileId,a.url);
    const own=sql('SELECT 1 FROM accounts WHERE profileId=? AND url=?').get(profileId,a.url);
    if (own || (other && other.id!==id)) {
      if (skip) return false;
      throw Error('Duplicate or self-referencing friend link.');
    }
    name=name.trim()||a.url;
    sql('INSERT INTO friends VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET platform=excluded.platform,url=excluded.url,name=excluded.name,version=excluded.version')
      .run(id,profileId,a.platform,a.url,name,digest(JSON.stringify([profileId,a.url,name])));
    return true;
  }
  function backup() {
    const target=join(dir,'profiles-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,6)+'.sqlite');
    db.prepare('VACUUM INTO ?').run(target);
    return target;
  }
  function apply(kind,input) {
    if(kind==='snapshot') return snapshot();
    if(kind==='backup') return {file:backup()};
    let out={};
    if(kind==='import') {
      valid(input.revision===revision(),'Records changed after preview. Reopen the workbook.');
      out.backup=backup();
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      if(kind==='import'){
        valid(input.revision===revision(),'Records changed after preview. Reopen the workbook.');
        for(const p of input.profiles) saveProfile(p);
        for(const f of input.friends) saveLink(f);
      } else if(kind==='save'){
        const id=saveProfile(input);
        let added=0;
        for(const f of input.rows??[]) if(saveLink({name:f.name,url:f.url,platform:f.platform,profileId:id},true)) added++;
        out={id,added,skipped:(input.rows?.length??0)-added};
      } else if(kind==='link') saveLink(input);
      else if(kind==='removeLinks') for(const id of input.ids) sql('DELETE FROM friends WHERE id=?').run(id);
      else if(kind==='remove') sql('DELETE FROM profiles WHERE id=?').run(input.id);
      else throw Error('Unknown action.');
      if(kind==='remove' || kind==='save') db.exec("DELETE FROM images WHERE NOT EXISTS (SELECT 1 FROM profiles WHERE instr(data,images.hash)>0)");
      db.exec('UPDATE state SET revision=revision+1; COMMIT');
      return out;
    } catch(err) { db.exec('ROLLBACK'); throw err; }
  }
  return { apply, media:hash=>sql('SELECT * FROM images WHERE hash=?').get(hash), close:()=>db.close() };
}
