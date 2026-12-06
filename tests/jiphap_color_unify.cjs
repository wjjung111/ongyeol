// 집건 색·버튼 정리(2026-12-07) 검증 — 단일·여러 호수, 탭 3개 + 저장된 건 목록
//  - 화면의 모든 버튼 바탕색 = 허용 목록(BTN.p 파랑 #2563eb / BTN.s·BTN.d 흰색 / BTN.on 남색 #1a2744 / BTN.off #e2e8f0 / 투명)
//  - 회색 글씨 = 3가지만(본문 #1e293b / 보조 #64748b / 흐린 글씨 #94a3b8) — 예전엔 #555·#666·#888·#999·#333·#475569·#334155 등 8~10가지
//  - 탭 = arap_app.css .ux-tab(꺼진 탭 #e8ecf1 바탕·보조 글씨, 켜진 탭 남색·흰 글씨), 공통 모양은 arap_app.css 한 곳(집건 <style>에 .jr-·.js-·.pf-item 규칙이 다시 생기면 실패)
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/jiphap_color_unify.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8');fs.createReadStream(f).pipe(res);});
const BTN_BG=new Set(['rgb(37, 99, 235)','rgb(255, 255, 255)','rgb(26, 39, 68)','rgb(226, 232, 240)','rgba(0, 0, 0, 0)']);
const GRAYS=new Set(['rgb(30, 41, 59)','rgb(100, 116, 139)','rgb(148, 163, 184)']);
// 정적 점검: 공통 규칙은 arap_app.css에만
const html=fs.readFileSync(path.join(root,'s3r86w8a.html'),'utf8');
assert(/<link rel="stylesheet" href="arap_app.css">/.test(html),'arap_app.css 불러오기');
for(const sel of ['.jr-rail{','.jr-item{','.js-bar{','.js-badge{','.pf-item{'])assert(!html.includes(sel),'집건 <style>에 '+sel+' 규칙이 남아 있음 — arap_app.css 한 곳에서');
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
  try{
    for(const mode of ['single','multi']){
      const ctx=await browser.newContext({viewport:{width:1600,height:1000}}),page=await ctx.newPage(),errors=[];
      page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR',e.message);});page.setDefaultTimeout(60000);
      await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});if(u.startsWith(base))return r.continue();if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});return r.abort();});
      await page.addInitScript(({mode})=>{localStorage.setItem('arap-user-name','wdw');localStorage.setItem('arap-jiphap-mode',mode);sessionStorage.setItem('arap-jiphap-mode',mode);},{mode});
      await page.goto(base+'/s3r86w8a.html');
      const sel=mode==='single'?'#root':'#root-multi',sc=page.locator(sel);
      await sc.locator('.jr-rail').waitFor();
      const scan=()=>page.evaluate(sel=>{
        const vis=e=>{const r=e.getBoundingClientRect();if(!r.width||!r.height)return false;const s=getComputedStyle(e);return s.visibility!=='hidden'&&s.display!=='none';};
        const gray=c=>{const m=c.match(/rgba?\((\d+), (\d+), (\d+)/);if(!m)return false;const v=[+m[1],+m[2],+m[3]];return Math.max(...v)-Math.min(...v)<=40&&Math.max(...v)<=215;};
        const btn=[],grays={};
        for(const e of document.querySelector(sel).querySelectorAll('*')){if(!vis(e)||e.closest('.arap-filebak'))continue;const s=getComputedStyle(e);   // 백업 파일 상자(arap_filebak.js)는 토건·입주권과 같이 쓰는 파일이라 따로
          if(e.tagName==='BUTTON')btn.push({bg:s.backgroundColor,t:(e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,30)});
          if([...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&gray(s.color))(grays[s.color]=grays[s.color]||[]).push(e.tagName+":"+e.textContent.trim().slice(0,20)+(e.parentElement?"<"+e.parentElement.tagName+"."+e.parentElement.className:""));}
        return {btn,grays};},sel);
      const check=async where=>{
        const {btn,grays}=await scan();
        assert(btn.length>0,where+': 버튼이 보여야 함');
        const bad=btn.filter(b=>!BTN_BG.has(b.bg));
        assert.equal(bad.length,0,where+': 허용 밖 버튼 색 '+JSON.stringify(bad));
        const badG=Object.keys(grays).filter(c=>!GRAYS.has(c));
        assert.equal(badG.length,0,where+': 허용 밖 회색 글씨 '+JSON.stringify(badG.map(c=>[c,grays[c].slice(0,3)])));
        assert(Object.keys(grays).length<=3,where+': 회색 글씨 3가지 이하');
      };
      const tabs=sc.locator('.js-tab');
      for(let t=0;t<3;t++){
        await tabs.nth(t).click();await page.waitForTimeout(400);
        await check(mode+' 탭'+(t+1));
        // 탭 모양 = .ux-tab
        const st=await tabs.evaluateAll(ts=>ts.map(e=>{const s=getComputedStyle(e);return [e.classList.contains('active'),s.backgroundColor,s.color];}));
        st.forEach(([on,bg,c],i)=>{
          if(i===t){assert(on,mode+': 켜진 탭 active');assert.equal(bg,'rgb(26, 39, 68)');assert.equal(c,'rgb(255, 255, 255)');}
          else{assert(!on);assert.equal(bg,'rgb(232, 236, 241)',mode+': 꺼진 탭 바탕');assert.equal(c,'rgb(100, 116, 139)',mode+': 꺼진 탭 글씨');}
        });
      }
      // 저장된 건 목록(열기·복제·이전 버전·삭제·휴지통 버튼)
      await sc.locator('.jr-all').click();await page.waitForTimeout(400);
      await check(mode+' 저장된 건');
      if(await sc.locator('.trash-btn').count()){await sc.locator('.trash-btn').first().click();await page.waitForTimeout(300);}
      await check(mode+' 휴지통 펼침');
      assert.equal(errors.length,0,mode+': 페이지 오류 '+errors.join(' / '));
      await ctx.close();
      console.log('ok',mode);
    }
    console.log('PASS jiphap_color_unify');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
