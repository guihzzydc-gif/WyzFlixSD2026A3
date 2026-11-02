import { parseEnv } from 'node:util';
import { readFileSync, mkdirSync, createWriteStream, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { createServer } from 'node:http';
import { MongoClient, ObjectId } from 'mongodb';
import bcrypt from 'bcryptjs';
import { runBrowserTests } from '../tests/themes-browser.mjs';

const local=parseEnv(readFileSync('.env.local','utf8'));
const uri=local.MONGODB_URI || local.MONGO_URI;
if(!uri || !/^mongodb:\/\/(?:[^@/]+@)?(?:127\.0\.0\.1|localhost):\d+\//.test(uri)) throw new Error('Tests require an explicitly local MongoDB URI.');
const env={...process.env};
for(const key of Object.keys(local)) env[key]='';
for(const key of Object.keys(env)) if(/TOKEN|SECRET|PASSWORD|API_KEY/.test(key)) env[key]='';
const dbName='wyzflix_theme_test_'+randomBytes(5).toString('hex');
const base='http://127.0.0.1:3107';
Object.assign(env,{MONGODB_URI:uri,MONGODB_DB:dbName,JWT_SECRET:randomBytes(48).toString('hex'),NEXT_TELEMETRY_DISABLED:'1',NEXT_IGNORE_INCORRECT_LOCKFILE:'1',WYZ_THEME_TEST:'1',WATCH_PARTY_PORT:'3109',WATCH_PARTY_HOST:'127.0.0.1',TRUSTED_APP_ORIGINS:base,NEXT_PUBLIC_APP_URL:base,KINGPLUS_XTREAM_URL:'http://127.0.0.1:3108',KINGPLUS_USERNAME:'local-test',KINGPLUS_PASSWORD:'local-test',NODE_OPTIONS:`--require="${resolve('tests/local-network-guard.cjs').replaceAll('\\','/')}"`});
mkdirSync('.audit/themes',{recursive:true});
const logfile=createWriteStream('.audit/themes/server.log');
const catalogSeries = [
  { series_id: 701, name: 'Naruto Shippuden', category_id: 1, genre: 'Animation, Action' },
  { series_id: 702, name: 'One Piece', category_id: 2, genre: 'Animation, Adventure' },
  { series_id: 703, name: 'Dragon Ball Z', category_id: 1, genre: 'Animation, Action' },
  { series_id: 704, name: 'Rick e Morty', category_id: 1, genre: 'Animation, Comedy' },
  { series_id: 705, name: 'ONE PIECE: A Série', category_id: 1, genre: 'Action, Adventure' },
].map(record => ({ ...record, cover: '/icon.svg', plot: '', rating: '8', added: '1700000000' }));
const upstream = createServer((req, res) => {
  const action = new URL(req.url, 'http://127.0.0.1').searchParams.get('action');
  const data = action === 'get_series' ? catalogSeries
    : action?.includes('categories') ? [{ category_id: 1, category_name: 'Action' }, { category_id: 2, category_name: 'Adventure' }] : [];
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
});
const client=await MongoClient.connect(uri);
const db=client.db(dbName);
let app,browser;
function child(args) { const p=spawn(process.execPath,args,{env,windowsHide:true,stdio:['ignore','pipe','pipe']});p.stdout.pipe(logfile,{end:false});p.stderr.pipe(logfile,{end:false});return p; }
async function wait(url,ms=60000) { const end=Date.now()+ms;while(Date.now()<end){try{if((await fetch(url)).ok)return;}catch{}await new Promise(r=>setTimeout(r,300));}throw new Error('Local service did not start: '+url); }
try {
  await new Promise(r=>upstream.listen(3108,'127.0.0.1',r));
  if(!process.argv.includes('--skip-build')) {
    console.log('Building Next.js with isolated local-only environment…');
    const build=child(['node_modules/next/dist/bin/next','build']);
    const code=await new Promise(r=>build.once('exit',r));
    if(code!==0) throw new Error('Build failed. See .audit/themes/server.log');
    console.log('Production build passed.');
  }
  const users=await Promise.all(['A','B'].map(async suffix=>{const id=new ObjectId(),password='Theme-Test-'+randomBytes(12).toString('hex'),profile='theme-profile-'+suffix;const email=`theme-${suffix.toLowerCase()}@example.invalid`;await db.collection('users').insertOne({_id:id,email,password:await bcrypt.hash(password,10),name:'Teste de temas '+suffix,role:'admin',profiles:[{id:profile,name:'Sessão local '+suffix,avatarUrl:'/icon.svg'}]});return {id:String(id),email,password,profile};}));
  const previewItems=['Filme local de teste','Segundo filme local','Série local de teste'].map((title,index)=>({id:9000+index,mediaType:'movie',title,overview:'Conteúdo de teste servido pelo catálogo local. Sem chamadas a provedores externos.',posterPath:'/icon.svg',backdropPath:'/icon.svg',voteAverage:8,year:'2026'}));
  await db.collection('cache').insertOne({_id:'wyz_home_rows_v2',updatedAt:new Date(),data:{heroes:[previewItems[0]],rows:[{title:'Adicionados recentemente',items:previewItems}]}});
  app=child(['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3107']);
  await wait(base+'/api/auth/me');
  const executable=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
  if(!executable)throw new Error('A local Chromium browser is required.');
  browser=spawn(executable,['--headless=new','--no-sandbox','--disable-gpu-sandbox','--disable-features=RendererCodeIntegrity','--in-process-gpu','--disable-gpu','--disable-extensions','--no-proxy-server','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=9237',`--user-data-dir=${resolve('.audit/themes/chrome-'+randomBytes(4).toString('hex'))}`,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
  browser.stderr.pipe(createWriteStream('.audit/themes/browser.log'));
  browser.on('exit',code=>console.log('Test browser exited:',code));
  await wait('http://127.0.0.1:9237/json/version');
  await runBrowserTests({base,users,db});
} finally {
  app?.kill(); browser?.kill();
  await db.dropDatabase(); await client.close();
  upstream.close();logfile.end();
}
