import { facebookLink } from './normUrl.ts';


type Field = 'facebookProfileUrl' | 'instagramHandle' | 'xHandle' | 'tikTokUsername' | 'linkedInProfileUrl' | 'youTubeChannel';
type Rule = { name: string; host: string; path: RegExp; prefix?: string; field?: Field; reserved?: string[] };
const rules: Rule[] = [
  { name:'Instagram', host:'www.instagram.com', path:/^([\w.]{1,30})$/, field:'instagramHandle', reserved:['explore','reel','reels','stories','accounts','p','direct','about','developer'] },
  { name:'X', host:'x.com', path:/^(\w{1,15})$/, field:'xHandle', reserved:['home','search','i','explore','notifications','messages','settings','login','intent','share'] },
  { name:'TikTok', host:'www.tiktok.com', path:/^@([\w.]{2,24})$/, prefix:'@', field:'tikTokUsername' },
  { name:'LinkedIn', host:'www.linkedin.com', path:/^in\/([\w-]+)$/i, prefix:'in/', field:'linkedInProfileUrl' },
  { name:'LinkedIn', host:'www.linkedin.com', path:/^company\/([\w-]+)$/i, prefix:'company/' },
  { name:'YouTube', host:'www.youtube.com', path:/^@([\w.-]{3,30})$/, prefix:'@', field:'youTubeChannel' },
  { name:'YouTube', host:'www.youtube.com', path:/^channel\/(UC[\w-]{22})$/, prefix:'channel/', field:'youTubeChannel' },
  { name:'Threads', host:'www.threads.com', path:/^@([\w.]{1,30})$/, prefix:'@' },
  { name:'Reddit', host:'www.reddit.com', path:/^(?:u|user)\/([\w-]+)$/, prefix:'user/' },
  { name:'Bluesky', host:'bsky.app', path:/^profile\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i, prefix:'profile/' },
  { name:'Snapchat', host:'www.snapchat.com', path:/^add\/([\w.-]+)$/, prefix:'add/' },
  { name:'GitHub', host:'github.com', path:/^([a-z0-9-]{1,39})$/i, reserved:['login','signup','explore','settings','search','marketplace','topics','orgs','features'] },
  { name:'Twitch', host:'www.twitch.tv', path:/^(\w{3,25})$/, reserved:['directory','downloads','videos','settings','search'] },
  { name:'Pinterest', host:'www.pinterest.com', path:/^(\w{3,30})$/, reserved:['pin','search','ideas','today','login'] },
  { name:'Linktree', host:'linktr.ee', path:/^([\w.-]+)$/, reserved:['login','admin','register'] },
];
export const platforms = [...new Set(['Facebook', ...rules.map(r => r.name)])];
export type Source = { name: string; url: string; field?: Field; value: string };

export function identify(input: string): Source | undefined {
  const s = input.trim();
  if (!s || s.length > 2048 || /[\s\\]/.test(s)) return;
  const fb = facebookLink(s);
  if (fb) return { name:'Facebook', url:fb, field:'facebookProfileUrl', value:fb };
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
    if (u.username || u.password || u.port) return;
    let host = u.hostname.replace(/^(www|m|mobile)\./,'');
    if (host === 'twitter.com') host = 'x.com';
    if (host === 'threads.net') host = 'threads.com';
    const path = u.pathname.slice(1).replace(/\/+$/, '');
    for (const r of rules) {
      if (r.host.replace(/^www\./,'') !== host) continue;
      const id = path.match(r.path)?.[1];
      if (!id || r.reserved?.includes(id.toLowerCase())) continue;
      const handle = r.prefix === 'channel/' || r.name === 'Linktree' ? id : id.toLowerCase();
      const url = 'https://' + r.host + '/' + (r.prefix ?? '') + handle;
      return { name:r.name, url, field:r.field, value:r.field?.endsWith('Handle') || r.field === 'tikTokUsername' ? '@' + handle : url };
    }
  } catch { return; }
}

const handleHosts: Record<string,string> = {
  instagram:'instagram.com/', x:'x.com/', twitter:'x.com/', tiktok:'tiktok.com/@', facebook:'facebook.com/',
  linkedin:'linkedin.com/in/', youtube:'youtube.com/@', threads:'threads.com/@', reddit:'reddit.com/user/',
  snapchat:'snapchat.com/add/', github:'github.com/', twitch:'twitch.tv/', pinterest:'pinterest.com/',
  linktree:'linktr.ee/', bluesky:'bsky.app/profile/', telegram:'t.me/'
};

// A full account URL is the identity. A bare handle always needs a network.
export function account(raw: string, platform = '') {
  const value = String(raw ?? '').trim();
  const network=platform.trim().toLowerCase();
  const host = Object.hasOwn(handleHosts,network)?handleHosts[network]:undefined;
  const link = host && !value.includes('/') ? host + value.replace(/^@/,'') : value;
  const known = identify(link);
  if (known) return { platform:known.name, url:known.url };
  if (!link || /[\\\s]/.test(link) || link.length > 2048) return;
  try {
    const u = new URL(/^https?:\/\//i.test(link) ? link : 'https://' + link);
    const site = u.hostname.replace(/^www\./,'');
    if (!site.includes('.') || u.username || u.password || u.port || u.pathname === '/' ||
        /(^|\.)(facebook\.com|fb\.com|instagram\.com|twitter\.com|x\.com|tiktok\.com|youtube\.com|linkedin\.com|threads\.net)$/.test(site) ||
        rules.some(r => r.host.replace(/^www\./,'') === site)) return;
    return { platform:site === 't.me' ? 'Telegram' : site, url:'https://' + site + u.pathname.replace(/\/+$/,'') + u.search };
  } catch { return; }
}

export function profileAccounts(p: Record<string, any>) {
  const values = [
    ['Facebook',p.facebookProfileUrl], ['Instagram',p.instagramHandle], ['X',p.xHandle],
    ['TikTok',p.tikTokUsername], ['LinkedIn',p.linkedInProfileUrl], ['YouTube',p.youTubeChannel]
  ];
  if (p.additionalSocials) for (const e of JSON.parse(p.additionalSocials)) values.push([e.platform,e.value]);
  return [...new Set(values.filter(([,v])=>v).map(([k,v])=>account(v,k)?.url).filter((v):v is string=>!!v))];
}
