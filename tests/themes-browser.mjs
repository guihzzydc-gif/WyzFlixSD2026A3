import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import WebSocket from 'ws';
export async function runBrowserTests({base,users,db}) {
  const pages=await(await fetch('http://127.0.0.1:9237/json/list')).json();
  const page=pages.find(p=>p.type==='page'&&p.url==='about:blank');
  if(!page)throw new Error('Local browser page unavailable');
  const ws=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j);});
  let sequence=0;const pending=new Map(),errors=[],checks=[];
  ws.on('close',()=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(new Error('Local browser closed'));}pending.clear();});
  function send(method,params={}) {if(ws.readyState!==WebSocket.OPEN)return Promise.reject(new Error('Local browser disconnected'));return new Promise((resolve,reject)=>{const id=++sequence;const timer=setTimeout(()=>{pending.delete(id);reject(new Error('CDP timeout: '+method));},30000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});}
  ws.on('message',raw=>{const m=JSON.parse(raw);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);clearTimeout(p.timer);pending.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.method==='Fetch.requestPaused'){const {requestId,request}=m.params;const url=new URL(request.url);send(['127.0.0.1','localhost'].includes(url.hostname)?'Fetch.continueRequest':'Fetch.failRequest',{requestId,...(['127.0.0.1','localhost'].includes(url.hostname)?{}:{errorReason:'BlockedByClient'})}).catch(()=>{});}});
  async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;}
  async function until(expression,timeout=30000){const end=Date.now()+timeout;while(Date.now()<end){try{if(await evaluate(`Boolean(${expression})`))return;}catch{}await new Promise(r=>setTimeout(r,100));}await screenshot('failure');console.log(await evaluate('({url:location.href,text:document.body.innerText.slice(0,1500),html:document.body.innerHTML.slice(0,500)})'));throw new Error('Timed out: '+expression);}
  async function navigate(path){const previous=await evaluate('performance.timeOrigin');await send('Page.navigate',{url:base+path});await until(`performance.timeOrigin!==${previous} && document.readyState==="complete"`);}
  async function api(path,options={}){return evaluate(`fetch(${JSON.stringify(path)},${JSON.stringify(options)}).then(async r=>({status:r.status,body:await r.json()}))`);}
  async function login(user){const result=await api('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password})});assert.equal(result.status,200);assert.equal((await api('/api/auth/select-profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({profileId:user.profile})})).status,200);await navigate('/configuracoes?tab=aparencia');await until('document.querySelector(".appearance-settings") && document.body.innerText.includes("sincronizada com sua conta.")');}
  async function clickText(text,selector='button'){await evaluate(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(selector)})].find(b=>b.textContent.trim()===${JSON.stringify(text)});if(!b)throw Error('Button missing');b.click();})()`);}
  async function screenshot(name){const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(`.audit/themes/${name}.png`,Buffer.from(r.data,'base64'));}
  const themes=['original','midnight','sakura','royal','emerald','crimson','white','amoled','cyberpunk','golden','hello-kitty','kuromi','adventure','ben10','gumball','naruto','rick-morty'];
  const names=['Original','Midnight Blue','Sakura Pink','Royal Purple','Emerald','Crimson','Pure White','AMOLED','Cyberpunk','Golden Luxury','Hello Kitty','Kuromi','Hora de Aventura','Ben 10','O Incrível Mundo de Gumball','Naruto','Rick and Morty'];
  try {
    await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Fetch.enable',{patterns:[{urlPattern:'http*'}]});
    await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1050,deviceScaleFactor:1,mobile:false});
    await navigate('/auth');await until('document.querySelector("#email")');
    assert.equal((await api('/api/user/appearance')).status,401);checks.push('Unauthenticated appearance access rejected');
    await login(users[0]);
    await until('document.querySelector(".site-preview-page")?.innerText.includes("Filme local de teste")');
    assert.equal(await evaluate('document.querySelector(".site-preview-page").inert'),true);
    assert.equal(await evaluate('getComputedStyle(document.documentElement).getPropertyValue("--t-accent").trim().toLowerCase()'),'#b41844');
    assert.equal(await evaluate('document.querySelectorAll(".theme-artwork").length'),0);
    checks.push('Real catalog components replace invented previews; Original red restored');
    for(let i=0;i<themes.length;i++) {
      const id=themes[i];
      await evaluate(`document.querySelector('[aria-label=${JSON.stringify('Visualizar '+names[i])}]').click()`);
      if(id!=='original')await clickText('Aplicar tema');
      await until(`document.documentElement.dataset.theme===${JSON.stringify(id)} && document.body.innerText.includes('sincronizada com sua conta.')`);
      const styles=await evaluate(`(()=>{const s=getComputedStyle(document.body);return {bg:s.backgroundColor,text:s.color,token:s.getPropertyValue('--t-bg').trim()}})()`);
      assert.notEqual(styles.bg,styles.text);
      assert.match(styles.token,/^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/);
      assert.equal((await api('/api/user/appearance')).body.appearance.theme,id);
      assert.equal(await evaluate('getComputedStyle(document.documentElement).colorScheme'),'dark');
      if(i>=10) {
        await evaluate('document.querySelector(".color-theme-option").click()');
        await until('document.querySelector(".theme-click-accent")');
        assert.equal(await evaluate('getComputedStyle(document.querySelector(".theme-click-accent")).pointerEvents'),'none');
        if(id==='naruto') assert.equal(await evaluate('document.querySelectorAll(".naruto-headband,.naruto-rasengan").length'),2);
        await screenshot(id+'-interaction');
        checks.push(id+': decorative click feedback does not intercept input');
        await evaluate(`document.querySelector('[aria-label=${JSON.stringify('Visualizar '+names[i])}]').click()`);
      }
      await screenshot(id+'-desktop');
      for(const width of [360,768]) {
        await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===360});
        assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),true,`${id} overflow at ${width}`);
        if(width===360) await screenshot(id+'-mobile');
      }
      await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1050,deviceScaleFactor:1,mobile:false});
      checks.push(`${id}: apply, account sync, desktop/360px/768px layout`);
    }
    await evaluate('document.querySelector("#interactive-title").scrollIntoView({block:"start"})');await screenshot('interactive-collection-desktop');
    assert.equal(await evaluate('document.querySelectorAll(".theme-gif-credit").length'),0);
    checks.push('Compact GIF cards omit visible attribution and retain offline fallback');
    await send('Emulation.setDeviceMetricsOverride',{width:360,height:900,deviceScaleFactor:1,mobile:true});await screenshot('interactive-collection-mobile');
    await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1050,deviceScaleFactor:1,mobile:false});await evaluate('window.scrollTo(0,0)');
    await evaluate(`document.querySelector('[aria-label="Visualizar Pure White"]').click()`);await clickText('Experimentar no site');await until('document.documentElement.dataset.theme==="white"');
    assert.equal((await api('/api/user/appearance')).body.appearance.theme,'rick-morty');await clickText('Cancelar');await until('document.documentElement.dataset.theme==="rick-morty"');checks.push('Preview and cancel never overwrite the saved preference');
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    await evaluate(`document.querySelector('[aria-label="Visualizar Midnight Blue"]').click()`);await clickText('Aplicar tema');
    await until('document.documentElement.dataset.theme==="midnight" && document.body.innerText.includes("Salvo neste navegador")');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('wyz.appearance.v1.${users[0].id}')).theme`),'midnight');
    await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    await until('document.body.innerText.includes("sincronizada com sua conta.")');assert.equal((await api('/api/user/appearance')).body.appearance.theme,'midnight');
    checks.push('Offline fallback saves locally and retries on reconnection');
    await evaluate(`document.querySelector('[aria-label="Visualizar Rick and Morty"]').click()`);await clickText('Aplicar tema');await until('document.documentElement.dataset.theme==="rick-morty" && document.body.innerText.includes("sincronizada com sua conta.")');
    const oldDocument=await evaluate('performance.timeOrigin');await send('Page.reload');await until(`performance.timeOrigin!==${oldDocument} && document.readyState==="complete" && document.querySelector(".appearance-settings") && document.documentElement.dataset.theme==="rick-morty"`);checks.push('Reload restores saved theme');
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await until('document.documentElement.dataset.effects==="off"');assert.equal(await evaluate('document.querySelector("#theme-intensity").disabled'),true);assert.equal(await evaluate('document.querySelectorAll(".theme-gif[data-playing=true]").length'),0);checks.push('Reduced motion respected, including GIF playback');
    await send('Emulation.setEmulatedMedia',{features:[]});
    await evaluate('document.querySelector("#theme-effects").click()');await until('document.documentElement.dataset.effects==="off"');checks.push('Special effects can be disabled');
    await evaluate('document.querySelector("#theme-effects").focus()');await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});assert.equal(await evaluate('document.activeElement.matches(":focus-visible")'),true);assert.notEqual(await evaluate('getComputedStyle(document.activeElement).outlineStyle'),'none');checks.push('Visible keyboard focus');
    for(const path of ['/','/profiles','/planos','/filmes','/series','/animes','/generos','/minha-lista','/admin','/does-not-exist-theme-test']){
      await navigate(path);await until('document.documentElement.dataset.theme==="rick-morty"');assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),true,path+' overflow');checks.push(path+': themed navigation');
      if(path==='/animes') {
        const catalog = await api('/api/catalog?type=anime');
        assert.equal(catalog.status, 200);
        assert.deepEqual(catalog.body.items.map(item => item.title), ['Naruto Shippuden', 'One Piece', 'Dragon Ball Z']);
        await until('document.body.innerText.includes("Naruto Shippuden") && document.body.innerText.includes("3 títulos")');
        assert.equal(await evaluate('document.body.innerText.includes("Rick e Morty")'), false);
        await screenshot('anime-catalog');
        checks.push('Anime API and page recover misplaced titles and exclude live action and western cartoons');
        await evaluate('document.querySelector(".catalog-filters").scrollIntoView({block:"center"})');
        await evaluate('document.querySelector(".catalog-filter-trigger").click()');
        await until('document.querySelector(".catalog-filter-menu input")===document.activeElement');
        await screenshot('catalog-filter-desktop');
        await send('Input.insertText',{text:'act'});
        await until('document.querySelectorAll(".catalog-filter-option").length===1');
        await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
        await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
        await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
        await until('!document.querySelector(".catalog-filter-menu") && document.querySelector(".catalog-filter-summary").innerText.includes("2 títulos em Action")');
        await until('document.activeElement.matches(".catalog-filter-trigger")');
        await clickText('Limpar filtros');
        await until('document.querySelector(".catalog-filter-summary").innerText.includes("3 títulos na lista")');
        checks.push('Catalog category search, keyboard selection, focus restoration and reset');
        await send('Emulation.setDeviceMetricsOverride',{width:360,height:900,deviceScaleFactor:1,mobile:true});
        await evaluate('document.querySelector(".catalog-filters").scrollIntoView({block:"center"});document.querySelector(".catalog-filter-trigger").click()');
        await until('document.querySelector(".catalog-filter-menu input")===document.activeElement');
        assert.equal(await evaluate('(()=>{const r=document.querySelector(".catalog-filter-menu").getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})()'),true);
        await screenshot('catalog-filter-mobile');
        await send('Input.insertText',{text:'not-a-category'});
        await until('document.querySelector(".catalog-filter-empty")?.innerText.includes("Nenhuma")');
        await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
        await until('!document.querySelector(".catalog-filter-menu")');
        await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1050,deviceScaleFactor:1,mobile:false});
        checks.push('Catalog menu fits mobile, handles no matches and closes with Escape');
      }
      if(path==='/profiles')assert.equal((await api('/api/auth/select-profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({profileId:users[0].profile})})).status,200);
    }
    await navigate('/configuracoes?tab=aparencia');await until('document.querySelector(".appearance-settings")');
    const invalid={method:'PUT',headers:{'Content-Type':'application/json','X-Appearance-Owner':users[0].id},body:JSON.stringify({theme:'javascript:alert(1)',effects:true,intensity:50})};assert.equal((await api('/api/user/appearance',invalid)).status,400);
    invalid.body=JSON.stringify({theme:'white',effects:true,intensity:50,userId:users[1].id});assert.equal((await api('/api/user/appearance',invalid)).status,400);
    invalid.body=JSON.stringify({theme:'white',effects:true,intensity:50});invalid.headers['X-Appearance-Owner']=users[1].id;assert.equal((await api('/api/user/appearance',invalid)).status,409);checks.push('Invalid preferences, extra fields and account races rejected');
    const cookies=await send('Network.getCookies',{urls:[base]});
    const csrf=await fetch(base+'/api/user/appearance',{method:'PUT',headers:{'Content-Type':'application/json','X-Appearance-Owner':users[0].id,Origin:'https://example.invalid',Cookie:cookies.cookies.map(c=>c.name+'='+c.value).join('; ')},body:JSON.stringify({theme:'white',effects:true,intensity:50})});
    assert.equal(csrf.status,403);checks.push('Cross-origin preference mutation rejected');
    await api('/api/auth/logout',{method:'POST'});await navigate('/auth');await until('document.documentElement.dataset.theme==="original"');
    await evaluate(`localStorage.setItem('wyz.appearance.v1.guest',JSON.stringify({theme:'white',effects:false,intensity:50}))`);await navigate('/auth');await until('document.documentElement.dataset.theme==="white"');await screenshot('login-white');
    await clickText('Criar Conta');await until('document.querySelector("#name")');await screenshot('signup-white');checks.push('Login and signup support the dark white-accent palette');
    await login(users[1]);assert.equal(await evaluate('document.documentElement.dataset.theme'),'original');checks.push('Account B never inherits account A theme');
    await api('/api/auth/logout',{method:'POST'});await navigate('/auth');await login(users[0]);await until('document.documentElement.dataset.theme==="rick-morty"');checks.push('Account A preference returns after login');
    await clickText('Restaurar Original');await until('document.documentElement.dataset.theme==="original" && document.body.innerText.includes("sincronizada com sua conta.")');assert.equal((await api('/api/user/appearance')).body.appearance.theme,'original');checks.push('Restore Original persists');
    assert.equal(errors.length,0,JSON.stringify(errors));
    console.log(JSON.stringify({checks:checks.length,runtimeErrors:errors.length,status:'passed'},null,2));
  } finally {
    writeFileSync('.audit/themes/browser-results.json',JSON.stringify({checks,errors},null,2));
    try{await send('Browser.close');}catch{}ws.close();
  }
}
