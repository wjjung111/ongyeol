// 의견서 개요 「규모(지하/지상)」 — 지하 0층이면 「-/35」, 지하가 있으면 「-1/14」 (2026-12-28 사용자 요청, 옛 「-0/35」)
// 앱에서 의견서 hwpx를 실제로 내려받아 표 안 글자를 본다.  node tests/jiphap_floors_dash.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),os=require('os'),assert=require('assert/strict');
const root=path.resolve(process.env.APP_ROOT||path.join(__dirname,'..'));
function unzip(buf){const out={},zlib=require('zlib');let e=buf.length-22;while(buf.readUInt32LE(e)!==0x06054b50)e--;
  let p=buf.readUInt32LE(e+16);const n=buf.readUInt16LE(e+10);
  for(let i=0;i<n;i++){const m=buf.readUInt16LE(p+10),cs=buf.readUInt32LE(p+20),nl=buf.readUInt16LE(p+28),el=buf.readUInt16LE(p+30),cl=buf.readUInt16LE(p+32),off=buf.readUInt32LE(p+42);
    const name=buf.slice(p+46,p+46+nl).toString();const lnl=buf.readUInt16LE(off+26),lel=buf.readUInt16LE(off+28);const data=buf.slice(off+30+lnl+lel,off+30+lnl+lel+cs);
    out[name]=m===8?zlib.inflateRawSync(data):data;p+=46+nl+el+cl;}
  return out;}
const secText=z=>{const x=Object.keys(z).filter(n=>/section\d+\.xml$/.test(n)).map(n=>z[n].toString('utf8')).join('');
  return {x,t:x.replace(/<hp:linesegarray>[\s\S]*?<\/hp:linesegarray>/g,'').replace(/<\/hp:p>/g,' ').replace(/<[^>]+>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/[ ]+/g,' ')};};
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});


(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined,env:{...process.env,LANG:process.env.LANG||'C.UTF-8'}});
  try{
    await Promise.all([['주거용','35/0','-/35'],['비주거용','21/ 0','-/21'],['주거용','14/1','-1/14']].map(async([propType,floors,want],n)=>{
      const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1600,height:1000}}),page=await ctx.newPage();
      page.on('dialog',d=>d.accept());page.setDefaultTimeout(60000);
      await ctx.route('**/*',r=>{const u=r.request().url();if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});return u.startsWith(base)?r.continue():r.abort();});
      const kase=(id,sym,sel)=>({id,symbol:sym,location:'초지동',jibun:'666',aptName:'안산롯데캐슬더퍼스트',dong:'101',floor:'10',ho:'100'+sym,exclusiveArea:84.97,price:600000000+Number(sym)*1e7,unitPrice:7061316,tradeDate:'2026.09.1'+sym,approvalDate:'2018.06.29',isShown:true,isSelected:sel,
        extFactor:1,intFactor:1,hoFactor:0.99,etcFactor:1,totalFactor:0.99,noteHo:'거래사례 대비 층별 효용에서 열세함.',timeAdj:1.00998,timeAdjDetail:'아파트\n지역 : 경기 안산시 단원구\n2026.08 : 100.2\n2026.10 : 101.2\n101.2 / 100.2 ≒ 1.00998'});
      const seed={ov:{caseNo:'FLOORS1228',client:'검수 의뢰인',owner:'검수 소유자',jibun:'경기도 안산시 단원구 초지동 666',buildingName:'안산롯데캐슬더퍼스트',kind:'아파트',dong:'103',floor:'4',ho:'403',
          area:'84.97',landArea:'40.1',baseDate:'2026.11.17',surveyDate:'2026.11.17',writeDate:'2026.11.17',requestDate:'2026.11.17',purpose:'일반거래(시가참고)',
          structure:'철근콘크리트구조(철근콘크리트구조)',mainUse:'공동주택(공동주택(아파트))',mainUseJeonyu:'아파트',floors,approvalDate:'2018.06.29',nearDesc:"'초지역' 북측",
          extWall:'몰탈위 페인팅 마감',windowType:'샷시창호',floorDetail:'1층 1000㎡',landParcels:[{jibun:'666',area:'40000'}],
          toiceRaw:{'666':'도시지역 , 제3종일반주거지역 , 중로2류(폭 15m~20m)(접합)\n다른 법령 등에 따른 지역ㆍ지구등\t가축사육제한구역<가축분뇨의 관리 및 이용에 관한 법률>, 성장관리권역<수도권정비계획법>\n토지거래계약에관한허가구역(허가대상: 아파트)'}},
        cases:[kase('c1','1',false),kase('c2','2',true)],precs:[],propType};
      await page.addInitScript(s=>{if(sessionStorage.getItem('seeded'))return;sessionStorage.setItem('seeded','1');localStorage.setItem('arap-user-name','wdw');
        localStorage.setItem('arap-jiphap-mode','single');sessionStorage.setItem('arap-jiphap-mode','single');
        localStorage.setItem('appraisal-case-list',JSON.stringify([{id:'FLOORS1228',label:'검수'}]));localStorage.setItem('case:FLOORS1228',s);},JSON.stringify(seed));
      await page.goto(base+'/s3r86w8a.html?last=1');const scope=page.locator('#root');
      await scope.getByText('3. 위치도 · 청구서',{exact:true}).click({timeout:90000});
      const grab=async(name,fn)=>{const btn=scope.getByRole('button',{name,exact:true});await btn.waitFor();for(let i=0;i<40&&await btn.isDisabled();i++)await page.waitForTimeout(500);
        const [dl]=await Promise.all([page.waitForEvent('download',{timeout:60000}),btn.click()]);const f=path.join(process.env.OUT||os.tmpdir(),fn);await dl.saveAs(f);return {name:dl.suggestedFilename(),z:unzip(fs.readFileSync(f))};};
      const {x}=secText((await grab('의견서','floors_'+process.pid+'_'+n+'.hwpx')).z);
      const got=[...x.matchAll(/<hp:t>([^<]*)<\/hp:t>/g)].map(m=>m[1].trim()).filter(s=>/^-\d*\/\d+$/.test(s));
      assert.deepEqual(got,[want],propType+' '+floors);console.log('PASS',propType,floors,'→',got[0]);
      await ctx.close();
    }));
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e.message);process.exit(1);});
