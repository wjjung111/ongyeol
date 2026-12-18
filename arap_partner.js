/*
 * Ongyeol — 파트너법인 단가·총액 비교 (window.ArapPartner) — 2026-12-07
 * 시산가액 옆에서 같은 물건을 함께 평가하는 파트너법인(예: 중앙)의 단가를 넣으면
 *   파트너 금액 = 파트너 단가 × 우리 면적, 온결/파트너 = 우리 단가 ÷ 파트너 단가(합계 줄은 총액끼리)
 * 를 줄마다 보여 준다. 서류(한글)에는 나가지 않는 화면 전용 — 평가사 참고용.
 *   · rows  = [{key, label, sub, size, unit, amount}]  (우리 쪽 값 — 앱이 시산가액 표에서 만들어 줌)
 *   · state = {name:'중앙', u:{줄키:'27600000'}, a:{줄키:'7170480000'}}  — 건별 저장(토건 PARTNER, 집건 ov.partner)
 *       a(파트너 금액 직접)를 넣으면 단가 × 면적 대신 그 금액을 쓴다(파트너가 총액만 알려 줄 때)
 *   · 파트너 이름은 마지막에 쓴 이름을 기억(localStorage arap-partner-name) — 새 건 기본값
 *   · opts.avg — 평균 열((온결 금액 + 파트너 금액) ÷ 2, 줄·합계) — 토건 4번 탭(2026-12-18 사용자 「총액평균도」)
 *   · 총액 줄(rows[].mode='amount', auto=앞 탭 파트너 금액 합계) — 단가 칸 없이 파트너 금액만, 비율은 총액끼리(토건 4번 탭)
 * 쓰는 곳: 토지건물.html 2-1 「시산가액」 카드 · 3 건물평가(층별) · 4 평가액 결정(총액)(mount) · s3r86w8a.html 단일 「시산가액 결정」·여러 호수 「감정평가액 결정」(Panel)
 * 모양: arap_app.css .ptn-* · 검증: tests/partner_compare.cjs
 */
(function(){
'use strict';
var NAME_KEY='arap-partner-name';
function num(v){var x=Number(String(v==null?'':v).replace(/[^\d.\-]/g,''));return isFinite(x)?x:0;}
function digits(v){return String(v==null?'':v).replace(/[^\d.]/g,'');}
function comma(x){if(!isFinite(x)||!x)return'';var n=Math.round(x),s=String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g,',');return (n<0?'-':'')+s;}
function area(x){if(!isFinite(x)||!x)return'';var s=String(Math.round(x*10000)/10000).split('.');s[0]=s[0].replace(/\B(?=(\d{3})+(?!\d))/g,',');return s.join('.');}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function lastName(){try{return localStorage.getItem(NAME_KEY)||'';}catch(e){return '';}}
function rememberName(n){try{if(String(n||'').trim())localStorage.setItem(NAME_KEY,String(n).trim());}catch(e){}}
function norm(st){st=(st&&typeof st==='object')?st:{};return {name:st.name!=null?String(st.name):lastName(),u:st.u||{},a:st.a||{}};}
function nameOf(st){var n=String((st&&st.name)||'').trim();return n||'파트너';}

// 비교 계산 — 줄마다 파트너 단가·금액·비율, 합계(파트너 값이 있는 줄만 더한 우리 금액과 비교)
function calc(rows,st){
  st=norm(st);
  var out=[],oursSum=0,ptnSum=0,oursCmp=0,sizeSum=0,sizeCmp=0,filled=0;
  (rows||[]).forEach(function(r){
    var k=String(r.key),am=r.mode==='amount',pu=am?0:num(st.u[k]),paIn=num(st.a[k]),size=num(r.size),unit=num(r.unit),amt=num(r.amount),auto=num(r.auto);
    // 총액 줄(mode 'amount', 토건 4번 탭) — 파트너 금액을 바로 넣고(비우면 앞 탭에서 넣은 파트너 금액 합계 = auto), 비율은 총액끼리
    var pa=paIn>0?paIn:(pu>0&&size>0?Math.round(pu*size):(am&&auto>0?auto:0)),paAuto=am&&!(paIn>0)&&auto>0;
    var puEff=pu>0?pu:(pa>0&&size>0?pa/size:0);
    var ru=(unit>0&&puEff>0)?unit/puEff:null,ra=(amt>0&&pa>0)?amt/pa:null;
    oursSum+=amt;sizeSum+=size;
    if(pa>0){ptnSum+=pa;oursCmp+=amt;sizeCmp+=size;filled++;}
    out.push({key:k,label:r.label,sub:r.sub||'',size:size,unit:unit,amount:amt,pu:pu,puEff:puEff,pa:pa,paDirect:paIn>0,paAuto:paAuto,amountMode:am,unitText:r.unitText||'',ru:ru,ra:ra,rr:am?ra:(ru!=null?ru:ra),avg:(amt>0&&pa>0)?(amt+pa)/2:null});   // rr = 줄 비율(단가끼리, 엑셀과 같은 방식 — 총액 끝자리 처리 영향 없음)
  });
  var total={sizeCmp:sizeCmp,size:sizeSum,amount:oursSum,pa:ptnSum,amountCmp:oursCmp,filled:filled,ra:(oursCmp>0&&ptnSum>0)?oursCmp/ptnSum:null,partial:filled>0&&filled<out.length};
  total.avg=(oursCmp>0&&ptnSum>0)?(oursCmp+ptnSum)/2:null;   // 온결·파트너 총액 평균(파트너 값이 있는 줄끼리) — 토건 4번 탭(opts.avg)
  return {rows:out,total:total,name:nameOf(st)};
}
// 비율 표시 — 0.963768 (−3.6%)
function ratioText(r){if(r==null)return '';return r.toFixed(6);}
function diffText(r){if(r==null)return '';var p=(r-1)*100;return (p>0?'+':p<0?'−':'±')+Math.abs(p).toFixed(1)+'%';}
function diffCls(r){if(r==null)return '';var p=Math.abs(r-1)*100;return p>=10?'ptn-far':p>=5?'ptn-mid':'ptn-near';}
// 요약 한 줄(접은 제목 옆) — 「중앙 대비 총액 0.9637 (−3.6%)」 · 한 줄짜리면 단가도(총액은 끝자리 처리로 조금 다를 수 있음)
function summary(res){
  var t=res.total;if(!t.filled)return '';
  var one=res.rows.length===1&&res.rows[0].ru!=null&&!res.rows[0].amountMode?'단가 '+res.rows[0].ru.toFixed(4)+' ('+diffText(res.rows[0].ru)+') · ':'';
  return res.name+' 대비 '+(t.partial?'(입력한 줄) ':'')+one+'총액 '+t.ra.toFixed(4)+' ('+diffText(t.ra)+')';
}

// ── 토건(일반 HTML) — el 안에 표를 그린다. 입력 중인 칸은 다시 그려도 커서 유지 ──
function tableHtml(res,st,opts){
  opts=opts||{};var nm=esc(res.name),us=esc(opts.ours||'온결');
  var h='<div class="ptn-head"><label>파트너법인 <input type="text" class="ptn-name" data-ptn="name" value="'+esc(st.name)+'" placeholder="예: 중앙"></label>'
    +'<span class="ptn-note">'+esc(opts.note||'단가를 넣으면 금액 = 단가 × 면적. 총액만 받았으면 금액 칸에 바로(그 줄 단가는 금액 ÷ 면적). 서류엔 안 나감')+'</span></div>';
  h+='<div class="ptn-tw"><table class="ptn-tbl"><thead><tr><th rowspan="2">'+esc(opts.keyHead||'구분')+'</th><th rowspan="2">면적(㎡)</th>'
    +'<th colspan="2">'+us+'</th><th colspan="2">'+nm+'</th>'+(opts.avg?'<th rowspan="2">평균(원)<small class="ptn-th-sub">('+us+' + '+nm+') ÷ 2</small></th>':'')+'<th rowspan="2">'+us+'/'+nm+'</th></tr>'
    +'<tr><th>단가(원/㎡)</th><th>금액(원)</th><th>단가(원/㎡)</th><th>금액(원)</th></tr></thead><tbody>';
  res.rows.forEach(function(r){
    var k=esc(r.key);
    h+='<tr><td class="ptn-lb">'+esc(r.label)+(r.sub?'<small>'+esc(r.sub)+'</small>':'')+'</td>'
      +'<td class="ptn-n">'+area(r.size)+'</td><td class="ptn-n">'+(r.unitText?esc(r.unitText):comma(r.unit))+'</td><td class="ptn-n ptn-ours">'+comma(r.amount)+'</td>';
    if(r.amountMode){   // 총액 줄: 파트너 단가 = 금액 ÷ 면적(글자), 금액 칸 = 입력(비우면 앞 탭 합계가 자동으로)
      h+='<td class="ptn-n">'+(r.unitText?'-':comma(r.puEff))+'</td>'   // 우리 단가가 「외」·「-」(필지·층마다 다름)면 파트너도 평균 단가 대신 「-」
        +'<td class="ptn-in'+(r.paAuto?' ptn-auto':'')+'"><input type="text" data-comma data-ptn="a" data-k="'+k+'" value="'+comma(r.pa)+'" placeholder="파트너 총액"'
        +' title="'+(r.paAuto?'앞 탭에서 넣은 파트너 금액 합계(자동) — 고쳐 쓰면 그 값, 비우면 다시 자동':'파트너 총액')+'" aria-label="'+nm+' 금액 '+esc(r.label)+'">'+(r.paAuto?'<small>앞 탭 합계(자동)</small>':'')+'</td>'
        +(opts.avg?'<td class="ptn-n ptn-avg">'+(r.avg!=null?comma(r.avg):'')+'</td>':'')
        +'<td class="ptn-n ptn-r '+diffCls(r.rr)+'">'+(r.rr!=null?ratioText(r.rr)+'<small>'+diffText(r.rr)+'</small>':'')+'</td></tr>';
      return;}
    h+='<td class="ptn-in"><input type="text" data-comma data-ptn="u" data-k="'+k+'" value="'+comma(r.pu)+'" placeholder="'+(r.paDirect?comma(r.puEff):'단가')+'" aria-label="'+nm+' 단가 '+esc(r.label)+'"></td>'
      +(r.pu>0?'<td class="ptn-n ptn-ours ptn-pa">'+comma(r.pa)+'</td>'   // 단가를 넣었으면 금액 = 단가 × 면적(글자), 안 넣었으면 총액 직접 칸
        :'<td class="ptn-in"><input type="text" data-comma data-ptn="a" data-k="'+k+'" value="'+(r.paDirect?comma(r.pa):'')+'" placeholder="금액(총액만 받았을 때)" aria-label="'+nm+' 금액 '+esc(r.label)+'"></td>')
      +(opts.avg?'<td class="ptn-n ptn-avg">'+(r.avg!=null?comma(r.avg):'')+'</td>':'')
      +'<td class="ptn-n ptn-r '+diffCls(r.rr)+'">'+(r.rr!=null?ratioText(r.rr)+'<small>'+diffText(r.rr)+'</small>':'')+'</td></tr>';
  });
  if(res.rows.length>1){var t=res.total;
    h+='<tr class="ptn-sum"><td class="ptn-lb">합계'+(t.partial?'<small>입력한 줄만 비교</small>':'')+'</td><td class="ptn-n">'+area(t.partial?t.sizeCmp:t.size)+'</td><td></td><td class="ptn-n ptn-ours">'+comma(t.partial?t.amountCmp:t.amount)+'</td>'
      +'<td></td><td class="ptn-n">'+comma(t.pa)+'</td>'+(opts.avg?'<td class="ptn-n ptn-avg">'+(t.avg!=null?comma(t.avg):'')+'</td>':'')+'<td class="ptn-n ptn-r '+diffCls(t.ra)+'">'+(t.ra!=null?ratioText(t.ra)+'<small>'+diffText(t.ra)+'</small>':'')+'</td></tr>';}
  return h+'</tbody></table></div>';
}
// mount(el, rows, getState, onChange) — onChange(newState)를 부르면 앱이 저장하고 다시 mount
function mount(el,rows,st,onChange,opts){
  if(!el)return;st=norm(st);
  var res=calc(rows,st),ae=document.activeElement,keep=null;
  if(ae&&el.contains(ae)&&ae.dataset&&ae.dataset.ptn)keep={p:ae.dataset.ptn,k:ae.dataset.k||'',s:ae.selectionStart,e:ae.selectionEnd,v:ae.value};
  el.innerHTML=rows&&rows.length?tableHtml(res,st,opts):'<div class="ptn-note">시산가액이 계산되면 비교 표가 나옵니다.</div>';
  if(keep){var q='[data-ptn="'+keep.p+'"]'+(keep.k?'[data-k="'+keep.k.replace(/"/g,'')+'"]':''),inp=el.querySelector(q);
    if(inp){inp.value=keep.v;inp.focus();try{inp.setSelectionRange(keep.s,keep.e);}catch(e){}}}
  if(!el._ptnBound){el._ptnBound=true;
    // 숫자 칸은 칠 때마다, 이름 칸은 다 쓰고 나갈 때(change) — 한글 조합 중에 표를 다시 그리면 글자가 깨짐
    var on=function(e){var t=e.target,p=t&&t.dataset&&t.dataset.ptn;if(!p||!el._ptn)return;
      if((p==='name')!==(e.type==='change'))return;
      var s=norm(el._ptn.st);s={name:s.name,u:Object.assign({},s.u),a:Object.assign({},s.a)};
      if(p==='name'){s.name=t.value;rememberName(t.value);}
      else{var box=p==='u'?s.u:s.a,v=digits(t.value);if(v)box[t.dataset.k]=v;else delete box[t.dataset.k];}
      el._ptn.on(s);};
    el.addEventListener('input',on);el.addEventListener('change',on);}
  el._ptn={st:st,on:onChange};
  return res;
}

// ── 집건(React) — <ArapPartner.Panel rows value onChange ours keyHead/> ──
function Panel(props){
  var R=window.React,h=R.createElement;
  var st=norm(props.value),res=calc(props.rows,st),nm=res.name,us=props.ours||'온결';
  var hasAny=res.total.filled>0;
  var o0=R.useState(hasAny),open=o0[0],setOpen=o0[1];
  function set(p,k,v){var s={name:st.name,u:Object.assign({},st.u),a:Object.assign({},st.a)};
    if(p==='name'){s.name=v;rememberName(v);}else{var box=p==='u'?s.u:s.a,d=digits(v);if(d)box[k]=d;else delete box[k];}
    props.onChange(s);}
  var sum=summary(res);
  var head=h('div',{className:'ptn-sumline',onClick:function(){setOpen(!open);},role:'button','aria-expanded':open},
    h('b',null,(open?'▾ ':'▸ ')+'🤝 파트너법인 비교'),sum?h('span',{className:'ptn-badge '+diffCls(res.total.ra)},sum):h('span',{className:'ptn-note'},'파트너 단가를 넣으면 단가·총액 비율'));
  if(!open)return h('div',{className:'ptn-box'},head);
  var rowsEl=res.rows.map(function(r){
    return h('tr',{key:r.key},
      h('td',{className:'ptn-lb'},r.label,r.sub?h('small',null,r.sub):null),
      h('td',{className:'ptn-n'},area(r.size)),h('td',{className:'ptn-n'},comma(r.unit)),h('td',{className:'ptn-n ptn-ours'},comma(r.amount)),
      h('td',{className:'ptn-in'},h('input',{type:'text','data-comma':'','data-ptn':'u','data-k':r.key,value:comma(r.pu),placeholder:r.paDirect?comma(r.puEff):'단가','aria-label':nm+' 단가 '+r.label,onChange:function(e){set('u',r.key,e.target.value);}})),
      r.pu>0?h('td',{className:'ptn-n ptn-ours ptn-pa'},comma(r.pa))
        :h('td',{className:'ptn-in'},h('input',{type:'text','data-comma':'','data-ptn':'a','data-k':r.key,value:r.paDirect?comma(r.pa):'',placeholder:'금액(총액만 받았을 때)','aria-label':nm+' 금액 '+r.label,onChange:function(e){set('a',r.key,e.target.value);}})),
      h('td',{className:'ptn-n ptn-r '+diffCls(r.rr)},r.rr!=null?[ratioText(r.rr),h('small',{key:'d'},diffText(r.rr))]:null));
  });
  if(res.rows.length>1){var t=res.total;
    rowsEl.push(h('tr',{key:'_sum',className:'ptn-sum'},
      h('td',{className:'ptn-lb'},'합계',t.partial?h('small',null,'입력한 줄만 비교'):null),h('td',{className:'ptn-n'},area(t.partial?t.sizeCmp:t.size)),h('td',null),
      h('td',{className:'ptn-n ptn-ours'},comma(t.partial?t.amountCmp:t.amount)),h('td',null),h('td',{className:'ptn-n'},comma(t.pa)),
      h('td',{className:'ptn-n ptn-r '+diffCls(t.ra)},t.ra!=null?[ratioText(t.ra),h('small',{key:'d'},diffText(t.ra))]:null)));}
  return h('div',{className:'ptn-box open'},head,
    h('div',{className:'ptn-head'},h('label',null,'파트너법인 ',h('input',{type:'text',className:'ptn-name','data-ptn':'name',value:st.name,placeholder:'예: 중앙',onChange:function(e){set('name','',e.target.value);}})),
      h('span',{className:'ptn-note'},'단가를 넣으면 금액 = 단가 × 면적. 총액만 받았으면 금액 칸에 바로. 서류엔 안 나감')),
    h('div',{className:'ptn-tw'},h('table',{className:'ptn-tbl'},
      h('thead',null,
        h('tr',null,h('th',{rowSpan:2},props.keyHead||'기호'),h('th',{rowSpan:2},'면적(㎡)'),h('th',{colSpan:2},us),h('th',{colSpan:2},nm),h('th',{rowSpan:2},us+'/'+nm)),
        h('tr',null,h('th',null,'단가(원/㎡)'),h('th',null,'금액(원)'),h('th',null,'단가(원/㎡)'),h('th',null,'금액(원)'))),
      h('tbody',null,rowsEl))));
}

window.ArapPartner={calc:calc,mount:mount,Panel:Panel,summary:summary,norm:norm,diffText:diffText,ratioText:ratioText,lastName:lastName};
})();
