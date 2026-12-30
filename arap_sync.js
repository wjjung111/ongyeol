/* arap_sync.js — 저장건 GitHub 자동 백업(비공개 Gist) 공용 모듈
 * - ArapCred: GitHub 토큰을 크롬 비밀번호 관리자에 저장/불러오기(쿠키·사이트 데이터를 지워도 비밀번호는 남는다)
 * - ArapSyncLite.create(cfg): 토지건물처럼 React 밖 화면용 동기화 엔진 + 패널
 *   집합건물(s3r86w8a.html)의 window.ArapSync 와 같은 토큰(arap-gh-token)·같은 Gist(arap-gh-gist-id)를 쓰고,
 *   파일만 따로(cfg.file) 둔다 — 한 Gist 안에 앱별 파일이 나란히 들어가 서로 덮어쓰지 않는다.
 * - ArapSyncRecs.create(cfg): 기록 목록 한 칸짜리 화면용(아파트 시점수정 조회 기록) — 받아서 합친 뒤 올리고, 삭제도 기기 사이에 맞춘다
 */
(function(){
  var TOKEN_KEY='arap-gh-token',GIST_KEY='arap-gh-gist-id',CRED_ID='온결 GitHub 토큰';
  var ALL_FILES=['arap_sync.json','arap_sync_toji.json','arap_sync_ipj.json','arap_sync_aptsise.json'];   // 집건 · 토건 · 입주권(2026-12-08) · 아파트 시점수정(2026-12-23)
  function lsGet(k){try{return localStorage.getItem(k);}catch(e){return null;}}
  function lsSet(k,v){try{localStorage.setItem(k,v);}catch(e){console.error('sync ls set',e);}}
  // GitHub 백업이 마지막으로 된 시각(arap-gh-last) — 파일 백업 줄(arap_filebak.js)이 이걸 보고 빨간 경고를 끈다(2026-12-15)
  function ghMark(ts){ts=ts||Date.now();if(!(ts>0))return;if(ts>(parseInt(lsGet('arap-gh-last')||'0',10)||0))lsSet('arap-gh-last',String(ts));
    try{window.ArapFileBak&&window.ArapFileBak.refresh&&window.ArapFileBak.refresh();}catch(e){}}
  window.ArapGhMark=ghMark;

  // ── 크롬 비밀번호 관리자 연동 ──
  var ArapCred={
    ok:function(){return !!(window.PasswordCredential&&navigator.credentials);},
    save:function(tok){if(!tok||!ArapCred.ok())return Promise.resolve(false);
      try{return navigator.credentials.store(new PasswordCredential({id:CRED_ID,password:tok,name:CRED_ID})).then(function(){return true;},function(){return false;});}
      catch(e){return Promise.resolve(false);}},
    load:function(){if(!ArapCred.ok())return Promise.resolve('');
      return navigator.credentials.get({password:true,mediation:'optional'}).then(function(c){return (c&&c.password)||'';},function(){return '';});}
  };
  window.ArapCred=ArapCred;

  function hdrs(t){return {'Authorization':'Bearer '+t,'Accept':'application/vnd.github+json'};}
  // 업로드 실패 이유 — GitHub가 보낸 설명을 우리말로. 예전엔 403이면 무조건 「gist 권한 필요」라고 했는데,
  // 시간당 횟수 초과(secondary rate limit)도 403이라 권한이 멀쩡한데 권한 문제로 보였다(2026-10-29 사용자 제보)
  function ArapSyncWhy(st,body){
    var m='';try{m=String((JSON.parse(body||'{}')||{}).message||'');}catch(e){m=String(body||'').slice(0,120);}
    var why=st===401?'토큰이 틀렸거나 만료됨 — 새 토큰을 넣어 주세요'
      :/rate limit/i.test(m)?'GitHub 횟수 제한(잠시 뒤 자동으로 다시 올림 — 이 브라우저 저장은 정상)'
      :/not accessible|scope|permission/i.test(m)?'토큰에 Gist 권한이 없음 — gist 체크한 토큰으로 다시 연결'
      :st===404?'백업 Gist를 못 찾음 — 「저장된 토큰으로 연결」을 다시 눌러 주세요'
      :st===422?'백업 파일이 너무 큼':'';
    return '업로드 실패 '+st+(why?' — '+why:'')+(m&&!why?' ('+m+')':'');
  }
  window.ArapSyncWhy=ArapSyncWhy;
  // 앱들이 함께 쓰는 Gist 찾기 — 저장된 id가 없으면 온결 파일이 든 Gist를 찾는다
  // fresh: 브라우저가 60초 동안 옛 응답을 다시 쓰지 않게 매번 확인(바뀐 게 없으면 304라 가벼움)
  function findGist(t,fresh){
    var id=lsGet(GIST_KEY),opt=function(){var o={headers:hdrs(t)};if(fresh)o.cache='no-cache';return o;};
    function scan(p){
      if(p>3)return Promise.resolve(null);
      return fetch('https://api.github.com/gists?per_page=100&page='+p,{headers:hdrs(t)}).then(function(r){
        if(!r.ok)throw new Error('GitHub 응답 '+r.status+(r.status===401?' — 토큰이 잘못되었거나 만료됨':''));
        return r.json();
      }).then(function(arr){
        if(!arr.length)return null;
        var g=arr.find(function(x){return x.files&&ALL_FILES.some(function(f){return x.files[f];});});
        if(g){lsSet(GIST_KEY,g.id);return fetch('https://api.github.com/gists/'+g.id,opt()).then(function(r){if(!r.ok)throw new Error('GitHub 응답 '+r.status);return r.json();});}
        return scan(p+1);
      });
    }
    if(id)return fetch('https://api.github.com/gists/'+id,opt()).then(function(r){return r.ok?r.json():scan(1);});
    return scan(1);
  }

  /* cfg: {file, listKey, caseKey:id=>key, memoKey:id=>key, trashKey, onPulled(changed)} */
  function create(cfg){
    var timer=null,status='',listeners=[],lastPush=0;
    function token(){return lsGet(TOKEN_KEY)||'';}
    function setStatus(s){status=s;listeners.forEach(function(f){try{f(s);}catch(e){console.error('sync status',e);}});}
    function readList(){try{return JSON.parse(lsGet(cfg.listKey)||'[]')||[];}catch(e){return [];}}
    function snapshot(){
      var out={v:1,savedAt:new Date().toISOString(),list:readList(),cases:{},memos:{}};
      out.list.forEach(function(it){
        var d=lsGet(cfg.caseKey(it.id));if(d!=null)out.cases[it.id]=d;
        if(cfg.memoKey){var m=lsGet(cfg.memoKey(it.id));if(m!=null)out.memos[it.id]=m;}
      });
      return out;
    }
    // 원격이 더 최신이거나 여기 없는 건만 받는다. 이 기기에서 그 뒤에 휴지통으로 보낸 건은 되살리지 않는다.
    function merge(remote){
      if(!remote||!remote.list)return 0;
      var local=readList(),byId={},changed=0,trash=[];
      local.forEach(function(it){byId[it.id]=it;});
      if(cfg.trashKey){try{trash=JSON.parse(lsGet(cfg.trashKey)||'[]')||[];}catch(e){}}
      remote.list.forEach(function(rit){
        var data=remote.cases&&remote.cases[rit.id];if(data==null)return;
        var lit=byId[rit.id];
        if(!lit&&trash.some(function(x){return x.id===rit.id&&x.t>=Date.parse(rit.updated||0);}))return;
        if(!lit||String(rit.updated||'')>String(lit.updated||'')){
          lsSet(cfg.caseKey(rit.id),data);
          if(cfg.memoKey&&remote.memos&&remote.memos[rit.id]!=null&&lsGet(cfg.memoKey(rit.id))==null)lsSet(cfg.memoKey(rit.id),remote.memos[rit.id]);
          byId[rit.id]=Object.assign({},rit);changed++;
        }
      });
      if(changed)lsSet(cfg.listKey,JSON.stringify(Object.keys(byId).map(function(k){return byId[k];})
        .sort(function(a,b){return String(b.updated||'').localeCompare(String(a.updated||''));})));
      return changed;
    }
    function pull(){
      var t=token();if(!t)return Promise.resolve({changed:0,skipped:true});
      return findGist(t).then(function(g){
        if(g&&g.updated_at)ghMark(Date.parse(g.updated_at));
        if(!g||!g.files||!g.files[cfg.file])return {changed:0,none:true};
        var f=g.files[cfg.file];
        return (f.truncated?fetch(f.raw_url).then(function(r){return r.text();}):Promise.resolve(f.content)).then(function(c){
          var remote=null;try{remote=JSON.parse(c||'null');}catch(e){console.error('sync remote parse',e);}
          return {changed:merge(remote)};
        });
      });
    }
    function push(){
      var t=token();if(!t)return Promise.resolve({skipped:true});
      var files={};files[cfg.file]={content:JSON.stringify(snapshot())};
      var id=lsGet(GIST_KEY);
      return (id?Promise.resolve(id):findGist(t).then(function(g){return g&&g.id;})).then(function(gid){
        return gid?fetch('https://api.github.com/gists/'+gid,{method:'PATCH',headers:hdrs(t),body:JSON.stringify({files:files})})
                  :fetch('https://api.github.com/gists',{method:'POST',headers:hdrs(t),body:JSON.stringify({description:'EXACT 저장건 동기화 (자동 생성 — 지우지 마세요)',public:false,files:files})});
      }).then(function(r){
        if(!r.ok)return r.text().then(function(t){throw new Error(ArapSyncWhy(r.status,t));});
        return r.json();
      }).then(function(g){if(g&&g.id)lsSet(GIST_KEY,g.id);ghMark();return {ok:true};});
    }
    function now(){return new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'});}
    // 저장할 때마다 부른다 — 3초 모아서 한 번 업로드
    function touch(){
      if(!token())return;
      clearTimeout(timer);setStatus('⏳ 백업 대기...');
      // GitHub는 Gist 고치기를 시간당 횟수로 막는다(초과 시 403) — 칸을 고칠 때마다 올리지 않고 1분에 한 번까지만
      var wait=Math.max(3000,lastPush+60000-Date.now());
      timer=setTimeout(function(){setStatus('⏫ 백업 중...');lastPush=Date.now();
        push().then(function(){setStatus('☁️ 백업됨 '+now());},function(e){console.error('sync push',e);setStatus('⚠️ '+e.message);
          if(/횟수 제한/.test(e.message))timer=setTimeout(touch,300000);});},wait);   // 횟수 제한이면 5분 뒤 다시
    }
    function syncNow(){
      setStatus('⏬ 받는 중...');
      return pull().then(function(p){setStatus('⏫ 올리는 중...');return push().then(function(){setStatus('☁️ 백업됨 '+now());return p;});})
        .catch(function(e){console.error('syncNow',e);setStatus('⚠️ '+e.message);throw e;});
    }
    function setToken(v){try{v?localStorage.setItem(TOKEN_KEY,v.trim()):localStorage.removeItem(TOKEN_KEY);}catch(e){}}
    // 연결: 토큰 저장 → 받고 올리기 → 비밀번호 관리자에 보관
    function connect(tok){
      tok=(tok||'').trim();setToken(tok);
      if(!tok){setStatus('연결 해제됨');return Promise.resolve({changed:0});}
      return syncNow().then(function(p){ArapCred.save(tok);if(p&&p.changed&&cfg.onPulled)cfg.onPulled(p.changed);return p;});
    }
    // 목록 패널 아래에 붙이는 연결 칸(토지건물용, 순수 DOM)
    function panelHtml(){
      var on=!!token();
      return '<div class="arap-sync">'+
        '<div class="arap-sync-row"><b>☁️ GitHub 자동 백업</b>'+
        '<input type="password" class="arap-sync-tok" autocomplete="current-password" placeholder="GitHub 토큰 (gist 권한) — 기기당 1회" value="'+(on?'••••••••':'')+'">'+
        '<button class="btn sm arap-sync-go">'+(on?'지금 백업':'연결')+'</button>'+
        (ArapCred.ok()?'<button class="btn sm gh arap-sync-cred" title="크롬 비밀번호 관리자에 저장해 둔 토큰을 불러와 연결">🔑 저장된 토큰으로 연결</button>':'')+
        '<span class="arap-sync-st'+(status.indexOf('⚠️')===0?' err':'')+'">'+status+'</span></div>'+
        '<div class="arap-sync-help">'+(on?'저장할 때마다 GitHub(비공개)에 자동 백업돼요. 크롬 기록을 지워도 「🔑 저장된 토큰으로 연결」 한 번이면 전부 돌아와요.':
          '연결해 두면 저장할 때마다 GitHub(비공개)에 자동 백업 → 크롬 기록·쿠키를 지워도 복구돼요. 토큰 발급: github.com → Settings → Developer settings → Personal access tokens(classic) → \'gist\' 권한만 체크. 집합건물과 같은 토큰이라 한쪽에서 연결하면 둘 다 연결돼요.')+'</div></div>';
    }
    function bindPanel(root){
      var inp=root.querySelector('.arap-sync-tok'),go=root.querySelector('.arap-sync-go'),cr=root.querySelector('.arap-sync-cred');
      if(!inp||!go)return;
      inp.addEventListener('focus',function(){if(inp.value==='••••••••')inp.value='';});
      go.addEventListener('click',function(){var v=inp.value==='••••••••'||!inp.value?token():inp.value;go.disabled=true;
        connect(v).then(null,function(){}).then(function(){go.disabled=false;});});
      if(cr)cr.addEventListener('click',function(){ArapCred.load().then(function(tok){
        if(!tok){alert('크롬에 저장된 토큰이 없습니다. 토큰을 직접 붙여넣고 「연결」을 눌러 주세요.');return;}
        cr.disabled=true;connect(tok).then(null,function(){}).then(function(){cr.disabled=false;});});});
    }
    // 접속 때: 연결돼 있으면 한 번 받아 온다
    if(token())setTimeout(function(){pull().then(function(p){setStatus('☁️ 연결됨');if(p.changed&&cfg.onPulled)cfg.onPulled(p.changed);},
      function(e){console.error('sync pull on load',e);setStatus('⚠️ '+e.message);});},800);
    return {touch:touch,syncNow:syncNow,connect:connect,token:token,getStatus:function(){return status;},
      onStatus:function(f){listeners.push(f);},panelHtml:panelHtml,bindPanel:bindPanel,_snapshot:snapshot,_merge:merge};
  }
  window.ArapSyncLite={create:create};

  // ══ 기록 목록 동기화(2026-12-23, 아파트 시점수정 조회 기록) ══
  // 기록 = {id, key(같은 입력이면 같은 값), t(조회 시각 = 정렬), u(마지막 고친 시각)}, 삭제 표시 = {key: 삭제 시각}
  // 올리기 전에 늘 원격을 받아 합친다 → 폰·PC가 번갈아 써도 서로의 기록을 지우지 않는다. 같은 key면 나중에 고친 쪽, 지운 뒤 고친 적 없으면 삭제.
  var recU=function(r){return r.u||r.t||0;};
  function mergeRecs(a,b,max){
    a=a||{};b=b||{};
    var dels={},by={};
    [a.dels,b.dels].forEach(function(d){Object.keys(d||{}).forEach(function(k){dels[k]=Math.max(dels[k]||0,+d[k]||0);});});
    [a.recs,b.recs].forEach(function(l){(l||[]).forEach(function(r){
      if(!r||!r.id||!r.key||(dels[r.key]||0)>=recU(r))return;
      var o=by[r.key];if(!o||recU(r)>recU(o)||(recU(r)===recU(o)&&String(r.id)>String(o.id)))by[r.key]=r;});});
    var recs=Object.keys(by).map(function(k){return by[k];}).sort(function(x,y){return (y.t||0)-(x.t||0)||(String(x.id)<String(y.id)?-1:1);}).slice(0,max||100);
    var keep={};Object.keys(dels).sort(function(x,y){return dels[y]-dels[x]||(x<y?-1:1);}).slice(0,2000).forEach(function(k){keep[k]=dels[k];});
    return {recs:recs,dels:keep};
  }
  function recsSig(d){return JSON.stringify([(d.recs||[]).map(function(r){return [r.key,r.id,recU(r)];}).sort(),Object.keys(d.dels||{}).sort().map(function(k){return [k,d.dels[k]];})]);}
  // 거래표가 커서(36건 1.5MB) gzip으로 줄여 올린다(약 1/7). 못 줄이는 옛 브라우저는 그대로
  async function recsPack(d){
    var o={v:1,savedAt:new Date().toISOString()};
    if(typeof CompressionStream==='undefined'){o.recs=d.recs;o.dels=d.dels;return JSON.stringify(o);}
    var buf=new Uint8Array(await new Response(new Blob([JSON.stringify(d)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()),s='';
    for(var i=0;i<buf.length;i+=32768)s+=String.fromCharCode.apply(null,buf.subarray(i,i+32768));
    o.gz=btoa(s);return JSON.stringify(o);
  }
  async function recsUnpack(text){
    var o=JSON.parse(text);
    if(o&&o.gz){
      if(typeof DecompressionStream==='undefined')throw new Error('이 브라우저가 오래돼 동기화 자료를 못 읽어요. 크롬을 업데이트해 주세요');
      var bin=atob(o.gz),b=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);
      o=JSON.parse(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
    }
    if(!o||!Array.isArray(o.recs)||!o.recs.every(function(r){return r&&r.id&&r.key&&recU(r)>0;}))throw new Error('동기화 자료를 못 읽었어요');
    return {recs:o.recs,dels:o.dels||{}};
  }
  /* cfg: {file, max, read()=>{recs,dels}, apply(merged), valid(rec)} — ready 이후 read와 apply 호출 사이에는 대기하지 않음 */
  function createRecs(cfg){
    var timer=null,dirty=false,running=null,later=false,lastPush=0,lastSync=0,retryAt=0,status='',listeners=[];
    function token(){return lsGet(TOKEN_KEY)||'';}
    function setStatus(s){status=s;listeners.forEach(function(f){try{f(s);}catch(e){console.error('recs status',e);}});}
    async function once(){
      var t=token();if(!t)return;
      var g=await findGist(t,true);
      if(g&&g.public)throw new Error('백업 Gist가 공개로 돼 있어 올리지 않았어요');
      var f=g&&g.files&&g.files[cfg.file],remote=null;
      if(f){
        var text=f.content;
        if(f.truncated){var rr=await fetch(f.raw_url);if(!rr.ok)throw new Error('GitHub 응답 '+rr.status);text=await rr.text();}
        remote=await recsUnpack(text);
        if(cfg.valid&&!remote.recs.every(cfg.valid))throw new Error('동기화 자료를 못 읽었어요');   // 못 읽으면 여기서 멈춘다 — 읽지 못한 원격을 덮어쓰지 않는다
      }
      if(token()!==t)return;             // 받는 사이 연결을 끊었으면 그만
      dirty=false;
      if(cfg.ready)await cfg.ready;
      var m=mergeRecs(cfg.read(),remote,cfg.max);await cfg.apply(m);
      if(token()!==t)return;
      if(remote?recsSig(m)===recsSig(remote):!m.recs.length&&!Object.keys(m.dels).length)return;
      dirty=true;lastPush=Date.now();
      var files={};files[cfg.file]={content:await recsPack(m)};
      var r=await fetch('https://api.github.com/gists'+(g?'/'+g.id:''),{method:g?'PATCH':'POST',headers:hdrs(t),
        body:JSON.stringify(g?{files:files}:{description:'EXACT 저장건 동기화 (자동 생성 — 지우지 마세요)',public:false,files:files})});
      if(!r.ok)throw new Error(ArapSyncWhy(r.status,await r.text()));
      var ng=await r.json();if(ng&&ng.id)lsSet(GIST_KEY,ng.id);
      dirty=later;   // 파일 백업 경고를 끄는 ghMark는 안 부름 — 조회 기록이 올라갔다고 평가서가 백업된 건 아니라서
    }
    // 한 번에 하나만. silent = 1분마다 도는 확인(상태 줄을 깜빡이지 않음)
    function sync(silent){
      if(!token())return Promise.resolve();
      if(running)return running;
      clearTimeout(timer);timer=null;if(silent!==true)setStatus('⏳ 동기화 중');
      running=(async function(){
        try{await once();lastSync=Date.now();
          setStatus(token()?'☁️ 동기화됨 '+new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}):'');
        }catch(e){console.error('recs sync',e);lastSync=Date.now();
          if(/40[13]|횟수 제한/.test(e.message))retryAt=Date.now()+300000;   // 토큰·횟수 문제면 5분 쉬었다 다시
          setStatus('⚠️ '+(e instanceof TypeError?'인터넷 연결을 확인해 주세요':e.message));
          throw e;
        }finally{running=null;if(later){later=false;touch();}}
      })();
      return running;
    }
    function quiet(silent){sync(silent).catch(function(){});}   // 이유는 상태 줄에 이미 적힘
    // 저장·삭제할 때마다: 3초 모아서, 올리기는 1분에 한 번까지(GitHub 횟수 제한)
    function touch(){
      if(!token())return;
      dirty=true;if(running){later=true;return;}
      clearTimeout(timer);setStatus('⏳ 동기화 대기');timer=setTimeout(quiet,Math.max(3000,lastPush+60000-Date.now(),retryAt-Date.now()));
    }
    function poll(gap){if(token()&&document.visibilityState==='visible'&&!running&&!timer&&Date.now()>=retryAt&&Date.now()-lastSync>=gap)quiet(true);}
    document.addEventListener('visibilitychange',function(){
      if(document.visibilityState==='hidden'){if(dirty&&!running&&token()&&Date.now()>=Math.max(retryAt,lastPush+10000))quiet();}   // 폰에서 바로 화면을 끄거나 앱을 바꿔도 올라가게
      else poll(10000);});
    window.addEventListener('focus',function(){poll(10000);});
    window.addEventListener('online',function(){poll(0);});
    setInterval(function(){poll(60000);},15000);   // 켜 둔 화면도 1분마다 다른 기기 기록을 받는다
    if(token())setTimeout(quiet,300);
    return {touch:touch,sync:sync,token:token,getStatus:function(){return status;},onStatus:function(f){listeners.push(f);},
      connect:function(tok){tok=String(tok||'').trim();if(!tok)return Promise.resolve();
        // 실패하면 이유가 뭐든 원래 토큰·Gist로 되돌림 — 같은 토큰을 쓰는 집건·토건 백업까지 끊기지 않게
        var old=token(),oldG=lsGet(GIST_KEY),put=function(k,v){try{v?localStorage.setItem(k,v):localStorage.removeItem(k);}catch(x){console.error('recs token',x);}};
        return Promise.resolve(running).catch(function(){}).then(function(){lsSet(TOKEN_KEY,tok);retryAt=0;return sync();}).then(function(){ArapCred.save(tok);},function(e){
          if(token()===tok&&old!==tok){put(TOKEN_KEY,old);put(GIST_KEY,oldG);retryAt=0;setStatus(status);}
          throw e;});}};
  }
  window.ArapSyncRecs={create:createRecs,_merge:mergeRecs,_pack:recsPack,_unpack:recsUnpack};
})();
