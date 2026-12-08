// 한글 파일 묶을 때 쪽 나눔 문단 바로 앞의 빈 문단을 지움(arapZipTrimPB, 2026-12-08)
// 앞 쪽이 꽉 차면 빈 줄만 다음 쪽으로 넘어가 빈 쪽이 생겼음(집건 여러 호수 대상물건 표가 길 때 Ⅲ장 앞, 입주권 평가사례 절이 들어갈 때 Ⅳ장 앞).
// 공용 엔진(arap_cheonggu.js, 토건) 동작 + 집건 2벌·입주권 사본이 엔진과 같은지.
// node tests/zip_trim_pagebreak.cjs
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const root=path.join(__dirname,'..');
const context={window:{},TextEncoder,TextDecoder};vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root,'arap_cheonggu.js'),'utf8'),context);
const A=context.window.ArapCheonggu;
const P=(pb,body)=>`<hp:p id="0" paraPrIDRef="40" styleIDRef="0" pageBreak="${pb}" columnBreak="0" merged="0">${body}</hp:p>`;
const SEG='<hp:linesegarray><hp:lineseg textpos="0" vertpos="0" vertsize="1100" textheight="1100" baseline="935" spacing="880" horzpos="0" horzsize="50724" flags="393216"/></hp:linesegarray>';
const empty=P(0,'<hp:run charPrIDRef="39"/>'+SEG),emptyPB=P(1,'<hp:run charPrIDRef="39"/>'+SEG),head=P(0,'<hp:run charPrIDRef="41"><hp:t>Ⅳ. 입주권의 감정평가액</hp:t></hp:run>');
const text=P(0,'<hp:run charPrIDRef="39"><hp:t>본문</hp:t></hp:run>'+SEG),tbl=P(0,'<hp:run charPrIDRef="39"><hp:tbl id="1" rowCnt="1"></hp:tbl><hp:t/></hp:run>'+SEG);
const sec='<hs:sec>'+text+tbl+empty+empty+emptyPB+head+empty+text+'</hs:sec>';
const unzipStored=b=>{const o={};let p=0;while(p+30<=b.length&&b.readUInt32LE(p)===0x04034b50){const cs=b.readUInt32LE(p+18),nl=b.readUInt16LE(p+26),el=b.readUInt16LE(p+28);o[b.slice(p+30,p+30+nl).toString()]=b.slice(p+30+nl+el,p+30+nl+el+cs).toString();p+=30+nl+el+cs;}return o;};
const enc=s=>new TextEncoder().encode(s);
const out=unzipStored(Buffer.from(A.createZipStored([{name:'mimetype',data:enc('application/hwp+zip')},{name:'Contents/section0.xml',data:enc(sec)},{name:'Contents/header.xml',data:enc(empty+emptyPB)}])));
assert.equal(out['Contents/section0.xml'],'<hs:sec>'+text+tbl+emptyPB+head+empty+text+'</hs:sec>','쪽 나눔 앞 빈 문단 2개만 빠짐(쪽 나눔·제목·뒤 빈 줄·본문은 그대로)');
assert.equal(out['Contents/header.xml'],empty+emptyPB,'section 아닌 파일은 그대로');
assert.equal(out['mimetype'],'application/hwp+zip');
// 내용 있는 문단(글·표)은 쪽 나눔 앞이어도 그대로
const keep='<hs:sec>'+text+emptyPB+head+'</hs:sec>';
assert.equal(unzipStored(Buffer.from(A.createZipStored([{name:'Contents/section0.xml',data:enc(keep)}])))['Contents/section0.xml'],keep);
// 집건 2벌·입주권 사본 = 엔진
function grab(file,name,nth=0){const s=fs.readFileSync(path.join(root,file),'utf8');let i=-1;for(let k=0;k<=nth;k++){i=s.indexOf('function '+name+'(',i+1);assert.ok(i>=0,`${file} 에 ${name} ${nth+1}번째 없음`);}
  let d=0,k=s.indexOf('{',i);for(;;k++){if(s[k]==='{')d++;else if(s[k]==='}'&&--d===0)break;}return s.slice(i,k+1);}
const norm=s=>s.replace(/\s+/g,'');
for(const [f,n] of [['s3r86w8a.html',0],['s3r86w8a.html',1],['입주권.html',0]]){
  assert.equal(norm(grab(f,'arapZipTrimPB',n)),norm(grab('arap_cheonggu.js','arapZipTrimPB')),f+' arapZipTrimPB 사본이 엔진과 다름');
  assert.ok(norm(grab(f,'createZipStored',n)).includes('constdata=arapZipTrimPB(e.name,e.data);'),f+' createZipStored가 arapZipTrimPB를 거치지 않음');}
console.log('PASS zip_trim_pagebreak');
