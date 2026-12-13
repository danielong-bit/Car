import assert from 'node:assert/strict';
import {pbkdf2Sync} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {JSDOM} from 'jsdom';
import worker from '../../owner-worker.mjs';
import {injectUnifiedHeader} from '../../scripts/header-inject.mjs';

const read = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const home = injectUnifiedHeader(read('templates/index.html'), 'index.html');
const shells = {
  '/owner-ui/login/': read('public/owner-ui/login/index.html'),
  '/owner-ui/admin/': read('public/owner-ui/admin/index.html'),
};
const live = { vehicles:[{id:'one',stockId:'04211',make:'BMW',model:'M2',status:'available',priceRm:240000,
  gallery:[{url:'/fixture.webp'}]}], home:{}, profile:{}, stories:[] };
const password = 'test-fixture-only';
const salt = Buffer.from('shell-tests-v1');
const env = {
  OWNER_PASSWORD_HASH: salt.toString('base64url') + ':' + pbkdf2Sync(password,salt,100000,32,'sha256').toString('base64url'),
  OWNER_SESSION_SECRET: 'owner-shell-test-signing-fixture',
  LOGIN_LIMITER: { limit: async () => ({success:true}) },
  CONTENT_STORE: { idFromName: x=>x, get:()=>({fetch: async()=>Response.json({draft:{document:live,revision:1},published:{document:live,revision:1}})}) },
  ASSETS: { fetch: async request => {
    const path = new URL(request.url).pathname;
    if (shells[path]) return new Response(shells[path],{headers:{'Content-Type':'text/html','Cache-Control':'max-age=31536000'}});
    if (path === '/owner-login/') return new Response('Owner login page');
    return new Response('',{status:404});
  } },
};
const origin = 'https://showroom.fixture';
const onWorker = (path, options) => worker.fetch(new Request(origin + path, options),env);

test('The buyer HTML contains neither modal and the Worker protects the separate admin fragment', async () => {
  assert.doesNotMatch(home, /id="(?:ownerLoginModal|adminPanelModal|ownerLoginForm|adminInventoryList)"/);
  assert.match(home, /id="footerOwnerBtn"/);
  assert.match(shells['/owner-ui/login/'], /id="ownerLoginModal"/);
  assert.match(shells['/owner-ui/admin/'], /id="adminPanelModal"/);
  for (const p of ['/owner-ui/admin','/owner-ui/admin/','/owner-ui/admin/index.html']) {
    const reply = await onWorker(p);
    assert.equal(reply.status,401);
    assert.match(reply.headers.get('Cache-Control'),/no-store/);
  }
  const login = await onWorker('/owner-ui/login/');
  assert.equal(login.status,200);
  assert.match(await login.text(),/ownerLoginForm/);
  assert.equal(login.headers.get('Cache-Control'),'no-store, private');
  assert.equal((await onWorker('/owner-ui/login/',{method:'POST'})).status,405);
});

async function useHomepage(t, url=origin+'/') {
  const dom = new JSDOM(home,{url,pretendToBeVisual:true,runScripts:'outside-only'});
  const w=dom.window, requests=[], warnings=[];
  let cookie='';
  t.after(()=>w.close());
  dom.virtualConsole.on('jsdomError',e=>warnings.push(e));
  const fakeFetch = async (path, options) => {
    requests.push(path);
    const headers = new Headers(options?.headers);
    if (cookie) headers.set('cookie',cookie);
    if (options?.method && options.method!=='GET')headers.set('origin',origin);
    const response = await onWorker(path,{...options,headers});
    if(response.headers.has('set-cookie'))cookie=response.headers.get('set-cookie').split(';',1)[0];
    return response.status===303?onWorker(response.headers.get('Location')):response;
  };
  Object.assign(w,{CMS_CONTENT_CURRENT:true,CMS_DATA:structuredClone(live),structuredClone,fetch:fakeFetch,
    matchMedia:()=>({matches:false,addEventListener(){}}),IntersectionObserver:class{observe(){}},scrollTo(){}});
  w.Element.prototype.scrollIntoView=()=>{};
  w.eval(read('public/apple-showroom.js'));
  const $ = selector=>w.document.querySelector(selector);
  const until=async condition=>{
    const limit=Date.now()+2000;
    while (!condition()) {
      if(Date.now()>limit)throw Error('Owner shell did not reach expected state');
      await new Promise(resolve=>setTimeout(resolve,10));
    }
  };
  return { $, until, requests,w,warnings };
}

test('Staff access lazily mounts login once, then authenticated Admin, and removes it on sign-out', async t=>{
  const { $, until, requests,w,warnings } = await useHomepage(t);
  await until(()=>$('#vehicleGrid article'));
  assert.deepEqual(requests.filter(p=>p.startsWith('/owner-ui/')),[]);
  assert.equal($('#ownerLoginModal'),null);
  assert.equal($('#adminPanelModal'),null);
  $('#footerOwnerBtn').click();
  $('#footerOwnerBtn').click();
  await until(()=>$('#ownerLoginModal.open'));
  assert.equal(requests.filter(p=>p==='/owner-ui/login/').length,1);
  assert.equal($('#adminPanelModal'),null);
  $('#loginUser').value='danny';
  $('#loginPass').value=password;
  $('#ownerLoginForm').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  await until(()=>$('#adminPanelModal.open'));
  assert.equal(requests.filter(p=>p==='/owner-ui/admin/').length,1);
  assert.equal($('#adminFacebookStudioLink').getAttribute('href'),'/studio/');
  assert.match($('#adminInventoryList').textContent,/04211/);
  await until(()=>!$('#ownerLoginModal').classList.contains('open'));
  $('#adminSignOutBtn').click();
  await until(()=>requests.includes('/api/owner/logout'));
  assert.equal($('#adminPanelModal'),null);
  assert.equal(w.document.body.style.overflow,'');
  assert.deepEqual(warnings,[]);
});

test('/#admin still opens the legacy owner entry while the public HTML remains clean', async t=>{
  const { $, until, requests } = await useHomepage(t,origin+'/#admin');
  await until(()=>$('#ownerLoginModal.open'));
  assert.deepEqual(requests.filter(p=>p.startsWith('/owner-ui/')),['/owner-ui/login/']);
  assert.equal($('#adminPanelModal'),null);
});
