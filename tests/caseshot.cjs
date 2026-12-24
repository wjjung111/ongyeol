// 메모 캡처를 건 폴더 받은자료에 저장(arap_caseshot.js) — 토건·집건(단일·여러 호수) 화면에서.
// 실제 폴더 대신 브라우저 안 폴더(OPFS)를 상위 폴더로 끼운다. 폴더 이름은 모두 지어낸 것.
//  폴더 안 고름=예전 방식 / 원본 그대로 저장·메모엔 작은 그림만 / 0N 폴더·「받은자료」 이름·폴더 없음(새로 만듦) / 같은 번호 둘=고르기 /
//  허용 풀림→대기→허용 뒤 저장 / 쓰기 실패→대기→재시도 / 저장 중 다른 건으로 이동 / 번호 없이 붙여넣기→번호 저장 뒤 폴더로 / ✕는 파일을 남김
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/caseshot.cjs [캡처폴더] [toji|single|multi]
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),shot=process.argv[2]&&process.argv[2]!=='-'?process.argv[2]:'',only=process.argv[3];
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript; charset=utf-8':'application/octet-stream');fs.createReadStream(f).pipe(res);});
const APPS={
  toji:{url:'/토지건물.html?last=1',memo:'tojigeonmul-memo:',temp:'_temp'},
  single:{url:'/s3r86w8a.html?last=1',memo:'appraisal-memo:',temp:'_temp',react:1},
  multi:{url:'/s3r86w8a.html?last=1',memo:'v2:appraisal-memo:',temp:'_temp',react:1}};
const STD='받은자료, 공부서류 등';
const DIRS={'ON260101-1001(가나 토건 상속) 담당':[STD],'0N260101-1002(다라)담당':['받은자료','PDF'],'ON260101-1003(마바)담당':[],'ON260101-1004(사아)담당':[STD],'ON260101-1004(사아 재평가)담당':[STD],'ON260101-10011(다른 건)담당':[STD],'기타폴더':[]};
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{for(const [app,A] of Object.entries(APPS)){if(only&&only!==app)continue;
    const ctx=await browser.newContext({viewport:{width:1700,height:900}}),page=await ctx.newPage(),errors=[],dialogs=[];page.setDefaultTimeout(60000);
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{dialogs.push(d.message());d.accept();});
    await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base)||u.startsWith('blob:')||u.startsWith('data:'))return r.continue();
      if(A.react&&/unpkg|cdnjs|jsdelivr/.test(u))return r.continue();return r.abort();});
    await page.addInitScript(({app,DIRS})=>{
      localStorage.setItem('arap-user-name','wdw');if(app==='single'||app==='multi'){localStorage.setItem('arap-jiphap-mode',app);sessionStorage.setItem('arap-jiphap-mode',app);}
      window.ArapCaseShotStore={putRoot:async()=>localStorage.setItem('t-root','1'),delRoot:async()=>localStorage.removeItem('t-root'),getRoot:async()=>{
        const h=await (await navigator.storage.getDirectory()).getDirectoryHandle('top',{create:true});
        for(const d in DIRS){const x=await h.getDirectoryHandle(d,{create:true});if(!localStorage.getItem('t-made'))for(const s of DIRS[d])await x.getDirectoryHandle(s,{create:true});}
        localStorage.setItem('t-made','1');window.__top=h;
        h.queryPermission=async()=>localStorage.getItem('t-deny')?'prompt':'granted';h.requestPermission=async()=>{if(localStorage.getItem('t-deny')!=='hard')localStorage.removeItem('t-deny');return localStorage.getItem('t-deny')?'denied':'granted';};
        return localStorage.getItem('t-root')?h:undefined;}};
      window.showDirectoryPicker=async()=>window.__top;
      window.__ls=async(d,s)=>{const o=[];try{const h=await (await window.__top.getDirectoryHandle(d)).getDirectoryHandle(s);for await(const [n,f] of h.entries())o.push({n,size:(await f.getFile()).size});}catch(e){if(e.name!=='NotFoundError')throw e;}return o;};
      window.__paste=async el=>{const c=document.createElement('canvas');c.width=1900;c.height=900;const x=c.getContext('2d'),d=x.createImageData(1900,900);for(let i=0;i<d.data.length;i+=4){d.data[i]=Math.random()*200;d.data[i+1]=90;d.data[i+2]=120;d.data[i+3]=255;}x.putImageData(d,0,0);
        const b=await new Promise(r=>c.toBlob(r,'image/png')),t=new DataTransfer();t.items.add(new File([b],'a.png',{type:'image/png'}));el.focus();el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:t,bubbles:true,cancelable:true}));return b.size;};
    },{app,DIRS});
    const area=()=>page.locator('textarea[placeholder*="Enter / 이미지"]:visible').first();
    const go=async()=>{await page.goto(base+A.url,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.ArapCaseShot);await page.evaluate(()=>ArapCaseShot.ready);await page.locator('.memo-open:visible').first().click();await area().waitFor();};
    const paste=()=>area().evaluate(el=>__paste(el));
    const notes=id=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),A.memo+id);
    const until=async(f,msg)=>{for(let i=0;i<80;i++){if(await f())return;await page.waitForTimeout(100);}assert.fail(app+' 시간 초과: '+msg);};
    const setNo=async no=>{   // 새 평가서 → 번호 넣고 저장
      if(A.react){await page.locator('input[placeholder="HI260305-2601"]:visible').first().fill(no);await page.locator('.save-btn:visible').first().click();}
      else await page.evaluate(n=>{document.getElementById('ov_caseNo').value=n;commitCaseNo();},no);
      await until(()=>page.evaluate(n=>Object.keys(localStorage).some(k=>/case:/.test(k)&&k.endsWith(n)),no),'번호 저장 '+no);};
    const fresh=async()=>{if(A.react)await page.getByRole('button',{name:/새 평가서/}).first().click();else await page.evaluate(()=>newCase());await page.waitForTimeout(300);if(!(await area().isVisible().catch(()=>false)))await page.locator('.memo-open:visible').first().click();};
    const ls=(d,s=STD)=>page.evaluate(([d,s])=>__ls(d,s),[d,s]);
    const saved=(id,n=1)=>until(async()=>{const l=(await notes(id)).filter(x=>x.cf&&x.cf.s==='ok');return l.length>=n;},id+' 저장됨');
    await go();

    // 1) 폴더를 고르기 전 = 예전 방식(메모 안에 그림 전체)
    await fresh();await setNo('ON260101-1001');await paste();
    await until(async()=>(await notes('ON260101-1001')).length===1,'예전 방식');
    let n=await notes('ON260101-1001');assert.equal(n[0].cf,undefined);assert.ok(n[0].content.length>100000);assert.equal((await ls('ON260101-1001(가나 토건 상속) 담당')).length,0);

    // 2) 폴더 고르기 → 원본 크기 그대로 저장, 메모엔 작은 그림만, 비슷한 번호(10011)엔 안 들어감
    await page.locator('button:visible',{hasText:'폴더 고르기'}).first().click();await page.locator('.caseshot-st:visible',{hasText:'받은자료에 저장'}).first().waitFor();
    let size=await paste();await saved('ON260101-1001');
    let f=await ls('ON260101-1001(가나 토건 상속) 담당');n=await notes('ON260101-1001');
    assert.equal(f.length,1);assert.equal(f[0].size,size,'원본 그대로');assert.match(f[0].n,/^capture_\d{8}_\d{6}_[0-9a-f]{4}\.png$/);assert.equal(n[0].cf.name,f[0].n);
    const len=n[0].content.length;assert.ok(len<14000,'작은 그림 '+len);assert.equal((await ls('ON260101-10011(다른 건)담당')).length,0);
    assert.equal(await page.locator('text=폴더에 저장됨').locator('visible=true').count(),1);
    if(shot)await page.screenshot({path:path.join(shot,'caseshot_'+app+'.png'),clip:{x:0,y:0,width:1700,height:330}});
    // 크게 보기 = 폴더의 원본(1900px)
    await page.locator('img[src^="data:image/jpeg"]:visible').first().click();
    await until(()=>page.evaluate(()=>[...document.images].some(i=>i.src.startsWith('blob:')&&i.naturalWidth===1900)),'원본 보기');
    await page.mouse.click(5,5);
    // ✕ = 메모만 지움
    await (A.react?page.locator('.memo-list:visible span',{hasText:'✕'}):page.locator('#memoList .mi-del')).first().click();
    assert.equal((await notes('ON260101-1001')).length,1);assert.equal((await ls('ON260101-1001(가나 토건 상속) 담당')).length,1,'파일은 남음');assert.deepEqual(dialogs.splice(0),[]);

    // 3) 번호 없이 붙여넣기 → 번호 저장하면 0N 폴더의 「받은자료」로
    await fresh();await paste();await until(async()=>(await notes(A.temp)).length===1,'번호 전 메모');
    assert.equal((await notes(A.temp))[0].cf.s,'wait');await setNo('ON260101-1002');await saved('ON260101-1002');
    assert.equal((await ls('0N260101-1002(다라)담당','받은자료')).length,1);assert.equal((await ls('0N260101-1002(다라)담당')).length,0,'새 폴더를 또 만들지 않음');
    await page.locator('text=폴더에 저장됨').locator('visible=true').first().waitFor();

    // 4) 받은자료가 없으면 만든다 + 저장하는 사이 다른 건으로 옮겨도 붙여넣은 건에 들어간다
    await fresh();await setNo('ON260101-1003');await paste();await fresh();await saved('ON260101-1003');
    assert.equal((await ls('ON260101-1003(마바)담당')).length,1);assert.equal((await notes(A.temp)).length,0);

    // 5) 같은 번호 폴더 둘 → 저장하지 않고 고르게, 고르면 그 폴더로
    await setNo('ON260101-1004');await paste();const sel=page.locator('select:visible',{hasText:'폴더 선택'}).first();await sel.waitFor();
    assert.equal((await notes('ON260101-1004'))[0].cf.s,'wait');
    if(shot)await page.screenshot({path:path.join(shot,'caseshot_'+app+'_pick.png'),clip:{x:0,y:0,width:1700,height:330}});
    await sel.selectOption('ON260101-1004(사아 재평가)담당');await saved('ON260101-1004');
    assert.equal((await ls('ON260101-1004(사아 재평가)담당')).length,1);assert.equal((await ls('ON260101-1004(사아)담당')).length,0);

    // 6) 폴더가 없는 번호 → 대기, 새로고침해도 남고, 허용이 풀렸다가 허용하면 저장(폴더가 생긴 뒤)
    await fresh();await setNo('ON260101-1009');size=await paste();await page.locator('.caseshot-st:visible',{hasText:'폴더가 없어요'}).first().waitFor();
    await page.evaluate(async()=>{localStorage.setItem('t-deny','hard');await (await __top.getDirectoryHandle('ON260101-1009(새)담당',{create:true}));});
    await go();await page.locator('.caseshot-st:visible',{hasText:'허용이 풀렸어요 · 미저장 1장'}).first().waitFor();
    await page.evaluate(()=>localStorage.setItem('t-deny','1'));await page.locator('button:visible',{hasText:/^허용$/}).first().click();await saved('ON260101-1009');
    assert.equal((await ls('ON260101-1009(새)담당'))[0].size,size);

    // 7) 쓰기 실패(드라이브 끊김 흉내) → 대기로 남고 「다시 저장」하면 들어감
    await page.evaluate(()=>{const P=FileSystemFileHandle.prototype;window.__cw=P.createWritable;P.createWritable=async()=>{throw new Error('끊김');};});
    await paste();await page.locator('.caseshot-st:visible',{hasText:'끊김'}).first().waitFor();
    assert.equal((await notes('ON260101-1009'))[0].cf.s,'wait');
    await page.evaluate(()=>{FileSystemFileHandle.prototype.createWritable=window.__cw;});
    await page.locator('button:visible',{hasText:/^다시 저장$/}).first().click();await saved('ON260101-1009',2);
    assert.deepEqual((await ls('ON260101-1009(새)담당')).map(x=>x.size>100000),[true,true]);
    // 다 들어갔으면 대기 원본은 비어 있다
    assert.equal(await page.evaluate(()=>new Promise(r=>{const q=indexedDB.open('arap-caseshot',1);q.onsuccess=()=>{const c=q.result.transaction('orig').objectStore('orig').count();c.onsuccess=()=>r(c.result);};})),0);
    assert.equal(await page.evaluate(()=>ArapCaseShot.waiting().length),0);
    // 8) 미저장 캡처의 ✕는 물어본다
    dialogs.length=0;await fresh();await paste();await until(async()=>(await notes(A.temp)).length===1,'미저장');
    await (A.react?page.locator('.memo-list:visible span',{hasText:'✕'}):page.locator('#memoList .mi-del')).first().click();
    await until(async()=>(await notes(A.temp)).length===0,'지움');assert.match(dialogs.join(),/아직 건 폴더에 저장되지 않은/);
    assert.deepEqual(errors,[]);console.log(app+': caseshot OK · 메모에 남는 작은 그림 '+len+'자');await ctx.close();
  }}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
