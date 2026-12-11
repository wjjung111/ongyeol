// 거래사례 위치도(p9v3xk2m.html) — 링크로 불러오기 #imp=<base64url JSON> (2026-12-11 사용자 요청)
// 확인: 본건·토지 사례·말풍선 칸이 링크대로 들어감 · 토지단가 자동 계산 · 주소창 #imp 지움 · 있던 내용은 백업 키와 「↩ 되돌리기」로 살아남
// LEAFLET_TEST_DIR=leaflet.js·leaflet.css 있는 폴더 PLAYWRIGHT_MODULE=… node tests/map_case_import_link.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),vendor=process.env.LEAFLET_TEST_DIR||path.join(root,'..','map-test-vendor');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);
  const f=n.startsWith('/leaflet.')?path.join(vendor,n.slice(1)):path.join(root,n.slice(1));
  if(!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':n.endsWith('.css')?'text/css':'text/html; charset=utf-8');res.end(fs.readFileSync(f));});
const json=o=>({contentType:'application/json',body:JSON.stringify(o)});
const XY={'2445':[127.1407,37.4350],'4059':[127.1450,37.4420]};
const b64u=o=>Buffer.from(JSON.stringify(o),'utf8').toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL});
try{
  const page=await browser.newPage({viewport:{width:1300,height:1200}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(/unpkg\.com\/leaflet@[^/]+\/dist\/(leaflet\.(js|css))/,r=>r.fulfill({path:path.join(vendor,r.request().url().match(/(leaflet\.(js|css))$/)[1])}));
  await page.route(/dapi\.kakao|openstreetmap|xdworld|vworld\.kr\/req\/wmts|req\/image|\/req\/wms/,r=>r.abort());
  await page.route(/api\.vworld\.kr\/req\/search/,r=>{const q=new URL(r.request().url()).searchParams.get('query');
    const k=Object.keys(XY).find(k=>q.endsWith(' '+k));
    r.fulfill(json({response:{status:'OK',result:{items:k?[{id:'41133101001'+k.padStart(4,'0')+'0000',
      point:{x:String(XY[k][0]),y:String(XY[k][1])},address:{parcel:'경기도 성남시 중원구 성남동 '+k}}]:[]}}}));});
  await page.route(/api\.vworld\.kr\/req\/data/,r=>r.fulfill(json({response:{status:'OK',result:{featureCollection:{features:[]}}}})));
  await page.route(/workers\.dev|ned\/data|eum\.go\.kr/,r=>r.fulfill(json({})));
  await page.goto(base+'/p9v3xk2m.html');
  const old={base:'서울특별시 영등포구 여의도동 1',labCols:{land:['use'],jip:['floor']},land:[{loc:'여의도동 15-22',show:true}],jip:[],appr:[],std:[]};
  await page.evaluate(o=>{localStorage.clear();localStorage.setItem('arap-user-name','테스트');localStorage.setItem('arap-map-cases-v1',JSON.stringify(o));},old);
  const imp={base:'경기도 성남시 중원구 성남동 2445',labCols:{land:['date','landUnit']},
    land:[{loc:'경기도 성남시 중원구 성남동 4059',use:'제2종일반주거지역',jimok:'대',landA:'113.6',bldA:'259.02',total:'1115000000',bldAmt:'101535840',date:'2026.11.04'}]};
  await page.goto('about:blank');await page.goto(base+'/p9v3xk2m.html#imp='+b64u(imp));
  await page.waitForFunction(()=>document.querySelectorAll('#pickChips .chip').length>=2,null,{timeout:20000});
  const s=await page.evaluate(()=>({base:document.getElementById('baseLoc').value,land:DATA.land,labCols:DATA.labCols,hash:location.hash,
    saved:JSON.parse(localStorage.getItem('arap-map-cases-v1')),backup:JSON.parse(localStorage.getItem('arap-map-cases-v1-before-import')),
    unit:landCalc(DATA.land[0]).landUnit,bub:bubbleOf('land',DATA.land[0]).lines,undo:getComputedStyle(document.getElementById('btnUndo')).display,
    note:document.getElementById('pickMsg').textContent}));
  assert.equal(s.base,'경기도 성남시 중원구 성남동 2445');
  assert.equal(s.land.length,1);assert.equal(s.land[0].show,true);
  assert.equal(s.unit,8921339);
  assert.deepEqual(s.labCols.land,['date','landUnit']);assert.deepEqual(s.labCols.jip,['floor']);   // 안 보낸 종류의 칸 설정은 유지
  assert.deepEqual(s.bub,['성남동 4059','2026.11.04','8,921,339 원/㎡']);
  assert.equal(s.hash,'');
  assert.equal(s.saved.base,'경기도 성남시 중원구 성남동 2445');
  assert.equal(s.backup.base,'서울특별시 영등포구 여의도동 1');
  assert.notEqual(s.undo,'none');assert.match(s.note,/링크로/);
  // 되돌리기 → 원래 본건·사례
  await page.click('#btnUndo');
  const u=await page.evaluate(()=>({base:document.getElementById('baseLoc').value,land:DATA.land.map(r=>r.loc)}));
  assert.equal(u.base,'서울특별시 영등포구 여의도동 1');assert.deepEqual(u.land,['여의도동 15-22']);
  // 깨진 링크 → 그대로 두고 안내만
  await page.goto('about:blank');await page.goto(base+'/p9v3xk2m.html#imp=@@@');
  await page.goto('about:blank');await page.goto(base+'/p9v3xk2m.html#imp=bm90anNvbg');
  await page.waitForTimeout(500);
  const z=await page.evaluate(()=>({base:document.getElementById('baseLoc').value,note:document.getElementById('pickMsg').textContent}));
  assert.equal(z.base,'서울특별시 영등포구 여의도동 1');assert.match(z.note,/읽지 못했습니다/);
  assert.deepEqual(errors,[]);
  console.log('OK map_case_import_link');
}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
