// m41z7ewj.html 전용 접속코드 (2026-12-06, 원문은 저장소에 안 둠 — 화면의 해시에 맞는 4자리를 찾아 씀): 틀린 코드·공통 코드는 안 됨, 전용 코드면 열림·다시 안 물음. 다른 화면 공통 코드는 그대로
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'text/javascript; charset=utf-8');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{
    const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    const logs=[];await page.route('**/*',r=>{const u=r.request().url();if(u.startsWith(base))return r.continue();if(/script\.google\.com/.test(u)){logs.push(Object.fromEntries(new URL(u).searchParams));return r.fulfill({contentType:'application/json',body:'{"ok":true}'});}if(/ipwho\.is/.test(u))return r.fulfill({contentType:'application/json',body:'{"success":true,"ip":"1.2.3.4","country":"South Korea"}'});return r.abort();});
    const COMMON='b512d3c5b704463be22b9038d5c78fe3b0bf8d545f1be7af4d798e64d50eeb6b';
    // 공통 코드로 다른 화면을 통과한 브라우저라도 이 화면은 다시 물음
    await page.addInitScript(h=>{if(!sessionStorage.getItem('i')){sessionStorage.setItem('i','1');localStorage.setItem('arap-access-ok',h);}},COMMON);
    await page.goto(base+'/m41z7ewj.html');
    const gate=()=>page.locator('#arap-access-gate').count();
    assert.equal(await gate(),1,'잠금 화면');
    const tryCode=async c=>{await page.fill('#arap-access-input',c);await page.click('#arap-access-btn');};
    await tryCode('1234');assert.equal(await gate(),1);assert.match(await page.textContent('#arap-access-msg'),/맞지 않/);
    const commonCode=await page.evaluate(async h=>{for(let i=0;i<10000;i++){const c=String(i).padStart(4,'0');if(await arapSha256(c)===h)return c;}return null;},COMMON);
    if(commonCode){await tryCode(commonCode);assert.equal(await gate(),1,'공통 코드로는 안 열림');}
    const own=await page.evaluate(async()=>{const h=window.ARAP_ACCESS_OWN.hash;for(let i=0;i<10000;i++){const c=String(i).padStart(4,'0');if(await arapSha256(c)===h)return c;}return null;});
    assert.ok(own,'전용 코드(4자리) 해시');
    assert.equal(await page.locator('#arap-name-gate').count(),0,'코드 전엔 이름 창 안 뜸(코드 창을 덮지 않게)');
    await tryCode(own);assert.equal(await gate(),0,'전용 코드 통과');
    // 코드 다음 이름 → 접속 기록(아파트 시점수정) 전송
    await page.waitForSelector('#arap-name-input');await page.fill('#arap-name-input','홍길동');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>!document.getElementById('arap-name-gate'));
    for(let i=0;i<50&&!logs.length;i++)await page.waitForTimeout(100);
    assert.equal(logs[0]&&logs[0].page,'아파트 시점수정');assert.equal(logs[0].action,'접속');assert.equal(logs[0].user,'홍길동');assert.equal(logs[0].ip,'1.2.3.4');
    assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('arap-locked')),false);
    await page.reload();assert.equal(await gate(),0,'이 기기에선 다시 안 물음');
    // 공통 잠금 화면(허브)은 원래 코드 그대로: 통과 기록이 공통 해시면 열림
    await page.goto(base+'/74w85izf.html');assert.equal(await gate(),0,'허브는 공통 코드 기록으로 열림');
    assert.deepEqual(errors.filter(e=>!/fetch|network|Failed/i.test(e)),[]);
    console.log('apt_sise_access OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
