// 인근 유사 신축 실거래(apt_nearby.html) — 표 머리 클릭 정렬 + 실거래 목록(최저·중위·최고 근거, 거래별 집계 빼기) (2026-11-20)
// 네트워크 없이 예시 결과(R)를 넣고 화면만 본다.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/apt_nearby_sort.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'text/javascript; charset=utf-8');fs.createReadStream(f).pipe(res);});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined});
  try{
    const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
    await page.goto(base+'/apt_nearby.html');
    await page.evaluate(()=>{
      const T=(date,price,floor,extra={})=>Object.assign({kind:'매매',date,price:price*1e8,area:59.9,floor,dong:'101',direct:false,cancelled:false},extra);
      R={subject:{addr:'테스트 주소',pnu:'1'},candidates:[],sggs:[{code:'1',name:'성동구'}],warns:[],
        params:{area:59.9,tol:3,age:10,radiusKm:5,months:12,date:'2026-11-20',from:'2025-11-20',minYear:2016},
        complexes:[
          {id:'a',name:'우성에비뉴',sgg:'성동구',umd:'마장동',jibun:'835',built:2017,hhld:60,flr:13,dist:1070,own:false,trades:[T('2025-12-15',8.1,6)]},
          {id:'b',name:'보문파크뷰자이',sgg:'성북구',umd:'보문동6가',jibun:'458',built:2017,hhld:1186,flr:20,dist:3180,own:false,trades:[T('2026-08-11',13.8,9),T('2026-05-01',10.5,3),T('2026-03-01',12.15,12,{direct:true})]},
          {id:'c',name:'트리마제',sgg:'성동구',umd:'성수동1가',jibun:'718',built:2017,hhld:688,flr:47,dist:3190,own:false,trades:[T('2025-10-08',36.5,10),T('2026-01-08',37,20)]},
          {id:'d',name:'현대펠리스',sgg:'광진구',umd:'구의동',jibun:'231-18',built:2022,hhld:27,flr:7,dist:4310,own:false,trades:[]},
        ]};
      R.adj={baseYm:'202610',ruleYm:'202610',idxBase:null,regions:[{cls:1,path:'서울>성동구'}]};R.complexes.forEach(c=>c.trades.forEach(t=>N.timeAdjust(t,[{cls:1,path:'서울>성동구'}],'202610',()=>100,59.9)));
      document.getElementById('result').classList.remove('hidden');render();
    });
    const col=(sel,j)=>page.$$eval(sel+' tr',(rs,j)=>rs.slice(1).map(r=>r.children[j]?.textContent.trim()),j);
    const big=async()=>(await page.textContent('#big')).replace(/\s+/g,'');

    // 실거래 목록: 집계 5건(직거래 빠짐), 처음엔 거래가 오름차순, 최저·중위·최고 표시
    assert.deepEqual(await col('#trades',9),['8억 1,000만원','10억 5,000만원','13억 8,000만원','36억 5,000만원','37억원']);
    assert.deepEqual(await col('#trades',16),['최저','','중간','','최고']);
    assert.deepEqual(await col('#trades',10),Array(5).fill('1.00000'),'시점수정치 칸');
    assert.deepEqual(await col('#trades',12),['8억 1,000만원','10억 5,000만원','13억 8,000만원','36억 5,000만원','37억원'],'기준시점 거래가격(같은 면적, 지수 그대로)');
    await page.click('#trades th[data-sk=sp]');
    assert.deepEqual(await col('#trades',9),['37억원','36억 5,000만원','13억 8,000만원','10억 5,000만원','8억 1,000만원']);

    // 단지 목록: 최고 오름 → 내림, 거래 없는 단지(빈 값)는 늘 맨 아래
    await page.click('#list th[data-sk=max]');
    assert.deepEqual(await col('#list',10),['8.10','13.80','37.00','']);
    await page.click('#list th[data-sk=max]');
    assert.deepEqual(await col('#list',10),['37.00','13.80','8.10','']);
    assert.match(await page.textContent('#list th[data-sk=max]'),/▼/);

    // 규모별: 중위 오름
    await page.click('#byScale th[data-sk=mid]');
    assert.deepEqual(await col('#byScale',0),['소규모','대단지']);

    // 거래 하나(37억) 빼면 집계 다시: 4건 중위 = (10.50+13.80)/2 = 12.15, 뺀 줄은 회색으로 남음
    const i=await page.$$eval('#trades tr',rs=>rs.findIndex(r=>r.children[9]?.textContent.trim()==='37억원')-1);
    await page.click(`#trades input[data-ti="${i}"]`);
    assert.match(await big(),/중간12억1,500만원/);
    assert.match(await page.textContent('#subline'),/집계 4건, 3개 단지/);
    assert.match(await big(),/최고36억5,000만원/);
    assert.equal(await page.$$eval('#trades tr.off',rs=>rs.length),1);
    assert.deepEqual(await col('#trades',16),['','최고','중간','중간','최저']);
    // 다시 켜면 원래대로
    await page.click(`#trades input[data-ti="${i}"]`);
    assert.match(await big(),/중간13억8,000만원/);

    // 빠진 거래도 보기: 직거래 줄이 같이 보이고 중위 표시는 안 붙음
    await page.check('#showOff');
    assert.equal((await col('#trades',16)).filter(x=>x==='직거래').length,1);

    // 줄 누르면 선택(아파트 시점수정과 같은 줄 선택 → 복사 막대)
    await page.click('#trades tbody tr:nth-child(2) td:nth-child(3)');
    assert.equal(await page.$$eval('#trades tbody tr.rsel',e=>e.length)>=1,true);
    // 가치형성요인 0.9 → 요인 반영가격 = 기준시점 거래가격 x 0.9
    const fr=await page.$$eval('#trades tbody tr',rs=>rs.findIndex(r=>r.children[12]?.textContent.trim()==='10억 5,000만원'));
    await page.fill(`#trades tbody tr:nth-child(${fr+1}) .facin`,'0.9');
    assert.equal(await page.textContent(`#trades tbody tr:nth-child(${fr+1}) .facp`),'9억 4,500만원');

    // 입주권 환산 표: 입주권 내림
    await page.fill('#kwon','5.4');await page.fill('#bun','4.84');
    await page.click('#ipjT th[data-sk=ipj]');await page.click('#ipjT th[data-sk=ipj]');
    assert.equal((await col('#ipjT',0))[0],'전체 최고');

    assert.deepEqual(errors,[]);
    console.log('apt_nearby_sort OK');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
