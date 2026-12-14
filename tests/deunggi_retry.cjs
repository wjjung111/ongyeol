// 등기발급.html — 요청 목록 「다시 요청」 버튼: 실패·중단 건에만(확인필요·완료·이미 다시 요청한 건 제외),
// 에이전트가 retry를 알 때만 보이고, 누르면 action=retry&id POST → 새 대기 건이 목록에 생김.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/deunggi_retry.cjs [스크린샷경로]
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':'text/javascript');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL});
  try{
    const ctx=await browser.newContext({viewport:{width:1300,height:900}}),page=await ctx.newPage(),errors=[],retries=[];
    let features=['lookup'];
    const jobs=[
      {id:'A',address:'서울특별시 금천구 독산동 1023-9',rtype:'토지',record_type:'전부(말소사항 포함)',created:'2026-11-24 20:22:52',status:'대기'},
      {id:'B',address:'수성구 만촌동 984-1 가동',ho:'31',rtype:'집합건물',record_type:'전부(말소사항 포함)',created:'2026-11-24 16:47:19',status:'처리중'},
      {id:'C',address:'수성구 만촌동 984-1 가동',ho:'30',rtype:'집합건물',record_type:'전부(말소사항 포함)',created:'2026-11-24 16:47:12',status:'실패',error:'TargetClosedError'},
      {id:'D',address:'당산동5가 42',dong:'405',ho:'801',rtype:'집합건물',created:'2026-11-23 23:34:26',status:'완료',fields:{'고유번호':'2541-2004-002860'}},
      {id:'E',address:'모항리 1323-227',rtype:'토지',created:'2026-12-14 16:46:35',status:'실패',error:'결제 승인 실패 - 잔액이 부족합니다.'},
      {id:'F',address:'효제동 59-3',rtype:'토지',created:'2026-12-14 09:16:15',status:'확인필요'},
      {id:'G',address:'동숭동 1-31',rtype:'토지',created:'2026-12-14 16:29:26',status:'실패',retried:'H'},
      {id:'I',address:'대치동 511',rtype:'집합건물',created:'2026-12-14 10:00:00',status:'취소'},
    ];
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();
      if(u.startsWith(base))return r.continue();
      if(u.startsWith('http://127.0.0.1:8790/')){
        const q=new URL(u).searchParams,action=q.get('action');
        if(action==='list')return r.fulfill({json:{ok:true,agent_last_seen:'',agent_state:{},features,jobs:[...jobs]}});
        if(action==='history')return r.fulfill({json:{ok:true,items:[]}});
        if(action==='retry'){
          assert.equal(r.request().method(),'POST');
          retries.push(q.get('id'));const j=jobs.find(x=>x.id===q.get('id'));j.retried='N';
          jobs.unshift({id:'N',address:j.address,rtype:j.rtype,created:'2026-12-14 16:55:00',status:'대기'});return r.fulfill({json:{ok:true,id:'N'}});}
      }
      return r.abort();});
    await page.addInitScript(()=>{try{localStorage.setItem('arap-user-name','wdw');}catch(e){}});
    await page.goto(base+'/등기발급.html',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.job');
    const btns=()=>page.$$eval('.job',a=>a.map(e=>!!e.querySelector('[data-again]')));
    // 옛 에이전트(retry 모름) → 버튼 없음
    assert.deepEqual(await btns(),[false,false,false,false,false,false,false,false]);
    features=['lookup','retry'];
    await page.click('#refreshBtn');
    await page.waitForFunction(()=>document.querySelectorAll('[data-again]').length>0);
    // A대기 B처리중 C실패 D완료 E실패 F확인필요 G실패(이미 다시 요청) I중단
    assert.deepEqual(await btns(),[false,false,true,false,true,false,false,true]);
    if(process.argv[2])await page.locator('#jobList').screenshot({path:process.argv[2]});
    await page.locator('.job',{hasText:'모항리'}).locator('[data-again]').click();
    await page.waitForFunction(()=>document.querySelectorAll('.job').length===9);
    assert.deepEqual(retries,['E']);
    assert.match(await page.locator('.job').first().innerText(),/모항리 1323-227[\s\S]*대기/);
    assert.equal(await page.locator('.job',{hasText:'잔액'}).locator('[data-again]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('deunggi_retry OK');
  } finally { await browser.close(); server.close(); }
})().catch(e=>{console.error(e);process.exit(1);});
