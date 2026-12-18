import { escapeHtml as esc } from "./markdown.js";

const CSS = `
*,*::before,*::after{box-sizing:border-box}
[hidden]{display:none!important}
html{-webkit-text-size-adjust:100%}
:root{
  --bg:#eef1f7; --surface:rgba(255,255,255,.74); --surface-2:rgba(118,128,158,.10); --surface-solid:#ffffff; --text:#0f172a; --text-2:#4b5568; --text-3:#8a92a6;
  --hairline:rgba(15,23,42,.08); --hairline-strong:rgba(15,23,42,.17); --accent:#3b82f6; --accent-soft:rgba(59,130,246,.10);
  --grad:linear-gradient(135deg,#3b82f6,#6366f1 52%,#8b5cf6);
  --nav-bg:rgba(255,255,255,.72);
  --shadow:0 1px 1px rgba(15,23,42,.03),0 28px 54px -28px rgba(15,23,42,.28);
  --shadow-soft:0 1px 2px rgba(15,23,42,.04),0 10px 22px -14px rgba(15,23,42,.2);
  --field:rgba(255,255,255,.8); --ok:#0e9f6e; --ok-bg:rgba(16,185,129,.12); --warn:#c2740a; --warn-bg:rgba(245,158,11,.15); --p0:#dc2626; --p0-bg:rgba(239,68,68,.10);
  --glow-1:rgba(78,128,255,.22); --glow-2:rgba(139,92,246,.18); --glow-3:rgba(56,189,248,.12);
}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){
  --bg:#06080f; --surface:rgba(255,255,255,.05); --surface-2:rgba(255,255,255,.07); --surface-solid:#141826; --text:#f3f5fa; --text-2:#a8b0c4; --text-3:#6e768c;
  --hairline:rgba(255,255,255,.09); --hairline-strong:rgba(255,255,255,.19); --accent:#6aa5ff; --accent-soft:rgba(96,150,255,.14);
  --grad:linear-gradient(135deg,#4d8dff,#6d6bff 52%,#9a6bff);
  --nav-bg:rgba(10,14,22,.72);
  --shadow:0 1px 1px rgba(0,0,0,.45),0 30px 64px -30px rgba(0,0,0,.85);
  --shadow-soft:0 1px 2px rgba(0,0,0,.4),0 12px 26px -16px rgba(0,0,0,.75);
  --field:rgba(255,255,255,.06); --ok:#34d399; --ok-bg:rgba(52,211,153,.14); --warn:#fbbf24; --warn-bg:rgba(251,191,36,.14); --p0:#f87171; --p0-bg:rgba(248,113,113,.14);
  --glow-1:rgba(64,116,255,.26); --glow-2:rgba(139,92,246,.2); --glow-3:rgba(34,211,238,.09);
}}
:root[data-theme="dark"]{
  --bg:#06080f; --surface:rgba(255,255,255,.05); --surface-2:rgba(255,255,255,.07); --surface-solid:#141826; --text:#f3f5fa; --text-2:#a8b0c4; --text-3:#6e768c;
  --hairline:rgba(255,255,255,.09); --hairline-strong:rgba(255,255,255,.19); --accent:#6aa5ff; --accent-soft:rgba(96,150,255,.14);
  --grad:linear-gradient(135deg,#4d8dff,#6d6bff 52%,#9a6bff);
  --nav-bg:rgba(10,14,22,.72);
  --shadow:0 1px 1px rgba(0,0,0,.45),0 30px 64px -30px rgba(0,0,0,.85);
  --shadow-soft:0 1px 2px rgba(0,0,0,.4),0 12px 26px -16px rgba(0,0,0,.75);
  --field:rgba(255,255,255,.06); --ok:#34d399; --ok-bg:rgba(52,211,153,.14); --warn:#fbbf24; --warn-bg:rgba(251,191,36,.14); --p0:#f87171; --p0-bg:rgba(248,113,113,.14);
  --glow-1:rgba(64,116,255,.26); --glow-2:rgba(139,92,246,.2); --glow-3:rgba(34,211,238,.09);
}
body{margin:0;min-height:100vh;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","SF Pro Text","Segoe UI Variable Display","Segoe UI Variable Text","Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;font-size:15px;line-height:1.6;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;position:relative;isolation:isolate;transition:background .35s ease,color .35s ease}
body::before{content:"";position:fixed;inset:0;z-index:-2;pointer-events:none;background:
  radial-gradient(820px 520px at 8% -10%, var(--glow-1), transparent 62%),
  radial-gradient(760px 500px at 96% -4%, var(--glow-2), transparent 62%),
  radial-gradient(760px 560px at 60% 112%, var(--glow-3), transparent 60%)}
body::after{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;opacity:.5;mix-blend-mode:soft-light;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.2'/%3E%3C/svg%3E")}
::selection{background:rgba(99,102,241,.24)}
.wrap{max-width:1040px;margin:0 auto;padding:0 24px}
.topbar{position:sticky;top:0;z-index:50;background:var(--nav-bg);backdrop-filter:saturate(180%) blur(22px);-webkit-backdrop-filter:saturate(180%) blur(22px);border-bottom:1px solid var(--hairline)}
.topbar .wrap{display:flex;align-items:center;gap:10px;height:56px}
.brand{display:flex;align-items:center;gap:9px;font-weight:700;font-size:15px;letter-spacing:.01em}
.brand-mark{display:inline-flex;width:28px;height:28px;border-radius:9px;background:linear-gradient(140deg,#5b96ff,#6f6bff 55%,#9a6bff);color:#fff;font-size:13px;font-weight:800;align-items:center;justify-content:center;box-shadow:0 6px 14px -4px rgba(96,120,255,.65),inset 0 1px 0 rgba(255,255,255,.35)}
.sep{color:var(--text-3)}
.topbar-doc{color:var(--text-2);font-size:13px;flex:1}
.token-input{width:170px;height:34px;border-radius:999px;border:1px solid var(--hairline);background:var(--field);color:var(--text);padding:0 14px;font-size:12px;outline:none;transition:border-color .2s ease,box-shadow .2s ease}
.token-input:focus{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft)}
.icon-btn{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:999px;border:1px solid var(--hairline);background:var(--field);color:var(--text-2);cursor:pointer;transition:background .18s ease,color .18s ease,transform .15s ease}
.icon-btn:hover{background:var(--surface-solid);color:var(--text);transform:translateY(-1px)}
.hero{padding:46px 0 24px}
.eyebrow{display:inline-flex;align-items:center;gap:7px;margin:0 0 12px;padding:4px 11px 4px 9px;border-radius:999px;font-size:10.5px;font-weight:700;letter-spacing:.16em;color:var(--accent);background:var(--surface);border:1px solid var(--hairline);box-shadow:var(--shadow-soft)}
.eyebrow::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--grad);box-shadow:0 0 8px rgba(99,102,241,.75)}
h1.title{margin:0 0 10px;font-size:clamp(1.9rem,4.4vw,2.7rem);font-weight:750;letter-spacing:-.035em;line-height:1.1}
.sub{margin:0 0 16px;color:var(--text-2);font-size:15px;max-width:640px}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.pill{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:999px;font-size:12.5px;font-weight:600;background:var(--field);border:1px solid var(--hairline);color:var(--text-2);white-space:nowrap}
.pill.ok{background:var(--ok-bg);color:var(--ok);border-color:transparent}
.pill.warn{background:var(--warn-bg);color:var(--warn);border-color:transparent}
.pill.err{background:var(--p0-bg);color:var(--p0);border-color:transparent}
.pill.accent{background:var(--accent-soft);color:var(--accent);border-color:transparent}
.card{position:relative;background:var(--surface);border:1px solid var(--hairline);border-radius:24px;box-shadow:var(--shadow);padding:26px 28px;margin-bottom:20px;backdrop-filter:saturate(160%) blur(22px);-webkit-backdrop-filter:saturate(160%) blur(22px)}
.card::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.55)}
:root[data-theme="dark"] .card::before{box-shadow:inset 0 1px 0 rgba(255,255,255,.07)}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .card::before{box-shadow:inset 0 1px 0 rgba(255,255,255,.07)}}
.sec-title{display:flex;align-items:center;gap:9px;margin:0 0 18px;font-size:13px;font-weight:700;letter-spacing:.01em;color:var(--text-2)}
.sec-title::before{content:"";width:4px;height:14px;border-radius:999px;background:var(--grad);box-shadow:0 0 10px rgba(99,102,241,.5);flex:0 0 4px}
.sec-title > span{white-space:nowrap;flex:0 0 auto}
.sec-title .search{margin-left:auto;width:260px;max-width:100%}
.form-row{margin-bottom:16px}
.label{display:block;font-size:12.5px;font-weight:700;color:var(--text-2);margin-bottom:7px}
input[type=text],textarea,select{width:100%;border:1px solid var(--hairline);background:var(--field);color:var(--text);border-radius:12px;padding:10px 14px;font-size:14px;font-family:inherit;outline:none;transition:border-color .2s ease,box-shadow .2s ease,background .2s ease}
input[type=text]:focus,textarea:focus,select:focus{border-color:var(--accent);box-shadow:0 0 0 4px var(--accent-soft);background:var(--surface-solid)}
textarea{min-height:120px;resize:vertical;line-height:1.7;font-family:ui-monospace,"Cascadia Code","SF Mono",SFMono-Regular,Menlo,Consolas,monospace;font-size:13px}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.seg{display:inline-flex;background:var(--surface-2);border:1px solid var(--hairline);border-radius:12px;padding:3px;gap:2px}
.seg button{border:none;background:transparent;color:var(--text-2);font-size:12.5px;font-weight:650;padding:6px 14px;border-radius:9px;cursor:pointer;font-family:inherit;transition:background .18s ease,color .18s ease,box-shadow .18s ease}
.seg button.active{background:var(--surface-solid);color:var(--text);box-shadow:0 1px 2px rgba(15,23,42,.12)}
.focus-list{display:flex;flex-wrap:wrap;gap:8px}
.focus-chip{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:999px;border:1px solid var(--hairline);background:var(--field);font-size:12.5px;font-weight:600;color:var(--text-2);cursor:pointer;user-select:none;transition:border-color .18s ease,color .18s ease,transform .15s ease}
.focus-chip:hover{border-color:var(--hairline-strong);color:var(--text);transform:translateY(-1px)}
.focus-chip input{accent-color:var(--accent);margin:0}
.focus-chip.warn-key{opacity:.82;border-style:dashed}
.actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:6px}
.btn{border:none;border-radius:999px;padding:10px 22px;font-size:14px;font-weight:650;cursor:pointer;font-family:inherit;transition:transform .15s ease,opacity .2s ease,filter .2s ease,box-shadow .2s ease,background .18s ease}
.btn:active{transform:scale(.97)}
.btn.primary{background:var(--grad);color:#fff;box-shadow:0 12px 26px -10px rgba(79,110,255,.65),inset 0 1px 0 rgba(255,255,255,.28)}
.btn.primary:hover{filter:brightness(1.05);box-shadow:0 16px 32px -10px rgba(79,110,255,.75)}
.btn.primary:disabled{opacity:.5;cursor:not-allowed}
.btn.ghost{background:var(--field);color:var(--text);border:1px solid var(--hairline)}
.btn.ghost:hover{background:var(--surface-solid);border-color:var(--hairline-strong);box-shadow:var(--shadow-soft)}
.btn.small{padding:6px 14px;font-size:12.5px}
.hint{margin:0;font-size:12.5px;color:var(--text-3)}
.err-box{margin-top:14px;padding:12px 16px;border-radius:14px;background:var(--p0-bg);color:var(--p0);font-size:13.5px;white-space:pre-wrap;word-break:break-word;border:1px solid rgba(239,68,68,.18)}
.result{margin-top:20px;padding-top:20px;border-top:1px solid var(--hairline)}
.result-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}
.result-title{font-size:17px;font-weight:750;letter-spacing:-.01em;margin:0;flex:1;min-width:160px}
.stats-mini{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:14px 0 16px}
.mini{background:var(--field);border:1px solid var(--hairline);border-radius:16px;padding:14px 16px}
.mini .k{font-size:11.5px;color:var(--text-2);margin:0 0 4px;font-weight:650}
.mini .v{font-size:24px;font-weight:750;letter-spacing:-.02em;line-height:1.1;font-variant-numeric:tabular-nums;margin:0}
.thumb-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.thumb{position:relative;display:inline-flex;align-items:center;gap:8px;padding:5px 10px;border-radius:10px;background:var(--field);border:1px solid var(--hairline);font-size:12px;color:var(--text-2)}
.thumb img{width:30px;height:30px;object-fit:cover;border-radius:6px}
.thumb button{border:none;background:transparent;color:var(--text-3);cursor:pointer;font-size:14px;line-height:1;padding:0 2px}
.reports{list-style:none;margin:0;padding:0}
.report-row{display:flex;align-items:center;gap:12px;padding:13px 0;border-top:1px solid var(--hairline);flex-wrap:wrap}
.report-row:first-child{border-top:none;padding-top:2px}
.report-main{flex:1;min-width:200px}
.report-name{font-weight:650;font-size:14px;overflow-wrap:anywhere}
.report-meta{font-size:12px;color:var(--text-3);margin-top:2px;overflow-wrap:anywhere}
.report-links{display:flex;gap:8px;flex-wrap:wrap}
.report-links a{font-size:12.5px;font-weight:600;color:var(--text);text-decoration:none;padding:5px 12px;border-radius:999px;border:1px solid var(--hairline);background:var(--field);transition:background .18s ease,border-color .18s ease,transform .15s ease,box-shadow .18s ease}
.report-links a:hover{background:var(--surface-solid);border-color:var(--hairline-strong);box-shadow:var(--shadow-soft);transform:translateY(-1px)}
details{margin-top:14px}
summary{cursor:pointer;font-size:12.5px;font-weight:650;color:var(--text-2)}
pre.preview{margin:10px 0 0;padding:16px 18px;border-radius:16px;background:#0b1020;color:#e6ecff;border:1px solid rgba(255,255,255,.06);max-height:320px;overflow:auto;font-size:12.5px;line-height:1.75;white-space:pre-wrap;word-break:break-word;font-family:ui-monospace,"Cascadia Code","SF Mono",SFMono-Regular,Menlo,Consolas,monospace}
.empty{padding:22px 0;text-align:center;color:var(--text-3);font-size:13.5px}
.search{width:200px;height:34px;border-radius:999px;border:1px solid var(--hairline);background:var(--field);color:var(--text);padding:0 13px;font-size:12.5px;outline:none;font-family:inherit}
.search:focus{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft)}
.field-error{margin:8px 0 0;font-size:12.5px;color:var(--p0)}
@media (max-width:720px){.wrap{padding:0 16px}.card{padding:22px 18px;border-radius:20px}.grid3{grid-template-columns:1fr}.stats-mini{grid-template-columns:repeat(2,1fr)}.hero{padding-top:30px}.topbar-doc{display:none}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;

const CLIENT_JS = `
(function () {
  var root = document.documentElement;
  try { var saved = localStorage.getItem("pst-theme"); if (saved === "light" || saved === "dark") root.setAttribute("data-theme", saved); } catch (e) {}
  var themeBtn = document.getElementById("theme-toggle");
  if (themeBtn) themeBtn.addEventListener("click", function () {
    var cur = root.getAttribute("data-theme");
    if (!cur) cur = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    var next = cur === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try { localStorage.setItem("pst-theme", next); } catch (e) {}
  });

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function fmtTime(iso) { if (!iso) return ""; var d = new Date(iso); return isNaN(d.getTime()) ? String(iso) : d.toLocaleString("zh-CN", { hour12: false }); }
  function getToken() { try { return localStorage.getItem("pst-api-token") || ""; } catch (e) { return ""; } }
  var tokenInput = $("token");
  if (tokenInput) {
    tokenInput.value = getToken();
    tokenInput.addEventListener("change", function () { try { localStorage.setItem("pst-api-token", tokenInput.value.trim()); } catch (e) {} loadAll(); });
  }
  function api(path, opts) {
    opts = opts || {};
    var headers = Object.assign({}, opts.headers || {});
    var tk = getToken();
    if (tk) headers["Authorization"] = "Bearer " + tk;
    if (opts.body && !headers["content-type"]) headers["content-type"] = "application/json";
    return fetch(path, Object.assign({}, opts, { headers: headers })).then(function (res) {
      return res.text().then(function (text) {
        var json = null; try { json = JSON.parse(text); } catch (e) {}
        if (!res.ok) { var msg = (json && json.error) || text || ("HTTP " + res.status); var err = new Error(msg); err.status = res.status; throw err; }
        return json;
      });
    });
  }

  var desk = window.pingshentuanDesktop || null;
  if (desk && desk.isDesktop) {
    var pickBtn = $("pick-doc");
    if (pickBtn) {
      pickBtn.style.display = "inline-flex";
      pickBtn.addEventListener("click", function () {
        desk.pickDocument().then(function (p) { if (p) { $("doc-path").value = p; } }).catch(function () {});
      });
    }
    var topDoc = document.querySelector(".topbar-doc");
    if (topDoc) topDoc.textContent = "评审控制台 · 桌面版";
  }

  var state = { mode: "path", images: [], busy: false, timer: null };
  var modelsData = null, reviewersInitialized = false;

  // source mode toggle
  var seg = document.querySelectorAll(".seg button");
  seg.forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.mode = btn.getAttribute("data-mode");
      seg.forEach(function (b) { b.classList.toggle("active", b === btn); });
      $("path-row").style.display = state.mode === "path" ? "" : "none";
      $("text-row").style.display = state.mode === "text" ? "" : "none";
    });
  });

  // images
  $("image-file").addEventListener("change", function (ev) {
    var files = Array.prototype.slice.call(ev.target.files || []);
    files.forEach(function (file) {
      if (state.images.length >= 6) return;
      var reader = new FileReader();
      reader.onload = function () { state.images.push({ name: file.name, dataUrl: reader.result }); renderThumbs(); };
      reader.readAsDataURL(file);
    });
    ev.target.value = "";
  });
  function renderThumbs() {
    var box = $("thumbs");
    box.innerHTML = state.images.map(function (img, i) {
      return '<span class="thumb"><img src="' + esc(img.dataUrl) + '" alt=""><span>' + esc(img.name) + '</span><button type="button" data-i="' + i + '" aria-label="移除">×</button></span>';
    }).join("");
    box.querySelectorAll("button").forEach(function (b) {
      b.addEventListener("click", function () { state.images.splice(Number(b.getAttribute("data-i")), 1); renderThumbs(); });
    });
  }

  function collectFocus() {
    return Array.prototype.slice.call(document.querySelectorAll(".focus-chip input:checked")).map(function (i) { return i.value; });
  }

  function showResult(payload) {
    var box = $("result");
    box.style.display = "";
    var ch = payload.stats && payload.stats.chairman ? payload.stats.chairman : {};
    var verdict = ch.parsed ? (ch.verdict || "") : "";
    var verdictMap = { pass: ["建议通过", "ok"], revise: ["需要修改", "warn"], reject: ["不建议通过", "err"] };
    var v = verdictMap[verdict] || ["评审完成", "accent"];
    var run = encodeURIComponent(payload.run);
    var stats = ch.parsed
      ? '<div class="stats-mini">' +
          '<div class="mini"><p class="k">共识问题</p><p class="v">' + esc(ch.consensus) + '/' + esc(ch.issueCount) + '</p></div>' +
          '<div class="mini"><p class="k">共识率</p><p class="v">' + esc(ch.consensusRate == null ? "—" : ch.consensusRate + "%") + '</p></div>' +
          '<div class="mini"><p class="k">分歧</p><p class="v">' + esc(ch.disputeCount) + '</p></div>' +
          '<div class="mini"><p class="k">行动项</p><p class="v">' + esc(ch.actionCount) + '</p></div>' +
        '</div>'
      : '';
    box.innerHTML =
      '<div class="result-head"><span class="pill ' + v[1] + '">' + esc(v[0]) + '</span>' +
      '<h3 class="result-title">' + esc(payload.title || payload.run) + '</h3>' +
      '<span class="pill">' + esc(payload.run) + '</span></div>' +
      stats +
      '<div class="actions">' +
        '<a class="btn primary" style="text-decoration:none" target="_blank" rel="noopener" href="/api/reports/' + encodeURIComponent(run) + '/html">打开可视化报告</a>' +
        '<a class="btn ghost" style="text-decoration:none" href="/api/reports/' + encodeURIComponent(run) + '/export?format=docx">下载 Word</a>' +
        '<a class="btn ghost" style="text-decoration:none" href="/api/reports/' + encodeURIComponent(run) + '/export?format=md">下载 Markdown</a>' +
        '<a class="btn ghost" style="text-decoration:none" href="/api/reports/' + encodeURIComponent(run) + '/export?format=html">下载 HTML</a>' +
      '</div>' +
      '<details><summary>查看合并评审意见原文</summary><pre class="preview">' + esc(payload.finalReview || "") + '</pre></details>';
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function showError(message) {
    var box = $("form-error");
    box.style.display = "";
    box.textContent = message;
  }
  function clearError() { var box = $("form-error"); box.style.display = "none"; box.textContent = ""; }

  $("submit").addEventListener("click", function () {
    if (state.busy) return;
    clearError();
    var body = {
      rounds: Number($("rounds").value),
      template: $("template").value,
      lang: $("lang").value,
      focus: collectFocus(),
    };
    var customPrompt = ($("custom-prompt").value || "").trim();
    if (customPrompt) body.prompt = customPrompt;
    var reviewerBox = $("reviewer-list");
    if (modelsData && reviewerBox && reviewerBox.querySelector("input")) {
      var only = Array.prototype.slice.call(reviewerBox.querySelectorAll("input:checked")).map(function (i) { return i.value; });
      if (!only.length) { showError("请至少选择一位评审模型。"); return; }
      body.only = only;
    }
    if ($("chair") && $("chair").value) body.chair = $("chair").value;
    if (state.mode === "path") {
      var p = $("doc-path").value.trim();
      if (p) body.path = p;
    } else {
      var t = $("doc-text").value;
      if (t.trim()) body.text = t;
    }
    if (state.images.length) body.images = state.images.map(function (i) { return i.dataUrl; });
    if (!body.path && !body.text && !(body.images && body.images.length)) { showError("请填写文档路径、粘贴文本，或添加图片。"); return; }

    state.busy = true;
    var btn = $("submit");
    btn.disabled = true;
    var t0 = Date.now();
    btn.textContent = "评审中… 0s";
    state.timer = setInterval(function () { btn.textContent = "评审中… " + Math.round((Date.now() - t0) / 1000) + "s"; }, 500);
    $("result").style.display = "none";

    api("/api/review", { method: "POST", body: JSON.stringify(body) })
      .then(function (payload) {
        showResult(payload);
        loadReports();
      })
      .catch(function (err) {
        if (err.status === 401) showError("需要访问令牌：请在右上角输入服务启动时设置的 --token 值。");
        else showError(err.message || String(err));
      })
      .then(function () {
        clearInterval(state.timer);
        state.busy = false;
        btn.disabled = false;
        btn.textContent = "开始评审";
      });
  });

  var allReports = [];
  function renderReports() {
    var kw = ($("search").value || "").trim().toLowerCase();
    var list = allReports.filter(function (r) { return !kw || (String(r.title) + " " + r.run).toLowerCase().indexOf(kw) !== -1; });
    var box = $("reports");
    if (!list.length) { box.innerHTML = '<li class="empty">还没有报告。发起第一场评审吧。</li>'; return; }
    box.innerHTML = list.map(function (r) {
      var vmap = { pass: ["ok", "通过"], revise: ["warn", "需修改"], reject: ["err", "不建议"] };
      var v = vmap[r.verdict] || ["", r.verdict || "—"];
      var run = encodeURIComponent(r.run);
      var tags = '<span class="pill ' + (v[0] || "") + '">' + esc(v[1]) + '</span>' +
        (r.followUp ? '<span class="pill accent">复审</span>' : '') +
        (r.demo ? '<span class="pill accent">demo</span>' : '');
      return '<li class="report-row">' +
        '<div class="report-main"><div class="report-name">' + esc(r.title || r.run) + '</div>' +
        '<div class="report-meta">' + esc(r.run) + ' · ' + esc(fmtTime(r.startedAt)) +
        (r.chairman ? ' · 主席 ' + esc(r.chairman) : "") +
        (r.reviewers && r.reviewers.length ? ' · ' + r.reviewers.length + ' 位评审' : "") + '</div></div>' +
        '<div class="chips">' + tags + '</div>' +
        '<div class="report-links">' +
          '<a target="_blank" rel="noopener" href="/api/reports/' + encodeURIComponent(run) + '/html">查看报告</a>' +
          '<a href="/api/reports/' + encodeURIComponent(run) + '/export?format=docx">Word</a>' +
          '<a href="/api/reports/' + encodeURIComponent(run) + '/export?format=md">MD</a>' +
        '</div></li>';
    }).join("");
  }
  function loadReports() {
    return api("/api/reports").then(function (data) { allReports = data.reports || []; renderReports(); }).catch(function () {/* ignore */});
  }
  $("search").addEventListener("input", renderReports);
  $("refresh").addEventListener("click", loadReports);

  function renderReviewerPicker() {
    var box = $("reviewer-list");
    var m = modelsData;
    if (!box || !m) return;
    var reviewers = m.reviewers || [];
    var prev = Array.prototype.slice.call(box.querySelectorAll("input:checked")).map(function (i) { return i.value; });
    if (!reviewersInitialized) {
      var ready = reviewers.filter(function (r) { return r.keyStatus !== "missing"; }).map(function (r) { return r.name; });
      prev = ready.length ? ready : reviewers.map(function (r) { return r.name; });
      reviewersInitialized = true;
    }
    box.innerHTML = reviewers.map(function (r) {
      var checked = prev.indexOf(r.name) !== -1;
      var missing = r.keyStatus === "missing";
      var tip = r.name + " · " + (r.model || "") + (missing ? "（缺少 API Key，选中后会调用失败）" : "");
      return '<label class="focus-chip' + (missing ? " warn-key" : "") + '" title="' + esc(tip) + '"><input type="checkbox" value="' + esc(r.name) + '"' + (checked ? " checked" : "") + ">" + esc(r.name) + (missing ? " · 缺 Key" : "") + "</label>";
    }).join("") || '<span class="hint">未配置评审模型</span>';
    var sel = $("chair");
    if (!sel) return;
    var names = reviewers.map(function (r) { return r.name; });
    if (m.chairman && names.indexOf(m.chairman) === -1) names.push(m.chairman);
    var cur = sel.value || m.chairman || names[0] || "";
    if (names.indexOf(cur) === -1) cur = names[0] || "";
    sel.innerHTML = names.map(function (n) { return '<option value="' + esc(n) + '"' + (n === cur ? " selected" : "") + ">" + esc(n) + "</option>"; }).join("");
  }

  function loadMeta() {
    api("/health").then(function (h) {
      $("status").innerHTML = '<span class="pill ok">服务正常 v' + esc(h.version) + '</span>' + (h.demo ? '<span class="pill accent">演示模式</span>' : '');
    }).catch(function (err) {
      $("status").innerHTML = '<span class="pill err">' + esc(err.status === 401 ? "需要访问令牌" : "连接失败") + '</span>';
    });
    api("/api/models").then(function (m) {
      modelsData = m;
      renderReviewerPicker();
      $("models").innerHTML = (m.reviewers || []).map(function (r) { return '<span class="pill">' + esc(r.name) + '</span>'; }).join("") +
        (m.chairman ? '<span class="pill accent">主席 · ' + esc(m.chairman) + '</span>' : "");
    }).catch(function () {});
  }
  function loadAll() { loadMeta(); loadReports(); }
  loadAll();
})();
`;

export function renderDashboardHtml({ version = "0.0.0" } = {}) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>评审控制台 · 评审团 pingshentuan</title>
<style>${CSS}</style>
</head>
<body>
<header class="topbar">
  <div class="wrap">
    <span class="brand"><span class="brand-mark">评</span>评审团</span>
    <span class="sep">/</span>
    <span class="topbar-doc">评审控制台</span>
    <input class="token-input" id="token" type="password" placeholder="访问令牌（可选）" autocomplete="off">
    <button class="icon-btn" id="theme-toggle" type="button" aria-label="切换深浅色" title="切换深浅色">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" stroke="none"/></svg>
    </button>
  </div>
</header>
<main class="wrap">
  <section class="hero">
    <p class="eyebrow">Console · v${esc(version)}</p>
    <h1 class="title">评审控制台</h1>
    <p class="sub">把文档交给评审团：独立评审 → 匿名交叉质疑 → 主席汇总，直接得到 Markdown / HTML / Word 报告。</p>
    <div class="chips" id="status"><span class="pill">加载中…</span></div>
    <div class="chips" id="models" style="margin-top:8px"></div>
  </section>

  <section class="card">
    <h2 class="sec-title">发起评审</h2>
    <div class="form-row">
      <span class="label">文档来源</span>
      <div class="seg">
        <button type="button" data-mode="path" class="active">本地路径</button>
        <button type="button" data-mode="text">粘贴文本</button>
      </div>
    </div>
    <div class="form-row" id="path-row">
      <label class="label" for="doc-path">文档路径（文件 / 文件夹 / .zip 压缩包，相对服务器工作目录）</label>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <input type="text" id="doc-path" placeholder="例如 examples/demo-doc.md、docs/ 文件夹或 bundle.zip" style="flex:1;min-width:220px">
        <button class="btn ghost small" id="pick-doc" type="button" style="display:none">选择本地文件…</button>
      </div>
      <p class="hint" style="margin-top:8px">文件夹与 .zip 压缩包会自动收集其中的文档 / 代码 / .docx / 图片，合并为一份「文档集合」再评审。</p>
    </div>
    <div class="form-row" id="text-row" style="display:none">
      <label class="label" for="doc-text">文档正文（Markdown / 纯文本）</label>
      <textarea id="doc-text" placeholder="# 我的方案&#10;&#10;粘贴要评审的内容…"></textarea>
    </div>
    <div class="form-row">
      <label class="label" for="image-file">附加图片（可选，最多 6 张；视觉模型会看图）</label>
      <input type="file" id="image-file" accept="image/png,image/jpeg,image/webp,image/gif" multiple>
      <div class="thumb-row" id="thumbs"></div>
    </div>
    <div class="grid3 form-row">
      <div>
        <label class="label" for="template">评审模板</label>
        <select id="template">
          <option value="general">general · 通用</option>
          <option value="prd">prd · 需求文档 / PRD</option>
          <option value="paper">paper · 论文 / 研究报告</option>
          <option value="pitch">pitch · 路演 / 商业计划</option>
          <option value="resume">resume · 简历 / 个人陈述</option>
          <option value="report">report · 总结 / 复盘</option>
        </select>
      </div>
      <div>
        <label class="label" for="rounds">评审轮次</label>
        <select id="rounds">
          <option value="2">2 · 独立评审 + 交叉质疑</option>
          <option value="1">1 · 独立评审</option>
        </select>
      </div>
      <div>
        <label class="label" for="lang">语言</label>
        <select id="lang">
          <option value="zh">中文</option>
          <option value="en">English</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <span class="label">评审模型（可多选；未勾选的不参与本次评审）</span>
      <div class="focus-list" id="reviewer-list"><span class="hint">加载模型…</span></div>
      <div style="display:flex;align-items:center;gap:10px;margin-top:10px;flex-wrap:wrap">
        <label class="label" for="chair" style="margin:0">主席模型</label>
        <select id="chair" style="width:auto;min-width:180px;max-width:100%"></select>
      </div>
    </div>
    <div class="form-row">
      <span class="label">关注维度（可选，不选则综合评审）</span>
      <div class="focus-list">
        <label class="focus-chip"><input type="checkbox" value="logic">逻辑</label>
        <label class="focus-chip"><input type="checkbox" value="facts">事实</label>
        <label class="focus-chip"><input type="checkbox" value="compliance">合规与风险</label>
        <label class="focus-chip"><input type="checkbox" value="metrics">目标与指标</label>
        <label class="focus-chip"><input type="checkbox" value="structure">结构与表达</label>
        <label class="focus-chip"><input type="checkbox" value="feasibility">可行性与成本</label>
        <label class="focus-chip"><input type="checkbox" value="competitive">市场与竞争</label>
        <label class="focus-chip"><input type="checkbox" value="writing">文风与可读性</label>
      </div>
    </div>
    <div class="form-row">
      <label class="label" for="custom-prompt">自定义提示词（可选）</label>
      <textarea id="custom-prompt" placeholder="例如：请以投资人视角评审，重点看商业模式与壁垒…" style="min-height:74px" spellcheck="false"></textarea>
    </div>
    <div class="actions">
      <button class="btn primary" id="submit" type="button">开始评审</button>
      <p class="hint">评审通常需要 10 秒–3 分钟（取决于模型数量与速度）；演示模式（--demo）即时完成。</p>
    </div>
    <div class="err-box" id="form-error" style="display:none"></div>
    <div class="result" id="result" style="display:none"></div>
  </section>

  <section class="card">
    <h2 class="sec-title"><span>历史报告</span><input class="search" id="search" type="text" placeholder="搜索标题或目录名…"></h2>
    <ul class="reports" id="reports"><li class="empty">加载中…</li></ul>
    <div class="actions" style="margin-top:14px"><button class="btn ghost small" id="refresh" type="button">刷新列表</button></div>
  </section>
</main>
<script>${CLIENT_JS}</script>
</body>
</html>
`;
}
