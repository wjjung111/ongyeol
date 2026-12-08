// (2026-12-08 거래사례 입력·거사비는 2-2 탭 — showTab('georae'))
// 토지건물 — 거래사례 「토지만 거래」 체크(2026-12-02 사용자 요청, 안성 보동리)
//  · 체크한 사례: 건물금액 0(총액 = 토지금액), 의견서 거래사례 표 건물 칸 8줄은 값이 있어도(내용연수 40 등) 모두 '-'
//  · 좁은 표 칸(시점수정 기호·개별요인 사례토지기호)의 「거래사례#3」은 「거래사례」 줄바꿈 「#3」
//  · 제목·소제목 문단은 「다음 문단과 함께」(keepWithNext) — 복제한 문단모양은 paraProperties 맨 끝(id = 순서)
// node tests/toji_trade_land_only.cjs   (PLAYWRIGHT_MODULE·PLAYWRIGHT_CHANNEL 선택)
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
const SETUP=()=>{
  const set=(k,v)=>{const el=document.getElementById(k);if(el)el.value=String(v);};
  LANDS=[{소재지:'보동리',지번:'120-64',지목:'대',면적:'2155',용도지역:'보전관리',공시지가:'127800',stdIdx:0,gf:[1,1,1,1,1,1],gaf:[1,1,1,1,1,1]}];
  STDS=[{소재지:'보동리',지번:'100',지목:'대',면적:'300',공시지가:'107800',용도지역:'보전관리'}];
  TRADES=[{loc:'보동리 1',total:'200,000,000',landA:'500',bldA:'100',appr:'2010.01.01',struct:'철근콘크리트구조',reCost:'1,000,000',life:'50',date:'2025-01-02'},
          {loc:'보동리 2',total:'40,000,000',landA:'400',date:'2025-06-02'},
          {loc:'보동리 3',total:'70,000,000',landA:'1000',life:'40',date:'2026-09-17'}];
  APPRS=[];ETC={type:'t',idx:1};GA={idx:2};
  for(const [k,v] of Object.entries({base_gijun:'2026.12.31',base_gongsi:'2026.01.01',jb_factor:'1',eTime:'1',eArea:'1',eSaj1:'1',eSaj2:'1',eArea2:'1',eInd2:'1'}))set(k,v);
  for(let i=1;i<=6;i++)set('e_f'+i,1);
  renderStds();renderLands();document.getElementById('bldBody').innerHTML='';renderTrade();syncPick();calcGongsi();
};
const CHECK=async()=>{
  const ck=[...document.querySelectorAll('#tblTrade input.lo-ck')];
  const cal=tradeCalc(TRADES[2]),m=ArapTojiOpinion.data();
  const bytes=await ArapTojiOpinion.build(await fetchTplB64('템플릿/토건 의견서(산출근거) 템플릿.hwpx'),m);
  const es=await ArapCheonggu.parseZip(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  const dec=n=>new TextDecoder().decode(es.find(e=>e.name===n).data);
  const xml=dec('Contents/section0.xml'),doc=new DOMParser().parseFromString(xml,'application/xml'),HP='http://www.hancom.co.kr/hwpml/2011/paragraph';
  const narrow=[...doc.getElementsByTagNameNS(HP,'tc')].filter(tc=>+tc.getElementsByTagNameNS(HP,'cellSz')[0].getAttribute('width')<=9000)
    .map(tc=>({t:tc.textContent,br:tc.getElementsByTagNameNS(HP,'lineBreak').length})).filter(x=>/사례#/.test(x.t));
  const hd=new DOMParser().parseFromString(dec('Contents/header.xml'),'application/xml'),all=(el,n)=>[...el.getElementsByTagName('*')].filter(e=>e.localName===n);
  const pps=all(hd,'paraPr'),props=all(hd,'paraProperties')[0];
  const kw=id=>{const p=pps[id];return p?all(p,'breakSetting')[0].getAttribute('keepWithNext'):null;};
  const heads=[...doc.documentElement.children].filter(p=>p.localName==='p'&&!p.getElementsByTagNameNS(HP,'tbl').length)
    .map(p=>({t:p.textContent.trim(),k:kw(+p.getAttribute('paraPrIDRef'))})).filter(x=>/^(■|㈀|㈁|\d+\)|[가-하]\. )/.test(x.t)&&x.t.length<=45);
  // 거래사례 표(#1~#3)에서 #3 열의 건물 칸
  const tbl=[...doc.getElementsByTagNameNS(HP,'tbl')].find(t=>t.textContent.includes('재조달원가')&&t.textContent.includes('거래사례#3'));
  const col3=[...tbl.getElementsByTagNameNS(HP,'tr')].map(tr=>{const c=[...tr.children].filter(x=>x.localName==='tc');return [c[0]&&c[0].textContent,c[1]&&c[1].textContent,c[3]&&c[3].textContent];});
  return {nCk:ck.length,cal,narrow,heads,col3,
    idsOk:pps.every((p,i)=>+p.getAttribute('id')===i),itemCnt:+props.getAttribute('itemCnt'),nPP:pps.length,left:xml.match(/\{\{[^}]+\}\}/g)||[]};
};
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext();const page=await ctx.newPage();const errs=[];
    page.on('pageerror',e=>errs.push(e.message));page.on('dialog',d=>d.accept());
    await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.renderLands&&window.calcGongsi&&window.ArapTojiOpinion);
    await page.evaluate(SETUP);
    await page.evaluate(()=>showTab('georae'));
    await page.locator('#tblTrade input.lo-ck').nth(2).check();   // 거래사례 #3 토지만 거래
    const r=await page.evaluate(CHECK);
    assert.equal(r.nCk,3,'사례마다 토지만 거래 체크');
    assert.equal(r.cal.bldAmt,0);assert.equal(r.cal.landAmt,70000000,'총액 = 토지금액');
    const B=/건물면적|사용승인일|주구조|재조달원가|내용연수|잔존연수|건물.*단가|건물금액/,bld=r.col3.filter(x=>B.test(x[0]||''));
    assert.equal(bld.length,8,'건물 칸 8줄');
    assert.deepEqual(bld.map(x=>x[2]),Array(8).fill('-'),'토지만 거래 사례(#3) 건물 칸은 값이 있어도 모두 -');
    assert.equal(bld[0][1],'100','건물 있는 사례(#1)는 그대로');
    assert.equal(r.col3.find(x=>/토지금액/.test(x[0]||''))[2],'70,000,000','총액 = 토지금액');
    assert.ok(r.narrow.length>=1,'좁은 칸 거래사례 기호');
    assert.ok(r.narrow.every(x=>x.br===1),'좁은 칸은 「거래사례」 줄바꿈 「#n」');
    assert.ok(r.idsOk,'문단모양 id = 순서(복제본은 맨 끝)');assert.equal(r.itemCnt,r.nPP,'itemCnt');
    assert.ok(r.heads.length>=5,'제목 문단');
    assert.deepEqual(r.heads.filter(h=>h.k!=='1').map(h=>h.t),[],'제목은 모두 다음 문단과 함께');
    assert.deepEqual(r.left,[],'남은 토큰');
    assert.deepEqual(errs,[]);
    console.log('toji_trade_land_only OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
