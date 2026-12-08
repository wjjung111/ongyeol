// 입주권 의견서 「7. 기타 참고자료(평가사례)」(2026-12-08, 집건 비주거 의견서처럼)
//  평가전례가 없으면 절 없음(7. 전유면적당·8. 아파트 감정평가액 그대로) / 있으면 6. 개별요인 다음에 제목·출처·표·※ 문구, 뒤 번호 8·9
//  표 = 거래사례 목록표 복제(감정평가액, 기준시점/평가목적), 행은 전례 수만큼, 미치환 토큰 없음
// node tests/ipj_prec_opinion.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict'),zlib=require('zlib');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.env.IPJ_TEST_OUTPUT||path.join(root,'..','ipj-prec-test'));fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':'application/octet-stream');fs.createReadStream(f).pipe(res);});
function unzip(buf){const files={};let p=0;
  while(p+30<=buf.length&&buf.readUInt32LE(p)===0x04034b50){const method=buf.readUInt16LE(p+8),csz=buf.readUInt32LE(p+18),nl=buf.readUInt16LE(p+26),el=buf.readUInt16LE(p+28);
    const name=buf.slice(p+30,p+30+nl).toString('utf8');const data=buf.slice(p+30+nl+el,p+30+nl+el+csz);files[name]=method===8?zlib.inflateRawSync(data):data;p=p+30+nl+el+csz;}
  return files;}
const plainOf=x=>x.replace(/<hp:linesegarray>[\s\S]*?<\/hp:linesegarray>/g,'').replace(/<hp:t>([^<]*)<\/hp:t>/g,'$1').replace(/<\/hp:p>/g,'\n').replace(/<[^>]+>/g,'');
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1600,height:1000}}),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());page.setDefaultTimeout(30000);
  await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});
    if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return u.startsWith(url)?r.continue():r.abort();});
  await page.addInitScript(()=>{try{if(!sessionStorage.getItem('seeded')){localStorage.clear();localStorage.setItem('arap-user-name','wdw');sessionStorage.setItem('seeded','1');}}catch(e){}});
  const opinion=async name=>{await page.click('text=3. 서류 · 청구서');
    const [d]=await Promise.all([page.waitForEvent('download',{timeout:60000}),page.click('button:has-text("3. 의견서")')]);const f=path.join(out,name);await d.saveAs(f);
    return unzip(fs.readFileSync(f))['Contents/section0.xml'].toString('utf8');};
  try{
    await page.goto(url+'/입주권.html',{waitUntil:'domcontentloaded'});await page.waitForSelector('text=3. 서류 · 청구서',{timeout:60000});
    // ① 전례 없음 → 절 없음
    let x=await opinion('의견서_전례없음.hwpx'),t=plainOf(x);
    assert.ok(!t.includes('기타 참고자료'),'전례 없으면 절 없음');
    assert.ok(t.includes('7. 전유면적당 단가의 결정')&&t.includes('8. 입주권의 목적물인 아파트의 감정평가액'),'번호 그대로');
    // ② 전례 2건 + ※ 문구
    await page.click('text=2. 사례 · 가격산출');
    await page.locator('.kapa-paste').evaluate(el=>{const dt=new DataTransfer();
      dt.setData('text','평가목적\t소재지\t지번\t건물명\t동층호\t전용면적\t평가액/면적\t평가액(개별)\t기준시점\n'+
        '담보\t서울특별시 서초구 방배동\t3283\t방배그랑자이\t106 18 1801\t59.96\t47,000,000\t2,818,120,000\t2026-03-02\n'+
        '일반거래\t서울특별시 서초구 방배동\t1018\t방배롯데캐슬\t101 7 702\t84.97\t30,000,000\t2,549,100,000\t2026-05-11\n');
      el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));});
    await page.waitForSelector('.prec-note');await page.fill('.prec-note','※ 평가사례 ①은 담보 목적 사례로 참고함.');
    x=await opinion('의견서_전례2건.hwpx');t=plainOf(x);
    const i6=t.indexOf('6. 개별요인 비교'),i7=t.indexOf('7. 기타 참고자료(평가사례)'),i8=t.indexOf('8. 전유면적당 단가의 결정'),i9=t.indexOf('9. 입주권의 목적물인 아파트의 감정평가액');
    assert.ok(i6>0&&i6<i7&&i7<i8&&i8<i9,'순서 6 → 7(평가사례) → 8 → 9 : '+[i6,i7,i8,i9]);
    assert.ok(!t.includes('7. 전유면적당')&&!t.includes('8. 입주권의 목적물'),'옛 번호 남지 않음');
    const sec=t.slice(i7,i8);assert.ok(sec.includes('[출처: 한국감정평가사협회 감정평가정보]'),'출처');
    assert.ok(sec.includes('※ 평가사례 ①은 담보 목적 사례로 참고함.'),'※ 문구');
    const tbl=[...x.matchAll(/<hp:tbl\b[\s\S]*?<\/hp:tbl>/g)].map(m=>m[0]).find(b=>b.includes('감정평가액</hp:t>')&&b.includes('평가목적</hp:t>'));assert.ok(tbl,'평가사례 표');
    const rows=tbl.match(/<hp:tr\b[\s\S]*?<\/hp:tr>/g).map(r=>r.match(/<hp:tc\b[\s\S]*?<\/hp:tc>/g).map(c=>(c.match(/<hp:p [\s\S]*?<\/hp:p>/g)||[]).map(pp=>(pp.match(/<hp:t>([^<]*)<\/hp:t>/g)||[]).map(z=>z.slice(6,-7)).join('')).filter(Boolean).join('/')));
    assert.equal(rows.length,3,'머리 + 2행');assert.ok(tbl.includes('rowCnt="3"'));
    assert.deepEqual(rows[0],['기호','소재지','건물명/동/층/호수','전유면적/(㎡)','감정평가액/(원)','전유면적/단가 (원/㎡)','기준시점/평가목적']);
    assert.deepEqual(rows[1],['①','방배동/3283','방배그랑자이/106/18/1801','59.96','2,818,120,000','47,000,000','2026.03.02/담보']);
    assert.equal(rows[2][0],'②');assert.equal(rows[2][6],'2026.05.11/일반거래');
    assert.deepEqual([...tbl.matchAll(/rowAddr="(\d+)"/g)].map(m=>+m[1]).filter((v,i,a)=>a.indexOf(v)===i),[0,1,2],'행 번호');
    assert.equal((x.match(/\{\{[^}]+\}\}/g)||[]).length,0,'미치환 토큰 없음');
    // 값이 든 문단엔 낡은 줄배치 캐시가 없어야 — 시점수정 표 「산출내역」(글+값+줄바꿈) 칸의 옛 캐시 때문에 한글이 9쪽에서 배치를 멈추고 뒤가 사라졌음
    const paraWith=k=>{const i=x.indexOf(k);return x.slice(x.lastIndexOf('<hp:p ',i),x.indexOf('</hp:p>',i));};
    assert.ok(x.includes(' × 100')&&!paraWith(' × 100').includes('linesegarray'),'시점수정 산출내역 칸 캐시 없음');
    // 쪽 나눔 문단 바로 앞에 빈 문단 없음(앞 쪽이 꽉 차면 빈 쪽이 생김)
    assert.equal((x.match(/<hp:run charPrIDRef="\d+"\/>(?:<hp:linesegarray>(?:(?!<\/hp:p>)[\s\S])*?<\/hp:linesegarray>)?<\/hp:p><hp:p\b[^>]*\bpageBreak="1"/g)||[]).length,0,'쪽 나눔 앞 빈 줄 없음');
    // 거래사례 목록표(㉠~㉣)는 그대로
    assert.ok(t.includes('2. 비교 거래사례의 선정'));
    assert.deepEqual(errors,[]);console.log('PASS ipj_prec_opinion');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
