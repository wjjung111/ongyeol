// 압축 저장(arap_storage.js, 2026-12-16) — 큰 건·메모·이전 버전·휴지통 칸은 LZ로 줄여 넣고, 읽을 때는 저절로 평문.
// 한글 JSON 왕복, 작은 칸·목록·토큰은 평문, 예전 평문 칸 켤 때 압축, 비상 끄기(arap-lz-off), 사용량은 실제 크기.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(n==='/blank.html'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end('<!doctype html><meta charset="utf-8"><body>빈 화면</body>');}
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{
    const page=await (await browser.newContext()).newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+'/blank.html');
    // 켜기 전에 넣어 둔 예전 평문 칸(켤 때 압축돼야)
    await page.evaluate(()=>{localStorage.clear();
      const o={ov:{ov_caseNo:'ON261209-3301',소재지:'서울특별시 종로구 동숭동'},LANDS:Array.from({length:40},(_, i)=>({지번:'1-'+i,면적:123.4+i,용도지역:'제2종일반주거지역',이용상황:'상업용',단가:12345000+i*1000}))};
      localStorage.setItem('tojigeonmul-case:OLD',JSON.stringify(o));localStorage.setItem('tojigeonmul-list',JSON.stringify([{id:'OLD',label:'x'.repeat(3000)}]));});
    await page.addScriptTag({url:base+'/arap_storage.js'});
    const out=await page.evaluate(async()=>{
      const L=ArapStorage.lz,out={};
      // 1) 무작위 왕복(한글·특수문자·빈 문자열·긴 반복)
      const rnd=n=>{let s='';const pool='가나다라마바사아자차카타파하0123456789{}[]",:.-_ \n\t\\/🏢㎡ÿĀ\u0001';for(let i=0;i<n;i++)s+=pool[Math.floor(Math.random()*pool.length)];return s;};
      let bad=0;for(let i=0;i<300;i++){const s=rnd(Math.floor(Math.random()*(i<200?200:20000)));if(L.d(L.c(s))!==s)bad++;}
      for(const s of ['','a','aa','abababababab','가'.repeat(70000),JSON.stringify({a:'가나'.repeat(5000)})])if(L.d(L.c(s))!==s)bad++;
      out.bad=bad;
      // 2) 큰 건 칸은 압축, 읽으면 평문
      const big=JSON.stringify({ov:{ov_caseNo:'T1'},rows:Array.from({length:500},(_, i)=>({지번:'산'+i,면적:i*1.5,비고:'개별공시지가 표준지'}))});
      localStorage.setItem('tojigeonmul-case:T1',big);
      out.t1={same:localStorage.getItem('tojigeonmul-case:T1')===big,rawMarked:String(localStorage['tojigeonmul-case:T1']).indexOf(L.mark)===0,ratio:String(localStorage['tojigeonmul-case:T1']).length/big.length};
      for(const k of ['case:A','v2:case:A','ipj:case:A','tojigeonmul-v0.2','tojigeonmul-memo:A','appraisal-memo:A','v2:appraisal-bak:A','tojigeonmul-bak:A','tojigeonmul-trash','appraisal-trash','ipj:trash']){
        localStorage.setItem(k,big);if(String(localStorage[k]).indexOf(L.mark)!==0||localStorage.getItem(k)!==big)out['fail '+k]=1;}
      // 3) 작은 칸·목록·토큰은 평문
      localStorage.setItem('tojigeonmul-case:S','{"a":1}');localStorage.setItem('appraisal-case-list',big);localStorage.setItem('arap-gh-token','x'.repeat(5000));
      out.plain=[localStorage['tojigeonmul-case:S'],String(localStorage['appraisal-case-list']).slice(0,1),String(localStorage['arap-gh-token']).slice(0,1)];
      // 4) 예전 평문 칸 → 켜고 4초 뒤 압축
      await new Promise(r=>setTimeout(r,5000));
      out.old={marked:String(localStorage['tojigeonmul-case:OLD']).indexOf(L.mark)===0,parse:JSON.parse(localStorage.getItem('tojigeonmul-case:OLD')).ov.ov_caseNo,list:String(localStorage['tojigeonmul-list']).slice(0,1)};
      // 5) 비상 끄기 — 새로 쓰는 값은 평문, 이미 압축된 값은 계속 읽힘
      localStorage.setItem('arap-lz-off','1');localStorage.setItem('tojigeonmul-case:OFF',big);
      out.off={plain:localStorage['tojigeonmul-case:OFF']===big,oldStill:localStorage.getItem('tojigeonmul-case:T1')===big};
      localStorage.removeItem('arap-lz-off');
      // 6) 사용량은 실제(압축된) 크기
      out.usage=ArapStorage.usage().top.find(x=>x[0]==='tojigeonmul-case:T1')[1]<big.length;
      // 7) 다른 저장소(sessionStorage)는 손대지 않음
      sessionStorage.setItem('case:Z',big);out.session=sessionStorage['case:Z']===big;
      return out;});
    console.log(JSON.stringify(out));
    assert.equal(out.bad,0,'왕복');
    assert.deepEqual({same:out.t1.same,rawMarked:out.t1.rawMarked},{same:true,rawMarked:true});assert(out.t1.ratio<0.3,'충분히 줄어듦 '+out.t1.ratio);
    assert.equal(Object.keys(out).filter(k=>k.startsWith('fail ')).length,0,'건·메모·이전 버전·휴지통 칸 압축');
    assert.deepEqual(out.plain,['{"a":1}','{','x'],'작은 칸·목록·토큰은 평문');
    assert.deepEqual(out.old,{marked:true,parse:'ON261209-3301',list:'['});
    assert.deepEqual(out.off,{plain:true,oldStill:true});
    assert(out.usage);assert(out.session);
    assert.deepEqual(errors,[]);
    console.log('PASS');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
