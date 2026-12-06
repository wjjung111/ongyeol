// 요항표 — 줄배치 캐시(linesegarray)가 글자 수와 어긋나지 않는지(사용자 제보 2026-12-06, 송절동·도내동).
// 접면도로가 두 면이면 양식 문단을 그대로 써서 값만 채우는데, 양식의 둘째 줄 시작 위치(textpos 64)가 남아
// 채운 문장(58자)보다 커져 한글이 4쪽 문서를 2쪽으로 잘랐다(「4. 토지이용계획…」부터 Ⅲ. 건물의 개황까지 사라짐).
//  · 값을 채워 글자 수가 바뀐 문단은 linesegarray가 없어야 한다
//  · 모든 문단에서 lineseg textpos 최댓값 ≤ 문단 글자 수
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_yohang_lineseg.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  const ctx=await browser.newContext();const page=await ctx.newPage();const errs=[];
  page.on('pageerror',e=>errs.push(e.message));
  await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
  await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.renderLands&&window.ArapTojiDocuments);
  // 문단별 {글자, 글자 수(글자 아닌 개체는 8칸), 직속 lineseg textpos 최댓값(없으면 -1)}
  const parasOf=async()=>page.evaluate(async()=>{const bytes=await ArapTojiDocuments.buildYohang();
    const ents=await ArapCheonggu.parseZip((bytes.buffer||bytes));const x=new TextDecoder().decode(ents.find(e=>/section0\.xml$/.test(e.name)).data);
    const d=new DOMParser().parseFromString(x,'application/xml');
    return Array.from(d.getElementsByTagNameNS('*','p')).map(p=>{
      const runs=Array.from(p.children).filter(n=>n.localName==='run');let len=0,text='';
      runs.forEach(r=>Array.from(r.children).forEach(c=>{
        if(c.localName==='t'){Array.from(c.childNodes).forEach(n=>{if(n.nodeType===3){len+=n.nodeValue.length;text+=n.nodeValue;}else len+=8;});}
        else len+=8;}));
      const segs=Array.from(p.children).filter(n=>n.localName==='linesegarray').flatMap(a=>Array.from(a.children)).map(s=>Number(s.getAttribute('textpos')));
      return {text,len,max:segs.length?Math.max(...segs):-1};});});
  const check=(ps,label)=>{ps.forEach(p=>assert.ok(p.max<=p.len,label+' — lineseg textpos '+p.max+' > 글자 수 '+p.len+' : '+p.text));};
  const fill=o=>page.evaluate(o=>{Object.keys(o).forEach(id=>{document.getElementById(id).value=o[id];});applyRoadCnt();},o);

  await page.evaluate(()=>{LANDS=[{소재지:'송절동',지번:'100',지목:'대',면적:'500',형상:'사다리형',지세:'평지'}];renderLands();showTab('yohang');});
  // ① 도로 두 면(제보 문장, 58자)
  await fill({y_jise:'평탄한',y_shape:'사다리형',y_use:'공업용 건부지',y_roadCnt:'2',y_road1dir:'북서측',y_road1w:'25',y_road2dir:'남동',y_road2w:'10',
    y_struct:'철근콘크리트구조 지상 4층',y_wall:'몰탈위 페인팅 마감',y_window:'샷시',y_usestate:'공장'});
  let ps=await parasOf();
  const road=ps.find(p=>p.text.includes('각각 접하고 있음'));
  console.log('도로 두 면:',road);
  assert.equal(road.text,'본건 북서측으로 노폭 약 25m, 남동으로 노폭 약 10m 내외의 아스팔트 포장도로와 각각 접하고 있음.');
  assert.equal(road.text.length,58);
  assert.equal(road.max,-1,'접면도로 두 면 문단에 줄배치 캐시가 남음');
  check(ps,'도로 두 면');
  // 값을 채운 다른 문단(지세 및 형상·이용상황·건물 구조·외벽·창호·이용상태)도 캐시 없음
  ['인접토지 및 인접도로 대비','공업용 건부지','철근콘크리트구조 지상 4층','몰탈위 페인팅 마감','샷시','공장'].forEach(k=>{
    const p=ps.find(q=>q.text.includes(k));assert.ok(p,'문단 없음: '+k);assert.equal(p.max,-1,'값 채운 문단에 줄배치 캐시가 남음: '+p.text);});
  assert.ok(ps.some(p=>/^Ⅲ\.\s*건물의 개황/.test(p.text.trim()))&&ps.some(p=>/토지이용계획/.test(p.text)),'뒤 절이 그대로 있어야 함');

  // ② 도로 두 면 + 긴 값(두 줄로 넘어가는 문장)
  await fill({y_road1dir:'북서측 및 남서측 일부',y_road1w:'25~30',y_road2dir:'남동측 및 북동측 일부',y_road2w:'10~12'});
  check(await parasOf(),'긴 값');
  // ③ 한 면 · 맹지 · 값 비움(양식 표시 그대로)
  await fill({y_roadCnt:'1',y_road1dir:'서측',y_road1w:'40'});check(await parasOf(),'한 면');
  await fill({y_roadCnt:'0'});check(await parasOf(),'맹지');
  await fill({y_roadCnt:'2',y_jise:'',y_shape:'',y_use:'',y_road1dir:'',y_road1w:'',y_road2dir:'',y_road2w:'',y_struct:'',y_wall:'',y_window:'',y_usestate:''});
  check(await parasOf(),'빈 칸');

  assert.deepEqual(errs,[],'페이지 오류: '+errs.join(' / '));
  console.log('\n✅ 요항표 줄배치 캐시 검증 통과');
  await browser.close();server.close();
})().catch(e=>{console.error('❌',e);process.exit(1);});
