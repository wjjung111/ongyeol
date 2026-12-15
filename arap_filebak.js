/* arap_filebak.js — 저장건 「백업 파일」 내려받기 / 불러오기 (window.ArapFileBak)
 * - GitHub 자동 백업(arap_sync.js)과 별개의 두 번째 백업. 파일 하나(.json)를 받아 구글 드라이브 등에 직접 넣어 두는 용도.
 * - 이 주소(집합건물·입주권·토지건물·위치도 공용 저장공간)의 저장건·메모·목록·이전 버전·휴지통을 한 파일에 담는다.
 *   토큰·API 키·접속코드 통과값·사용기록 대기줄·다시 받으면 되는 임시 칸·내장 템플릿 캐시는 담지 않는다(SKIP).
 * - 불러오기: 파일에만 있는 것은 그대로 들여오고, 목록은 번호별로 합친다. 양쪽에 다 있고 내용이 다른 건은 물어본 뒤
 *   「파일 내용으로 바꾸기 / 지금 것 유지」. 지금 저장공간에만 있는 건은 건드리지 않는다(지우지 않음).
 * - 화면: ArapFileBak.mount(el) — 순수 DOM 한 줄. 집건(단일·여러 호수)·입주권은 React ref로, 토건은 #syncBar 아래에 붙인다.
 * - 백업 폴더(2026-11-12): 「📁 백업 폴더 고르기」로 PC 폴더(구글 드라이브 데스크톱 폴더 등)를 한 번 지정하면 그 폴더에 바로 쓴다.
 *   파일 이름은 하루에 하나 `ongyeol_backup_YYYYMMDD.json`(그날 것은 덮어씀 → 날짜별로 남음). 저장건·메모가 바뀌면 1분 뒤 자동으로 쓴다.
 *   폴더 손잡이는 IndexedDB(arap-filebak)에 둔다 — 크롬 기록을 지우면 폴더만 다시 고르면 된다. 웹 화면은 폴더 경로를 글자로 받을 수 없어 고르기 창이 필요.
 * 검증 tests/filebak.cjs
 */
(function(){
  if(window.ArapFileBak)return;
  var LAST_KEY='arap-filebak-last',WARN_DAYS=7;
  var SKIP=[/^arap-gh-/,/api-key/i,/^exact-vworld-key$/,/^arap-access/,/^arap-usage/,/^arap-filebak-/,/^arap-link/,
    /^arm-jb-(rates|prep)-v\d+$/,/^tj-rone-/,/^appraisal-tpl-(nr-)?docx/];
  var LIST=/case-list$|^tojigeonmul-list$/;          // 건 목록(배열, 항목마다 id) — 번호별로 합친다
  var CASE=/(^|[:-])case:/;                             // 건 본문
  function skip(k){return SKIP.some(function(r){return r.test(k);});}
  function get(k){try{return localStorage.getItem(k);}catch(e){return null;}}
  function set(k,v){try{localStorage.setItem(k,v);return true;}catch(e){console.error('filebak set',k,e);return false;}}
  function arr(s){try{var a=JSON.parse(s||'[]');return Array.isArray(a)?a:null;}catch(e){return null;}}
  function p2(n){return (n<10?'0':'')+n;}

  // 지금 저장공간 → 백업 객체
  function collect(){
    var data={},cases=0;
    try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k==null||skip(k))continue;
      var v=localStorage.getItem(k);if(v==null)continue;data[k]=v;if(CASE.test(k))cases++;}}catch(e){console.error('filebak collect',e);}
    return {app:'ongyeol-backup',ver:1,savedAt:new Date().toISOString(),cases:cases,data:data};
  }
  function fileName(d){d=d||new Date();
    return 'ongyeol_backup_'+d.getFullYear()+p2(d.getMonth()+1)+p2(d.getDate())+'_'+p2(d.getHours())+p2(d.getMinutes())+'.json';}
  function download(){
    var snap=collect();
    var blob=new Blob([JSON.stringify(snap)],{type:'application/json'});
    var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fileName();
    document.body.appendChild(a);a.click();
    setTimeout(function(){try{URL.revokeObjectURL(a.href);a.remove();}catch(e){}},1500);
    set(LAST_KEY,String(Date.now()));refresh();
    return snap;
  }

  // ── 백업 폴더 ── dirState: none(안 고름) / ok(쓸 수 있음) / ask(권한이 풀림 — 버튼을 눌러야 다시 허용 창이 뜸)
  var dirHandle=null,dirState='none',autoTimer=null,lastErr='';
  var AUTO=/(^|[:-])case:|case-list$|^tojigeonmul-list$|memo:/;      // 이 칸이 바뀌면 자동 백업 예약
  function canDir(){return !!(window.showDirectoryPicker&&window.indexedDB);}
  function idb(mode,fn){return new Promise(function(res,rej){var r=indexedDB.open('arap-filebak',1);
    r.onupgradeneeded=function(){r.result.createObjectStore('kv');};r.onerror=function(){rej(r.error);};
    r.onsuccess=function(){var db=r.result,tx=db.transaction('kv',mode),rq=fn(tx.objectStore('kv'));
      tx.oncomplete=function(){db.close();res(rq&&rq.result);};tx.onerror=function(){db.close();rej(tx.error);};};});}
  // 폴더 손잡이 보관 — 기본 IndexedDB. 테스트는 window.ArapFileBakStore({get,put,del})로 바꿔 끼운다
  //  (리눅스 헤드리스 크롬은 IndexedDB에서 OPFS 손잡이를 꺼낼 때 브라우저가 죽어서 실제 경로로는 새로고침을 못 본다)
  var store=window.ArapFileBakStore||{
    get:function(){return idb('readonly',function(st){return st.get('dir');});},
    put:function(h){return idb('readwrite',function(st){return st.put(h,'dir');});},
    del:function(){return idb('readwrite',function(st){return st.delete('dir');});}};
  function perm(ask){
    if(!dirHandle)return Promise.resolve(false);
    var o={mode:'readwrite'};
    return Promise.resolve(dirHandle.queryPermission?dirHandle.queryPermission(o):'granted').then(function(p){
      if(p==='granted')return true;
      if(ask&&dirHandle.requestPermission)return dirHandle.requestPermission(o).then(function(p2){return p2==='granted';});
      return false;
    }).then(function(ok){dirState=ok?'ok':'ask';return ok;});
  }
  function dayName(d){d=d||new Date();return 'ongyeol_backup_'+d.getFullYear()+p2(d.getMonth()+1)+p2(d.getDate())+'.json';}
  // 폴더에 오늘 날짜 파일로 쓴다(그날 것은 덮어씀)
  function writeDir(){
    var snap=collect();
    return dirHandle.getFileHandle(dayName(),{create:true}).then(function(fh){return fh.createWritable();})
      .then(function(w){return w.write(JSON.stringify(snap)).then(function(){return w.close();});})
      .then(function(){lastErr='';set(LAST_KEY,String(Date.now()));refresh();return snap;});
  }
  function pickDir(){
    return window.showDirectoryPicker({mode:'readwrite',id:'arapbak'}).then(function(h){dirHandle=h;dirState='ok';
      return store.put(h);}).then(function(){return writeDir();});
  }
  function forgetDir(){dirHandle=null;dirState='none';clearTimeout(autoTimer);
    return store.del().then(refresh,refresh);}
  function loadDir(){
    if(!canDir())return Promise.resolve();
    return store.get().then(function(h){if(!h)return;dirHandle=h;return perm(false);})
      .then(refresh,function(e){console.error('filebak loadDir',e);});
  }
  // 「지금 백업」 — 폴더가 있으면 폴더에(권한이 풀렸으면 허용 창), 없으면 내려받기
  function backupNow(){
    if(!dirHandle){download();return Promise.resolve('download');}
    return perm(true).then(function(ok){if(!ok){refresh();alert('백업 폴더에 쓸 권한을 받지 못했습니다. 허용 창에서 「허용」을 눌러 주세요.');return 'denied';}
      return writeDir().then(function(){return 'dir';});})
      .catch(function(e){console.error('filebak write',e);lastErr=String(e&&e.message||e);refresh();
        alert('백업 폴더에 쓰지 못했습니다('+lastErr+').\n폴더가 지워졌거나 옮겨졌으면 「📁 백업 폴더 고르기」로 다시 골라 주세요.');return 'error';});
  }
  // 자동: 저장건·메모가 바뀌고 autoMs 동안 더 안 바뀌면 폴더에 쓴다. 권한이 풀려 있으면 쓰지 않고 안내만(허용 창은 버튼을 눌러야 뜸)
  function schedule(){
    if(!dirHandle)return;clearTimeout(autoTimer);
    autoTimer=setTimeout(function(){perm(false).then(function(ok){if(!ok){refresh();return;}
      if(!collect().cases)return;                                   // 건이 하나도 없으면 빈 파일로 덮지 않는다
      return writeDir();}).catch(function(e){console.error('filebak auto',e);lastErr=String(e&&e.message||e);refresh();});},api.autoMs);
  }
  (function(){var proto=Storage.prototype,prev=proto.setItem;
    proto.setItem=function(k){var r=prev.apply(this,arguments);
      try{if(this===window.localStorage&&AUTO.test(String(k)))schedule();}catch(e){}
      return r;};})();

  // 백업 파일 내용과 지금 저장공간 비교 — 새로 들어올 것 / 내용이 다른 것
  function plan(snap){
    var out={ok:false,newKeys:[],diffKeys:[],newCases:0,diffCases:0,same:0};
    if(!snap||snap.app!=='ongyeol-backup'||!snap.data||typeof snap.data!=='object')return out;
    out.ok=true;
    Object.keys(snap.data).forEach(function(k){
      var v=snap.data[k];if(skip(k)||typeof v!=='string'||LIST.test(k))return;
      var cur=get(k);
      if(cur==null){out.newKeys.push(k);if(CASE.test(k))out.newCases++;}
      else if(cur===v)out.same++;
      else{out.diffKeys.push(k);if(CASE.test(k))out.diffCases++;}
    });
    return out;
  }
  // 들여오기. overwrite=true면 내용이 다른 것도 파일 내용으로 바꾼다. 돌려주는 값: 쓴 칸 수·못 쓴 칸 수
  function apply(snap,overwrite){
    var pl=plan(snap),wrote=0,failed=0;if(!pl.ok)return {ok:false,wrote:0,failed:0};
    pl.newKeys.concat(overwrite?pl.diffKeys:[]).forEach(function(k){set(k,snap.data[k])?wrote++:failed++;});
    Object.keys(snap.data).forEach(function(k){
      if(!LIST.test(k)||skip(k))return;
      var f=arr(snap.data[k]);if(!f)return;
      var cur=get(k),l=arr(cur)||[],by={},order=[];
      l.forEach(function(it){if(it&&it.id!=null){by[it.id]=it;order.push(it.id);}});
      f.forEach(function(it){if(!it||it.id==null)return;
        if(!(it.id in by)){by[it.id]=it;order.push(it.id);}else if(overwrite)by[it.id]=it;});
      var merged=order.map(function(id){return by[id];});
      merged.sort(function(a,b){return String(b.updated||'').localeCompare(String(a.updated||''));});
      var s=JSON.stringify(merged);if(s!==cur)set(k,s)?wrote++:failed++;
    });
    return {ok:true,wrote:wrote,failed:failed,plan:pl};
  }
  // 파일 고르기 → 확인 → 들여오기 → 새로고침
  function restoreFile(file){
    var rd=new FileReader();
    rd.onerror=function(){alert('파일을 읽지 못했습니다.');};
    rd.onload=function(){
      var snap=null;try{snap=JSON.parse(String(rd.result||''));}catch(e){}
      var pl=plan(snap);
      if(!pl.ok){alert('온결 백업 파일이 아닙니다.\n「백업 파일 내려받기」로 받은 ongyeol_backup_….json 파일을 골라 주세요.');return;}
      if(!pl.newKeys.length&&!pl.diffKeys.length){alert('이 파일의 내용은 이미 전부 들어 있습니다. 바뀐 것이 없습니다.');return;}
      var when=String(snap.savedAt||'').slice(0,16).replace('T',' ');
      var etc=pl.newKeys.length-pl.newCases;
      var head='백업 파일('+when+' 저장)을 불러옵니다.\n\n· 새로 들어올 건: '+pl.newCases+'건'+(etc?' (메모·이전 버전 등 '+etc+'칸 포함)':'')+
        '\n· 지금 것과 내용이 다른 건: '+pl.diffCases+'건\n· 지금 저장공간에만 있는 건은 그대로 둡니다(지우지 않음).';
      var overwrite=false;
      if(pl.diffKeys.length){
        overwrite=confirm(head+'\n\n내용이 다른 건을 어떻게 할까요?\n[확인] 파일 내용으로 바꾸기\n[취소] 지금 것 유지 (새 건만 들여옴)');
        if(!overwrite&&!pl.newKeys.length){alert('지금 것을 유지했습니다. 바뀐 것이 없습니다.');return;}
      }else if(!confirm(head+'\n\n계속할까요?'))return;
      var r=apply(snap,overwrite);
      alert((r.failed?'⚠️ '+r.failed+'칸을 쓰지 못했습니다(저장공간 부족일 수 있음). 나머지 ':'')+r.wrote+'칸을 불러왔습니다. 새로고침합니다.');
      location.reload();
    };
    rd.readAsText(file);
  }

  // ── 화면 한 줄 ──
  var mounts=[];
  function ymd(t){var d=new Date(t);return d.getFullYear()+'.'+p2(d.getMonth()+1)+'.'+p2(d.getDate());}
  // 파일 백업이 오래됐어도 GitHub 자동 백업(arap-gh-last, arap_sync.js가 올릴 때·받을 때 적음)이 WARN_DAYS 안이면
  // 빨간 경고를 띄우지 않는다 — 백업은 살아 있는데 계속 「다시 받아 두세요」가 떠서 헷갈렸다(2026-12-15 우진)
  function statusText(){
    var t=parseInt(get(LAST_KEY)||'0',10)||0,now=Date.now();
    var g=get('arap-gh-token')?(parseInt(get('arap-gh-last')||'0',10)||0):0;
    var ghFresh=g&&(now-g)<WARN_DAYS*86400000;
    var days=t?Math.floor((now-t)/86400000):0;
    if(t&&days<WARN_DAYS)return {warn:false,text:'마지막 파일 백업 '+ymd(t)+(days?' ('+days+'일 전)':' (오늘)')};
    if(ghFresh)return {warn:false,text:'☁️ GitHub 백업 '+ymd(g)+' 됨'+(t?' · 파일 백업은 '+ymd(t):'')};
    if(!t)return {warn:true,text:'아직 파일 백업을 받은 적이 없어요'};
    return {warn:true,text:'마지막 파일 백업 '+days+'일 전('+ymd(t)+') — 다시 받아 두세요'};
  }
  function refresh(){mounts=mounts.filter(function(el){return el.isConnected;});
    mounts.forEach(function(el){var st=el.querySelector('.arap-filebak-st');if(!st)return;var s=statusText();
      var dir=dirHandle?'📁 '+dirHandle.name+' · ':'';
      if(dirHandle&&dirState==='ask'){st.textContent=dir+'폴더 권한이 풀렸어요 — 「지금 백업」을 한 번 눌러 주세요';st.style.color='#dc2626';}
      else if(dirHandle&&lastErr){st.textContent=dir+'쓰지 못함 — 「📁 백업 폴더 고르기」로 다시 골라 주세요';st.style.color='#dc2626';}
      else{st.textContent=dir+(dirHandle?'저장하면 자동 백업 · ':'')+s.text;st.style.color=s.warn?'#dc2626':'#64748b';}
      var dn=el.querySelector('.arap-filebak-down');if(dn)dn.textContent=dirHandle?'지금 백업':'백업 파일 내려받기';
      var pk=el.querySelector('.arap-filebak-pick');if(pk)pk.textContent=dirHandle?'📁 폴더 바꾸기':'📁 백업 폴더 고르기';
      var fg=el.querySelector('.arap-filebak-forget');if(fg)fg.style.display=dirHandle?'':'none';});}
  function mount(el){
    if(!el||el.getAttribute('data-filebak'))return;el.setAttribute('data-filebak','1');
    var B='font-family:inherit;font-size:11px;padding:4px 10px;border-radius:4px;cursor:pointer;';
    var G=B+'background:#fff;color:#334155;border:1px solid #cbd5e1;';
    el.innerHTML='<div class="arap-filebak" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:8px;">'+
      '<b style="font-size:12px;color:#1a2744;">💾 파일 백업</b>'+
      '<button type="button" class="arap-filebak-down" style="'+B+'background:#2563eb;color:#fff;border:1px solid #2563eb;font-weight:700;" title="집합건물·입주권·토지건물 저장건 전체를 파일 하나로 백업합니다">백업 파일 내려받기</button>'+
      (canDir()?'<button type="button" class="arap-filebak-pick" style="'+G+'" title="PC의 구글 드라이브 폴더를 한 번 골라 두면 그 폴더에 바로, 저장할 때마다 자동으로 백업합니다">📁 백업 폴더 고르기</button>':'')+
      '<button type="button" class="arap-filebak-up" style="'+G+'" title="전에 받아 둔 ongyeol_backup_….json 파일을 골라 저장건을 되살립니다">백업 파일 불러오기</button>'+
      (canDir()?'<button type="button" class="arap-filebak-forget" style="'+B+'background:#fff;color:#dc2626;border:1px solid #cbd5e1;display:none;" title="백업 폴더 연결만 끊습니다(폴더 안 파일은 그대로)">폴더 해제</button>':'')+
      '<input type="file" class="arap-filebak-file" accept=".json,application/json" style="display:none;">'+
      '<span class="arap-filebak-st" style="font-size:11px;"></span></div>'+
      '<div style="font-size:10.5px;color:#94a3b8;margin-top:3px;">집합건물·입주권·토지건물 저장건과 메모가 파일 하나에 담겨요. 「📁 백업 폴더 고르기」로 구글 드라이브 폴더를 한 번 골라 두면 저장할 때마다 그 폴더에 자동 백업(하루에 파일 하나)됩니다. 불러오기는 토큰 없이 됩니다.</div>';
    var inp=el.querySelector('.arap-filebak-file'),pk=el.querySelector('.arap-filebak-pick'),fg=el.querySelector('.arap-filebak-forget');
    el.querySelector('.arap-filebak-down').addEventListener('click',function(){backupNow();});
    if(pk)pk.addEventListener('click',function(){pickDir().then(function(){refresh();
        alert('백업 폴더를 「'+dirHandle.name+'」로 정했고, 방금 첫 백업 파일을 넣었습니다.\n이제 저장할 때마다 이 폴더에 자동 백업됩니다.');},
      function(e){if(e&&e.name==='AbortError')return;console.error('filebak pick',e);refresh();alert('폴더를 정하지 못했습니다('+(e&&e.message||e)+').');});});
    if(fg)fg.addEventListener('click',function(){if(confirm('백업 폴더 연결을 끊을까요? 폴더 안의 백업 파일은 그대로 남습니다.'))forgetDir();});
    el.querySelector('.arap-filebak-up').addEventListener('click',function(){inp.value='';inp.click();});
    inp.addEventListener('change',function(){if(inp.files&&inp.files[0])restoreFile(inp.files[0]);});
    mounts.push(el);refresh();
  }
  var api={mount:mount,refresh:refresh,download:download,backupNow:backupNow,collect:collect,plan:plan,apply:apply,restoreFile:restoreFile,fileName:fileName,dayName:dayName,
    autoMs:60000,_skip:skip,_dir:function(){return {name:dirHandle&&dirHandle.name,state:dirState};}};
  window.ArapFileBak=api;
  loadDir();
})();
