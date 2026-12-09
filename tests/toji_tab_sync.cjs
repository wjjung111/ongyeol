// 두 창 실시간 동기화(2026-11-27) — 위치도 창 + 작업 창. 「불러오기/덮어쓰기」 안내줄 없이 서로 따라간다
//  ① A에서 고치면 B가 바로 따라감(안내줄 없음, B의 탭은 그대로)
//  ② 거의 동시에: A는 거래사례, B는 의뢰인 → 저장할 때 합쳐져 두 창 모두 둘 다 가짐
//  ③ 같은 내용이면 서로 되받아 쓰지 않음(판이 계속 바뀌지 않음)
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
  const browser=await chromium.launch({headless:true});const ctx=await browser.newContext();const errs=[];
  await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
  const open=async(q)=>{const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept());
    await p.goto(base+'/토지건물.html'+(q||''),{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.syncRemote&&window.renderTrade);return p;};
  const A=await open();
  await A.evaluate(()=>{document.getElementById('ov_caseNo').value='SYNC-1';document.getElementById('ov_client').value='처음';
    TRADES=[{loc:'율암동 1',total:'100'},{},{}];renderTrade();commitCaseNo();});
  const B=await open('?last=1');
  await B.evaluate(()=>showTab('jido'));
  const bState=()=>B.evaluate(()=>({id:currentId,loc:(TRADES[0]||{}).loc,client:document.getElementById('ov_client').value,bar:!document.getElementById('conflictBar').hidden,tab:CUR_TAB}));
  assert.deepEqual(await bState(),{id:'SYNC-1',loc:'율암동 1',client:'처음',bar:false,tab:'jido'});
  // ① A 수정 → B 따라감
  await A.evaluate(()=>{TRADES[0].loc='율암동 1103-1';renderTrade();saveForm();});await sleep(900);
  const s1=await bState();console.log('①',s1);assert.deepEqual(s1,{id:'SYNC-1',loc:'율암동 1103-1',client:'처음',bar:false,tab:'jido'});
  // ② 동시에: A 거래사례 저장, B는 의뢰인 고치는 중(자동저장 대기) → B 저장 때 합침
  await B.evaluate(()=>{document.getElementById('ov_client').value='홍길동';saveForm();});   // 0.4초 대기 중
  await A.evaluate(()=>{TRADES[1]={loc:'상매동 515-4',total:'200'};renderTrade();doSave();});
  await sleep(1200);
  const s2b=await B.evaluate(()=>({t:TRADES.map(c=>c.loc||''),client:document.getElementById('ov_client').value,bar:!document.getElementById('conflictBar').hidden}));
  const s2a=await A.evaluate(()=>({t:TRADES.map(c=>c.loc||''),client:document.getElementById('ov_client').value,bar:!document.getElementById('conflictBar').hidden}));
  console.log('② B',s2b,'A',s2a);
  assert.deepEqual(s2b.t.slice(0,2),['율암동 1103-1','상매동 515-4']);assert.equal(s2b.client,'홍길동');assert.equal(s2b.bar,false);
  assert.deepEqual(s2a.t.slice(0,2),['율암동 1103-1','상매동 515-4']);assert.equal(s2a.client,'홍길동');assert.equal(s2a.bar,false);
  // ③ 조용해지면 판이 더 바뀌지 않음
  const r1=await A.evaluate(()=>JSON.parse(localStorage.getItem(landCaseKey('SYNC-1')))._rev);await sleep(1500);
  const r2=await A.evaluate(()=>JSON.parse(localStorage.getItem(landCaseKey('SYNC-1')))._rev);assert.equal(r1,r2,'서로 되받아 쓰지 않음');
  // 저장된 건에도 합친 내용
  const st=await A.evaluate(()=>{const o=JSON.parse(localStorage.getItem(landCaseKey('SYNC-1')));return {c:o.ov.ov_client,t:o.TRADES.map(c=>c.loc||'')};});
  assert.equal(st.c,'홍길동');assert.equal(st.t[1],'상매동 515-4');
  // ④ 위치도 🔄 새로고침(2026-12-03): 자동 반영 표시 + B가 손대는 중(자동저장 대기)에 A가 저장해도 버튼 한 번에 합쳐 받음
  assert.match(await B.evaluate(()=>document.getElementById('mapSyncMsg').textContent),/다른 창 반영/);
  assert.ok(await B.evaluate(()=>!!document.getElementById('btnMapReload')));
  await B.evaluate(()=>{document.getElementById('ov_client').value='김평가';saveForm();});
  await A.evaluate(()=>{TRADES[2]={loc:'신갈동 66-1',total:'300'};renderTrade();doSave();});
  await B.evaluate(()=>mapReload());
  const s4=await B.evaluate(()=>({t:TRADES.map(c=>c.loc||''),client:document.getElementById('ov_client').value,msg:document.getElementById('mapSyncMsg').textContent,timer:!!saveTimer}));
  console.log('④',s4);
  assert.equal(s4.t[2],'신갈동 66-1');assert.equal(s4.client,'김평가');assert.match(s4.msg,/새로고침/);assert.equal(s4.timer,false);
  await sleep(900);
  const s4a=await A.evaluate(()=>({t:TRADES.map(c=>c.loc||''),client:document.getElementById('ov_client').value}));
  assert.equal(s4a.t[2],'신갈동 66-1');assert.equal(s4a.client,'김평가');
  // ⑤ 알림을 놓쳐도(2026-12-09 사용자: 왼쪽 창에서 거래사례를 고쳤는데 오른쪽 위치도가 안 따라옴) — 🔄 새로고침이 저장된 내용을 그대로 받는다
  await B.evaluate(()=>{window._sr=window.syncRemote;window.syncRemote=function(){};});   // B가 다른 창 알림을 못 받은 상태
  await A.evaluate(()=>{TRADES[0].loc='호계동 12-3';renderTrade();doSave();});await sleep(600);
  assert.equal(await B.evaluate(()=>TRADES[0].loc),'율암동 1103-1','알림을 놓친 상태');
  await B.evaluate(()=>mapReload());
  const s5=await B.evaluate(()=>({loc:TRADES[0].loc,msg:document.getElementById('mapSyncMsg').textContent}));
  console.log('⑤',s5);
  assert.equal(s5.loc,'호계동 12-3');assert.match(s5.msg,/다른 창 내용 받음/);
  await B.evaluate(()=>{window.syncRemote=window._sr;});
  // ⑥ 화면을 반으로 나눠도(폭 960) 🔄 새로고침 버튼이 화면 안에 보임 — 전엔 제목 줄 오른쪽 끝이라 잘렸다
  await B.setViewportSize({width:960,height:900});await sleep(200);
  const bb=await B.evaluate(()=>{const r=document.getElementById('btnMapReload').getBoundingClientRect(),h=document.querySelector('#tab-jido h2').getBoundingClientRect();
    return {right:r.right,w:innerWidth,sameRow:Math.abs((r.top+r.bottom)/2-(h.top+h.bottom)/2)<12};});
  console.log('⑥',bb);
  assert.ok(bb.right<=bb.w,'버튼이 화면 안에');assert.ok(bb.sameRow,'버튼이 제목과 같은 줄');
  const hy=await B.evaluate(()=>{const h=document.querySelector('#tab-jido h2');window.scrollBy(0,h.getBoundingClientRect().top-80);return h.getBoundingClientRect().top;});
  await B.screenshot({path:process.env.SHOT||path.join(require('os').tmpdir(),'toji_map_reload.png'),clip:{x:0,y:Math.max(0,hy-20),width:960,height:200}}).catch(()=>{});
  assert.deepEqual(errs,[]);console.log('✅ toji_tab_sync 통과');
  await browser.close();server.close();
})().catch(e=>{console.error(e);process.exit(1);});
