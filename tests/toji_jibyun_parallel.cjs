// 토지건물 지가변동률 — 파일(arap_jibyun_data.js) 밖 옛 달을 여섯 달씩 함께 받고, 같은 달을 동시에 두 번 청해도 통신은 한 번(2026-12-06).
// 한 달씩 차례로 받으면 2021.03 사례(32개월)가 오래 걸렸다. 결과 값은 차례로 받을 때와 같아야 한다.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_jibyun_parallel.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');
  fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||(process.platform==='win32'?'msedge':undefined)});
  const ctx=await browser.newContext();const page=await ctx.newPage();const errs=[];
  page.on('pageerror',e=>errs.push(e.message));
  await ctx.route('**/*',r=>{const u=r.request().url();
    if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});
    if(u.startsWith(base))return r.continue();return r.abort();});
  await page.goto(base+'/토지건물.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.roneCumulative&&window.ARAP_JIBYUN_DATA);
  const r=await page.evaluate(async()=>{
    const F=ARAP_JIBYUN_DATA,first=+F.months[0],calls=[];let now=0,peak=0,failOnce=202201;
    jbState.latestYm=+F.latestYm;jbState.tbl=F.tbl;jbState.useF=null;
    // 프록시 흉내: 달마다 0.1%+월/1000, 30ms 걸림. 2022.01은 처음 한 번 실패(다시 청하면 됨)
    window.callApi=async url=>{const ym=+(url.match(/WRTTIME_IDTFR_ID=(\d{6})/)||[])[1];calls.push(ym);
      now++;peak=Math.max(peak,now);await new Promise(z=>setTimeout(z,30));now--;
      if(ym===failOnce){failOnce=0;throw new Error('일시 장애');}
      const v=(0.1+(ym%100)/1000).toFixed(3);
      return {SttsApiTblData:[{},{row:[['광주시',v],['수원시','9']].flatMap(([sg,x])=>['계획관리지역','주거지역'].map(u=>({ITM_NM:u,ITM_FULLNM:u,CLS_NM:sg,CLS_FULLNM:'경기>'+sg,GRP_NM:'',GRP_FULLNM:'',DTA_VAL:x})))}]};};
    const g={y:2021,mo:3,d:15},e={y:2026,mo:10,d:8},out={first};
    try{await roneCumulative('경기 > 광주시','계획관리지역',g,e);out.firstErr=null;}catch(x){out.firstErr=x.message;}   // 2022.01 실패로 멈춤
    const [a,b]=await Promise.all([roneCumulative('경기 > 광주시','계획관리지역',g,e),roneCumulative('경기 > 광주시','계획관리지역',g,e)]);
    out.a=a.toFixed(5);out.b=b.toFixed(5);out.peak=peak;
    out.count={};calls.forEach(ym=>{out.count[ym]=(out.count[ym]||0)+1;});
    const n0=calls.length;out.again=(await roneCumulative('경기 > 광주시','계획관리지역',g,e)).toFixed(5);out.extra=calls.length-n0;
    return out;
  });
  console.log({a:r.a,b:r.b,peak:r.peak,months:Object.keys(r.count).length,firstErr:r.firstErr,extra:r.extra});
  assert.match(String(r.firstErr),/일시 장애/,'실패한 달은 오류로 알림');
  // 기대값: 파일 밖 달은 프록시 흉내 값, 파일 안 달은 파일 값(연도 누계), 끝 달 일할 — 앱과 따로 셈
  const exp=(()=>{const w={};new Function('window',fs.readFileSync(path.join(root,'arap_jibyun_data.js'),'utf8'))(w);
    const F=w.ARAP_JIBYUN_DATA,first=+F.months[0],days=(y,m)=>new Date(y,m,0).getDate();
    const R=F.rates['경기 > 광주시']['계획관리지역'],C=F.cum['경기 > 광주시']['계획관리지역'];
    const add=ym=>{let y=Math.floor(ym/100),m=ym%100+1;if(m>12){y++;m=1;}return y*100+m;};
    let f=1;
    // 파일에 그 해 12월 누계가 있는 해(파일 첫 해 포함 — 부동산원 화면처럼 1~12월 누계 한 덩어리)는 누계, 그 앞 해는 받은 월별 값
    const cy=Math.floor(first/100);assert.ok(C[cy*100+12]!=null,'파일 첫 해 누계');
    for(let ym=202103;ym<cy*100+1;ym=add(ym)){const v=0.1+(ym%100)/1000;f*=ym===202103?1+v/100*17/31:1+v/100;}
    for(let y=cy;y<2026;y++)f*=1+C[y*100+12]/100;
    f*=(1+C[202609]/100)*(1+R[202610]/100*8/31);
    return f.toFixed(5);})();
  assert.equal(r.a,exp,'값은 차례로 받을 때와 같음');assert.equal(r.b,exp);assert.equal(r.again,exp);
  const yms=Object.keys(r.count).map(Number);
  assert.ok(yms.length>=30&&yms.every(ym=>ym<r.first),'파일 밖 달만 통신 '+yms.length);
  yms.forEach(ym=>assert.equal(r.count[ym],ym===202201?2:1,ym+'월 통신 횟수'));   // 실패한 달만 한 번 더, 나머지는 동시에 청해도 한 번
  assert.ok(r.peak>1&&r.peak<=6,'함께 받는 수 '+r.peak);
  assert.equal(r.extra,0,'받아 둔 달은 다시 통신 안 함');
  assert.deepEqual(errs,[]);
  console.log('✅ 모두 통과');
  await browser.close();server.close();
})().catch(e=>{console.error('❌',e);process.exit(1);});
