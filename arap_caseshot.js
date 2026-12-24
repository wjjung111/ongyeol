/* arap_caseshot.js — 메모장에 붙여넣은 캡처를 그 건의 폴더(「받은자료…」)에 원본 그대로 저장 (window.ArapCaseShot)
 * - 처음 한 번 「📁 폴더 고르기」로 건 폴더들이 모인 상위 폴더를 고른다. 폴더를 고르기 전엔 아무것도 바꾸지 않는다(예전 메모 방식 그대로).
 * - 붙여넣기 → ① 원본을 IndexedDB 대기칸에 ② 메모엔 작은 그림 + 파일 이름만 ③ 감정서번호로 건 폴더를 찾아 파일로 저장·크기 확인
 *   → ④ 메모를 「저장됨」으로 바꾸고 대기 원본을 지운다. 어디서 멈춰도 원본은 대기칸이나 폴더 중 한 곳에 있다.
 * - 메모 한 칸: {id,type:'image',content:작은 그림,time,cf:{uid,name,s:'wait'|'ok',no}}. 어느 건인지는 cf가 아니라
 *   「지금 그 메모가 들어 있는 저장 칸」으로 본다 — 번호를 나중에 넣거나(_temp) 바꾸거나 복제해도 따라간다.
 * - 같은 번호 폴더가 여럿이거나 없으면 저장하지 않고 고르게 한다. 메모의 ✕는 메모만 지우고 폴더의 파일은 남긴다.
 * - 쓰는 곳: 토지건물.html · s3r86w8a.html(단일·여러 호수). 검증 tests/caseshot.cjs (toji-studio.html은 메모장을 숨겨서 안 붙임)
 */
(function(){
  if(window.ArapCaseShot)return;
  var KEYS=/^(tojigeonmul-memo:|(?:v2:)?appraisal-memo:)(.*)$/,PICK='arap-caseshot-pick',STD='받은자료, 공부서류 등',EV='arap-caseshot';
  var root=null,state='none',index=null,indexAt=0,why={},lastErr='',mounts=[],chain=Promise.resolve(),busy=0,lastUrl='';
  function p2(n){return (n<10?'0':'')+n;}
  function read(k){try{var a=JSON.parse(localStorage.getItem(k)||'[]');return Array.isArray(a)?a:[];}catch(e){return [];}}
  function memoKeys(){var o=[];for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&KEYS.test(k))o.push(k);}return o;}
  function picks(){try{return JSON.parse(localStorage.getItem(PICK)||'{}')||{};}catch(e){return {};}}
  // 「0N…」(숫자 0)로 잘못 적힌 폴더도 ON으로 본다. 뒤에 붙은 (설명)·-2 같은 꼬리는 뗀다
  function numOf(s){var m=/^\s*([0-9A-Za-z]{2})(\d{6})-(\d+)/.exec(String(s||''));return m?m[1].toUpperCase().replace('0N','ON')+m[2]+'-'+m[3]:'';}
  function supported(){return !!(window.showDirectoryPicker&&window.indexedDB);}

  // ── 보관함: kv(폴더 손잡이) · orig(아직 폴더에 못 넣은 원본). 테스트는 window.ArapCaseShotStore로 바꿔 끼운다
  function idb(st,mode,fn){return new Promise(function(res,rej){var r=indexedDB.open('arap-caseshot',1);
    r.onupgradeneeded=function(){r.result.createObjectStore('kv');r.result.createObjectStore('orig');};r.onerror=function(){rej(r.error);};
    r.onsuccess=function(){var db=r.result,tx=db.transaction(st,mode),q=fn(tx.objectStore(st));
      tx.oncomplete=function(){db.close();res(q&&q.result);};tx.onabort=tx.onerror=function(){db.close();rej(tx.error);};};});}
  var store=Object.assign({
    getRoot:function(){return idb('kv','readonly',function(s){return s.get('root');});},
    putRoot:function(h){return idb('kv','readwrite',function(s){return s.put(h,'root');});},
    delRoot:function(){return idb('kv','readwrite',function(s){return s.delete('root');});},
    get:function(u){return idb('orig','readonly',function(s){return s.get(u);});},
    put:function(u,b){return idb('orig','readwrite',function(s){return s.put(b,u);});},
    del:function(u){return idb('orig','readwrite',function(s){return s.delete(u);});}},window.ArapCaseShotStore||{});

  function perm(ask){
    if(!root)return Promise.resolve(false);
    var o={mode:'readwrite'},p;
    if(ask&&state==='ask'&&root.requestPermission)p=root.requestPermission(o);      // 붙여넣기·클릭 직후에 바로 불러야 허용 창이 뜬다
    else p=root.queryPermission?root.queryPermission(o):'granted';
    return Promise.resolve(p).then(function(v){state=v==='granted'?'ok':'ask';return state==='ok';},function(e){console.warn('caseshot perm',e);state='ask';return false;});
  }

  // ── 폴더 찾기 ──
  async function scan(h){var o={};for await(var en of h.entries()){if(en[1].kind!=='directory')continue;var n=numOf(en[0]);if(n)(o[n]=o[n]||[]).push(en[0]);}return o;}
  async function names(no,fresh){
    if(!index||fresh||Date.now()-indexAt>600000||!index[no]){if(!index||fresh||Date.now()-indexAt>5000){index=await scan(root);indexAt=Date.now();}}
    return index[no]||[];
  }
  // 저장할 건 폴더 하나 — 여럿이거나 없으면 null(why에 이유)
  async function caseDir(no){
    var pk=picks()[no];
    if(pk){try{return await root.getDirectoryHandle(pk);}catch(e){if(e.name!=='NotFoundError')throw e;}}   // 이름이 바뀌었으면 다시 찾는다
    var l=await names(no);
    if(l.length===1){try{return await root.getDirectoryHandle(l[0]);}catch(e){if(e.name!=='NotFoundError')throw e;l=await names(no,true);if(l.length===1)return await root.getDirectoryHandle(l[0]);}}
    why[no]={r:l.length?'multi':'none',names:l};return null;
  }
  async function recvDirs(d){var o=[];for await(var en of d.entries())if(en[1].kind==='directory'&&en[0].normalize('NFC').indexOf('받은자료')===0)o.push(en[1]);
    return o.sort(function(a,b){return (b.name===STD)-(a.name===STD)||a.name.localeCompare(b.name);});}
  async function fileIn(d,name){try{return await (await d.getFileHandle(name)).getFile();}catch(e){if(e.name==='NotFoundError')return null;throw e;}}
  // 같은 번호 폴더들(고른 폴더 먼저)의 받은자료에서 파일 찾기 — 폴더 이름이 바뀌어도 번호로 다시 찾는다
  async function findFile(no,name){
    if(!no)return null;var l=(await names(no)).slice(),pk=picks()[no];if(pk&&l.indexOf(pk)<0)l.unshift(pk);
    for(var i=0;i<l.length;i++){try{var rs=await recvDirs(await root.getDirectoryHandle(l[i]));
      for(var j=0;j<rs.length;j++){var f=await fileIn(rs[j],name);if(f&&f.size)return f;}}catch(e){if(e.name!=='NotFoundError')throw e;index=null;}}
    return null;
  }
  // 남의 파일을 덮지 않는다: 같은 이름·같은 크기 = 이미 저장된 것, 크기가 다르면 다른 이름으로
  async function write(d,name,blob){
    var f=await fileIn(d,name);
    if(f&&f.size===blob.size)return name;
    if(f&&f.size)name=name.replace(/(\.\w+)$/,'_'+Math.random().toString(36).slice(2,6)+'$1');
    var h=await d.getFileHandle(name,{create:true}),w=await h.createWritable();
    await w.write(blob);await w.close();
    var g=await h.getFile();if(g.size!==blob.size)throw new Error('저장된 파일 크기가 다름');
    return name;
  }

  function tell(k){try{window.dispatchEvent(new CustomEvent(EV,{detail:{key:k}}));}catch(e){console.error('caseshot event',e);}}
  // 그 캡처가 든 모든 메모(복제본 포함)를 고친다 — 목록은 쓰기 직전에 다시 읽는다
  function patch(uid,props){memoKeys().forEach(function(k){var l=read(k),hit=false;
    l.forEach(function(n){if(n&&n.cf&&n.cf.uid===uid){Object.assign(n.cf,props);hit=true;}});
    if(hit){localStorage.setItem(k,JSON.stringify(l));tell(k);}});}
  function waiting(){var o=[];memoKeys().forEach(function(k){read(k).forEach(function(n){if(n&&n.cf&&n.cf.s==='wait')o.push({key:k,id:KEYS.exec(k)[2],cf:n.cf});});});return o;}

  async function run(){
    if(!root||!(await perm(false)))return;
    why={};lastErr='';var done={},w=waiting();
    for(var i=0;i<w.length;i++){var it=w[i],no=numOf(it.id);if(!no||done[it.cf.uid]||why[no])continue;
      try{
        var blob=await store.get(it.cf.uid);
        if(!blob){if(await findFile(no,it.cf.name)){patch(it.cf.uid,{s:'ok',no:no});done[it.cf.uid]=1;}continue;}   // 다른 창이 이미 넣었거나 다른 PC의 대기분
        var d=await caseDir(no);if(!d)continue;
        var r=(await recvDirs(d))[0]||await d.getDirectoryHandle(STD,{create:true});
        var name=await write(r,it.cf.name,blob);
        patch(it.cf.uid,{s:'ok',no:no,name:name});done[it.cf.uid]=1;
        await store.del(it.cf.uid);
      }catch(e){console.error('caseshot save',e);lastErr=e.name==='NotFoundError'?'폴더를 찾지 못함(드라이브 연결 확인)':String(e&&e.message||e);index=null;
        if(e.name==='NotAllowedError'){state='ask';break;}}
    }
  }
  function flush(){
    chain=chain.then(function(){busy++;refresh();
      return navigator.locks?navigator.locks.request('arap-caseshot',run):run();})
      .catch(function(e){console.error('caseshot flush',e);lastErr=String(e&&e.message||e);})
      .then(function(){busy--;refresh();});
    return chain;
  }

  // 카드에 보일 작은 그림(폭 200, 위쪽부터) — 저장공간·GitHub 백업엔 이것만 들어간다
  async function thumb(file){var im=await createImageBitmap(file),s=Math.min(1,200/im.width),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(im.width*s));c.height=Math.max(1,Math.min(260,Math.round(im.height*s)));
    var x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,im.width*s,im.height*s);im.close();return c.toDataURL('image/jpeg',0.55);}
  /* 붙여넣기. add(note)는 메모 목록에 넣고 저장(실패하면 false). 돌려주는 값 false = 이 기능을 못 쓰니 예전 방식으로 저장할 것 */
  async function capture(file,add){
    if(!root||!file)return false;
    var ok=perm(true),note;                                    // 기다리기 전에 먼저(허용 창)
    try{
      var uid=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2),d=new Date();
      var ext={'image/jpeg':'jpg','image/webp':'webp','image/gif':'gif','image/bmp':'bmp'}[file.type]||'png';
      var name='capture_'+d.getFullYear()+p2(d.getMonth()+1)+p2(d.getDate())+'_'+p2(d.getHours())+p2(d.getMinutes())+p2(d.getSeconds())+'_'+uid.slice(0,4)+'.'+ext;
      var th=await thumb(file);
      await store.put(uid,new Blob([await file.arrayBuffer()],{type:file.type}));
      note={id:Date.now(),type:'image',content:th,time:d.toLocaleString('ko-KR'),cf:{uid:uid,name:name,s:'wait'}};
    }catch(e){console.error('caseshot capture',e);return false;}
    if(add(note)===false){refresh();return true;}
    ok.then(flush);
    return true;
  }
  // 원본 보기 → {url} 또는 {err}
  async function open(n){
    try{var b=await store.get(n.cf.uid);
      if(!b){if(!root)return {err:'건 폴더를 아직 고르지 않아 작은 그림만 보입니다.'};
        if(!(await perm(true))){refresh();return {err:'폴더 허용이 필요해 작은 그림만 보입니다.'};}
        b=await findFile(n.cf.no||'',n.cf.name);}
      if(!b)return {err:'원본 파일을 찾지 못했습니다: '+n.cf.name};
      if(lastUrl)URL.revokeObjectURL(lastUrl);lastUrl=URL.createObjectURL(b);return {url:lastUrl};
    }catch(e){console.error('caseshot open',e);return {err:'원본을 열지 못했습니다('+(e.message||e)+')'};}
  }
  function canDelete(n){return !(n&&n.cf&&n.cf.s==='wait')||confirm('아직 건 폴더에 저장되지 않은 캡처입니다. 지우면 되돌릴 수 없습니다. 지울까요?');}
  // 메모에서 지운 뒤: 아무 메모·휴지통에도 안 남은 대기 원본만 버린다
  function removed(n){if(!n||!n.cf)return;var u=n.cf.uid;
    for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if((KEYS.test(k)||/trash$/.test(k))&&(localStorage.getItem(k)||'').indexOf(u)>=0)return;}
    store.del(u).then(refresh,function(e){console.warn('caseshot drop',e);});}
  function label(n){return !n||!n.cf?'':n.cf.s==='ok'?'📁 폴더에 저장됨':'⏳ 폴더에 미저장';}

  async function pick(){
    var h;try{h=await window.showDirectoryPicker({mode:'readwrite',id:'arapcase'});}catch(e){if(e.name!=='AbortError'){console.error(e);alert('폴더를 열지 못했습니다: '+(e.message||e));}return;}
    var ix=await scan(h),cnt=Object.keys(ix).length;
    if(!cnt){alert('감정서번호로 시작하는 폴더가 없습니다.\n건 폴더 하나가 아니라, 건 폴더들이 모여 있는 상위 폴더를 골라 주세요.');return;}
    await store.putRoot(h);root=h;index=ix;indexAt=Date.now();state='ok';
    if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(function(){});
    return flush();
  }
  function setPick(no,name){var p=picks();p[no]=name;localStorage.setItem(PICK,JSON.stringify(p));return flush();}
  async function pickCase(no){
    try{var h=await window.showDirectoryPicker({mode:'readwrite',id:'arapcase1',startIn:root}),p=await root.resolve(h);
      if(!p||!p.length){alert('처음에 고른 상위 폴더 안의 건 폴더를 골라 주세요.');return;}return setPick(no,p[0]);
    }catch(e){if(e.name!=='AbortError'){console.error(e);alert('폴더를 열지 못했습니다: '+(e.message||e));}}
  }
  function off(){if(waiting().length&&!confirm('아직 폴더에 저장되지 않은 캡처가 있습니다. 그래도 끌까요?\n(다시 폴더를 고르면 이어서 저장합니다)'))return;
    return store.delRoot().then(function(){root=null;state='none';index=null;why={};refresh();});}

  // ── 화면 ── mount(el,메모 저장 칸 이름): 입력칸 아래 안내 줄 / badge(el): 접었을 때 「미저장 n장」
  function el(t,txt,cls){var e=document.createElement(t);if(txt)e.textContent=txt;if(cls)e.className=cls;return e;}
  function btn(txt,fn){var b=el('button',txt);b.type='button';b.style.cssText='border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:4px;padding:1px 7px;font-size:11px;cursor:pointer;font-family:inherit;';
    b.onclick=function(e){e.stopPropagation();fn();};return b;}
  function draw(m){
    var w=waiting(),e=m.el;e.textContent='';
    if(m.badge){e.style.cssText='color:#b45309;font-weight:600;white-space:nowrap;';if(w.length)e.textContent='⚠ 폴더에 미저장 캡처 '+w.length+'장';return;}
    if(!supported()&&!window.ArapCaseShotStore)return;
    e.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin-top:4px;font-size:11px;color:#64748b;line-height:1.5;';
    var id=(KEYS.exec(m.key)||[])[2]||'',no=numOf(id),mine=w.filter(function(x){return x.key===m.key;}).length,say=function(t,red){var s=el('span',t,'caseshot-st');if(red)s.style.color='#b45309';e.appendChild(s);};
    if(state==='none'){say(w.length?'⚠ 미저장 캡처 '+w.length+'장':'📁 캡처를 건 폴더에 저장하려면',!!w.length);e.appendChild(btn('폴더 고르기',pick));return;}
    if(state==='ask'){say('📁 폴더 허용이 풀렸어요'+(w.length?' · 미저장 '+w.length+'장':''),true);e.appendChild(btn('허용',function(){perm(true).then(flush);}));return;}
    if(busy&&w.length){say('📁 저장 중…');return;}
    if(!w.length){say('📁 캡처는 건 폴더 받은자료에 저장');e.appendChild(btn('바꾸기',pick));e.appendChild(btn('끄기',off));return;}
    say('⚠ 미저장 '+w.length+'장'+(mine<w.length?'(이 건 '+mine+'장)':''),true);
    var y=mine&&why[no];
    if(mine&&!no)say('접수번호를 넣고 💾 저장하면 폴더에 들어가요');
    else if(y&&y.r==='multi'){say('같은 번호 폴더가 '+y.names.length+'개 — 고르세요');
      var s=el('select');s.style.cssText='max-width:100%;font-size:11px;';s.appendChild(new Option('폴더 선택',''));y.names.forEach(function(n){s.appendChild(new Option(n,n));});s.onchange=function(){if(s.value)setPick(no,s.value);};e.appendChild(s);}
    else if(y){say(no+' 폴더가 없어요');e.appendChild(btn('폴더 지정',function(){pickCase(no);}));}
    else if(lastErr)say(lastErr);
    e.appendChild(btn('다시 저장',function(){index=null;flush();}));
  }
  function refresh(){mounts=mounts.filter(function(m){return m.el.isConnected;});mounts.forEach(function(m){try{draw(m);}catch(e){console.error('caseshot draw',e);}});}
  function mount(e,key,badge){var m=e.__cs;if(m&&m.key===key&&mounts.indexOf(m)>=0)return;if(!m)m=e.__cs={el:e,badge:!!badge};m.key=key;if(mounts.indexOf(m)<0)mounts.push(m);draw(m);}

  var ready=store.getRoot().then(function(h){if(!h)return;root=h;return perm(false).then(function(ok){refresh();if(ok&&waiting().length)return flush();});})
    .catch(function(e){console.error('caseshot load',e);});
  window.ArapCaseShot={ready:ready,active:function(){return !!root;},capture:capture,open:open,flush:flush,refresh:refresh,mount:mount,badge:function(e){mount(e,'',true);},
    canDelete:canDelete,removed:removed,label:label,pick:pick,off:off,setPick:setPick,numOf:numOf,waiting:waiting,state:function(){return state;},EV:EV};
})();
