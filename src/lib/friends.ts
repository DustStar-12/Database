import { account, profileAccounts } from './socialSources.ts';
import type { Profile, Friend } from './offline';
import * as XLSX from 'xlsx';

export type FriendRow = { name:string; platform:string; url:string };
export type Group = { key:string; name:string; url:string; entries:Friend[]; profileIds:string[]; matchedId?:string; networks:string[] };
export function groupLinks(profiles:Profile[],friends:Friend[]) {
  const lookup=new Map<string,Profile>();
  for(const p of profiles) for(const key of profileAccounts(p)) lookup.set(key,p);
  const groups=new Map<string,Group>();
  for(const f of friends){
    const p=lookup.get(f.url);
    const key=p?.id ?? f.url;
    const g:Group=groups.get(key)??{key,name:p?.fullName||f.name,url:f.url,entries:[],profileIds:[],networks:[],matchedId:p?.id};
    g.entries.push(f);
    if(!g.profileIds.includes(f.profileId)) g.profileIds.push(f.profileId);
    if(!g.networks.includes(f.platform)) g.networks.push(f.platform);
    groups.set(key,g);
  }
  return [...groups.values()].sort((a,b)=>b.profileIds.length-a.profileIds.length||a.name.localeCompare(b.name));
}

export async function parseFriendsSheet(file:File):Promise<FriendRow[]>{
  const wb=XLSX.read(await file.arrayBuffer(),{sheets:0});
  const ws=wb.Sheets[wb.SheetNames[0]];
  const rows=XLSX.utils.sheet_to_json<Record<string,unknown>>(ws,{defval:''});
  if(!rows.length) return [];
  const headers=Object.keys(rows[0]);
  const urlKey=headers.find(k=>/url|link|handle/i.test(k))??headers[1];
  const nameKey=headers.find(k=>/name/i.test(k))??headers[0];
  const network=headers.find(k=>/network|platform/i.test(k));
  const out:FriendRow[]=[];
  for(const [i,row] of rows.entries()){
    const info=account(String(row[urlKey]??''),network?String(row[network]):'');
    if(!info) throw Error('Row '+(i+2)+' needs an account URL or a platform and handle.');
    out.push({...info,name:nameKey===urlKey?'':String(row[nameKey]??'').trim()});
  }
  return out;
}
