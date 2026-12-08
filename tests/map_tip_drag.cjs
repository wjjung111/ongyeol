// 위치도 화살촉(화살표 대가리) 끌어 옮기기 검증(2026-12-08 사용자 「말풍선 말고 화살표 대가리도 옮겨지게 — 본건3 표시가 잘못 갔어」)
//  Leaflet: ① 필지 이름표 화살촉 위에 손잡이(.tiph), 올리면 점선 원 ② 끌면 화살촉만 따라오고 이름표·지도는 그대로, _xy.tipLL 저장
//           ③ 새로 그려도 같은 자리 ④ 확대해도 같은 땅을 가리킴(필지 크기와 같은 비율로 멀어짐) ⑤ 이름표를 끌어도 화살촉은 제자리
//           ⑥ 끌지 않고 누르면 설명창 ⑦ 두 번 누르면 tipLL 지움 → 다시 필지 경계
//  카카오(가짜 SDK + 역투영): ⑧ 끌면 tipLL 저장, 화살촉 = tipLL을 투영한 점 ⑨ 축소해도 같은 땅 ⑩ 두 번 누르면 제자리
//  점 핀(말풍선 → 점)에는 손잡이 없음은 jiphap 사례 점으로 확인
// 실제 Leaflet 사본 필요: LEAFLET_TEST_DIR(기본 ../map-test-vendor)에 leaflet@1.9.4 leaflet.js·leaflet.css
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/map_tip_drag.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),vendor=process.env.LEAFLET_TEST_DIR||path.join(root,'..','map-test-vendor');
const html=fs.readFileSync(path.join(root,'s3r86w8a.html'),'utf8');
const adapter=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes("var KEY='arap-jiphap-map-v1'"))[1];
const sel=html.match(/<select id=\{"mapBaseSel"\+sfx\}[^>]*>([\s\S]*?)<\/select>/)[1];
// 가짜 카카오 SDK(map_kakao.cjs와 같은 웹 메르카토르) + Point·coordsFromContainerPoint(역투영) — 화살촉 끌기는 역투영이 있어야 켜진다
const FAKE_KAKAO=`(function(){
  function LatLng(a,b){this.a=a;this.b=b;}LatLng.prototype.getLat=function(){return this.a;};LatLng.prototype.getLng=function(){return this.b;};
  function Point(x,y){this.x=x;this.y=y;}
  function wp(ll,level){var s=256*Math.pow(2,20-level),x=(ll.b+180)/360*s,r=ll.a*Math.PI/180,y=(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*s;return {x:x,y:y};}
  function unwp(x,y,level){var s=256*Math.pow(2,20-level),n=Math.PI-2*Math.PI*y/s;return new LatLng(180/Math.PI*Math.atan(0.5*(Math.exp(n)-Math.exp(-n))),x/s*360-180);}
  var ev={addListener:function(t,type,fn){(t._l=t._l||{})[type]=(t._l[type]||[]).concat(fn);},trigger:function(t,type,a){((t._l||{})[type]||[]).forEach(function(f){f(a);});}};
  function Map(div,o){this.div=div;this.c=o.center;this.l=o.level;this.ov=[];this.type=1;this.drag=true;window.__kmap=this;}
  Map.prototype={getProjection:function(){var m=this;return {
      containerPointFromCoords:function(ll){var p=wp(ll,m.l),c=wp(m.c,m.l);return {x:p.x-c.x+m.div.clientWidth/2,y:p.y-c.y+m.div.clientHeight/2};},
      coordsFromContainerPoint:function(pt){var c=wp(m.c,m.l);return unwp(pt.x-m.div.clientWidth/2+c.x,pt.y-m.div.clientHeight/2+c.y,m.l);}};},
    setCenter:function(c){this.c=c;},getCenter:function(){return this.c;},setLevel:function(l){if(l!==this.l){this.l=l;ev.trigger(this,'zoom_changed');}},getLevel:function(){return this.l;},
    setMapTypeId:function(t){this.type=t;},addOverlayMapTypeId:function(t){this.ov.push(t);},removeOverlayMapTypeId:function(t){this.ov=this.ov.filter(function(x){return x!==t;});},
    addControl:function(){},relayout:function(){},setDraggable:function(d){this.drag=d;}};
  function Polygon(o){this.o=o;this.setMap(o.map);}Polygon.prototype.setMap=function(m){this.m=m;if(m){m.polys=(m.polys||[]).filter(function(p){return p.m;});m.polys.push(this);}};
  function CustomOverlay(o){this.o=o;this.setMap(o.map);}
  CustomOverlay.prototype.setMap=function(m){var c=this.o.content;if(!m){if(c.parentNode)c.parentNode.removeChild(c);return;}
    var p=m.getProjection().containerPointFromCoords(this.o.position);c.style.cssText='position:absolute;left:'+p.x+'px;top:'+p.y+'px;z-index:'+this.o.zIndex;c.className='kov';m.div.appendChild(c);};
  function InfoWindow(){this.d=document.createElement('div');this.d.className='kinfo';}
  InfoWindow.prototype={setContent:function(h){this.d.innerHTML=h;},setPosition:function(p){this.p=p;},open:function(m){m.div.appendChild(this.d);},close:function(){if(this.d.parentNode)this.d.parentNode.removeChild(this.d);}};
  window.kakao={maps:{load:function(cb){setTimeout(cb,0);},LatLng:LatLng,Point:Point,Map:Map,Polygon:Polygon,CustomOverlay:CustomOverlay,InfoWindow:InfoWindow,
    ZoomControl:function(){},ControlPosition:{RIGHT:1},MapTypeId:{ROADMAP:1,HYBRID:3,USE_DISTRICT:9},event:ev}};
})();`;
const leafletPage=`<link rel="stylesheet" href="/leaflet.css"><script src="/leaflet.js"></script><div id="mapBox" style="height:650px;width:900px"></div><div id="mapStatus"></div>
<script src="/arap_jiphap_parcels.js"></script><script src="/arap_map.js"></script><script>${adapter}</script>`;
const kakaoPage=`<link rel="stylesheet" href="/leaflet.css"><script src="/leaflet.js"></script>
<input type="checkbox" id="mapCadastre" checked><input type="checkbox" id="mapZoning"><select id="mapBaseSel">${sel}</select>
<div id="mapBox" style="height:650px;width:900px"></div><div id="mapStatus"></div>
<script src="/arap_jiphap_parcels.js"></script><script src="/arap_map.js"></script><script>${adapter}</script>`;
const server=http.createServer((req,res)=>{const n=req.url.split('?')[0];res.setHeader('Content-Type',n.endsWith('.css')?'text/css':n.endsWith('.js')?'text/javascript':'text/html; charset=utf-8');
  if(n==='/')return res.end(leafletPage);if(n==='/k')return res.end(kakaoPage);
  const f=path.join(n.startsWith('/leaflet.')?vendor:root,n.slice(1));if(!fs.existsSync(f)){res.statusCode=404;return res.end();}res.end(fs.readFileSync(f));});
const ADDR='서울특별시 영등포구 당산동6가 280-1';
const seed=()=>{if(localStorage.getItem('arap-jiphap-map-v1'))return;const x=126.91,y=37.53,addr='서울특별시 영등포구 당산동6가 280-1';
  localStorage.setItem('arap-jiphap-map-v1',JSON.stringify({[addr]:{_xy:{x:x+.0005,y:y+.0005,addr,q:addr,geom:{type:'Polygon',coordinates:[[[x,y],[x+.001,y],[x+.001,y+.001],[x,y+.001],[x,y]]]}}}}));};
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a.x-b.x)<=tol&&Math.abs(a.y-b.y)<=tol,`${msg}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});try{
  // ───────── Leaflet ─────────
  let page=await browser.newPage({viewport:{width:1000,height:760}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await page.addInitScript(seed);
  const show=async()=>{await page.evaluate(a=>ArapJiphapMap.show('',{jibun:a}),ADDR);await page.locator('#mapBox .tiph').waitFor({state:'attached'});await page.waitForTimeout(300);};
  const stored=()=>page.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('arap-jiphap-map-v1')))[0]._xy);
  const tipPt=()=>page.evaluate(()=>{const c=document.querySelector('#mapBox .tiph').getBoundingClientRect();return {x:c.x+c.width/2,y:c.y+c.height/2};});
  const arrowEnd=()=>page.evaluate(()=>{const s=document.querySelector('#mapBox svg.ldr'),r=s.getBoundingClientRect(),p=s.querySelector('polygon').getAttribute('points').split(' ')[0].split(',').map(Number);return {x:r.x+p[0],y:r.y+p[1]};});
  const org=()=>page.evaluate(()=>{const r=document.querySelector('#mapBox .leaflet-marker-icon').getBoundingClientRect();return {x:r.x,y:r.y};});
  const polyBox=()=>page.evaluate(()=>{const r=document.querySelector('#mapBox path.leaflet-interactive').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};});
  const labBox=()=>page.locator('#mapBox .leaflet-marker-icon .lab').boundingBox();
  const onEdge=(p,b)=>Math.min(Math.abs(p.x-b.x),Math.abs(p.x-b.x-b.w),Math.abs(p.y-b.y),Math.abs(p.y-b.y-b.h))<1.6;
  await page.goto(base);await show();
  // ① 손잡이 — 이 작은 시험 필지는 이름표가 경계에 붙어 화살표가 이름표 밑에 숨으므로 이름표부터 비켜 놓는다(실제 쓰는 순서와 같음)
  assert.equal(await page.locator('#mapBox .tiph').count(),1,'필지 이름표 화살촉에 손잡이 하나');
  assert.match(await page.locator('#mapBox .leaflet-marker-icon .lab').getAttribute('title'),/화살촉도 끌어서/);
  {const b=await labBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+110,b.y+b.height/2-50,{steps:6});await page.mouse.up();await page.waitForTimeout(150);}
  const labOff0=(await stored()).labOff;assert.ok(labOff0,'이름표 비켜 놓음');
  const t0=await tipPt(),o0=await org(),l0=await labBox(),pb0=await polyBox();
  assert.equal(await page.evaluate(p=>document.elementFromPoint(p.x,p.y).getAttribute('class'),t0),'tiph','화살촉 자리를 누르면 손잡이가 잡힘');
  near(await arrowEnd(),t0,0.6,'손잡이 = 화살촉 끝');
  assert.ok(onEdge(t0,pb0),'처음 화살촉 = 필지 경계(관련지번 묶음 규칙)');
  await page.mouse.move(t0.x,t0.y);await page.waitForTimeout(150);
  assert.notEqual(await page.locator('#mapBox .tiph').evaluate(e=>getComputedStyle(e).fill),'transparent','올리면 점선 원이 보임');
  // ② 끌기
  await page.mouse.down();await page.mouse.move(t0.x+45,t0.y+30,{steps:8});await page.mouse.up();await page.waitForTimeout(150);
  const t1=await tipPt();near(t1,{x:t0.x+45,y:t0.y+30},1.6,'화살촉이 끈 만큼 이동');near(await arrowEnd(),t1,0.6,'화살표 끝도 같이');
  near(await org(),o0,0.5,'지도는 안 움직임');const l1=await labBox();near({x:l1.x,y:l1.y},{x:l0.x,y:l0.y},0.5,'이름표는 그대로');
  let xy=await stored();assert.ok(Array.isArray(xy.tipLL)&&xy.tipLL.every(Number.isFinite),'tipLL 저장 '+JSON.stringify(xy.tipLL));
  assert.deepEqual(xy.labOff,labOff0,'이름표 자리는 안 바뀜');
  assert.ok(xy.tipLL[0]>37.5&&xy.tipLL[0]<37.54&&xy.tipLL[1]>126.9&&xy.tipLL[1]<126.92,'위·경도 범위');
  assert.match(await page.locator('#mapStatus').textContent(),/화살촉을 옮겼습니다/);
  if(process.env.SHOT)await page.screenshot({path:process.env.SHOT,clip:{x:0,y:0,width:900,height:650}});
  // ③ 새로 그려도
  await page.reload();await show();
  const t2=await tipPt();near(t2,t1,1.6,'다시 그려도 같은 자리');
  // ④ 확대해도 같은 땅 — 마커(필지 중심)에서 화살촉까지 거리가 필지 크기와 같은 비율로 커진다
  const o2=await org(),pb2=await polyBox(),d2={x:t2.x-o2.x,y:t2.y-o2.y};
  const c=await page.locator('#mapBox').boundingBox();
  for(let i=0;i<4;i++){await page.mouse.move(c.x+c.width/2,c.y+c.height/2);await page.mouse.wheel(0,-120);await page.waitForTimeout(350);}
  await page.waitForTimeout(500);
  const t3=await tipPt(),o3=await org(),pb3=await polyBox(),d3={x:t3.x-o3.x,y:t3.y-o3.y},k=pb3.w/pb2.w;
  assert.ok(k>1.15,'실제로 확대됨 '+k);
  near(d3,{x:d2.x*k,y:d2.y*k},2,'확대 비율대로(같은 땅)');
  // ⑤ 이름표를 끌어도 화살촉은 제자리
  const l3=await labBox();await page.mouse.move(l3.x+l3.width/2,l3.y+l3.height/2);await page.mouse.down();
  await page.mouse.move(l3.x+l3.width/2-70,l3.y+l3.height/2+10,{steps:6});await page.mouse.up();await page.waitForTimeout(150);
  near(await tipPt(),t3,1.6,'이름표를 옮겨도 화살촉 그대로');xy=await stored();assert.ok(xy.labOff&&xy.tipLL,'둘 다 저장');
  // ⑥ 누르기만 → 설명창
  const t4=await tipPt();await page.mouse.click(t4.x,t4.y);await page.locator('#mapBox .leaflet-popup').waitFor();
  near(await tipPt(),t4,0.6,'누르기만 하면 화살촉 그대로');
  // ⑦ 두 번 → 제자리(필지 경계), tipLL 지움 / 이름표 자리는 그대로
  await page.mouse.dblclick(t4.x,t4.y);await page.waitForTimeout(400);
  xy=await stored();assert.equal(xy.tipLL,undefined,'tipLL 지움');assert.ok(xy.labOff,'이름표 자리는 남김');
  assert.ok(onEdge(await tipPt(),await polyBox()),'다시 필지 경계를 가리킴');
  assert.equal(await page.locator('#mapBox .leaflet-popup').count(),0,'두 번 누르면 설명창 닫힘');
  assert.match(await page.locator('#mapStatus').textContent(),/화살촉을 원래 자리로/);
  assert.deepEqual(errors,[],errors.join('\n'));
  console.log('PASS Leaflet 화살촉 끌기 · 저장 · 다시 그리기 · 확대 · 이름표 끌기 · 설명창 · 두 번 누르면 제자리');
  await page.close();

  // ───────── 카카오 ─────────
  page=await browser.newPage({viewport:{width:1000,height:800}});errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{const u=r.request().url();if(u.startsWith(base))return r.continue();
    if(u.startsWith('https://dapi.kakao.com/'))return r.fulfill({contentType:'text/javascript',body:FAKE_KAKAO});return r.abort();});
  await page.addInitScript(seed);await page.goto(base+'/k');
  await page.evaluate(a=>ArapJiphapMap.show('',{jibun:a}),ADDR);
  await page.locator('#mapBox .arap-kmap .tiph').waitFor({state:'attached'});
  const ktip=()=>page.evaluate(()=>{const c=document.querySelector('#mapBox .arap-kmap .tiph').getBoundingClientRect();return {x:c.x+c.width/2,y:c.y+c.height/2};});
  // tipLL을 가짜 투영으로 화면 점으로(지도 div 기준)
  const kproj=()=>page.evaluate(()=>{const t=Object.values(JSON.parse(localStorage.getItem('arap-jiphap-map-v1')))[0]._xy.tipLL,m=__kmap,r=m.div.getBoundingClientRect(),
    p=m.getProjection().containerPointFromCoords(new kakao.maps.LatLng(t[0],t[1]));return {x:r.x+p.x,y:r.y+p.y};});
  {const b=await page.locator('#mapBox .arap-kmap .lab').boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+110,b.y+b.height/2-50,{steps:6});await page.mouse.up();await page.waitForTimeout(150);}
  const k0=await ktip();
  assert.equal(await page.evaluate(p=>document.elementFromPoint(p.x,p.y).getAttribute('class'),k0),'tiph','카카오: 화살촉 자리 = 손잡이');
  await page.mouse.move(k0.x,k0.y);await page.mouse.down();await page.mouse.move(k0.x+40,k0.y+30,{steps:8});await page.mouse.up();await page.waitForTimeout(150);
  const k1=await ktip();near(k1,{x:k0.x+40,y:k0.y+30},1.6,'카카오: 끈 만큼');
  assert.ok((await stored()).tipLL,'카카오: tipLL 저장');near(await kproj(),k1,1.6,'카카오: 화살촉 = tipLL 투영');
  assert.equal(await page.evaluate(()=>__kmap.drag),true,'끈 뒤 지도 끌기 다시 켜짐');
  // ⑨ 축소해도 같은 땅
  await page.evaluate(()=>__kmap.setLevel(__kmap.getLevel()+1));await page.waitForTimeout(200);
  near(await ktip(),await kproj(),1.6,'카카오: 축소 후에도 같은 땅');
  // ⑩ 두 번 → 제자리
  const k2=await ktip();await page.mouse.dblclick(k2.x,k2.y);await page.waitForTimeout(300);
  assert.equal((await stored()).tipLL,undefined,'카카오: 두 번 누르면 지움');
  assert.deepEqual(errors,[],errors.join('\n'));
  console.log('PASS 카카오 화살촉 끌기 · 투영 일치 · 축소 · 두 번 누르면 제자리');
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
