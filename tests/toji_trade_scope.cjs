// 토건 의견서 「2) 거래사례의 선정 및 그 이유」 — 도시지역 3년 / 도시지역 밖 5년 (2026-12-02 사용자 요청)
// node tests/toji_trade_scope.cjs
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.join(__dirname,'..');
const src=fs.readFileSync(path.join(root,'arap_toji_opinion.js'),'utf8');
const body=src.slice(src.indexOf('function tradeScopeText('));const fn=body.slice(0,body.search(/\r?\n\}\r?\n/)+3);
const f=new Function(fn+';return tradeScopeText;')();
assert.equal(f(['제2종일반주거지역']),'도시지역 내 토지로서 기준시점으로부터 3년 이내의');
assert.equal(f(['자연녹지지역','일반상업지역']),'도시지역 내 토지로서 기준시점으로부터 3년 이내의');
assert.equal(f(['보전관리지역']),'관리지역 내 토지로서 기준시점으로부터 5년 이내의');
assert.equal(f(['계획관리지역, 보전관리지역','보전관리']),'관리지역 내 토지로서 기준시점으로부터 5년 이내의');
assert.equal(f(['농림지역']),'농림지역 내 토지로서 기준시점으로부터 5년 이내의');
assert.equal(f(['자연환경보전지역']),'자연환경보전지역 내 토지로서 기준시점으로부터 5년 이내의');
assert.equal(f(['계획관리지역','농림지역']),'도시지역 외 토지로서 기준시점으로부터 5년 이내의');
assert.equal(f(['자연녹지지역','계획관리지역']),'도시지역 외 토지를 포함하는 토지로서 기준시점으로부터 5년 이내의');
assert.equal(f(['']),'도시지역 내 토지로서 기준시점으로부터 3년 이내의','모르면 종전처럼 3년');
// 선정 사례가 기간을 넘기면 「N년 이내의 적정한 거래사례가 없어 N년을 초과한」(2026-12-06, 도내동 2020.12 사례 · 기준시점 2026.12.31)
assert.equal(f(['일반상업지역'],'2020.12.02','2026.12.31'),'도시지역 내 토지로서 기준시점으로부터 3년 이내의 적정한 거래사례가 없어 3년을 초과한');
assert.equal(f(['일반상업지역'],'2024.01.01','2026.12.31'),'도시지역 내 토지로서 기준시점으로부터 3년 이내의');
assert.equal(f(['일반상업지역'],'2023.12.31','2026.12.31'),'도시지역 내 토지로서 기준시점으로부터 3년 이내의','꼭 3년은 이내');
assert.equal(f(['일반상업지역'],'2023.12.30','2026.12.31'),'도시지역 내 토지로서 기준시점으로부터 3년 이내의 적정한 거래사례가 없어 3년을 초과한');
assert.equal(f(['보전관리지역'],'2023.02.10','2026.12.31'),'관리지역 내 토지로서 기준시점으로부터 5년 이내의','도시지역 밖은 5년');
assert.equal(f(['보전관리지역'],'20200210','2026-12-31'),'관리지역 내 토지로서 기준시점으로부터 5년 이내의 적정한 거래사례가 없어 5년을 초과한');
assert.equal(f(['일반상업지역'],'','2026.12.31'),'도시지역 내 토지로서 기준시점으로부터 3년 이내의','날짜 없으면 종전');
assert.ok(src.includes("tradeScopeText(null,selected.date,val('base_gijun'))"),'의견서가 선정 사례 거래일·기준시점을 넘김');
// 양식 두 벌(토건·토지)에 토큰이 들어가 있고 옛 고정 문장은 없어야 한다
const zlib=require('zlib');
function section0(file){const b=fs.readFileSync(file);let o=0;
  while(o<b.length-30&&b.readUInt32LE(o)===0x04034b50){const m=b.readUInt16LE(o+8),cs=b.readUInt32LE(o+18),nl=b.readUInt16LE(o+26),el=b.readUInt16LE(o+28);
    const name=b.slice(o+30,o+30+nl).toString();const d=b.slice(o+30+nl+el,o+30+nl+el+cs);
    if(name==='Contents/section0.xml')return (m===8?zlib.inflateRawSync(d):d).toString('utf8');o+=30+nl+el+cs;}
  throw new Error('section0 없음 '+file);}
for(const t of ['토건 의견서(산출근거) 템플릿.hwpx','토지 의견서(산출근거) 템플릿.hwpx']){
  const s=section0(path.join(root,'템플릿',t));
  assert.ok(s.includes('{{거래_선정범위}}'),t+' 토큰');
  assert.ok(!s.includes('3년 이내로서'),t+' 옛 문장');
}
console.log('toji_trade_scope OK');
