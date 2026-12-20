// 집합건물 승강기 유무 = 건축물대장 표제부 승용 + 비상용 대수(2026-12-21) — 화면 선택 칸, 의견서 감정평가표 설비 칸, 요항표 설비 문장이 한 값(ov.elev)을 본다.
//  ① 승강기 칸이 생기기 전에 대장을 받아 둔 건(elev 빈칸, 층수 있음)을 열면 대장을 조용히 받아 채움: 0대 → 없음(의견서 「-」, 요항표 「승강기설비」 빠짐)
//  ② 화면에서 직접 고른 값은 대장이 덮어쓰지 않음  ③ 1대 → 있음(의견서 「○」, 요항표 「승강기설비」)  ④ 여러 호수 의견서 설비 칸도 같은 값
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/jiphap_elev_bldrgst.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),os=require('os'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
function unzip(buf){const out={},zlib=require('zlib');let e=buf.length-22;while(buf.readUInt32LE(e)!==0x06054b50)e--;
  let p=buf.readUInt32LE(e+16);const n=buf.readUInt16LE(e+10);
  for(let i=0;i<n;i++){const m=buf.readUInt16LE(p+10),cs=buf.readUInt32LE(p+20),nl=buf.readUInt16LE(p+28),el=buf.readUInt16LE(p+30),cl=buf.readUInt16LE(p+32),off=buf.readUInt32LE(p+42);
    const name=buf.slice(p+46,p+46+nl).toString();const lnl=buf.readUInt16LE(off+26),lel=buf.readUInt16LE(off+28);const data=buf.slice(off+30+lnl+lel,off+30+lnl+lel+cs);
    out[name]=m===8?zlib.inflateRawSync(data):data;p+=46+nl+el+cl;}
  return out;}
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  let data=fs.readFileSync(f);
  if(f.endsWith('s3r86w8a.html'))data=data.toString().replace("ReactDOM.createRoot(document.getElementById('root-multi'))","window.multiHelpers={applyR,getUV,parseTimeAdjDetail,numberToKoreanMoney,assembleToice,parseZip,createZipStored,buildData,generateDocxBlob,DEFAULT_TPL_RES};ReactDOM.createRoot(document.getElementById('root-multi'))");
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');res.end(data);});
const PNU='1159010200102610009',hub=items=>({response:{header:{resultCode:'00'},body:{items:{item:items},totalCount:String(items.length),pageNo:'1'}}});
// 설비 표: 「설비명」 줄과 「설치유무」 줄에서 승강기 칸 값
function elevCell(x){const rows=[...x.matchAll(/<hp:tr>[\s\S]*?<\/hp:tr>/g)].map(m=>[...m[0].matchAll(/<hp:tc[\s>][\s\S]*?<\/hp:tc>/g)].map(c=>c[0].replace(/<hp:linesegarray>[\s\S]*?<\/hp:linesegarray>/g,'').replace(/<[^>]+>/g,'').trim()));
  const hi=rows.findIndex(r=>r.includes('승강기')&&r.includes('위생')),vi=rows.findIndex(r=>r.some(c=>c.replace(/\s/g,'')==='설치유무'));
  assert.ok(hi>=0&&vi>=0,'설비 표를 찾음');const h=rows[hi],v=rows[vi],off=h.length-v.length;   // 「설비」 묶음 칸이 윗줄에만 있을 수 있음
  return v[h.indexOf('승강기')-off];}
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined,env:{...process.env,LANG:process.env.LANG||'C.UTF-8'}});
  try{
    const open=async(elevCnt,mode)=>{
      const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1300,height:900}}),page=await ctx.newPage(),errors=[],asked=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
      await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});
        if(u.startsWith('https://api.vworld.kr/req/search')){const q=new URL(u).searchParams.get('query');asked.push(q);return r.fulfill({json:{response:{status:'OK',result:{items:[{id:PNU,title:q,address:{parcel:q}}]}}}});}
        if(u.startsWith('https://ongyeol-proxy.woojin-apr.workers.dev/bld')){const op=new URL(u).searchParams.get('op');
          return r.fulfill({json:hub(op==='getBrTitleInfo'?[{dongNm:' ',mainAtchGbCdNm:'주건축물',regstrGbCdNm:'집합',regstrKindCdNm:'표제부',grndFlrCnt:4,ugrndFlrCnt:1,rideUseElvtCnt:elevCnt,emgenUseElvtCnt:0,bylotCnt:0}]:[])});}
        return u.startsWith(base)?r.continue():r.abort();});
      await page.addInitScript(m=>{localStorage.setItem('arap-user-name','wdw');localStorage.setItem('arap-jiphap-mode',m);sessionStorage.setItem('arap-jiphap-mode',m);},mode||'single');
      await page.goto(base+'/s3r86w8a.html?last=1');return {ctx,page,errors,asked,scope:page.locator('#root')};};
    const grab=async(page,scope,name)=>{await scope.getByText('3. 위치도 · 청구서',{exact:true}).click();
      const btn=scope.getByRole('button',{name,exact:true});await btn.waitFor();for(let i=0;i<30&&await btn.isDisabled();i++)await page.waitForTimeout(500);
      const [dl]=await Promise.all([page.waitForEvent('download',{timeout:60000}),btn.click()]);
      const f=path.join(os.tmpdir(),'jiphap_elev_'+name+'.hwpx');await dl.saveAs(f);const z=unzip(fs.readFileSync(f));
      return Object.keys(z).filter(n=>/section\d+\.xml$/.test(n)).map(n=>z[n].toString('utf8')).join('');};
    const tab1=s=>s.getByText('1. 접수 · 대상물건',{exact:true});

    // ① 대장 0대 — 예전에 받아 둔 건(elev 빈칸)을 열면 「없음」으로 채워짐
    let t=await open(0);await tab1(t.scope).click({timeout:60000});
    const sel=t.scope.locator('select[aria-label="승강기 유무"]');
    await t.page.waitForFunction(()=>{const s=document.querySelector('#root select[aria-label="승강기 유무"]');return s&&s.value==='none';},null,{timeout:30000});
    assert.ok(t.asked.length>=1,'대장 조회함');
    assert.equal(elevCell(await grab(t.page,t.scope,'의견서')),'-','0대 — 의견서 설비 표 승강기 「-」');
    let y=await grab(t.page,t.scope,'요항표');
    assert.ok(!y.includes('승강기'),'0대 — 요항표 「승강기설비」 빠짐');assert.ok(y.includes('기본적인 위생설비, 급배수·급탕설비, 난방설비, 소방설비 등이 구비되어 있음.'));
    // ② 화면에서 「있음」으로 고치면 그 값이 남고(대장이 다시 덮지 않음) 두 문서가 따라감
    await tab1(t.scope).click();await sel.selectOption('y');await t.page.waitForTimeout(3500);
    assert.equal(await sel.inputValue(),'y','직접 고른 값 유지');
    assert.equal(elevCell(await grab(t.page,t.scope,'의견서')),'○','직접 「있음」 — 의견서 「○」');
    assert.ok((await grab(t.page,t.scope,'요항표')).includes('난방설비, 승강기설비, 소방설비 등이 구비되어 있음.'),'직접 「있음」 — 요항표 문장');
    assert.deepEqual(t.errors,[],'화면 오류 없음');await t.ctx.close();

    // ③ 대장 1대 — 「있음」
    t=await open(1);await tab1(t.scope).click({timeout:60000});
    assert.equal(await t.page.evaluate(()=>window.ArapBldrgst.elevBackfill('서울특별시 동작구 상도동 261-9','')),'y','1대 → y');
    await t.page.waitForTimeout(4000);
    assert.equal(await t.scope.locator('select[aria-label="승강기 유무"]').inputValue(),'y');
    assert.equal(elevCell(await grab(t.page,t.scope,'의견서')),'○','1대 — 의견서 「○」');
    assert.ok((await grab(t.page,t.scope,'요항표')).includes('난방설비, 승강기설비, 소방설비 등이 구비되어 있음.'),'1대 — 요항표 문장');
    // 직접 「없음」을 고르면 대장 1대여도 그대로
    await tab1(t.scope).click();await t.scope.locator('select[aria-label="승강기 유무"]').selectOption('none');await t.page.waitForTimeout(3500);
    assert.equal(await t.scope.locator('select[aria-label="승강기 유무"]').inputValue(),'none','직접 「없음」 유지');
    assert.deepEqual(t.errors,[],'화면 오류 없음');await t.ctx.close();

    // ④ 여러 호수 의견서 설비 칸 — 같은 ov.elev
    t=await open(0,'multi');await t.page.waitForFunction(()=>window.multiHelpers&&window.ArapMultiHwpx);
    const m=await t.page.evaluate(()=>{const unit={ho:'101',area:'30',extFactor:'1',intFactor:'1',hoFactor:'1',etcFactor:'1'},c={id:'c',symbol:1,isShown:true,isSelected:true,unitPrice:5000000,timeAdj:1.02};
      const mk=extra=>ArapMultiHwpx.model({ov:{caseNo:'T',client:'검증',jibun:'서울특별시 동작구 상도동 261-9',floors:'4/1',units:[unit],...extra},cases:[c],uD:'천원',uM:'round',tD:'만원',tM:'round'},multiHelpers).common['설비_승강기'];
      return [mk({elev:'none'}),mk({elev:'y'}),mk({}),mk({elev:'none','facility승강기':'△'})];});
    assert.deepEqual(m,['-','○','','△'],'여러 호수 설비_승강기');
    await t.ctx.close();
    console.log('ok jiphap_elev_bldrgst');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
