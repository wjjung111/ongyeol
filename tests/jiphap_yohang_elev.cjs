// 집합건물 요항표 3. 설비 문장 — 승강기 없음이면 「승강기설비」를 뺌(2026-12-21)
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/jiphap_yohang_elev.cjs  (SHOT=png 경로)
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
// 작은 zip 읽기(중앙 디렉터리 → 저장/deflate 항목) — 앱의 parseZip은 바깥에서 부를 수 없어서
function unzip(buf){const out={},zlib=require('zlib');let e=buf.length-22;while(buf.readUInt32LE(e)!==0x06054b50)e--;
  let p=buf.readUInt32LE(e+16);const n=buf.readUInt16LE(e+10);
  for(let i=0;i<n;i++){const m=buf.readUInt16LE(p+10),cs=buf.readUInt32LE(p+20),nl=buf.readUInt16LE(p+28),el=buf.readUInt16LE(p+30),cl=buf.readUInt16LE(p+32),off=buf.readUInt32LE(p+42);
    const name=buf.slice(p+46,p+46+nl).toString();const lnl=buf.readUInt16LE(off+26),lel=buf.readUInt16LE(off+28);const data=buf.slice(off+30+lnl+lel,off+30+lnl+lel+cs);
    out[name]=m===8?zlib.inflateRawSync(data):data;p+=46+nl+el+cl;}
  return out;}
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':'text/javascript');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1300,height:900}}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});return u.startsWith(base)?r.continue():r.abort();});
    await page.addInitScript(()=>{localStorage.setItem('arap-user-name','wdw');(localStorage.setItem('arap-jiphap-mode','single'),sessionStorage.setItem('arap-jiphap-mode','single'));});
    await page.goto(base+'/s3r86w8a.html?last=1');const scope=page.locator('#root');
    const road=async()=>{await scope.getByText('3. 위치도 · 청구서',{exact:true}).click();
      const btn=scope.getByRole('button',{name:'요항표',exact:true});await btn.waitFor();for(let i=0;i<30&&await btn.isDisabled();i++)await page.waitForTimeout(500);
      const [dl]=await Promise.all([page.waitForEvent('download',{timeout:60000}),btn.click()]);
      const f=path.join(require('os').tmpdir(),'yohang_road.hwpx');await dl.saveAs(f);const z=unzip(fs.readFileSync(f));
      const x=Object.keys(z).filter(n=>/section\d+\.xml$/.test(n)).map(n=>z[n].toString('utf8')).join('');
      assert.deepEqual([...new Set(x.match(/\{\{[^}]+\}\}/g)||[])],[]);return x;};
    await scope.getByText('1. 접수 · 대상물건',{exact:true}).click({timeout:60000});
    const sel=scope.locator('select[aria-label="승강기 유무"]');
    assert.equal(await sel.inputValue(),'y','기본은 있음');
    const x1=await road();assert.ok(x1.includes('난방설비, 승강기설비, 소방설비 등이 구비되어 있음.'),'있음 — 종전 문장');
    await scope.getByText('1. 접수 · 대상물건',{exact:true}).click();await sel.selectOption('none');
    if(process.env.SHOT)await scope.getByText('접면도로 상황 (요항표)',{exact:true}).locator('xpath=..').screenshot({path:process.env.SHOT});
    const x2=await road();assert.ok(!x2.includes('승강기'),'없음 — 승강기설비 빠짐');
    assert.ok(x2.includes('기본적인 위생설비, 급배수·급탕설비, 난방설비, 소방설비 등이 구비되어 있음.'),'없음 문장');
    // 건축물대장 표제부 승강기 대수 → elev
    const bf=await page.evaluate(()=>{const mk=(a,b)=>window.ArapBldrgst.buildingFields({titles:[{dongNm:'',grndFlrCnt:'4',ugrndFlrCnt:'0',rideUseElvtCnt:a,emgenUseElvtCnt:b}],recap:null,jijigu:[]},'').elev;
      return [mk('0','0'),mk('1','0'),mk('0','2'),window.ArapBldrgst.buildingFields({titles:[{dongNm:''}],recap:null,jijigu:[]},'').elev];});
    assert.deepEqual(bf,['none','y','y',''],'대장 승강기 대수 → 유무');
    await scope.getByText('1. 접수 · 대상물건',{exact:true}).click();await sel.selectOption('y');
    assert.deepEqual(errors,[],'화면 오류 없음');console.log('ok jiphap_yohang_elev');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
