// 등기발급.html — 주소만 넣고 Enter → 먼저 조회(rtype '조회', 결제 없음) → 요청 목록에 집합건물/토지/건물 후보 → 골라서 열람(pick).
// 옛 에이전트(list 응답에 features 없음)면 예전 토지/건물 고르기 그대로 (tests/deunggi_kind_pick.cjs).
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/deunggi_lookup.cjs [캡처.png]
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
    const ctx=await browser.newContext({viewport:{width:1280,height:900}}),page=await ctx.newPage(),errors=[],posted=[],picks=[];
    let jobs=[];
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();
      if(u.startsWith(base))return r.continue();
      if(u.startsWith('http://127.0.0.1:8790/')){
        const q=new URL(u).searchParams,action=q.get('action');
        if(action==='add'){const b=JSON.parse(r.request().postData());posted.push(b);
          jobs=[{id:'L-1',status:'선택대기',address:b.address,dong:'',ho:'',rtype:b.rtype,record_type:b.record_type,created:'',memo:'',file:'',error:'',
            fields:{'요약':'토지 1건 · 건물 1건 - 토지·건물 등기가 따로 있습니다','안내':'',
              '후보':[{pin:'1115-1996-056811',kind:'토지',addr:'경기도 양주시 남면 경신리 171-4',state:'현행'},
                      {pin:'1115-2002-003643',kind:'건물',addr:'경기도 양주시 남면 화합로430번길 76 [경신리 171-4]',state:'현행'}]}}];
          return r.fulfill({json:{ok:true,id:'L-1'}});}
        if(action==='pick'){picks.push([q.get('id'),JSON.parse(r.request().postData()).pins]);jobs[0].status='완료';return r.fulfill({json:{ok:true,ids:['P-1']}});}
        if(action==='list')return r.fulfill({json:{ok:true,agent_last_seen:'',agent_state:{},jobs,features:['lookup']}});
        if(action==='history')return r.fulfill({json:{ok:true,items:[]}});
      }
      return r.abort();});
    await page.addInitScript(()=>{try{localStorage.setItem('arap-user-name','wdw');}catch(e){}});
    await page.goto(base+'/등기발급.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>/요청이 없습니다/.test(document.getElementById('jobList').textContent));
    // 주소 + Enter → 조회 1건만 접수 (토지/건물 고르기 줄은 안 뜸)
    await page.fill('#addr','경기도 양주시 남면 경신리 171-4');await page.press('#addr','Enter');
    await page.waitForSelector('.lk');
    assert.deepEqual(posted.map(p=>[p.address,p.rtype]),[['경기도 양주시 남면 경신리 171-4','조회']]);
    assert.equal(await page.$eval('#kindPick',e=>e.hidden),true);
    assert.match(await page.textContent('.lk .sum'),/토지·건물 등기가 따로/);
    assert.deepEqual(await page.$$eval('.lk .kd',a=>a.map(e=>e.textContent)),['토지','건물']);
    // 2건이면 미리 체크하지 않음 → 버튼 잠김
    assert.equal(await page.$eval('.lk [data-go]',b=>b.disabled),true);
    await page.check('.lk input[value="1115-2002-003643"]');
    assert.match(await page.textContent('.lk [data-go]'),/선택한 1건 열람/);
    // 목록을 다시 그려도(새로고침) 체크가 남는다
    await page.click('#refreshBtn');await page.waitForTimeout(300);
    assert.equal(await page.$eval('.lk input[value="1115-2002-003643"]',e=>e.checked),true);
    if(process.argv[2])await page.screenshot({path:process.argv[2],fullPage:true});
    await page.click('.lk [data-go]');
    await page.waitForFunction(()=>/열람 요청됨 1건/.test(document.getElementById('formStatus').textContent));
    assert.deepEqual(picks,[['L-1',['1115-2002-003643']]]);
    assert.deepEqual(errors,[]);
    console.log('deunggi_lookup: OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
