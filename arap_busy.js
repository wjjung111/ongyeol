/*
  조회·계산 진행 표시 (arap_busy.js) — 모든 단독 앱 공통 (2026-12-16 사용자 요청: "언제쯤 완료되는지 시각적으로, 시계처럼 돌아가는 걸, 다른 앱도 공통")
  앱 코드는 안 건드린다. 화면을 지켜보다가
    - 버튼 글자가 「…중...」「…중…」이 되면(조회 중..., 계산 중..., 주소 확인 중... 등) 그 버튼에 도는 시계를 붙이고
    - 화면 아래 가운데에 떠 있는 상자: 도는 시계 + 지금 단계(앱이 띄우는 「건축물대장 보는 중... 4/16」 같은 글) + 걸린 시간
    - 단계 글에 4/16 같은 숫자가 있으면 진행 막대를 그만큼 채우고, 없으면 흐르는 막대
    - 화면 맨 위 얇은 막대도 같이
    - 끝나면 「✓ 완료 · 23초」를 2.5초 보여 주고 사라짐
  단계 글은 「중...」「중…」으로 끝나는 짧은 글(버튼 밖)을 그대로 읽는다. 표시하고 싶지 않은 곳은 data-nobusy.
  Copyright (c) 2026 정우진 감정평가사 (Woojin Jung, Certified Appraiser). All Rights Reserved.
*/
(function () {
  if (window.__arapBusy) return;
  window.__arapBusy = true;
  const RE = /중\s*(\.{2,3}|…)/;
  const css = `
  @keyframes abSpin{to{transform:rotate(360deg)}}
  @keyframes abFlow{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}
  @keyframes abIn{from{opacity:0;transform:translate(-50%,12px)}to{opacity:1;transform:translate(-50%,0)}}
  .ab-clk{position:relative;display:inline-block;width:18px;height:18px;border:2px solid currentColor;border-radius:50%;flex:none;box-sizing:border-box}
  .ab-clk::before,.ab-clk::after{content:'';position:absolute;left:50%;bottom:50%;width:2px;margin-left:-1px;background:currentColor;border-radius:1px;transform-origin:50% 100%}
  .ab-clk::before{height:6px;animation:abSpin 1.2s linear infinite}
  .ab-clk::after{height:4px;animation:abSpin 14s linear infinite}
  button.ab-btn{position:relative}
  button.ab-btn::before{content:'';display:inline-block;vertical-align:-2px;width:12px;height:12px;margin-right:6px;border:2px solid currentColor;border-top-color:transparent;border-radius:50%;animation:abSpin .9s linear infinite;box-sizing:border-box}
  #abBox{position:fixed;left:50%;bottom:22px;transform:translate(-50%,0);z-index:2147483000;display:none;min-width:280px;max-width:min(560px,92vw);
    background:#0f172a;color:#fff;border-radius:12px;padding:10px 14px 9px;box-shadow:0 10px 30px rgba(15,23,42,.35);font:600 13px/1.35 var(--t-font,system-ui,sans-serif);animation:abIn .2s ease-out}
  #abBox.on{display:block}
  #abBox .ab-row{display:flex;align-items:center;gap:10px}
  #abBox .ab-clk{color:#fbbf24;width:22px;height:22px}
  #abBox .ab-clk::before{height:7px}#abBox .ab-clk::after{height:5px}
  #abBox .ab-txt{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #abBox .ab-t{font-variant-numeric:tabular-nums;color:#fbbf24;font-weight:800;flex:none}
  #abBox .ab-bar{position:relative;height:5px;margin-top:8px;background:rgba(255,255,255,.15);border-radius:3px;overflow:hidden}
  #abBox .ab-bar i{position:absolute;left:0;top:0;bottom:0;width:0;background:#fbbf24;border-radius:3px;transition:width .3s}
  #abBox.flow .ab-bar i{width:40%;animation:abFlow 1.4s ease-in-out infinite}
  #abBox.done{background:#166534}
  #abBox.done .ab-clk{display:none}
  #abBox.done .ab-bar{display:none}
  #abBox.done .ab-t{color:#bbf7d0}
  #abTop{position:fixed;left:0;top:0;height:3px;width:100%;z-index:2147483001;display:none;overflow:hidden;pointer-events:none}
  #abTop.on{display:block}
  #abTop i{position:absolute;top:0;bottom:0;left:0;width:30%;background:linear-gradient(90deg,transparent,#f59e0b,transparent);animation:abFlow 1.2s ease-in-out infinite}
  @media print{#abBox,#abTop{display:none!important}}`;

  let box, top, txt, tm, bar, start = 0, hideT = null;
  const stat = new Map(); // 단계 글 요소 → 마지막으로 바뀐 때
  const mine = el => el && (el.id === 'abBox' || el.closest && el.closest('#abBox,[data-nobusy]'));

  function build() {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    box = document.createElement('div'); box.id = 'abBox'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite');
    box.innerHTML = '<div class="ab-row"><span class="ab-clk"></span><span class="ab-txt"></span><span class="ab-t"></span></div><div class="ab-bar"><i></i></div>';
    top = document.createElement('div'); top.id = 'abTop'; top.innerHTML = '<i></i>';
    document.body.append(box, top);
    txt = box.querySelector('.ab-txt'); tm = box.querySelector('.ab-t'); bar = box.querySelector('.ab-bar i');
  }
  const shown = el => el.isConnected && !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
  const fmt = ms => { const s = Math.floor(ms / 1000); return s < 60 ? s + '초' : Math.floor(s / 60) + '분 ' + String(s % 60).padStart(2, '0') + '초'; };

  function note(node) {
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el || mine(el) || el.tagName === 'BUTTON' || el.closest('button') || el.childElementCount > 4) return;
    const t = el.textContent;
    if (t.length < 200 && RE.test(t)) stat.set(el, Date.now());
  }

  function tick() {
    if (!box) return;
    const btns = [...document.querySelectorAll('button')].filter(b => !mine(b) && RE.test(b.textContent) && shown(b));
    document.querySelectorAll('button.ab-btn').forEach(b => { if (!btns.includes(b)) b.classList.remove('ab-btn'); });
    btns.forEach(b => b.classList.add('ab-btn'));
    const now0 = Date.now();
    for (const [el, t] of [...stat.entries()]) // 버튼이 다 돌아왔는데 90초 넘게 그대로인 단계 글은 남은 글로 보고 버림
      if (!shown(el) || !RE.test(el.textContent) || el.textContent.length >= 200 || (!btns.length && now0 - t > 90000)) stat.delete(el);
    const busy = btns.length > 0 || stat.size > 0;
    const now = Date.now();
    if (busy) {
      if (!start) { start = now; clearTimeout(hideT); }
      const latest = [...stat.entries()].sort((a, b) => b[1] - a[1])[0];
      const label = clean(latest ? latest[0].textContent : btns[0].textContent);
      txt.textContent = label;
      tm.textContent = fmt(now - start);
      const m = /(\d+)\s*\/\s*(\d+)/.exec(label);
      if (m && +m[2] > 0) { box.classList.remove('flow'); bar.style.width = Math.min(100, Math.round(+m[1] / +m[2] * 100)) + '%'; }
      else { box.classList.add('flow'); bar.style.width = ''; }
      if (now - start > 400) { box.classList.remove('done'); box.classList.add('on'); top.classList.add('on'); } // 0.4초 안에 끝나는 건 안 띄움
    } else if (start) {
      const took = now - start; start = 0;
      top.classList.remove('on');
      if (took > 1000 && box.classList.contains('on')) {
        box.classList.add('done'); txt.textContent = '✓ 완료'; tm.textContent = fmt(took);
        clearTimeout(hideT); hideT = setTimeout(() => box.classList.remove('on', 'done'), 2500);
      } else box.classList.remove('on');
    }
  }

  function boot() {
    build();
    new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') note(m.target); else { note(m.target); m.addedNodes.forEach(n => { if (n.nodeType === 3 || (n.nodeType === 1 && n.childElementCount <= 4)) note(n); }); } } })
      .observe(document.body, { subtree: true, childList: true, characterData: true });
    setInterval(tick, 250);
  }
  if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot);
  window.ArapBusy = { tick };
})();
