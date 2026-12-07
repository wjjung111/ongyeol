// 거래사례 위치도(p9v3xk2m.html) — 「🧹 초기화」 버튼 (2026-12-07 사용자 요청)
// 확인: 본건·사례(토지·집건)·표준지를 모두 비움 · 말풍선 칸 설정은 유지 · 「↩ 되돌리기」 한 번이면 본건까지 원래대로 · 취소하면 그대로 · 비어 있으면 묻지 않음
// LEAFLET_TEST_DIR=leaflet.js·leaflet.css 있는 폴더 PLAYWRIGHT_MODULE=… node tests/map_case_reset.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),vendor=process.env.LEAFLET_TEST_DIR||path.join(root,'..','map-test-vendor');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);
  const f=n.startsWith('/leaflet.')?path.join(vendor,n.slice(1)):path.join(root,n.slice(1));
  if(!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':n.endsWith('.css')?'text/css':'text/html; charset=utf-8');res.end(fs.readFileSync(f));});
const json=o=>({contentType:'application/json',body:JSON.stringify(o)});
const XY={'15-22':[126.920,37.528],'15-23':[126.923,37.529],'44':[126.926,37.527],'1':[126.921,37.526]};
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL});
try{
  const page=await browser.newPage({viewport:{width:1300,height:1200}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(/unpkg\.com\/leaflet@[^/]+\/dist\/(leaflet\.(js|css))/,r=>r.fulfill({path:path.join(vendor,r.request().url().match(/(leaflet\.(js|css))$/)[1])}));
  await page.route(/dapi\.kakao|openstreetmap|xdworld|vworld\.kr\/req\/wmts|req\/image|\/req\/wms/,r=>r.abort());
  await page.route(/api\.vworld\.kr\/req\/search/,r=>{const q=new URL(r.request().url()).searchParams.get('query');
    const k=Object.keys(XY).find(k=>q.endsWith(' '+k));
    r.fulfill(json({response:{status:'OK',result:{items:k?[{id:'11560110001'+k.split('-')[0].padStart(4,'0')+(k.split('-')[1]||'0').padStart(4,'0'),
      point:{x:String(XY[k][0]),y:String(XY[k][1])},address:{parcel:'서울특별시 영등포구 여의도동 '+k}}]:[]}}}));});
  await page.route(/api\.vworld\.kr\/req\/data/,r=>r.fulfill(json({response:{status:'OK',result:{featureCollection:{features:[]}}}})));
  await page.route(/workers\.dev|ned\/data/,r=>r.fulfill(json({})));
  await page.goto(base+'/p9v3xk2m.html');
  await page.evaluate(()=>{localStorage.clear();localStorage.setItem('arap-user-name','테스트');localStorage.setItem('arap-map-cases-v1',JSON.stringify({
    base:'서울특별시 영등포구 여의도동 1',labCols:{land:['use']},
    land:[{loc:'여의도동 15-22',use:'일반상업지역',show:true},{loc:'여의도동 15-23',use:'일반상업지역',show:true}],
    jip:[{location:'서울특별시 영등포구 여의도동',jibun:'44',aptName:'광장',show:true}],appr:[],
    std:[{loc:'여의도동 15-22',use:'일반상업지역',show:true}]}));});
  await page.reload();
  await page.waitForFunction(()=>document.querySelectorAll('#pickChips .chip').length>=4,null,{timeout:20000});
  const st=()=>page.evaluate(()=>({base:document.getElementById('baseLoc').value,land:DATA.land.length,jip:DATA.jip.length,std:DATA.std.length,
    chips:document.querySelectorAll('#pickChips .chip').length,saved:JSON.parse(localStorage.getItem('arap-map-cases-v1')),undo:getComputedStyle(document.getElementById('btnUndo')).display}));
  assert.ok(await page.isVisible('#btnReset'));
  // 1) 취소하면 그대로
  page.once('dialog',d=>d.dismiss());
  await page.click('#btnReset');
  let s=await st();assert.equal(s.land,2);assert.equal(s.base,'서울특별시 영등포구 여의도동 1');
  // 2) 확인 → 전부 비움, 저장도 비움, 말풍선 설정 유지
  let msg='';page.once('dialog',d=>{msg=d.message();d.accept();});
  await page.click('#btnReset');
  assert.match(msg,/본건 · 사례·표준지 4건을 모두 지웁니다/);
  s=await st();
  assert.deepEqual([s.base,s.land,s.jip,s.std,s.chips],['',0,0,0,0]);
  assert.equal(s.saved.base,'');assert.equal(s.saved.land.length,0);assert.equal(s.saved.std.length,0);
  assert.deepEqual(s.saved.labCols,{land:['use']},'말풍선 칸 설정은 유지');
  assert.notEqual(s.undo,'none','되돌리기 버튼 보임');
  assert.match(await page.textContent('#pickMsg'),/초기화했습니다/);
  // 3) 되돌리기 → 본건·사례 모두 원래대로
  await page.click('#btnUndo');
  s=await st();
  assert.deepEqual([s.base,s.land,s.jip,s.std],['서울특별시 영등포구 여의도동 1',2,1,1]);
  assert.equal(s.saved.land.length,2);
  // 4) 새로고침해도 초기화 상태 유지 / 비어 있으면 묻지 않음
  page.once('dialog',d=>d.accept());await page.click('#btnReset');
  await page.reload();await page.waitForSelector('#btnReset');
  s=await st();assert.deepEqual([s.base,s.land,s.jip,s.std],['',0,0,0]);
  let asked=false;page.once('dialog',d=>{asked=true;d.dismiss();});
  await page.click('#btnReset');await page.waitForTimeout(200);
  assert.equal(asked,false);assert.match(await page.textContent('#pickMsg'),/이미 비어 있습니다/);
  if(process.env.SHOT)await page.screenshot({path:process.env.SHOT,clip:{x:0,y:0,width:1300,height:420}});
  assert.deepEqual(errors,[]);
  console.log('map_case_reset OK');
}finally{await browser.close();server.close();}})().catch(e=>{console.error('❌',e);process.exit(1);});
