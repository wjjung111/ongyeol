// 필지마다 건물이 따로 있는 건(2026-12-09 사용자: 「토지 3필지, 건물 3동 — 일단지 아님, 건물도 지번별로」, 양주 남면 경신리)
// ① 「전체 필지」 불러오기 = 필지마다 대장 조회, 동 가·나·다(필지 순), 줄마다 지번 칸 ② 건물 없는 필지(도로)는 건너뛰고 상태줄에
// ③ 구조·용도는 건축물대장 화면 표기(「일반철골구조(철골조)」「일반공장(공장)」) ④ 의견서 건물 표·명세표 머리행 = 그 필지 지번·주용도·층수
// ⑤ 한 지번만 골라 다시 불러오면 그 지번 줄만 바뀜(다른 지번 줄·재조달원가는 그대로) ⑥ 저장했다 불러와도 지번·동별 값 그대로
// ⑦ 필지 하나인 건은 예전 그대로(지번 칸·선택 상자 안 보임)
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_bld_multi_parcel.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
const P={a:'4163033023101710004',b:'4163033023102940011',c:'4163033023102940001',d:'4163033023102940006'};
const T=(pk,o)=>Object.assign({mgmBldrgstPk:pk,mainAtchGbCdNm:'주건축물',dongNm:'',bldNm:'',strctCdNm:'일반철골구조',etcStrct:'철골조',roofCdNm:'기타지붕',etcRoof:'경사지붕',
  grndFlrCnt:'1',ugrndFlrCnt:'0',atchBldCnt:'0'},o);
const F=(pk,o)=>Object.assign({mgmBldrgstPk:pk,mainAtchGbCdNm:'주건축물',flrGbCdNm:'지상',flrGbCd:'20',flrNo:'1',flrNoNm:'1층',strctCdNm:'일반철골구조',etcStrct:'철골조'},o);
const wrap=a=>JSON.stringify({response:{header:{resultCode:'00'},body:{items:a.length?{item:a}:'',totalCount:String(a.length)}}});
let callsB=0;
const BLD={
  [P.a]:{t:[T('A1',{mainPurpsCdNm:'공장',useAprDay:'20010122'})],
         f:[F('A1',{flrNoNm:'A동 1층',mainPurpsCdNm:'일반공장',etcPurps:'공장',area:'382.99'}),
            F('A1',{flrNoNm:'D동 1층',strctCdNm:'경량철골구조',etcStrct:'판넬조',mainPurpsCdNm:'제2종근린생활시설',etcPurps:'사무실',area:'76.7'})]},
  [P.b]:{t:[T('B1',{mainPurpsCdNm:'제2종근린생활시설',useAprDay:'20050310',grndFlrCnt:'2',ugrndFlrCnt:'1'})],
         f:[F('B1',{mainPurpsCdNm:'제2종근린생활시설',etcPurps:'사무소',area:'120.5'}),F('B1',{flrNo:'2',flrNoNm:'2층',mainPurpsCdNm:'제2종근린생활시설',etcPurps:'사무소',area:'110'})]},
  [P.c]:{t:[T('C1',{mainPurpsCdNm:'창고시설',useAprDay:'20120801',strctCdNm:'경량철골구조',etcStrct:'경량철골구조'})],
         f:[F('C1',{strctCdNm:'경량철골구조',etcStrct:'경량철골구조',mainPurpsCdNm:'창고시설',etcPurps:'창고',area:'300'})]},
  [P.d]:{t:[],f:[]}};
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  const ctx=await browser.newContext({viewport:{width:1500,height:1000}});const page=await ctx.newPage();const errs=[];
  page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text());});
  await ctx.route('**/*',r=>{const u=r.request().url();
    if(u.includes('arap_access.js')||u.includes('arap_user.js')||u.includes('arap_name.js')||u.includes('arap_visit.js'))return r.fulfill({body:'',contentType:'text/javascript'});
    if(u.startsWith(base))return r.continue();
    if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});
    const m=/\/bld\?op=(\w+)&pnu=(\d+)/.exec(u);
    if(m){const b=BLD[m[2]]||{t:[],f:[]};if(m[2]===P.b)callsB++;
      return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:wrap(m[1]==='getBrTitleInfo'?b.t:b.f)});}
    return r.abort();});   // 브이월드(도로명) 막음 — 조용히 실패해야 함
  await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.renderBldCalc&&window.addBldRow&&window.fetchBuilding&&window.bldPlan);

  await page.evaluate(P=>{
    const L=(pnu,jb,jm,a)=>({pnu:pnu,'소재지':'경신리','지번':jb,'지목':jm,'면적':a,'용도지역':'계획관리','공시지가':'246000',fullAddr:'경기도 양주시 남면 경신리 '+jb,roadAddr:jm==='도로'?undefined:'경기도 양주시 남면 화합로 '+jb});
    LANDS.length=0;LANDS.push(L(P.a,'171-4','공장용지','2478'),L(P.b,'294-11','공장용지','440'),L(P.c,'294-1','공장용지','4519'),L(P.d,'294-6','도로','166'));
    renderLands();document.getElementById('base_gijun').value='2026.12.01';window.BLD_STATE={_rUnit:'100',_rMode:'round'};
    document.getElementById('bldBody').innerHTML='';fetchBuilding();},P);
  await page.waitForFunction(()=>/불러옴/.test(document.getElementById('bldStatus').textContent));
  const s=await page.evaluate(()=>({
    rows:bldRows().map(r=>[r['동'],r['지번'],r['층별'],r['구조'],r['용도'],r['연면적']].join('|')),
    meta:bldRows().map(r=>r['주용도']+'/'+r['층수']),
    top:['bt_strct','bt_purps','bt_flrs','bt_useApr','bt_mainStrct'].map(id=>document.getElementById(id).value),
    jbOn:document.getElementById('bldTbl').classList.contains('jb-on'),
    selShown:getComputedStyle(document.getElementById('bldJbWrap')).display!=='none',
    opts:[...document.getElementById('bldJbSel').options].map(o=>o.value),
    status:document.getElementById('bldStatus').textContent}));
  console.log(s);
  assert.deepEqual(s.rows,[
    '가|171-4|A동 1층|일반철골구조(철골조)|일반공장(공장)|382.99',
    '가|171-4|D동 1층|경량철골구조(판넬조)|제2종근린생활시설(사무실)|76.7',
    '나|294-11|1층|일반철골구조(철골조)|제2종근린생활시설(사무소)|120.5',
    '나|294-11|2층|일반철골구조(철골조)|제2종근린생활시설(사무소)|110',
    '다|294-1|1층|경량철골구조|창고시설(창고)|300']);
  assert.deepEqual(s.meta,['공장/1/0','공장/1/0','제2종근린생활시설/2/1','제2종근린생활시설/2/1','창고시설/1/0']);
  assert.deepEqual(s.top,['일반철골구조','공장','1/0','2001.01.22','일반철골구조(철골조)']);   // 위 칸 = 건물 있는 첫 필지
  assert.ok(s.jbOn,'지번 칸이 보여야 함');assert.ok(s.selShown,'지번 선택 상자가 보여야 함');
  assert.deepEqual(s.opts,['','171-4','294-11','294-1','294-6']);
  assert.match(s.status,/3필지\(171-4, 294-11, 294-1\) 5개 층 불러옴/);assert.match(s.status,/건물 없음: 294-6/);

  // 의견서 건물 표 — 동마다 그 필지 지번·주용도
  const op=await page.evaluate(()=>{for(let i=0;i<5;i++)bldSet(i,'reCost','700000');
    return ArapTojiOpinion.buildings(BLD_RESULT.rows).map(m=>[m['건물_번호'],m['건물_지번'],m['건물_용도'],m['건물_승인일']].join('|'));});
  console.log('의견서',op);
  assert.deepEqual(op,['가|171-4|공장|2001.01.22','나|294-11|제2종근린생활시설|2005.03.10','다|294-1|창고시설|2012.08.01']);

  // ⑤ 294-11만 다시 — 그 지번 줄만 바뀌고 다른 줄 재조달원가는 그대로
  // 같은 화면에선 대장 응답을 기억하므로(arap_bldfetch.js MEMO) 지운 뒤 다시 — 지1층이 새로 생긴 응답
  BLD[P.b].f.push(F('B1',{flrGbCdNm:'지하',flrGbCd:'10',flrNo:'1',flrNoNm:'지1층',mainPurpsCdNm:'제2종근린생활시설',etcPurps:'창고',area:'50'}));
  await page.evaluate(()=>{const m=ArapBldFetch._memo;if(m&&m.clear)m.clear();else if(m)Object.keys(m).forEach(k=>delete m[k]);});
  const before=callsB;
  await page.evaluate(()=>{bldSet(4,'reCost','555000');document.getElementById('bldJbSel').value='294-11';fetchBuilding();});
  await page.waitForFunction(()=>/더함/.test(document.getElementById('bldStatus').textContent));
  const s2=await page.evaluate(()=>({rows:bldRows().map(r=>[r['동'],r['지번'],r['층별']].join('|')),re:[0,1,2,3,4,5].map(i=>(BLD_STATE[i]||{}).reCost),last:(BLD_STATE[5]||{}).reCost}));
  console.log('다시',s2);
  assert.ok(callsB>before);
  assert.deepEqual(s2.rows,['가|171-4|A동 1층','가|171-4|D동 1층','나|294-11|지1층','나|294-11|1층','나|294-11|2층','다|294-1|1층']);   // 원래 자리에
  assert.equal(s2.last,'555,000','294-1 줄 재조달원가가 따라와야 함');

  // ⑥ 저장 → 다시 열기
  const keep=await page.evaluate(()=>{saveForm();return bldRows().map(r=>[r['동'],r['지번'],r['주용도'],r['층수']].join('|'));});await page.waitForTimeout(700);
  await page.goto(base+'/토지건물.html?last=1',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.renderBldCalc&&document.querySelectorAll('#bldBody tr').length>=6);
  const re=await page.evaluate(()=>({rows:bldRows().map(r=>[r['동'],r['지번'],r['주용도'],r['층수']].join('|')),on:document.getElementById('bldTbl').classList.contains('jb-on')}));
  assert.deepEqual(re.rows,keep);assert.ok(re.on);

  // ④ 명세표 머리행(건물만 평가로 바꿔 토지 계산 없이) — 기호·지번·주용도·층수가 필지별
  const ms=await page.evaluate(()=>{const was=BLD_ONLY;BLD_ONLY=true;for(let i=0;i<6;i++)bldSet(i,'reCost','700000');
    try{return ArapTojiDocuments.statementRows().filter(x=>x.header).map(x=>[x['명세_기호'],x['명세_지번'],x['명세_지목용도'],x['명세_지역구조'].replace(/\n/g,' '),x['명세_소재지'].split('\n').pop()].join('|'));}catch(e){return 'ERR '+e.message;}finally{BLD_ONLY=was;}});
  console.log('명세표',ms);
  assert.deepEqual(ms,['가|171-4|공장|일반철골구조(철골조) 지상 1층|경기도 양주시 남면 화합로 171-4',
    '나|294-11|제2종근린생활시설|일반철골구조(철골조) 지하 1층 지상 2층|경기도 양주시 남면 화합로 294-11','다|294-1|창고시설|경량철골구조 지상 1층|경기도 양주시 남면 화합로 294-1']);
  await page.evaluate(()=>showTab&&showTab('daesang')).catch(()=>{});
  await page.locator('.card.bld-only').first().screenshot({path:process.env.SHOT||path.join(require('os').tmpdir(),'bld_multi_parcel.png')});

  // ⑦ 필지 하나 — 예전 그대로
  await page.evaluate(P=>{LANDS.length=0;LANDS.push({pnu:P.c,'소재지':'경신리','지번':'294-1','면적':'4519',roadAddr:'경기도 양주시 남면 화합로 294-1'});renderLands();document.getElementById('bldBody').innerHTML='';fetchBuilding();},P);
  await page.waitForFunction(()=>/불러옴/.test(document.getElementById('bldStatus').textContent)&&bldRows().length===1);
  const one=await page.evaluate(()=>({r:bldRows().map(r=>[r['동'],r['지번'],r['주용도']||''].join('|')),jb:document.getElementById('bldTbl').classList.contains('jb-on'),
    sel:getComputedStyle(document.getElementById('bldJbWrap')).display}));
  assert.deepEqual(one,{r:['||'],jb:false,sel:'none'});

  assert.deepEqual(errs,[],'콘솔 오류: '+errs.join(' | '));
  console.log('OK toji_bld_multi_parcel');
  await browser.close();server.close();
})().catch(e=>{console.error(e);process.exit(1);});
