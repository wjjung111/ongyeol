// 토지만 평가: 요약 띠 탁상 칸에 탁상단가(탁상가격 ÷ 토지 평가면적). 토지건물이면 안 보임, 면적·탁상가격을 고치면 바로 바뀜
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_desk_unit.cjs [캡처폴더]
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),shot=process.argv[2];
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1500,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>{const u=r.request().url();if(/arap_(access|user)\.js/.test(u))return r.fulfill({body:'',contentType:'text/javascript'});return u.startsWith(base)?r.continue():r.abort();});
    const unit=()=>page.textContent('#db_unit');
    const set=async(area,desk,saj)=>page.evaluate(([a,d,s])=>{LANDS=a.map((x,i)=>({소재지:'검증동',지번:'10-'+(i+1),지목:'대',면적:String(x),사정면적:s||'',용도지역:'3종일주',공시지가:'8000000',stdIdx:0,gf:[1,1,1,1,1,1]}));
      document.getElementById('ov_deskPrice').value=d;renderLands();calcGongsi();calcFinal();sd();},[area,desk,saj]);
    await page.goto(base+'/토지건물.html?mode=land',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.ArapTojiDocuments);
    assert.equal(await unit(),'','탁상가격이 없으면 빈칸');
    await set([62],'700,000,000');assert.equal(await unit(),'(11,290,323원/㎡)');assert.ok(await page.isVisible('#db_unit'));
    if(shot)await page.screenshot({path:path.join(shot,'desk_unit.png'),clip:{x:0,y:40,width:1500,height:260}});
    await page.fill('#ov_deskPrice','620000000');assert.equal(await unit(),'(10,000,000원/㎡)','탁상가격을 고치면 바로');
    await set([62],'620,000,000','31');assert.equal(await unit(),'(20,000,000원/㎡)','사정면적이 있으면 그 면적');
    await set([60,40],'500,000,000');assert.equal(await unit(),'(5,000,000원/㎡)','여러 필지는 전체 면적');
    await page.evaluate(()=>setEvalKind('tb'));
    await set([62],'700,000,000');assert.equal(await page.textContent('#db_desk'),'700,000,000원');assert.equal(await unit(),'','토지건물은 안 보임');
    assert.deepEqual(errors,[]);console.log('toji_desk_unit OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
