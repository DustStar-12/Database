import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {join,extname} from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {openStore} from './store.mjs';

const root=fileURLToPath(new URL('../dist/',import.meta.url));
const dir=process.env.PROFILE_DATA_DIR || join(process.env.LOCALAPPDATA || join(homedir(),'.local','share'),'CitizenProfileDB');
const port=Number(process.env.PROFILE_PORT || 5173);
const host='127.0.0.1:'+port;
const store=openStore(dir);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.woff':'font/woff'};
const server=createServer(async(req,res)=>{
  const path=req.url.split('?')[0];
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'");
  const reply=(status,type,body)=>res.writeHead(status,{'Content-Type':type}).end(body);
  if(req.headers.host!==host) return reply(403,'text/plain','Local access only.');
  if(path.startsWith('/db/')){
    if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')
      return reply(403,'application/json','{"error":"Local access only."}');
    try{
      let body=''; req.setEncoding('utf8');
      for await (const part of req){body+=part;if(body.length>96*1024*1024)throw Error('Request exceeds 96 MB.');}
      const data=store.apply(path.slice(4),JSON.parse(body));
      return reply(200,'application/json',JSON.stringify(data));
    }catch(e){return reply(400,'application/json',JSON.stringify({error:e.message}));}
  }
  if(req.method==='GET'){
    if(/^\/media\/[0-9a-f]{64}$/.test(path)){
      const img=store.media(path.slice(7));
      if(img) return reply(200,img.mime,img.bytes);
    }
    const file=path==='/'?'index.html':path.slice(1);
    if((file==='index.html'||/^assets\/[\w.-]+$/.test(file))&&types[extname(file)]){
      try{return reply(200,types[extname(file)],readFileSync(join(root,file)));}catch{}
    }
  }
  reply(404,'text/plain','Not found');
});
server.listen(port,'127.0.0.1',()=>{
  console.log('Citizen Profile Database\nhttp://'+host+'/\nData folder: '+dir+'\nKeep this window open while using the app. End with Ctrl+C.');
  if(process.platform==='win32' && process.argv.includes('--open')){
    const browser=spawn(join(process.env.SystemRoot,'explorer.exe'),['http://'+host+'/'],{windowsHide:true,stdio:'ignore'});
    browser.on('error',()=>console.log('Open http://'+host+'/ in your browser.'));
    browser.unref();
  }
});
process.once('SIGINT',()=>{store.close();server.close();process.exit();});
