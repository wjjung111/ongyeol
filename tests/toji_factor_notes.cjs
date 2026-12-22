// 앱 전용 비교 메모의 보존, 비교 대상별 분리, 의견서·인쇄 제외 검증
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),shot=process.argv[2];
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({viewport:{width:1500,height:1000}}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();if((u.includes('arap_access.js')||u.includes('arap_user.js')))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
    const setup=async()=>{
      await page.waitForFunction(()=>window.ArapTojiDocuments);
      await page.evaluate(()=>{
        LANDS=[{소재지:'가동',지번:'1-1',지목:'대',면적:'100',용도지역:'2종일주',공시지가:'800000',stdIdx:0,gop:'본건 의견 <b>&'}];
        STDS=[{소재지:'표준동',지번:'20-1',지목:'대',면적:'150',공시지가:'1000000',용도지역:'2종일주'}];
        TRADES=[{loc:'가동 1-1',landA:'100',total:'500000000',date:'2025.01.10'}];APPRS=[];ETC={type:'t',idx:0};GA={idx:0};
        renderStds();renderLands();renderTrade();renderAppr();syncPick();calcGongsi();showTab('gongsi');
      });
      await page.waitForTimeout(100);
    };
    await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});await setup();
    const marker='메모만 <태그> & </textarea> 줄바꿈\n테스트';
    const result=await page.evaluate(marker=>{
      for(const kind of ['std','trade','etc']){
        const t=document.querySelector('.factor-note textarea[data-kind="'+kind+'"]');
        t.value=marker+kind;t.dispatchEvent(new Event('input',{bubbles:true}));
      }
      const saved=JSON.parse(JSON.stringify(collect()));
      clearForm();applyForm(saved);calcGongsi();
      const values=['std','trade','etc'].map(kind=>document.querySelector('.factor-note textarea[data-kind="'+kind+'"]').value);
      for(const k of ['jb_factor','eTime','ga_time'])document.getElementById(k).value='1.02';
      calcGongsi();
      const leak=JSON.stringify(ArapTojiOpinion.data()).includes('메모만');
      TRADES.unshift({loc:'새 사례'});
      const other=factorNoteValue('trade',0);GA.idx=1;
      const restored=factorNoteValue('trade',0);
      STDS.unshift({});const otherStd=factorNoteValue('std',0);STDS.shift();
      return {values,other,restored,otherStd,op:LANDS[0].gop,leak};
    },marker);
    assert.deepEqual(result,{values:['std','trade','etc'].map(k=>marker+k),other:'',restored:marker+'trade',otherStd:'',op:'본건 의견 <b>&',leak:false});
    await page.emulateMedia({media:'print'});
    assert.equal(await page.locator('.factor-note:visible').count(),0);
    assert.deepEqual(errors,[]);console.log('toji_factor_notes OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
