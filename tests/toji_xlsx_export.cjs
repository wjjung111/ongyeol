// 토건 「📊 산출내역 엑셀」 — 5개 시트·수식·결과값(앱 값과 같음)·맑은 고딕 10·눈금선 끔
// 고정 데이터 tests/fixtures/toji_xlsx_case.json(양주 선암리 6필지 + 건물 5동, 의뢰인 익명)
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/toji_xlsx_export.cjs   (OUT=받은파일.xlsx 로 저장 가능)
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const n=decodeURIComponent(req.url.split('?')[0]);const f=path.join(root,n);
  if(!f.startsWith(root)||!fs.existsSync(f)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(res);});
const CASE=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','toji_xlsx_case.json'),'utf8'));
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({viewport:{width:1500,height:1000},acceptDownloads:true}),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=r.request().url();
      if(u.includes('arap_access.js')||u.includes('arap_user.js'))return r.fulfill({body:'',contentType:'text/javascript'});
      if(u.startsWith(base))return r.continue();
      if(u.includes('pretendard'))return r.fulfill({body:'',contentType:'text/css'});
      if(u.includes('exceljs'))return r.fulfill({path:require.resolve('exceljs/dist/exceljs.min.js'),contentType:'text/javascript'});
      return r.abort();});
    await ctx.addInitScript(c=>{if(sessionStorage.getItem('seeded'))return;sessionStorage.setItem('seeded','1');
      localStorage.setItem('tojigeonmul-v0.2',JSON.stringify(c));localStorage.setItem('tojigeonmul-case:'+c._curId,JSON.stringify(c));},CASE);
    await page.goto(base+'/토지건물.html?last=1',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ArapTojiXlsx&&window.GONGSI_RESULT&&window.GONGSI_RESULT.total>0);
    await page.waitForTimeout(800);
    const app=await page.evaluate(()=>({gs:GONGSI_RESULT.total,ga:GEORAE_RESULT.total,land:LAND_FINAL,bld:BLD_RESULT.total,fee:cgFee()}));
    // 위치도 캡처가 있으면 그 그림이 5번 시트에(화면 공유는 헤드리스에서 못 하므로 찍어 둔 것처럼 넣는다) + 아래 검은 줄 자르기
    const trim=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=200;c.height=224;const x=c.getContext('2d');
      x.fillStyle='#dbeafe';x.fillRect(0,0,200,224);x.fillStyle='#000';x.fillRect(20,20,60,30);x.fillRect(0,222,200,2);
      const t=ArapMapShot.trimBlack(x,200,224);mapShotStore().wide={dataUrl:c.toDataURL('image/png'),w:200,h:224,at:Date.now()};return t;});
    assert.deepEqual(trim,{w:200,h:222},'아래 검은 2줄만 잘림');
    await page.evaluate(()=>showTab('doc'));
    const [dl]=await Promise.all([page.waitForEvent('download',{timeout:60000}),page.click('#btnXlsx')]);
    const file=process.env.OUT||path.join(require('os').tmpdir(),'toji_xlsx_test.xlsx');await dl.saveAs(file);
    assert.match(dl.suggestedFilename(),/^TEST-XLSX-01_홍길동_산출내역\.xlsx$/);
    const ExcelJS=require('exceljs');const wb=new ExcelJS.Workbook();await wb.xlsx.readFile(file);
    assert.deepEqual(wb.worksheets.map(w=>w.name),['1.개요·토지평가','2.건물평가','3.시산가액','4.청구서','5.위치도']);
    const find=(ws,label)=>{let hit=null;ws.eachRow(r=>r.eachCell(c=>{if(String(c.value&&c.value.richText?c.value.richText.map(t=>t.text).join(''):c.value)===label)hit=c;}));return hit;};
    const s1=wb.getWorksheet('1.개요·토지평가'),s2=wb.getWorksheet('2.건물평가'),s3=wb.getWorksheet('3.시산가액'),s4=wb.getWorksheet('4.청구서');
    wb.worksheets.forEach(ws=>assert.equal(ws.views[0].showGridLines,false,ws.name+' 눈금선 끔'));
    // 합계 줄: 수식 + 캐시값 = 앱 값
    const sumRow=(ws,label)=>{const c=find(ws,label);assert.ok(c,ws.name+' '+label);return ws.getRow(c.row);};
    const lastNum=row=>{let v=null;row.eachCell(c=>{const x=c.value;if(x&&x.formula&&typeof x.result==='number')v=x;});return v;};
    const g1=s1.getCell('B1');assert.match(String(g1.value.richText[0].text),/토지/);
    const tot=s1.getColumn(12);let gsF=null,gaF=null;
    const sums=[];s1.eachRow(r=>{if(r.getCell(2).value==='합계'){const v=r.getCell(12).value;if(v&&v.formula&&/^SUM\(/.test(v.formula))sums.push(v.result);}});
    assert.ok(sums.includes(app.gs),'공시지가기준법 합계 '+sums);assert.ok(sums.includes(app.ga),'거래사례비교법 합계 '+sums);
    // 시점수정치 = 월별 곱 수식
    let timeF=0;s1.eachRow(r=>r.eachCell(c=>{const v=c.value;if(v&&v.formula&&/^ROUND\(\(1\+/.test(v.formula))timeF++;}));
    assert.ok(timeF>=3,'시점수정 수식 '+timeF+'개');
    const bt=lastNum(sumRow(s2,'건물가액 합계'));assert.equal(bt.result,app.bld,'건물가액');
    const fin=sumRow(s3,'감정평가액');assert.equal(fin.getCell(4).value.result,app.land+app.bld,'감정평가액');
    const due=sumRow(s4,'정산청구액');assert.equal(due.getCell(3).value.result,app.fee.정산청구액,'정산청구액');
    const fc=sumRow(s4,'평가수수료');assert.equal(fc.getCell(3).value.result,app.fee.평가수수료,'평가수수료');
    assert.equal(wb.getWorksheet('5.위치도').getImages().length,1,'위치도 그림');
    // 글꼴: 맑은 고딕 10
    let bad=0;s1.eachRow(r=>r.eachCell(c=>{if(c.value!=null&&c.font&&c.font.name!=='맑은 고딕')bad++;}));assert.equal(bad,0,'글꼴');
    assert.deepEqual(errors,[]);
    console.log('toji_xlsx_export OK',JSON.stringify(app),file);
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
