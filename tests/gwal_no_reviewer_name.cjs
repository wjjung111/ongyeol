// 괄감 심사자 칸에 이름이 숨어 있지 않은지(2026-12-21) — 흰 글씨 「이 선 우」(토건·임대료·입주권), 흰 글씨 평가사 이름(집건)이
// 화면엔 안 보여도 파일 안엔 남아 있었다. 이름은 지우고, 미리 서명해 둔 종이와 어긋나지 않게 (인) 위치는 그대로(이름 자리 = 전각 빈칸).
// node tests/gwal_no_reviewer_name.cjs
const fs=require('fs'),path=require('path'),zlib=require('zlib'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
function unzipEntry(buf,name){
  let e=buf.length-22;while(e>=0&&buf.readUInt32LE(e)!==0x06054b50)e--;assert(e>=0,'zip 끝 레코드');
  let p=buf.readUInt32LE(e+16);const n=buf.readUInt16LE(e+10);
  for(let i=0;i<n;i++){
    const method=buf.readUInt16LE(p+10),csize=buf.readUInt32LE(p+20),nl=buf.readUInt16LE(p+28),el=buf.readUInt16LE(p+30),cl=buf.readUInt16LE(p+32),off=buf.readUInt32LE(p+42);
    const nm=buf.slice(p+46,p+46+nl).toString('utf8');
    if(nm===name){const ds=off+30+buf.readUInt16LE(off+26)+buf.readUInt16LE(off+28);const d=buf.slice(ds,ds+csize);return method===0?d:zlib.inflateRawSync(d);}
    p+=46+nl+el+cl;
  }
  throw new Error('zip 항목 없음: '+name);
}
// 「심 사 자 …」 문단의 run별 글자
function reviewerRuns(xml){
  const ps=xml.match(/<hp:p [^>]*>(?:(?!<\/hp:p>)[\s\S])*?심 ?사 ?자(?:(?!<\/hp:p>)[\s\S])*?<\/hp:p>/g)||[];
  assert.equal(ps.length,1,'심사자 문단 1개');
  return [...ps[0].matchAll(/<hp:run [^>]*>([\s\S]*?)<\/hp:run>/g)].map(m=>[...m[1].matchAll(/<hp:t[^>]*>([\s\S]*?)<\/hp:t>/g)].map(t=>t[1]).join(''));
}
function check(label,buf,tokenOk){
  const runs=reviewerRuns(unzipEntry(buf,'Contents/section0.xml').toString('utf8'));
  assert(/^심 ?사 ?자\s+$/.test(runs[0]),label+' 첫 run = 심 사 자');
  assert(/\(인\)\s*$/.test(runs[runs.length-1]),label+' 끝 run = (인)');
  const mid=runs.slice(1,-1).join('');
  if(tokenOk&&mid.includes('{{심사자}}'))return;                        // 집건 — 앱이 전각 빈칸으로 바꿔 넣음(아래에서 확인)
  assert(!/[가-힣A-Za-z]/.test(mid),label+' 심사자 칸에 이름 없음: '+JSON.stringify(mid));
  assert.equal((mid.match(/\u3000/g)||[]).length,3,label+' 이름 자리 = 전각 빈칸 3개((인) 위치 유지)');
}
for(const f of ['템플릿/토건 괄호감정표 템플릿.hwpx','템플릿/임대료 괄호감정표 템플릿.hwpx','템플릿/입주권 2. 괄호감정표 템플릿.hwpx'])
  check(f,fs.readFileSync(path.join(root,f)));
check('템플릿/exact v2.0 괄감 템플릿(단일호수 공통).hwpx',fs.readFileSync(path.join(root,'템플릿/exact v2.0 괄감 템플릿(단일호수 공통).hwpx')),true);
// 앱에 심어 둔 틀
const ipj=fs.readFileSync(path.join(root,'입주권.html'),'utf8');
check('입주권.html GWALHO_IPJ_B64',Buffer.from(ipj.match(/GWALHO_IPJ_B64\s*=\s*"([^"]+)"/)[1],'base64'));
const jip=fs.readFileSync(path.join(root,'s3r86w8a.html'),'utf8');
check('s3r86w8a.html V2GWAL_TPL_B64',Buffer.from(jip.match(/V2GWAL_TPL_B64\s*=\s*"([^"]+)"/)[1],'base64'),true);
// 집건 — {{심사자}}에 이름(심사자·평가사)을 넣지 않는다
const line=jip.split('\n').find(l=>l.includes('v["심사자"]='));
assert(line,'집건 심사자 토큰 줄');
assert(line.includes('v["심사자"]="\\u3000 \\u3000 \\u3000";'),'집건 심사자 = 전각 빈칸 3개와 사이 빈칸(토건·입주권과 같은 (인) 자리)');
assert(!/v\["심사자"\]=[^;]*(reviewerName|appraiserName)/.test(line),'집건 심사자에 이름 변수 없음');
// 여러 호수 통합본(2026-12-28) — 이름 칸이 비면 전각 빈칸 3개, 틀의 빈칸 수로 (인)이 토건과 같은 자리에 온다
const mjs=fs.readFileSync(path.join(root,'arap_multi_hwpx.js'),'utf8');
for(const [k,v] of [['감정평가사','appraiserName'],['심사자','reviewerName']])assert(mjs.includes(`'${k}':ov.${v}||'\\u3000\\u3000\\u3000'`),'여러 호수 '+k+' 빈칸 폭');
const mr=reviewerRuns(unzipEntry(fs.readFileSync(path.join(root,'templates/jiphap_multi_res.hwpx')),'Contents/section0.xml').toString('utf8'));
assert.deepEqual(mr,['심 사 자'+' '.repeat(58),'{{심사자}}','   (인)'],'여러 호수 심사자 줄');
console.log('ok gwal_no_reviewer_name');
