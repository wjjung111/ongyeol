// 건별 링크(2026-12-16) — 토건·집건 ?case=접수번호 로 열면 그 건이 바로 열림, 🔗 링크 복사, 📱 폰 링크(# 뒤 열쇠 → 저장 후 주소에서 지움, ?case 는 남김),
// 이 브라우저에 없는 건이면 안내. 집건은 ?case= 만 있어도 그 건이 든 방식(단일/여러 호수)으로 연다.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});const ctx=await browser.newContext({permissions:['clipboard-read','clipboard-write']});const errs=[],dialogs=[];
  await ctx.route('**/*',r=>{const u=r.request().url();
    if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});
    if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});
    if(u.startsWith(base))return r.continue();return r.abort();});
  const open=async(file,q,ready)=>{const p=await ctx.newPage();p.on('pageerror',e=>errs.push(file+': '+e.message));p.on('dialog',d=>{dialogs.push(d.message());d.accept();});
    await p.goto(base+'/'+file+(q||''),{waitUntil:'domcontentloaded'});await p.waitForFunction(ready,null,{timeout:60000});return p;};
  const tReady=()=>window.syncRemote&&window.renderTrade&&window.loadCase;
  try{
    // ── 토건 ──
    const A=await open('토지건물.html','',tReady);
    await A.evaluate(()=>{document.getElementById('ov_caseNo').value='LINK-1';document.getElementById('ov_client').value='동해 묵동';commitCaseNo();});
    await A.evaluate(()=>{newCase();document.getElementById('ov_caseNo').value='LINK-2';document.getElementById('ov_client').value='다른 건';commitCaseNo();});
    await sleep(600);
    // 🔗 링크 복사
    await A.evaluate(()=>copyCaseLink(false));await sleep(300);
    const clip=await A.evaluate(()=>navigator.clipboard.readText());
    assert.equal(clip,base+'/'+encodeURI('토지건물.html')+'?case=LINK-2','PC 링크');
    // 링크로 열기 → 그 건
    const B=await open('토지건물.html','?case=LINK-1',tReady);await sleep(300);
    const bs=await B.evaluate(()=>({id:currentId,client:document.getElementById('ov_client').value,btn:!!document.querySelector('#caseStatus button[onclick="copyCaseLink(false)"]')}));
    console.log('토건 링크',bs);assert.deepEqual(bs,{id:'LINK-1',client:'동해 묵동',btn:true});
    // 이 브라우저에 없는 건 → 안내
    dialogs.length=0;const C=await open('토지건물.html','?case=NOPE-9',tReady);await sleep(2000);
    assert(dialogs.some(m=>/NOPE-9 건이 이 브라우저에 없어요/.test(m)),'없는 건 안내 '+JSON.stringify(dialogs));
    // 📱 폰 링크 — # 뒤 값 저장 후 지움, ?case 남김, 그 건 열림
    const enc=o=>Buffer.from(JSON.stringify(o),'utf8').toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    const D=await open('토지건물.html','?case=LINK-1#arap-link='+enc({u:'정우진',a:'ok1'}),tReady);await sleep(300);
    const ds=await D.evaluate(()=>({u:localStorage.getItem('arap-user-name'),a:localStorage.getItem('arap-access-ok'),hash:location.hash,search:location.search,id:currentId}));
    console.log('토건 폰',ds);assert.deepEqual(ds,{u:'정우진',a:'ok1',hash:'',search:'?case=LINK-1',id:'LINK-1'});
    // 폰 링크 복사는 백업 연결이 없으면 안내만
    dialogs.length=0;await D.evaluate(()=>copyCaseLink(true));await sleep(200);assert(dialogs.some(m=>/GitHub 자동 백업이 연결돼 있어야/.test(m)));
    // 건 칸은 압축돼 저장(읽으면 평문)
    const z=await D.evaluate(()=>({raw:String(localStorage['tojigeonmul-case:LINK-1']).slice(0,4),ok:JSON.parse(localStorage.getItem(landCaseKey('LINK-1'))).ov.ov_caseNo}));
    console.log('압축',z);assert.equal(z.ok,'LINK-1');
    for(const p of [A,B,C,D])await p.close();
    // ── 집건 ──
    const seed=await ctx.newPage();await seed.goto(base+'/arap_app.css');
    await seed.evaluate(()=>{const t=new Date().toISOString();
      localStorage.setItem('case:JLINK',JSON.stringify({ov:{caseNo:'JLINK',buildingName:'묵동빌라',dong:'1',ho:'101'},cases:[],precs:[]}));
      localStorage.setItem('appraisal-case-list',JSON.stringify([{id:'JOTHER',label:'JOTHER',updated:t},{id:'JLINK',label:'JLINK 묵동빌라',updated:'2026-01-01T00:00:00Z'}]));
      localStorage.setItem('case:JOTHER',JSON.stringify({ov:{caseNo:'JOTHER',buildingName:'다른'},cases:[],precs:[]}));
      localStorage.setItem('v2:case:JMULTI',JSON.stringify({ov:{caseNo:'JMULTI',buildingName:'여러호'},cases:[],precs:[]}));
      localStorage.setItem('v2:appraisal-case-list',JSON.stringify([{id:'JMULTI',label:'JMULTI',updated:t}]));});
    await seed.close();
    const jReady=()=>!!window.arapCopyCaseLink&&!!document.querySelector('#root button');
    const J=await open('s3r86w8a.html','?case=JLINK',jReady);
    await J.waitForFunction(()=>[...document.querySelectorAll('#root button')].some(b=>b.textContent.includes('🔗 링크')),null,{timeout:60000});
    const js=await J.evaluate(()=>({single:document.getElementById('root').style.display!=='none',txt:document.getElementById('root').innerText.includes('묵동빌라')}));
    console.log('집건 단일',js);assert.deepEqual(js,{single:true,txt:true});
    await J.evaluate(()=>[...document.querySelectorAll('#root button')].find(b=>b.textContent.includes('🔗 링크')).click());await sleep(300);
    const jc=await J.evaluate(()=>navigator.clipboard.readText());assert(/\?case=JLINK&mode=single$/.test(jc),jc);
    await J.close();
    const M=await open('s3r86w8a.html','?case=JMULTI',jReady);
    await M.waitForFunction(()=>[...document.querySelectorAll('#root-multi button')].some(b=>b.textContent.includes('🔗 링크')),null,{timeout:60000});
    const ms=await M.evaluate(()=>({multi:document.getElementById('root-multi').style.display!=='none'}));
    console.log('집건 여러 호수',ms);assert.deepEqual(ms,{multi:true});
    await M.close();
    const noise=errs.filter(e=>!/Failed to fetch|NetworkError|net::/.test(e));
    assert.deepEqual(noise,[],'오류');
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
