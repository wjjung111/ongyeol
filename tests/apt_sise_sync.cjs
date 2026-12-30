// m41z7ewj.html 조회 기록 폰·PC 동기화 (2026-12-23, arap_sync.js ArapSyncRecs) — 가짜 GitHub(Gist)와 브라우저 두 개(PC, 폰)
// ① PC 연결 → 올라감(집건·토건 파일 그대로) ② 폰 연결 링크로 토큰·접속코드 없이 받음 ③ 폰에서 새로 조회 → 켜 둔 PC에 저절로
// ④ 삭제가 다른 기기에도 ⑤ 한쪽이 옛 목록이어도 서로 안 지움 ⑥ 고친 내용(집계 체크) 전달 ⑦ 읽지 못한 원격은 안 덮음 ⑧ 틀린 토큰은 되돌림
// ⑨ 알림 뒤 옛 화면에서 만져도 안 덮음 ⑩ 공개 Gist엔 안 올림 ⑪ 저장공간이 가득 차도 이 기기 기록은 안 버림 ⑫ 남의 링크는 묻고, 취소하면 그대로
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/apt_sise_sync.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),FILE='arap_sync_aptsise.json';
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'text/javascript; charset=utf-8');fs.createReadStream(f).pipe(res);});
const gists={G1:{id:'G1',files:{'arap_sync_toji.json':{content:'{"toji":1}'}}}};let patches=0;
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
function gh(r){const q=r.request(),u=new URL(q.url()),m=q.method(),J=(o,s=200)=>r.fulfill({status:s,headers:cors,contentType:'application/json',body:JSON.stringify(o)});
  if(m==='OPTIONS')return r.fulfill({status:204,headers:cors});
  if(q.headers()['authorization']!=='Bearer TOK')return J({message:'Bad credentials'},401);
  if(u.pathname==='/gists'&&m==='GET')return J(u.searchParams.get('page')==='1'?Object.values(gists):[]);
  const g=gists[u.pathname.split('/')[2]];if(!g)return J({},404);
  if(m==='PATCH'){patches++;Object.assign(g.files,JSON.parse(q.postData()).files);}
  return J(g);}
const deal=(ym,d,amt)=>`<item><aptNm>현대2차</aptNm><umdNm>압구정동</umdNm><jibun>369-1</jibun><dealYear>${ym.slice(0,4)}</dealYear><dealMonth>${+ym.slice(4)}</dealMonth><dealDay>${d}</dealDay><dealAmount>${amt}</dealAmount><excluUseAr>160.28</excluUseAr><floor>5</floor><buildYear>1976</buildYear><aptDong>10</aptDong><bonbun>0369</bonbun><bubun>0001</bubun><landCd>0</landCd></item>`;
const RT={'202610':[deal('202610',16,'900,000')],'202605':[deal('202605',20,'860,000'),deal('202605',12,'870,000')]};
const xml=i=>`<?xml version="1.0"?><response><header><resultCode>000</resultCode></header><body><items>${i.join('')}</items><totalCount>${i.length}</totalCount></body></response>`;
const rone={SttsApiTblData:[{head:[]},{row:[{CLS_ID:530038,DTA_VAL:100,CLS_FULLNM:'서울>강남지역>동남권>강남구'},{CLS_ID:500008,DTA_VAL:100,CLS_FULLNM:'서울'}]}]};
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,URL0=base+'/m41z7ewj.html';
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined}),errors=[],asks=[];
  try{
    const device=async opt=>{const c=await browser.newContext(opt);
      await c.route('**/*',r=>{const u=new URL(r.request().url()),J=o=>r.fulfill({headers:cors,contentType:'application/json',body:JSON.stringify(o)});
        if(u.href.startsWith(base))return r.continue();if(u.hostname==='api.github.com')return gh(r);
        if(u.hostname==='api.vworld.kr'&&u.pathname==='/req/address')return J({response:{status:'OK',result:[{structure:{level4LC:'1168011000',level4L:'압구정동'}}]}});
        if(u.hostname==='api.vworld.kr')return J({response:{status:'OK',result:{items:[{id:'1168011000103690001',address:{parcel:'서울특별시 강남구 압구정동 369-1'},point:{x:'127.03',y:'37.53'}}]}}});
        if(u.pathname==='/rone')return J(rone);
        if(u.pathname==='/rtms')return r.fulfill({headers:cors,contentType:'application/xml',body:xml(RT[u.searchParams.get('DEAL_YMD')]||[])});
        if(u.pathname==='/bld')return J({response:{header:{resultCode:'00'},body:{items:'',totalCount:0,pageNo:1}}});
        return r.abort();});
      const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>{asks.push(d.message());d.accept();});return p;};
    const calc=async(p,ho)=>{await p.fill('#address','서울 강남구 압구정동 369-1');await p.fill('#dong','10');await p.fill('#ho',ho);await p.fill('#area','160.28');await p.fill('#wdate','2026.11.23');
      await p.evaluate(()=>document.getElementById('go').click());await p.waitForFunction(()=>document.getElementById('go').textContent==='계산',null,{timeout:20000});await p.waitForTimeout(400);};
    const names=p=>p.$$eval('#histList .hopen b',a=>a.map(x=>(x.textContent.match(/10-(\d+)/)||[])[1]));
    const now=async p=>{await p.evaluate(()=>document.getElementById('hsNow').onclick());await p.waitForFunction(()=>/동기화됨|⚠️/.test(document.getElementById('histNote').textContent),null,{timeout:10000});};
    const stored=p=>p.evaluate(()=>new Promise((resolve,reject)=>{
      const req=indexedDB.open('arap-apt-sise-history');
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result, get=db.transaction('history').objectStore('history').get('current');
        get.onsuccess=()=>{db.close();resolve(get.result);};
        get.onerror=()=>reject(get.error);
      };
    }));
    const cloud=p=>p.evaluate(t=>ArapSyncRecs._unpack(t),gists.G1.files[FILE].content);

    const pc=await device({viewport:{width:1500,height:1000}});
    await pc.addInitScript(()=>{localStorage.setItem('arap-access-aptsise','8a67189c846429231c649d3964b4b1a77e0ddff017325ea8597eb51ad9b3040c');localStorage.setItem('arap-user-name','테스트');});
    await pc.goto(URL0);await calc(pc,'101');
    assert.match(await pc.textContent('#histNote'),/이 브라우저에만/);assert.equal(await pc.isVisible('#hsPhone'),false);
    // ⑧ 틀린 토큰
    await pc.click('#hsOpen');await pc.fill('#hsTok','BAD');await pc.click('#hsGo');
    await pc.waitForFunction(()=>/⚠️.*401/.test(document.getElementById('histNote').textContent));
    assert.equal(await pc.evaluate(()=>localStorage.getItem('arap-gh-token')),null,'틀린 토큰은 남기지 않음');
    // ① 연결
    await pc.fill('#hsTok','TOK');await pc.click('#hsGo');await pc.waitForFunction(()=>/동기화됨/.test(document.getElementById('histNote').textContent));
    assert.equal((await cloud(pc)).recs.length,1);assert.equal(gists.G1.files['arap_sync_toji.json'].content,'{"toji":1}','토건 파일 그대로');
    assert.ok(gists.G1.files[FILE].content.includes('"gz"'),'줄여서 올림');
    // ② 폰 연결 링크
    await pc.evaluate(()=>{navigator.clipboard.writeText=async t=>{window._l=t;};});await pc.click('#hsPhone');
    const link=await pc.evaluate(()=>window._l);assert.match(link,/#arap-link=/);
    const phone=await device({viewport:{width:390,height:800},isMobile:true,hasTouch:true});await phone.goto(link);
    await phone.waitForFunction(()=>document.querySelectorAll('#histList .hopen').length===1);
    assert.equal(await phone.evaluate(()=>location.hash),'');assert.equal(await phone.$('#arap-access-gate'),null,'접속코드 안 물음');
    await phone.click('#histToggle');await phone.click('#histList .hopen');assert.match(await phone.textContent('#msg'),/저장된 결과/);
    // ③ 폰에서 새 조회 → 자동으로 올라가고, 켜 둔 PC에 저절로(1분 확인 기다림)
    await calc(phone,'202');await phone.waitForFunction(()=>/동기화됨/.test(document.getElementById('histNote').textContent),null,{timeout:70000});
    await pc.waitForFunction(()=>document.querySelectorAll('#histList .hopen').length===2,null,{timeout:80000});
    assert.deepEqual(await names(pc),['202','101'],'최근 조회가 위');
    // ⑤ 두 기기가 서로 모르는 새 기록을 가진 채 차례로 올림 → 둘 다 남음
    await calc(pc,'303');await calc(phone,'404');await now(pc);await now(phone);await now(pc);
    assert.deepEqual(await names(pc),['404','303','202','101']);assert.deepEqual(await names(phone),['404','303','202','101']);
    // 같은 입력을 두 기기에서 각각 조회해도 한 줄
    await calc(pc,'505');await calc(phone,'505');await now(pc);await now(phone);await now(pc);
    assert.deepEqual(await names(pc),['505','404','303','202','101']);
    // ⑥ PC가 505를 보고 있는 동안 폰에서 집계 체크를 끔 → PC에 알림, 누르면 고친 내용
    await phone.evaluate(()=>document.querySelector('#tbody input[type=checkbox]').click());await now(phone);await now(pc);
    assert.match(await pc.textContent('#msg'),/다른 기기에서 이 기록을 고쳤어요/);
    await pc.evaluate(()=>document.querySelectorAll('#tbody input[type=checkbox]').forEach(x=>x.click()));   // ⑨
    assert.equal((await stored(pc)).recs[0].res.rows.filter(r=>!r.include).length,1,'옛 화면이 덮지 않음');
    await pc.click('#msg button');
    assert.equal(await pc.evaluate(()=>[...document.querySelectorAll('#tbody input[type=checkbox]')].filter(x=>!x.checked).length),1);
    // 바뀐 게 없으면 올리지 않음
    const n=patches;await now(pc);await now(phone);await now(pc);assert.equal(patches,n,'같으면 안 올림');
    // ④ 폰에서 삭제 → PC에서도 사라지고 되살아나지 않음. 다시 조회하면 다시 생김
    await phone.evaluate(()=>[...document.querySelectorAll('#histList li')].find(l=>/10-303/.test(l.textContent)).querySelector('.hdel').click());
    await now(phone);await now(pc);await now(phone);
    assert.deepEqual(await names(pc),['505','404','202','101']);assert.deepEqual(await names(phone),['505','404','202','101']);
    await calc(pc,'303');await now(pc);await now(phone);assert.equal((await names(phone))[0],'303','지운 뒤 다시 조회하면 돌아옴');
    // 새로고침 뒤에도 그대로
    await phone.reload();await phone.waitForFunction(()=>/동기화됨/.test(document.getElementById('histNote').textContent));assert.equal((await names(phone)).length,5);
    // ⑦ 원격이 깨져 있으면 덮어쓰지 않고 알림, 이 기기 기록도 그대로
    const good=gists.G1.files[FILE];gists.G1.files[FILE]={content:'{"v":1,"gz":"AAAA"}'};const k=patches;await now(pc);
    assert.match(await pc.textContent('#histNote'),/⚠️/);assert.equal(patches,k);assert.equal((await names(pc)).length,5);gists.G1.files[FILE]=good;
    // ⑩ 공개 Gist
    gists.G1.public=true;await calc(pc,'606');await now(pc);assert.match(await pc.textContent('#histNote'),/공개/);assert.equal(patches,k);gists.G1.public=false;
    // ⑪ localStorage가 가득 차도 IndexedDB로 수신 및 삭제 가능
    await calc(phone,'707');await now(phone);
    await pc.evaluate(()=>{let s='x'.repeat(1e6),i=0;for(;s.length;){try{localStorage.setItem('fill'+i++,s);}catch(e){s=s.slice(0,s.length>>1);}}});
    const old6=await names(pc);assert.equal(old6.length,6);await now(pc);assert.equal((await names(pc)).length,7);assert.ok((await names(pc)).includes('707'));
    assert.equal((await cloud(pc)).recs.length,7);
    await pc.evaluate(()=>[...document.querySelectorAll('#histList li')].find(l=>/10-101/.test(l.textContent)).querySelector('.hdel').click());   // 가득 차도 삭제 표시는 저장됨
    await pc.evaluate(()=>{Object.keys(localStorage).filter(x=>/^fill/.test(x)).forEach(x=>localStorage.removeItem(x));});
    await now(pc);await now(phone);await now(pc);assert.equal((await names(pc)).length,6);assert.doesNotMatch(await pc.textContent('#histNote'),/못 받음/);assert.ok(!(await names(phone)).includes('101'));
    // ⑫ 남의 링크: 취소하면 토큰 그대로
    const evil='#arap-link='+Buffer.from(JSON.stringify({t:'EVIL',g:'GX'})).toString('base64url');
    const p2=await pc.context().newPage();let q='';p2.on('dialog',d=>{q=d.message();d.dismiss();});await p2.goto(URL0+evil);
    assert.match(q,/연결할까요/);assert.equal(await p2.evaluate(()=>localStorage.getItem('arap-gh-token')+location.hash),'TOK');await p2.close();
    if(process.env.SYNC_SHOT){await now(pc);await pc.screenshot({path:process.env.SYNC_SHOT+'_pc.png'});await phone.evaluate(()=>{document.getElementById('histPanel').classList.add('open');scrollTo(0,0);});await phone.screenshot({path:process.env.SYNC_SHOT+'_phone.png'});}
    // 기존 20건 + 원격 43건. 이전 200만 글자 제한을 초과해도 오프라인 재실행 시 유지.
    const legacy=await device();
    await legacy.addInitScript(()=>{
      localStorage.setItem('arap-user-name','테스트');
      if(localStorage.getItem('seeded'))return;
      const recs=Array.from({length:20},(_,i)=>({id:'r'+i,key:'k'+i,t:i+1,res:{rows:[{include:true,subjectPrice:1,apt:'테스트'}],memo:'가'.repeat(100000)}}));
      localStorage.setItem('arap-apt-sise-history',JSON.stringify(recs));
      localStorage.setItem('arap-apt-sise-history-del',JSON.stringify({gone:100}));
      localStorage.setItem('seeded','1');
    });
    await legacy.goto(URL0);
    await legacy.waitForFunction(()=>document.querySelectorAll('#histList .hopen').length===20);
    assert.equal(await legacy.evaluate(()=>localStorage.getItem('arap-apt-sise-history')),null);
    gists.G1.files[FILE].content=await legacy.evaluate(async()=>{
      const recs=Array.from({length:43},(_,i)=>({id:'new'+i,key:'new'+i,t:30+i,res:{rows:[{include:true,subjectPrice:1,apt:'신규'}],memo:'나'.repeat(100000)}}));
      localStorage.setItem('arap-gh-token','TOK');
      localStorage.setItem('arap-gh-gist-id','G1');
      return ArapSyncRecs._pack({recs,dels:{}});
    });
    await now(legacy);
    assert.equal((await names(legacy)).length,63);
    await legacy.evaluate(()=>localStorage.removeItem('arap-gh-token'));
    await legacy.reload();
    await legacy.waitForFunction(()=>document.querySelectorAll('#histList .hopen').length===63);
    assert.equal((await stored(legacy)).dels.gone,100);
    await legacy.close();
    assert.deepEqual(errors,[]);console.log('조회 기록 폰·PC 동기화 OK',asks.length);
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
