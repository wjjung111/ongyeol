// 입주권 위치도(2026-12-08 「입주권도 위치도 만들어줘」) + 가치형성요인 세항목 표(「외부·내부·호별요인 세세항목 그대로 화면에」)
//  ① 3탭 「3. 서류 · 청구서 · 위치도」 아래 위치도 카드 — 본건(법정동+지번, 사업위치 시·군·구) · 거래사례(같은 지번은 한 점) · 평가전례
//  ② 「📸 위치도 확정 → 한글」 가짜 화면 공유(틀 자리만 빨강) → 6. 위치도_의뢰인.hwpx, 소재지 = 표지 건명, 잘린 그림 = 틀
//  ③ 2탭 가치형성요인 비교 카드 위 「개별요인 비교항목(주거용)」 표 — 의견서 양식과 같은 20줄, 접기 상태 기억
// node tests/ipj_mapshot.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict'),zlib=require('zlib');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
function unzip(buf){const out={};let o=0;while(buf.readUInt32LE(o)===0x04034b50){const m=buf.readUInt16LE(o+8),cs=buf.readUInt32LE(o+18),nl=buf.readUInt16LE(o+26),el=buf.readUInt16LE(o+28);
  const name=buf.slice(o+30,o+30+nl).toString(),d=buf.slice(o+30+nl+el,o+30+nl+el+cs);out[name]=m===8?zlib.inflateRawSync(d):d;o+=30+nl+el+cs;}return out;}
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const ctx=await browser.newContext({viewport:{width:1600,height:1000},acceptDownloads:true}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>{if(!/\bL is not defined|kakao|leaflet/i.test(e.message))errors.push(e.message);});page.on('dialog',d=>d.accept());page.setDefaultTimeout(20000);
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});
      if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return u.startsWith(base)?r.continue():r.abort();});
    await page.addInitScript(()=>{try{if(!sessionStorage.getItem('seeded')){localStorage.clear();localStorage.setItem('arap-user-name','wdw');sessionStorage.setItem('seeded','1');}}catch(e){}
      navigator.mediaDevices.getDisplayMedia=async function(){const k=1.25,c=document.createElement('canvas');c.width=Math.round(innerWidth*k);c.height=Math.round(innerHeight*k);
        const fr=document.getElementById('mapFrameIpj');
        const x=c.getContext('2d'),paint=()=>{const r=fr.getBoundingClientRect();x.fillStyle='#0000ff';x.fillRect(0,0,c.width,c.height);x.fillStyle='#ff0000';x.fillRect(r.left*k,r.top*k,r.width*k,r.height*k);};
        paint();const s=c.captureStream(10),iv=setInterval(paint,50),t=s.getVideoTracks()[0],stop=t.stop.bind(t);t.stop=()=>{clearInterval(iv);stop();};return s;};});
    await page.goto(base+'/입주권.html',{waitUntil:'domcontentloaded'});await page.waitForSelector('text=3. 서류 · 청구서 · 위치도',{timeout:60000});
    // ③ 세항목 표
    await page.click('text=2. 사례 · 가격산출');
    const det=page.locator('details.ipj-fac-detail');await det.waitFor();
    assert.equal(await det.evaluate(d=>d.open),true,'기본 펼침');
    assert.equal(await det.locator('tbody tr').count(),20,'의견서 표 20줄');
    const txt=await det.innerText();
    for(const t of ['단지 외부요인','단지 내부요인','호별 요인','기타 요인','시공사의 브랜드','학군 선호도','세대당 주차대수','반지하의 상태(전면 완전 노출형 등)','재개발·재건축사업, 도시재생사업 등의 편입 여부'])assert.ok(txt.includes(t),t);
    const tip=await page.locator('th',{hasText:'호별'}).first().getAttribute('title');assert.ok(/위치별 효용\(동별 및 라인별\) — 일조, 채광/.test(tip),tip);
    await det.locator('summary').click();await page.waitForTimeout(100);
    assert.equal(await page.evaluate(()=>localStorage.getItem('arap-ipj-facdetail')),'0','접은 상태 기억');
    await det.locator('summary').click();
    console.log('③ OK');
    // ① 위치도 카드·항목
    await page.click('text=3. 서류 · 청구서 · 위치도');
    const btn=page.getByRole('button',{name:'위치도 확정'});await btn.waitFor();
    assert.equal(await page.locator('#mapBoxIpj').count(),1);await page.waitForFunction(()=>window.ArapIpjMap&&ArapIpjMap._items().length>0);
    const it=await page.evaluate(()=>ArapIpjMap._items().map(x=>({kind:x.kind,label:x.label,loc:x.loc,region:x.region,pick:x.pick,lines:x.lines})));
    console.log(JSON.stringify(it));
    assert.deepEqual(it[0],{kind:'본건',label:'[본건] 디에이치방배',loc:'방배동 3072-1',region:'서울특별시 서초구',pick:true,lines:undefined});
    const tr=it.filter(x=>x.kind==='거래사례');
    assert.deepEqual(tr.map(x=>x.label),['거래 ㉠','거래 ㉡·㉣','거래 ㉢'],'같은 지번(3283) 한 점');
    assert.deepEqual(tr.map(x=>x.pick),[true,true,false],'선정 사례 채움');
    assert.ok(tr[1].lines.some(l=>l.startsWith('㉣ · 방배그랑자이 · 103동 18층 1802호 · 2026-01-15 · @34,082,559')),tr[1].lines.join('|'));
    // 표시 끈 사례는 빠짐, 전례는 ① 기호
    await page.click('text=2. 사례 · 가격산출');
    await page.locator('input[aria-label="표시 ㉢"]').uncheck();
    await page.locator('.kapa-paste').evaluate(el=>{const dt=new DataTransfer();
      dt.setData('text','평가목적\t소재지\t지번\t건물명\t동층호\t전용면적\t평가액/면적\t평가액(개별)\t기준시점\n일반거래\t서울특별시 서초구 방배동\t3283\t방배그랑자이\t106 18 1801\t59.96\t47,000,000\t2,818,120,000\t2026-03-02\n');
      el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));});
    await page.click('text=3. 서류 · 청구서 · 위치도');await page.waitForTimeout(300);
    const it2=await page.evaluate(()=>ArapIpjMap._items().map(x=>({kind:x.kind,label:x.label,lines:x.lines})));
    assert.deepEqual(it2.filter(x=>x.kind==='거래사례').map(x=>x.label),['거래 ㉠','거래 ㉡·㉣'],'표시 끔 → 빠짐');
    const pr=it2.find(x=>x.kind==='평가전례');assert.equal(pr.label,'전례 ①');
    assert.ok(pr.lines[1].startsWith('① · 106동 18층 1801호 · 2026.03.02 · @47,000,'),pr.lines.join('|'));
    console.log('① OK');
    // ② 캡처 → 한글
    await page.waitForFunction(()=>document.getElementById('mapFrameIpj').getBoundingClientRect().height>100,null,{timeout:10000});
    const geo=await page.evaluate(()=>{const fr=document.getElementById('mapFrameIpj').getBoundingClientRect(),mb=document.getElementById('mapBoxIpj').getBoundingClientRect();return {ratio:fr.height/fr.width,inside:fr.left>=mb.left&&fr.right<=mb.right+1};});
    assert.ok(Math.abs(geo.ratio-56000/50228)<0.01&&geo.inside,JSON.stringify(geo));
    const [dl]=await Promise.all([page.waitForEvent('download',{timeout:20000}),btn.click()]);
    assert.equal(dl.suggestedFilename(),'6. 위치도_이상기.hwpx');
    const z=unzip(fs.readFileSync(await dl.path()));
    assert.ok(z['BinData/image1.png'],'그림');assert.equal(Object.keys(z)[0],'mimetype');
    const x=z['Contents/section0.xml'].toString();
    const t=x.match(/<hp:t>[^<]*<\/hp:t>/g).map(s=>s.replace(/<[^>]+>/g,''));
    assert.equal(t[4],'서울특별시 서초구 방배동 일원 (디에이치방배) 입주권 (제111동 제2103호 외 1개호)');   // 샘플은 가·나 두 호수 — 표지 건명과 같음
    assert.ok(x.includes('binaryItemIDRef="image1"')&&/<hp:curSz width="50228" height="56000"\/>/.test(x));
    const px=await page.evaluate(async b64=>{const im=new Image();im.src='data:image/png;base64,'+b64;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);
      return [[1,1],[im.width-2,1],[1,im.height-2],[im.width-2,im.height-2]].map(([a,b])=>Array.from(g.getImageData(a,b,1,1).data).slice(0,3));},z['BinData/image1.png'].toString('base64'));
    px.forEach(c=>assert.ok(c[0]>200&&c[2]<60,'틀만 잘림 '+c));
    assert.ok(/받았습니다/.test(await page.locator('[aria-label="위치도 캡처 안내"]').innerText()));
    assert.equal(await page.locator('input[aria-label="캡처 틀 보기"]').isChecked(),false,'받은 뒤 틀 끔');
    console.log('② OK');
    assert.deepEqual(errors,[]);
    await page.screenshot({path:process.env.SHOT||path.join(require('os').tmpdir(),'ipj_mapshot.png')});
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
