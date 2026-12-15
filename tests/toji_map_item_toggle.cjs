// 위치도 항목 하나씩 켜고 끄기(2026-12-14) — 칩을 누르면 그 항목만 감춤, 분류 이름 = 그 분류 전부, 「모두 체크」 = 다시 전부, 저장·복원.
// 실제 Leaflet(로컬 사본 또는 unpkg) + 가짜 브이월드 응답.
// PLAYWRIGHT_MODULE=/path/to/playwright LEAFLET_DIST=/path/to/leaflet/dist node tests/toji_map_item_toggle.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'), LF=process.env.LEAFLET_DIST||'';
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
let searched=0;
function fakeSearch(q){
  searched++;
  const x=127.0+searched*0.002,y=37.4+searched*0.002;
  return {response:{status:'OK',result:{items:[{id:'11110101001'+String(searched).padStart(8,'0'),title:q,point:{x:String(x),y:String(y)}}]}}};
}
function fakeData(pnu){
  const i=Number(String(pnu).slice(-2))||1,x=127.0+i*0.002,y=37.4+i*0.002,d=0.0004;
  return {response:{status:'OK',result:{featureCollection:{type:'FeatureCollection',features:[{type:'Feature',properties:{pnu:pnu},
    geometry:{type:'Polygon',coordinates:[[[x-d,y-d],[x+d,y-d],[x+d,y+d],[x-d,y+d],[x-d,y-d]]]}}]}}}};
}
const labelsOf=page=>page.evaluate(()=>[...document.querySelectorAll('#mapBox .mkr .lab')].map(e=>((e.querySelector('b')||e).innerText||'').trim()).sort());

(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  const ctx=await browser.newContext({viewport:{width:1400,height:1000}});const page=await ctx.newPage();const errs=[];
  page.on('pageerror',e=>errs.push(e.message));
  await ctx.route('**/*',r=>{
    const u=r.request().url();
    if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});
    if(u.includes('leaflet.js'))return LF?r.fulfill({body:fs.readFileSync(LF+'/leaflet.js','utf8'),contentType:'text/javascript'}):r.continue();
    if(u.includes('leaflet.css'))return LF?r.fulfill({body:fs.readFileSync(LF+'/leaflet.css','utf8'),contentType:'text/css'}):r.continue();
    if(u.includes('api.vworld.kr/req/search')){
      const q=new URL(u).searchParams.get('query')||'';
      return r.fulfill({body:JSON.stringify(fakeSearch(q)),contentType:'application/json'});}
    if(u.includes('api.vworld.kr/req/data')){
      const at=new URL(u).searchParams.get('attrFilter')||'';
      return r.fulfill({body:JSON.stringify(fakeData((at.split(':').pop()||'1').trim())),contentType:'application/json'});}
    if(u.includes('vworld.kr')||u.includes('tile.openstreetmap'))return r.fulfill({status:200,body:'',contentType:'image/png'});
    if(u.startsWith(base))return r.continue();
    return r.abort();});
  await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.mapItems&&window.renderTrade);

  await page.evaluate(()=>{
    const set=(k,v)=>{const el=document.getElementById(k);if(el)el.value=String(v);};
    LANDS=[{소재지:'관양동',지번:'1443-5',지목:'대',면적:'271.3',용도지역:'2종일주',공시지가:'3,200,000',stdIdx:0,gf:[1,1,1,1,1,1],gaf:[1,1,1,1,1,1]},
           {소재지:'관양동',지번:'1443-6',지목:'대',면적:'100',용도지역:'2종일주',공시지가:'3,200,000',stdIdx:0,gf:[1,1,1,1,1,1],gaf:[1,1,1,1,1,1]},
           {소재지:'관양동',지번:'1443-7',지목:'대',면적:'100',용도지역:'2종일주',공시지가:'3,200,000',stdIdx:0,gf:[1,1,1,1,1,1],gaf:[1,1,1,1,1,1]}];
    STDS=[{소재지:'관양동',지번:'1445-1',지목:'대',면적:'150',공시지가:'3,500,000',용도지역:'2종일주',etcDecide:'1'}];
    TRADES=[{loc:'평촌동 33-4',landA:'92.3',bldA:'139.76',total:'900000000',date:'2025.03.30',appr:'1989.08.17',reCost:'800,000',life:'40'},
            {loc:'평촌동 40-1',landA:'80',bldA:'100',total:'700000000',date:'2025.04.10',appr:'1990.01.01',reCost:'800,000',life:'40'}];
    APPRS=[{no:'a',loc:'비산동 55-1',unit:'4,100,000',base:'2025.06.01'}];
    ETC={type:'t',idx:0};GA={idx:0};
    for(const [k,v] of Object.entries({base_gijun:'2026.01.01',base_gongsi:'2026.01.01',jb_factor:'1',eTime:'1',eArea:'1',eSaj1:'1',eSaj2:'1',eArea2:'1',eInd2:'1'}))set(k,v);
    for(let i=1;i<=6;i++)set('e_f'+i,1);
    renderStds();renderLands();renderTrade();renderAppr();syncPick();calcGongsi();
  });

  await page.evaluate(()=>showTab('jido'));
  await page.waitForFunction(()=>document.querySelectorAll('#mapBox .mkr .lab').length>=7,{timeout:20000});

  const chips=()=>page.evaluate(()=>[...document.querySelectorAll('#mapItemPanel .mitem')].map(e=>e.textContent+(e.classList.contains('off')?'x':'')));
  const all=await labelsOf(page);console.log('① 처음',all,await chips());
  assert.deepEqual(all,['거래 #1','거래 #2','본건 1','본건 2','본건 3','평가 a','표준지 A'].sort());
  assert.deepEqual(await chips(),['1','2','3','A','#1','#2','a']);

  // ② 본건 3, 거래 #2 끄기 → 그 둘만 사라짐, 칩은 꺼짐 표시
  await page.evaluate(()=>{const c=[...document.querySelectorAll('#mapItemPanel .mitem')];c[2].click();});
  await page.evaluate(()=>{const c=[...document.querySelectorAll('#mapItemPanel .mitem')];c[5].click();});
  const b=await labelsOf(page);console.log('② 둘 끔',b,await chips());
  assert.deepEqual(b,['거래 #1','본건 1','본건 2','평가 a','표준지 A'].sort());
  assert.deepEqual(await chips(),['1','2','3x','A','#1','#2x','a']);
  assert.ok(await page.evaluate(()=>LANDS[2].mapOff===true&&TRADES[1].mapOff===true&&!LANDS[0].mapOff));

  if(process.env.SHOT){await (await page.$('#mapItemPanel')).screenshot({path:process.env.SHOT});const hb=await page.evaluateHandle(()=>[...document.querySelectorAll('#mapBox .mkr .lab')].find(e=>(e.querySelector('b')||e).innerText.trim()==='본건 1'));await hb.hover();const bb=await hb.boundingBox();await page.screenshot({path:process.env.SHOT.replace('.png','_x.png'),clip:{x:bb.x-60,y:bb.y-40,width:200,height:120}});}   // 화면 모양 확인용
  // ③ 저장한 내용에 꺼짐 표시가 들어간다
  const c=await page.evaluate(()=>{doSave();const o=JSON.parse(localStorage.getItem(FORM_STORAGE));return [(JSON.stringify(o).match(/"mapOff":true/g)||[]).length===2];});
  assert.ok(c[0],'건과 함께 저장');

  // ④ 분류 이름(본건) 누르기 — 하나라도 꺼져 있으면 전부 켜고, 다시 누르면 전부 끔
  await page.evaluate(()=>mapItemKind('본건'));
  assert.deepEqual(await labelsOf(page),['거래 #1','본건 1','본건 2','본건 3','평가 a','표준지 A'].sort());
  await page.evaluate(()=>mapItemKind('본건'));
  assert.deepEqual(await labelsOf(page),['거래 #1','평가 a','표준지 A'].sort());

  // ⑤ 분류 체크와 칩은 한 상태(2026-12-15) — 거래사례 분류를 끄면 그 칩도 꺼짐으로, 「모두 체크」면 전부 다시
  await page.evaluate(()=>{const x=document.querySelector('#mapLegend input.kindbox[data-kind="거래사례"]');x.checked=false;mapToggleKind();});
  assert.deepEqual(await labelsOf(page),['평가 a','표준지 A'].sort());
  assert.deepEqual(await chips(),['1x','2x','3x','A','#1x','#2x','a'],'꺼진 분류의 칩도 꺼짐');
  const box=k=>page.evaluate(k=>{const b=document.querySelector('#mapLegend input.kindbox[data-kind="'+k+'"]');return b.indeterminate?'반':b.checked?'켬':'끔';},k);
  assert.equal(await box('본건'),'끔','본건 칩이 다 꺼졌으면 본건 체크도 해제');
  // 모두 체크해제 → 칩 전부 꺼짐, 칩 하나 누르면 그 분류는 그 칩만 켜지고 체크는 반쯤
  await page.evaluate(()=>mapCheckKinds(false));
  assert.deepEqual(await chips(),['1x','2x','3x','Ax','#1x','#2x','ax'],'모두 체크해제면 칩도 전부 꺼짐');
  await page.evaluate(()=>document.querySelectorAll('#mapItemPanel .mitem')[4].click());
  assert.deepEqual(await labelsOf(page),['거래 #1']);
  assert.deepEqual(await chips(),['1x','2x','3x','Ax','#1','#2x','ax']);
  assert.equal(await box('거래사례'),'반');assert.equal(await box('비교표준지'),'끔');
  // 반쯤 체크된 분류를 누르면 그 분류 전부 켜짐
  await page.click('#mapLegend input.kindbox[data-kind="거래사례"]');
  assert.deepEqual(await labelsOf(page),['거래 #1','거래 #2']);
  assert.equal(await box('거래사례'),'켬');
  await page.evaluate(()=>mapCheckKinds(true));
  const e=await labelsOf(page);console.log('⑤ 모두 체크',e,await chips());
  assert.deepEqual(e,all);
  assert.deepEqual(await chips(),['1','2','3','A','#1','#2','a']);

  // ⑥ 본건 이름표 ✕ — 누르면 그 본건만 꺼지고, 칩으로 다시 켠다
  const nx=await page.evaluate(()=>[...document.querySelectorAll('#mapBox .mkr .lab .lx.lxp')].length);
  assert.equal(nx,3,'본건 이름표마다 ✕');
  await page.evaluate(()=>{const lab=[...document.querySelectorAll('#mapBox .mkr .lab')].find(e=>(e.querySelector('b')||e).innerText.trim()==='본건 2');lab.querySelector('.lx').click();});
  const g=await labelsOf(page);console.log('⑥ 본건 2 ✕',g,await chips());
  assert.deepEqual(g,all.filter(x=>x!=='본건 2'));
  assert.deepEqual(await chips(),['1','2x','3','A','#1','#2','a']);
  await page.evaluate(()=>document.querySelectorAll('#mapItemPanel .mitem')[1].click());
  assert.deepEqual(await labelsOf(page),all);

  // ⑦ 사례·평가사례·표준지 말풍선 ✕ — 지도에서 꺼지고 칩으로 다시 켠다
  for(const nm of ['거래 #2','평가 a']){
    await page.evaluate(nm=>{const lab=[...document.querySelectorAll('#mapBox .mkr .lab')].find(e=>(e.querySelector('b')||e).innerText.trim()===nm);lab.querySelector('.lx').click();},nm);}
  const h7=await labelsOf(page);console.log('⑦ 사례 ✕',h7,await chips());
  assert.deepEqual(h7,all.filter(x=>x!=='거래 #2'&&x!=='평가 a'));
  assert.deepEqual(await chips(),['1','2','3','A','#1','#2x','ax']);
  assert.ok(await page.evaluate(()=>TRADES[1].mapOff&&APPRS[0].mapOff&&!TRADES[1].labOff));
  await page.evaluate(()=>mapCheckKinds(true));
  assert.deepEqual(await labelsOf(page),all);

  // ⑧ 본건 말풍선 칸 — 기본은 이름표만, 칸을 고르면 말풍선(고른 칸 순서대로), 다 빼면 다시 이름표만
  const sub=()=>page.evaluate(()=>[...document.querySelectorAll('#mapBox .mkr .lab')].filter(e=>/^본건/.test((e.querySelector('b')||e).innerText.trim())).map(e=>[e.classList.contains('bub'),[...e.querySelectorAll('.ln')].map(x=>x.textContent)]));
  assert.ok((await sub()).every(x=>!x[0]),'기본은 이름표만');
  const row=page.locator('#mapLabPanel .mlrow',{hasText:'본건'}).first();
  await row.locator('label',{hasText:'지목'}).locator('input').check();
  await row.locator('label',{hasText:'개별공시지가'}).locator('input').check();
  await page.waitForTimeout(200);
  const s8=await sub();console.log('⑧ 본건 말풍선',JSON.stringify(s8));
  if(process.env.SHOT){await page.evaluate(()=>document.getElementById('mapLegend').scrollIntoView());await page.screenshot({path:process.env.SHOT.replace('.png','_b.png')});}
  assert.ok(s8.length===3&&s8.every(x=>x[0]&&x[1].join('|')==='대|3,200,000 원/㎡'),'본건 말풍선 = 지목 · 개별공시지가');
  await row.locator('label',{hasText:'지목'}).locator('input').uncheck();
  await row.locator('label',{hasText:'개별공시지가'}).locator('input').uncheck();
  await page.waitForTimeout(200);
  assert.ok((await sub()).every(x=>!x[0]),'다 빼면 이름표만');

  assert.deepEqual(errs,[],'페이지 오류: '+errs.join(' / '));
  console.log('PASS');
  await browser.close();server.close();
})().catch(e=>{console.error('❌',e);process.exit(1);});
