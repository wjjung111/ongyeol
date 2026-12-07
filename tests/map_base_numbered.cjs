// 거래사례 위치도(p9v3xk2m.html) — 엑셀 주소 칸 여러 개를 본건 칸에 붙이면 1·2·3·4 빨간 번호 동그라미로 한꺼번에 (2026-12-07 사용자 요청)
// 확인: 붙여넣기 → 번호 이름표 4개(1~4, 빨간 원) · 칩 번호 · 본건 표 열 이름 번호 · 「하나로 묶기」 → 「본건」 이름표 하나 · 「① 번호」로 되돌림 ·
//       새로고침해도 번호 유지 · 번호 기능 전 저장분도 번호 · 「+ 지번」 일단지는 묶음 · 하나 끄면 그 번호만 빠지고 나머지 번호는 그대로 · 한 주소만 넣으면 종전 「본건」
// LEAFLET_TEST_DIR=leaflet.js·leaflet.css 있는 폴더 PLAYWRIGHT_MODULE=… node tests/map_base_numbered.cjs (SHOT=파일.png 이면 캡처)
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),vendor=process.env.LEAFLET_TEST_DIR||path.join(root,'..','map-test-vendor');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);
  const f=n.startsWith('/leaflet.')?path.join(vendor,n.slice(1)):path.join(root,n.slice(1));
  if(!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':n.endsWith('.css')?'text/css':'text/html; charset=utf-8');res.end(fs.readFileSync(f));});
const json=o=>({contentType:'application/json',body:JSON.stringify(o)});
// 종로구 명륜4가 85-7 · 명륜2가 30 · 효제동 59-3 · 효제동 59 (사용자 캡처)
const XY={'명륜4가 85-7':[126.9985,37.5862,'1111017700100850007'],'명륜2가 30':[126.9978,37.5835,'1111017500100300000'],
  '효제동 59-3':[127.0025,37.5737,'1111015600100590003'],'효제동 59':[127.0021,37.5733,'1111015600100590000']};
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL});
try{
  const page=await browser.newPage({viewport:{width:1400,height:1000}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(/unpkg\.com\/leaflet@[^/]+\/dist\/(leaflet\.(js|css))/,r=>r.fulfill({path:path.join(vendor,r.request().url().match(/(leaflet\.(js|css))$/)[1])}));
  await page.route(/dapi\.kakao|openstreetmap|xdworld|vworld\.kr\/req\/wmts|req\/image|\/req\/wms|ipwho/,r=>r.abort());
  await page.route(/api\.vworld\.kr\/req\/search/,r=>{const q=new URL(r.request().url()).searchParams.get('query')||'';
    const k=Object.keys(XY).filter(k=>q.endsWith(k)).sort((a,b)=>b.length-a.length)[0];
    r.fulfill(json({response:{status:k?'OK':'NOT_FOUND',result:{items:k?[{id:XY[k][2],point:{x:String(XY[k][0]),y:String(XY[k][1])},address:{parcel:'서울특별시 종로구 '+k}}]:[]}}}));});
  await page.route(/api\.vworld\.kr\/req\/data/,r=>{const u=new URL(r.request().url()),pnu=(u.searchParams.get('attrFilter')||'').split(':').pop();
    const k=Object.keys(XY).find(k=>XY[k][2]===pnu);const [x,y]=k?XY[k]:[0,0],d=.0004;
    r.fulfill(json({response:{status:'OK',result:{featureCollection:{features:k?[{geometry:{type:'Polygon',coordinates:[[[x,y],[x+d,y],[x+d,y+d],[x,y+d],[x,y]]]},properties:{addr:'서울특별시 종로구 '+k}}]:[]}}}}));});
  await page.route(/workers\.dev|ned\/data/,r=>r.fulfill(json({response:{header:{resultCode:'00'},body:{items:''}}})));
  await page.goto(base+'/p9v3xk2m.html');
  await page.evaluate(()=>{localStorage.clear();localStorage.setItem('arap-user-name','테스트');localStorage.setItem('arap-map-base','OSM');});
  await page.reload();
  await page.evaluate(()=>{const s=document.getElementById('mapBaseSel');if(s){s.value='osm';s.dispatchEvent(new Event('change'));}});
  const paste=(sel,text)=>page.$eval(sel,(el,t)=>{el.focus();const dt=new DataTransfer();dt.setData('text/plain',t);
    const ev=new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true});el.dispatchEvent(ev);return ev.defaultPrevented;},text);
  const nums=()=>page.$$eval('#mapBox .lab.num',a=>a.map(x=>x.textContent).sort());
  const labs=()=>page.$$eval('#mapBox .lab',a=>a.map(x=>x.textContent));
  // 1) 엑셀 소재지 칸 4개 붙여넣기 → 1~4
  assert.equal(await paste('#baseLoc','종로구 명륜4가 85-7\n종로구 명륜2가 30\n종로구 효제동 59-3\n종로구 효제동 59\n'),true);
  await page.waitForFunction(()=>document.querySelectorAll('#mapBox .lab.num').length===4,null,{timeout:20000});
  assert.deepEqual(await nums(),['1','2','3','4']);
  assert.equal(await page.$eval('#mapBox .lab.num',e=>getComputedStyle(e).backgroundColor),'rgb(220, 38, 38)','빨간 동그라미');
  assert.equal(await page.$eval('#mapBox .lab.num',e=>getComputedStyle(e).color),'rgb(255, 255, 255)','흰 숫자');
  assert.equal(await page.$eval('#baseLoc',x=>x.value),'종로구 명륜4가 85-7');
  assert.deepEqual(await page.$$eval('#relRow .rno',a=>a.map(x=>x.textContent)),['1','2','3','4']);
  assert.match(await page.textContent('#relRow'),/명륜2가 30/);
  assert.equal(await page.$eval('#relRow .rnum button.on',b=>b.textContent),'① 번호');
  assert.deepEqual(await page.evaluate(()=>baseParcels().map(p=>p.name)),['1. 명륜4가 85-7','2. 명륜2가 30','3. 효제동 59-3','4. 효제동 59']);
  assert.match(await page.textContent('#pickChips'),/본건 1~4/);
  if(process.env.SHOT){await page.waitForTimeout(400);await page.screenshot({path:process.env.SHOT});}
  // 2) 3번 끄면 3만 빠지고 4는 그대로 4
  await page.uncheck('#rl1');
  await page.waitForFunction(()=>document.querySelectorAll('#mapBox .lab.num').length===3);
  assert.deepEqual(await nums(),['1','2','4']);
  await page.check('#rl1');
  await page.waitForFunction(()=>document.querySelectorAll('#mapBox .lab.num').length===4);
  // 3) 하나로 묶기 → 「본건」 이름표 하나(일단지)
  await page.click('#relRow .rnum button:has-text("하나로 묶기")');
  await page.waitForFunction(()=>document.querySelectorAll('#mapBox .lab.num').length===0);
  assert.deepEqual((await labs()).filter(t=>t==='본건').length,1);
  assert.match(await page.textContent('#relRow'),/관련지번/);
  await page.click('#relRow .rnum button:has-text("번호")');
  await page.waitForFunction(()=>document.querySelectorAll('#mapBox .lab.num').length===4);
  // 4) 새로고침해도 번호
  await page.reload();
  await page.waitForFunction(()=>document.querySelectorAll('#mapBox .lab.num').length===4,null,{timeout:20000});
  assert.deepEqual(await nums(),['1','2','3','4']);
  // 4-1) 번호 기능 전에 붙여 둔 본건 여러 주소(baseNum 없음) → 열자마자 번호 (2026-12-08 「동그라미 안 나옴」)
  await page.evaluate(()=>{const o=JSON.parse(localStorage.getItem('arap-map-cases-v1'));delete o.baseNum;localStorage.setItem('arap-map-cases-v1',JSON.stringify(o));});
  await page.reload();
  await page.waitForFunction(()=>document.querySelectorAll('#mapBox .lab.num').length===4,null,{timeout:20000});
  assert.equal(await page.$eval('#relRow .rnum button.on',b=>b.textContent),'① 번호');
  // 4-2) 「하나로 묶기」를 고르면 새로고침해도 묶음
  await page.click('#relRow .rnum button:has-text("하나로 묶기")');
  await page.reload();
  await page.waitForFunction(()=>[...document.querySelectorAll('#mapBox .lab')].some(x=>x.textContent==='본건'),null,{timeout:20000});
  assert.equal(await page.$$eval('#mapBox .lab.num',a=>a.length),0);
  // 5) 한 주소만 → 종전대로 「본건」, 번호 고르기 없음
  await page.click('#btnReset').catch(()=>{});
  await page.evaluate(()=>{DATA={base:'',land:[],jip:[],appr:[],std:[],baseShow:true};document.getElementById('baseLoc').value='종로구 효제동 59';baseChanged();});
  // 「+ 지번」으로 일단지 필지를 처음 더하면 묶음(「본건」 하나) — 번호 아님
  await page.waitForSelector('#relRow input.box');await page.fill('#relRow input.box','59-3');await page.press('#relRow input.box','Enter');
  await page.waitForFunction(()=>DATA.rel&&DATA.rel.list.length===1);
  assert.equal(await page.evaluate(()=>baseNumOn()),false);
  await page.waitForFunction(()=>[...document.querySelectorAll('#mapBox .lab')].some(x=>x.textContent==='본건'),null,{timeout:20000});
  assert.equal(await page.$$eval('#mapBox .lab.num',a=>a.length),0);
  assert.equal(await page.$$eval('#relRow .rnum button.on',a=>a.map(b=>b.textContent).join()),'하나로 묶기');
  assert.deepEqual(errors,[]);
  console.log('map_base_numbered OK');
}finally{await browser.close();server.close();}})().catch(e=>{console.error('❌',e);process.exit(1);});
