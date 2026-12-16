import { escapeHtml as esc } from "./markdown.js";

const CSS = `
*,*::before,*::after{box-sizing:border-box}
[hidden]{display:none!important}
html,body{height:100%}
body{margin:0;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","SF Pro Text","Segoe UI Variable Display","Segoe UI Variable Text","Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;font-size:14px;line-height:1.55;color:var(--text);background:var(--bg);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;transition:background .35s ease,color .35s ease}
::selection{background:rgba(99,102,241,.24)}
:root{
  --bg:#eef1f7;
  --surface:rgba(255,255,255,.74); --surface-solid:#ffffff; --surface-2:rgba(118,128,158,.10); --surface-3:rgba(118,128,158,.18);
  --text:#0f172a; --text-2:#4b5568; --text-3:#8a92a6;
  --hairline:rgba(15,23,42,.08); --hairline-strong:rgba(15,23,42,.17);
  --accent:#3b82f6; --accent-2:#7c5cff; --accent-soft:rgba(59,130,246,.10);
  --grad:linear-gradient(135deg,#3b82f6 0%,#6366f1 52%,#8b5cf6 100%);
  --seg-on:#ffffff;
  --shadow:0 1px 1px rgba(15,23,42,.03),0 28px 54px -28px rgba(15,23,42,.28);
  --shadow-soft:0 1px 2px rgba(15,23,42,.04),0 10px 22px -14px rgba(15,23,42,.2);
  --field:rgba(255,255,255,.8); --code:#0b1020; --code-fg:#e6ecff;
  --ok:#0e9f6e; --ok-bg:rgba(16,185,129,.12);
  --warn:#c2740a; --warn-bg:rgba(245,158,11,.15);
  --err:#dc2626; --err-bg:rgba(239,68,68,.10);
  --glow-1:rgba(78,128,255,.22); --glow-2:rgba(139,92,246,.18); --glow-3:rgba(56,189,248,.12);
}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){
  --bg:#06080f;
  --surface:rgba(255,255,255,.05); --surface-solid:#141826; --surface-2:rgba(255,255,255,.07); --surface-3:rgba(255,255,255,.13);
  --text:#f3f5fa; --text-2:#a8b0c4; --text-3:#6e768c;
  --hairline:rgba(255,255,255,.09); --hairline-strong:rgba(255,255,255,.19);
  --accent:#6aa5ff; --accent-2:#9b8cff; --accent-soft:rgba(96,150,255,.14);
  --grad:linear-gradient(135deg,#4d8dff 0%,#6d6bff 52%,#9a6bff 100%);
  --seg-on:rgba(255,255,255,.14);
  --shadow:0 1px 1px rgba(0,0,0,.45),0 30px 64px -30px rgba(0,0,0,.85);
  --shadow-soft:0 1px 2px rgba(0,0,0,.4),0 12px 26px -16px rgba(0,0,0,.75);
  --field:rgba(255,255,255,.06); --code:#04060b; --code-fg:#e6ecff;
  --ok:#34d399; --ok-bg:rgba(52,211,153,.14);
  --warn:#fbbf24; --warn-bg:rgba(251,191,36,.14);
  --err:#f87171; --err-bg:rgba(248,113,113,.14);
  --glow-1:rgba(64,116,255,.26); --glow-2:rgba(139,92,246,.2); --glow-3:rgba(34,211,238,.09);
}}
:root[data-theme="dark"]{
  --bg:#06080f;
  --surface:rgba(255,255,255,.05); --surface-solid:#141826; --surface-2:rgba(255,255,255,.07); --surface-3:rgba(255,255,255,.13);
  --text:#f3f5fa; --text-2:#a8b0c4; --text-3:#6e768c;
  --hairline:rgba(255,255,255,.09); --hairline-strong:rgba(255,255,255,.19);
  --accent:#6aa5ff; --accent-2:#9b8cff; --accent-soft:rgba(96,150,255,.14);
  --grad:linear-gradient(135deg,#4d8dff 0%,#6d6bff 52%,#9a6bff 100%);
  --seg-on:rgba(255,255,255,.14);
  --shadow:0 1px 1px rgba(0,0,0,.45),0 30px 64px -30px rgba(0,0,0,.85);
  --shadow-soft:0 1px 2px rgba(0,0,0,.4),0 12px 26px -16px rgba(0,0,0,.75);
  --field:rgba(255,255,255,.06); --code:#04060b; --code-fg:#e6ecff;
  --ok:#34d399; --ok-bg:rgba(52,211,153,.14);
  --warn:#fbbf24; --warn-bg:rgba(251,191,36,.14);
  --err:#f87171; --err-bg:rgba(248,113,113,.14);
  --glow-1:rgba(64,116,255,.26); --glow-2:rgba(139,92,246,.2); --glow-3:rgba(34,211,238,.09);
}
.app{display:flex;height:100vh;width:100vw;position:relative;isolation:isolate;background:var(--bg);overflow:hidden}
.app::before{content:"";position:absolute;inset:0;z-index:-2;pointer-events:none;background:
  radial-gradient(860px 540px at 10% -10%, var(--glow-1), transparent 62%),
  radial-gradient(780px 520px at 98% 2%, var(--glow-2), transparent 62%),
  radial-gradient(760px 560px at 58% 112%, var(--glow-3), transparent 60%)}
.app::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;opacity:.55;mix-blend-mode:soft-light;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.2'/%3E%3C/svg%3E")}
/* ---------- sidebar (deep ink) ---------- */
.sidebar{width:236px;flex:0 0 236px;display:flex;flex-direction:column;padding:0 14px 16px;color:#fff;position:relative;z-index:2;overflow:hidden;-webkit-app-region:drag;user-select:none;border-right:1px solid rgba(255,255,255,.07);
  background:linear-gradient(180deg,#101728 0%,#0b101c 56%,#080c15 100%)}
.sidebar::before{content:"";position:absolute;inset:0;pointer-events:none;background:
  radial-gradient(280px 190px at 0% 0%, rgba(79,124,255,.3), transparent 70%),
  radial-gradient(260px 210px at 100% 100%, rgba(124,92,255,.17), transparent 70%)}
.sidebar>*{position:relative}
.brand{display:flex;align-items:center;gap:11px;padding:18px 8px 16px;height:76px}
.brand-mark{width:38px;height:38px;border-radius:12px;background:linear-gradient(140deg,#5b96ff 0%,#6f6bff 55%,#9a6bff 100%);font-size:18px;font-weight:800;color:#fff;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 10px 24px -6px rgba(96,120,255,.65),inset 0 1px 0 rgba(255,255,255,.4),inset 0 -6px 12px rgba(0,0,0,.18)}
.brand-name{color:#fff;font-size:16.5px;font-weight:700;letter-spacing:.01em;line-height:1.2}
.brand-sub{color:rgba(255,255,255,.42);font-size:10px;letter-spacing:.2em;margin-top:3px}
.nav-label{margin:10px 10px 8px;font-size:10.5px;font-weight:700;letter-spacing:.18em;color:rgba(255,255,255,.34)}
.nav{display:flex;flex-direction:column;gap:4px;-webkit-app-region:no-drag}
.nav-item{position:relative;display:flex;align-items:center;gap:11px;width:100%;border:1px solid transparent;background:transparent;color:rgba(255,255,255,.66);font-family:inherit;font-size:13.5px;font-weight:600;padding:10px 12px;border-radius:12px;cursor:pointer;text-align:left;transition:background .18s ease,color .18s ease,border-color .18s ease,transform .12s ease}
.nav-item svg{width:17px;height:17px;flex:0 0 17px;opacity:.75;transition:opacity .18s ease,color .18s ease}
.nav-item:hover{background:rgba(255,255,255,.055);color:#fff}
.nav-item:active{transform:scale(.985)}
.nav-item.active{background:linear-gradient(180deg,rgba(255,255,255,.13),rgba(255,255,255,.075));color:#fff;border-color:rgba(255,255,255,.1);box-shadow:0 8px 20px -10px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.12)}
.nav-item.active svg{opacity:1;color:#9bbcff}
.nav-item.active::before{content:"";position:absolute;left:-14px;top:50%;transform:translateY(-50%);width:3px;height:18px;border-radius:0 3px 3px 0;background:linear-gradient(180deg,#7db1ff,#8f7bff);box-shadow:0 0 12px rgba(124,150,255,.8)}
.nav-count{margin-left:auto;font-size:11px;font-weight:700;background:rgba(255,255,255,.1);color:rgba(255,255,255,.72);border-radius:999px;padding:1px 8px;min-width:22px;text-align:center}
.nav-item.active .nav-count{background:rgba(255,255,255,.16);color:#fff}
.sidebar-foot{margin-top:auto;-webkit-app-region:no-drag}
.sidebar-tag{display:flex;align-items:center;gap:6px;margin:0 6px 10px;font-size:11px;color:rgba(255,255,255,.36);letter-spacing:.02em}
.sidebar-tag::before{content:"";width:5px;height:5px;border-radius:50%;background:rgba(255,255,255,.32)}
.status-card{display:flex;align-items:center;gap:10px;padding:11px 12px;border-radius:14px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.09);box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}
.dot{width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,.3);flex:0 0 8px}
.dot.on{background:#34d399;box-shadow:0 0 0 3px rgba(52,211,153,.18),0 0 12px rgba(52,211,153,.7)}
.dot.err{background:#f87171;box-shadow:0 0 0 3px rgba(248,113,113,.2)}
.status-title{font-size:12.5px;font-weight:650;line-height:1.3;color:rgba(255,255,255,.92)}
.status-sub{font-size:11px;color:rgba(255,255,255,.42);margin-top:2px}
/* ---------- main ---------- */
.main{flex:1;min-width:0;display:flex;flex-direction:column;height:100vh;position:relative}
.titlebar{height:40px;flex:0 0 40px;display:flex;align-items:center;justify-content:flex-end;-webkit-app-region:drag;padding-right:2px}
.win-controls{display:flex;-webkit-app-region:no-drag;height:100%}
.win-btn{width:46px;height:100%;border:none;background:transparent;color:var(--text-3);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background .15s ease,color .15s ease}
.win-btn:hover{background:var(--surface-2);color:var(--text)}
.win-btn.close:hover{background:#e81123;color:#fff}
.win-btn svg{width:11px;height:11px;display:block}
.content{flex:1;overflow-y:auto;padding:0 44px 64px;scroll-behavior:smooth}
.content::-webkit-scrollbar{width:10px}
.content::-webkit-scrollbar-thumb{background:var(--hairline-strong);border-radius:999px;border:3px solid transparent;background-clip:content-box}
.content::-webkit-scrollbar-thumb:hover{background:var(--text-3);border:3px solid transparent;background-clip:content-box}
.page{display:none;max-width:1060px;margin:0 auto;animation:pageIn .34s cubic-bezier(.2,.7,.2,1) both}
.page.active{display:block}
@keyframes pageIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@keyframes rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
.page-head{margin:16px 0 22px}
.eyebrow{display:inline-flex;align-items:center;gap:7px;margin:0 0 12px;padding:4px 11px 4px 9px;border-radius:999px;font-size:10px;font-weight:700;letter-spacing:.16em;color:var(--accent);background:var(--surface);border:1px solid var(--hairline);box-shadow:var(--shadow-soft)}
.eyebrow::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--grad);box-shadow:0 0 8px rgba(99,102,241,.75)}
.page-head h1{margin:0 0 9px;font-size:clamp(1.75rem,3.3vw,2.4rem);font-weight:750;letter-spacing:-.035em;line-height:1.1;color:var(--text)}
.lead{margin:0;color:var(--text-2);font-size:14.5px;max-width:600px;line-height:1.65}
/* ---------- cards ---------- */
.card{position:relative;background:var(--surface);border:1px solid var(--hairline);border-radius:24px;box-shadow:var(--shadow);padding:26px 28px;backdrop-filter:saturate(160%) blur(22px);-webkit-backdrop-filter:saturate(160%) blur(22px)}
.card::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.55)}
:root[data-theme="dark"] .card::before{box-shadow:inset 0 1px 0 rgba(255,255,255,.07)}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .card::before{box-shadow:inset 0 1px 0 rgba(255,255,255,.07)}}
.card + .card{margin-top:18px}
.card-title{display:flex;align-items:center;gap:9px;margin:0 0 16px;font-size:13px;font-weight:700;letter-spacing:.01em;color:var(--text-2)}
.card-title::before{content:"";width:4px;height:14px;border-radius:999px;background:var(--grad);box-shadow:0 0 10px rgba(99,102,241,.5);flex:0 0 4px}
.card-title .ct-note{margin-left:auto;display:inline-flex;align-items:center;gap:8px;font-size:11.5px;font-weight:500;letter-spacing:.01em;color:var(--text-3)}
/* ---------- compose ---------- */
.compose-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:18px;align-items:stretch}
@media (max-width:980px){.compose-grid{grid-template-columns:1fr}}
.doc-card{padding:22px 24px;display:flex;flex-direction:column;transition:border-color .2s ease,box-shadow .2s ease,background .2s ease}
.doc-card.dragging{border-color:var(--accent);box-shadow:0 0 0 4px var(--accent-soft),var(--shadow)}
.doc-card.dragging .path-field{border-color:var(--accent);border-style:solid;background:var(--accent-soft)}
.seg{display:inline-flex;background:var(--surface-2);border:1px solid var(--hairline);border-radius:12px;padding:3px;gap:2px;align-self:flex-start}
.seg button{border:none;background:transparent;color:var(--text-2);font-family:inherit;font-size:12.5px;font-weight:650;padding:6px 14px;border-radius:9px;cursor:pointer;white-space:nowrap;transition:background .18s ease,color .18s ease,box-shadow .18s ease}
.seg button:hover{color:var(--text)}
.seg button.active{background:var(--seg-on);color:var(--text);box-shadow:0 1px 2px rgba(15,23,42,.12),0 1px 1px rgba(15,23,42,.06)}
#mode-path:not([hidden]),#mode-text:not([hidden]){display:flex;flex-direction:column;flex:1;min-height:0}
#mode-text:not([hidden]) textarea#doc-text{flex:1}
.drop-zone{flex:1;min-height:224px;margin-top:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:8px;padding:22px 22px 18px;border:1.5px dashed var(--hairline-strong);border-radius:18px;background:linear-gradient(180deg,var(--field),transparent 140%);transition:border-color .2s ease,background .2s ease,box-shadow .2s ease}
.drop-zone:hover{border-color:var(--accent)}
.doc-card.dragging .drop-zone{border-color:var(--accent);border-style:solid;background:var(--accent-soft);box-shadow:0 0 0 4px var(--accent-soft)}
.drop-ico{width:48px;height:48px;border-radius:15px;display:inline-flex;align-items:center;justify-content:center;color:#fff;background:var(--grad);box-shadow:0 12px 24px -10px rgba(92,110,255,.65),inset 0 1px 0 rgba(255,255,255,.35)}
.drop-ico svg{width:22px;height:22px}
.drop-title{margin:3px 0 0;font-size:15px;font-weight:700;letter-spacing:-.01em;color:var(--text)}
.drop-sub{margin:0;font-size:12px;color:var(--text-3);line-height:1.6}
.drop-zone .path-field{width:100%;max-width:520px;margin-top:8px;border-style:solid;background:var(--surface-solid);border-color:var(--hairline);box-shadow:var(--shadow-soft)}
.drop-zone .path-field .btn-ghost{padding:6px 12px;font-size:12px;flex:0 0 auto}
.drop-zone .path-field:hover{border-color:var(--accent)}
.brief{margin-top:16px;padding:13px 15px;border-radius:16px;background:var(--field);border:1px solid var(--hairline)}
.brief-cap{font-size:10.5px;font-weight:700;letter-spacing:.14em;color:var(--text-3);margin-bottom:8px}
.brief-main{display:flex;align-items:center;gap:11px}
.brief-avatars{display:flex;flex:0 0 auto}
.b-av{width:26px;height:26px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:750;color:#fff;border:2px solid var(--surface-solid);margin-left:-6px;box-shadow:0 4px 10px -4px rgba(15,23,42,.3)}
.b-av:first-child{margin-left:0}
.b-av.av-1{background:linear-gradient(135deg,#5b96ff,#6f6bff)}
.b-av.av-2{background:linear-gradient(135deg,#7c5cff,#a855f7)}
.b-av.av-3{background:linear-gradient(135deg,#0ea5e9,#22d3ee)}
.b-av.av-4{background:linear-gradient(135deg,#f59e0b,#f97316)}
.b-av.more{background:var(--surface-2);color:var(--text-2)}
.brief-text{min-width:0}
.brief-text b{display:block;font-size:13px;font-weight:650;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.brief-text span{display:block;font-size:11.5px;color:var(--text-3);margin-top:1px;line-height:1.45}
.path-field{display:flex;align-items:center;gap:11px;margin-top:16px;border:1.5px dashed var(--hairline-strong);background:var(--field);border-radius:16px;padding:9px 10px 9px 11px;transition:border-color .2s ease,box-shadow .2s ease,background .2s ease}
.path-field:hover{border-color:var(--accent)}
.path-field:focus-within{border-style:solid;border-color:var(--accent);box-shadow:0 0 0 4px var(--accent-soft);background:var(--surface-solid)}
.path-ico{width:36px;height:36px;flex:0 0 36px;border-radius:11px;background:var(--accent-soft);color:var(--accent);display:inline-flex;align-items:center;justify-content:center}
.path-ico svg{width:18px;height:18px}
.path-field input{flex:1;min-width:0;border:none;outline:none;background:transparent;color:var(--text);font-size:13.5px;font-family:ui-monospace,"Cascadia Code","SF Mono",SFMono-Regular,Menlo,Consolas,monospace;padding:7px 0}
.path-field input::placeholder{color:var(--text-3);font-family:inherit}
textarea#doc-text{width:100%;margin-top:16px;min-height:220px;border:1px solid var(--hairline);background:var(--field);color:var(--text);border-radius:16px;padding:16px 18px;font-size:13px;line-height:1.75;font-family:ui-monospace,"Cascadia Code","SF Mono",SFMono-Regular,Menlo,Consolas,monospace;resize:vertical;outline:none;transition:border-color .2s ease,box-shadow .2s ease,background .2s ease}
textarea#doc-text:focus{border-color:var(--accent);box-shadow:0 0 0 4px var(--accent-soft);background:var(--surface-solid)}
.prompt-area{width:100%;min-height:74px;border:1px solid var(--hairline);background:var(--field);color:var(--text);border-radius:14px;padding:10px 12px;font-size:12.5px;line-height:1.65;font-family:inherit;resize:vertical;outline:none;transition:border-color .2s ease,box-shadow .2s ease,background .2s ease}
.prompt-area::placeholder{color:var(--text-3)}
.prompt-area:focus{border-color:var(--accent);box-shadow:0 0 0 4px var(--accent-soft);background:var(--surface-solid)}
.attach-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:16px 0 4px}
.thumbs{display:flex;gap:8px;flex-wrap:wrap}
.thumb{position:relative;display:inline-flex;align-items:center;gap:8px;padding:5px 8px 5px 5px;border-radius:12px;background:var(--field);border:1px solid var(--hairline);font-size:12px;color:var(--text-2)}
.thumb img{width:34px;height:34px;object-fit:cover;border-radius:8px}
.thumb button{border:none;background:transparent;color:var(--text-3);cursor:pointer;font-size:15px;line-height:1;padding:0 3px}
.thumb button:hover{color:var(--err)}
.hint{margin:10px 0 0;font-size:12px;color:var(--text-3);line-height:1.65}
.hint.center{text-align:center}
.flow{margin-top:auto;padding-top:20px;border-top:1px solid var(--hairline);display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.flow-cap{flex:0 0 100%;margin-bottom:4px;font-size:10.5px;font-weight:700;letter-spacing:.14em;color:var(--text-3)}
.flow-step{display:flex;align-items:center;gap:10px;flex:1 1 0;min-width:132px}
.flow-num{width:28px;height:28px;flex:0 0 28px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:750;color:#fff;background:linear-gradient(135deg,#5b96ff,#6f6bff);box-shadow:0 6px 14px -4px rgba(92,110,255,.55);font-variant-numeric:tabular-nums}
.flow-step:nth-of-type(2) .flow-num{background:linear-gradient(135deg,#6f6bff,#8b5cf6)}
.flow-step:nth-of-type(3) .flow-num{background:linear-gradient(135deg,#8b5cf6,#a855f7)}
.flow-step b{display:block;font-size:12.5px;font-weight:650;line-height:1.3;color:var(--text)}
.flow-step small{display:block;font-size:11px;color:var(--text-3);line-height:1.45;margin-top:1px}
.flow-arrow{color:var(--text-3);opacity:.55;font-size:12px;flex:0 0 auto}
.followup-banner{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:14px;padding:10px 14px;border-radius:13px;background:var(--accent-soft);border:1px solid rgba(59,130,246,.18);color:var(--accent);font-size:12.5px;font-weight:650;line-height:1.5}
.followup-banner::before{content:"↻";font-weight:800}
.followup-banner button{border:none;background:transparent;color:inherit;cursor:pointer;font-family:inherit;font-size:12px;font-weight:700;padding:0 2px;opacity:.85;text-decoration:underline;text-underline-offset:2px}
.followup-banner button:hover{opacity:1}
/* ---------- options card ---------- */
.options-card{padding:22px 24px;display:flex;flex-direction:column}
.opt-block{margin-bottom:15px}
.opt-label{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:var(--text-2);margin-bottom:8px;letter-spacing:.01em}
.opt-label em{font-style:normal;font-weight:500;color:var(--text-3);font-size:11px}
.opt-inline{display:flex;flex-wrap:wrap;gap:0 18px;align-items:flex-start}
.opt-inline > .opt-block{flex:1 1 150px}
.chips-row{display:flex;flex-wrap:wrap;gap:7px}
.chip{border:1px solid var(--hairline);background:var(--field);color:var(--text-2);font-family:inherit;font-size:12.5px;font-weight:600;padding:6px 13px;border-radius:999px;cursor:pointer;transition:all .18s ease;user-select:none}
.chip:hover{border-color:var(--hairline-strong);color:var(--text);transform:translateY(-1px)}
.chip.active{background:var(--accent-soft);border-color:rgba(59,130,246,.4);color:var(--accent);box-shadow:0 2px 8px -2px var(--accent-soft)}
#reviewer-chips .chip{display:inline-flex;align-items:center;gap:7px;padding:6px 12px 6px 8px}
#reviewer-chips .chip::before{content:"";width:18px;height:18px;border-radius:6px;flex:0 0 18px;background:linear-gradient(135deg,#5b96ff,#7c5cff);opacity:.5;transition:opacity .18s ease}
#reviewer-chips .chip:nth-child(3n+2)::before{background:linear-gradient(135deg,#7c5cff,#a855f7)}
#reviewer-chips .chip:nth-child(3n)::before{background:linear-gradient(135deg,#0ea5e9,#22d3ee)}
#reviewer-chips .chip.active::before{opacity:1}
#reviewer-chips .chip.warn-key{border-style:dashed;opacity:.8}
#reviewer-chips .chip.warn-key::after{content:"缺 Key";font-size:10px;font-weight:650;color:var(--warn);background:var(--warn-bg);padding:1px 6px;border-radius:999px}
.chair-row{display:flex;align-items:center;gap:9px;margin-top:10px;flex-wrap:wrap}
.chair-row .opt-label{margin:0}
.model-select{height:34px;border:1px solid var(--hairline);background-color:var(--field);color:var(--text);border-radius:10px;padding:0 30px 0 11px;font-size:12.5px;font-weight:600;font-family:inherit;outline:none;max-width:100%;appearance:none;-webkit-appearance:none;cursor:pointer;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%238a92a6' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 11px center;transition:border-color .2s ease,box-shadow .2s ease}
.model-select:focus{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft)}
.btn-primary{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:9px;width:100%;border:none;border-radius:15px;padding:13px 18px;font-family:inherit;font-size:14.5px;font-weight:700;letter-spacing:.01em;color:#fff;background:var(--grad);box-shadow:0 12px 26px -10px rgba(79,110,255,.65),inset 0 1px 0 rgba(255,255,255,.28);cursor:pointer;transition:transform .15s ease,box-shadow .2s ease,filter .2s ease,opacity .2s ease;margin-top:4px;overflow:hidden}
.btn-primary::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(255,255,255,.16),transparent 55%);pointer-events:none}
.btn-primary:hover{filter:brightness(1.05);box-shadow:0 16px 32px -10px rgba(79,110,255,.75),inset 0 1px 0 rgba(255,255,255,.3)}
.btn-primary:active{transform:scale(.985)}
.btn-primary:disabled{opacity:.55;cursor:not-allowed;transform:none;filter:grayscale(.2)}
.btn-primary.small,.btn-ghost.small{padding:7px 15px;font-size:12.5px;border-radius:999px;width:auto}
.btn-primary .btn-arrow{position:relative;z-index:1;display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:rgba(255,255,255,.2);font-size:12px}
.btn-ghost{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--hairline);background:var(--field);color:var(--text);font-family:inherit;font-size:12.5px;font-weight:600;padding:7px 15px;border-radius:999px;cursor:pointer;text-decoration:none;transition:background .18s ease,border-color .18s ease,transform .15s ease,box-shadow .18s ease}
.btn-ghost:hover{background:var(--surface-solid);border-color:var(--hairline-strong);box-shadow:var(--shadow-soft);transform:translateY(-1px)}
.btn-ghost.accent{color:var(--accent);border-color:transparent;background:var(--accent-soft)}
/* ---------- alerts ---------- */
.alert{margin-top:16px;padding:13px 16px;border-radius:14px;font-size:13px;line-height:1.6;white-space:pre-wrap;word-break:break-word}
.alert.error{background:var(--err-bg);color:var(--err);border:1px solid rgba(239,68,68,.18)}
.alert.info{background:var(--accent-soft);color:var(--accent);border:1px solid rgba(59,130,246,.16)}
/* ---------- result ---------- */
.result-area{margin-top:20px}
.result-card{animation:rise .45s cubic-bezier(.2,.7,.2,1) both;padding:26px 28px}
.result-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px}
.verdict{display:inline-flex;align-items:center;gap:7px;padding:6px 14px;border-radius:999px;font-size:12.5px;font-weight:750;white-space:nowrap}
.verdict::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}
.verdict.pass{background:var(--ok-bg);color:var(--ok)}
.verdict.revise{background:var(--warn-bg);color:var(--warn)}
.verdict.reject{background:var(--err-bg);color:var(--err)}
.verdict.none{background:var(--surface-2);color:var(--text-2)}
.result-title{margin:0;font-size:20px;font-weight:750;letter-spacing:-.02em;flex:1;min-width:120px;line-height:1.3}
.run-pill{font-size:11px;font-family:ui-monospace,"Cascadia Code","SF Mono",SFMono-Regular,Menlo,Consolas,monospace;color:var(--text-3);background:var(--surface-2);border:1px solid var(--hairline);padding:4px 11px;border-radius:999px;white-space:nowrap}
.reviewer-line{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin:0 0 4px}
.reviewer-line .rl-label{font-size:10.5px;font-weight:750;letter-spacing:.12em;color:var(--text-3);margin-right:2px}
.reviewer-tag{display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;font-size:12px;font-weight:650;background:var(--field);border:1px solid var(--hairline);color:var(--text-2)}
.reviewer-tag.ok{color:var(--ok);border-color:rgba(16,185,129,.22);background:var(--ok-bg)}
.reviewer-tag.fail{color:var(--err);border-color:rgba(239,68,68,.22);background:var(--err-bg)}
.reviewer-tag.chair{color:#fff;border-color:transparent;background:var(--grad);box-shadow:0 6px 14px -6px rgba(99,102,241,.6)}
.reviewer-tag small{font-weight:600;opacity:.72;font-family:ui-monospace,"Cascadia Code","SF Mono",SFMono-Regular,Menlo,Consolas,monospace;font-size:10.5px}
.stat-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:18px 0}
@media (max-width:720px){.stat-grid{grid-template-columns:repeat(2,1fr)}}
.stat{position:relative;background:var(--field);border:1px solid var(--hairline);border-radius:16px;padding:14px 16px;overflow:hidden}
.stat::after{content:"";position:absolute;right:-26px;top:-26px;width:76px;height:76px;border-radius:50%;background:radial-gradient(closest-side,var(--accent-soft),transparent);pointer-events:none}
.stat .k{margin:0 0 5px;font-size:11.5px;color:var(--text-2);font-weight:650;letter-spacing:.02em}
.stat .v{margin:0;font-size:26px;font-weight:750;letter-spacing:-.03em;line-height:1.1;font-variant-numeric:tabular-nums}
.result-actions{display:flex;flex-wrap:wrap;gap:9px;align-items:center;margin-top:2px}
.result-foot{margin:16px 0 0;font-size:12px;color:var(--text-3);line-height:1.7}
details.result-details{margin-top:16px;border-top:1px solid var(--hairline);padding-top:14px}
details.result-details summary{cursor:pointer;font-size:12.5px;font-weight:650;color:var(--text-2);list-style:none;display:inline-flex;align-items:center;gap:7px;padding:6px 13px;border-radius:999px;background:var(--field);border:1px solid var(--hairline);transition:background .18s ease,color .18s ease}
details.result-details summary:hover{color:var(--text);background:var(--surface-solid)}
details.result-details summary::-webkit-details-marker{display:none}
details.result-details summary::before{content:"＋";font-size:12px;color:var(--text-3)}
details.result-details[open] summary::before{content:"－"}
pre.result-pre{margin:12px 0 0;padding:18px 20px;border-radius:16px;background:var(--code);color:var(--code-fg);max-height:340px;overflow:auto;font-size:12.5px;line-height:1.75;white-space:pre-wrap;word-break:break-word;font-family:ui-monospace,"Cascadia Code","SF Mono",SFMono-Regular,Menlo,Consolas,monospace;border:1px solid rgba(255,255,255,.06)}
/* ---------- running ---------- */
.running-card{display:flex;align-items:center;gap:18px;margin-top:20px;position:relative;overflow:hidden}
.spinner{width:44px;height:44px;flex:0 0 44px;border-radius:50%;background:conic-gradient(from 0deg,transparent 0 22%,#5b96ff 55%,#8b5cf6 100%);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.running-title{margin:0 0 3px;font-size:15px;font-weight:700}
.running-sub{margin:0;font-size:12.5px;color:var(--text-2)}
.running-steps{display:flex;gap:6px;margin-left:auto;flex-wrap:wrap}
.step-pill{font-size:11.5px;font-weight:650;color:var(--text-2);background:var(--field);border:1px solid var(--hairline);padding:5px 11px;border-radius:999px}
.shimmer{height:3px;border-radius:999px;background:var(--surface-2);overflow:hidden;margin-top:16px;position:relative}
.shimmer::after{content:"";position:absolute;inset:0;width:40%;border-radius:999px;background:linear-gradient(90deg,transparent,#5b96ff,#8b5cf6,transparent);opacity:.75;animation:slide 1.4s ease-in-out infinite}
@keyframes slide{from{transform:translateX(-110%)}to{transform:translateX(280%)}}
/* ---------- history ---------- */
.toolbar{display:flex;align-items:center;gap:10px;margin-bottom:16px;flex-wrap:wrap}
.search-box{display:flex;align-items:center;gap:8px;flex:1;min-width:200px;max-width:420px;border:1px solid var(--hairline);background:var(--field);border-radius:999px;padding:9px 15px;transition:border-color .2s ease,box-shadow .2s ease,background .2s ease}
.search-box:focus-within{border-color:var(--accent);box-shadow:0 0 0 4px var(--accent-soft);background:var(--surface-solid)}
.search-box svg{width:15px;height:15px;color:var(--text-3);flex:0 0 15px}
.search-box input{flex:1;border:none;outline:none;background:transparent;color:var(--text);font-family:inherit;font-size:13px;min-width:0}
.history-list{display:flex;flex-direction:column;gap:12px}
.history-item{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:18px 22px;border-radius:20px;transition:transform .18s ease,box-shadow .2s ease,border-color .2s ease}
.history-item:hover{transform:translateY(-2px);box-shadow:var(--shadow);border-color:var(--hairline-strong)}
.hi-main{flex:1;min-width:200px;display:flex;gap:12px;align-items:flex-start}
.hi-dot{width:9px;height:9px;border-radius:50%;margin-top:6px;flex:0 0 9px;background:var(--text-3)}
.hi-dot.pass{background:#10b981;box-shadow:0 0 0 4px rgba(16,185,129,.14)}
.hi-dot.revise{background:#f59e0b;box-shadow:0 0 0 4px rgba(245,158,11,.16)}
.hi-dot.reject{background:#ef4444;box-shadow:0 0 0 4px rgba(239,68,68,.14)}
.hi-title{margin:0;font-size:15px;font-weight:700;letter-spacing:-.01em;word-break:break-word}
.hi-meta{margin:3px 0 0;font-size:11.5px;color:var(--text-3);font-family:ui-monospace,"Cascadia Code","SF Mono",SFMono-Regular,Menlo,Consolas,monospace;word-break:break-all}
.hi-tags{display:flex;gap:6px;flex-wrap:wrap}
.pill{display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:650;white-space:nowrap;background:var(--surface-2);color:var(--text-2);border:1px solid var(--hairline)}
.pill.ok{background:var(--ok-bg);color:var(--ok);border-color:transparent}
.pill.warn{background:var(--warn-bg);color:var(--warn);border-color:transparent}
.pill.err{background:var(--err-bg);color:var(--err);border-color:transparent}
.pill.accent{background:var(--accent-soft);color:var(--accent);border-color:transparent}
.hi-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.empty{padding:46px 20px 42px;text-align:center;color:var(--text-3)}
.empty-icon{width:58px;height:58px;margin:0 auto 14px;border-radius:18px;background:linear-gradient(180deg,var(--field),var(--surface-2));border:1px solid var(--hairline);display:flex;align-items:center;justify-content:center;color:var(--text-3);box-shadow:var(--shadow-soft)}
.empty-icon svg{width:25px;height:25px}
.empty-title{margin:0 0 4px;font-size:15px;font-weight:650;color:var(--text-2)}
.empty-sub{margin:0 0 16px;font-size:13px}
/* ---------- settings ---------- */
.model-list{display:flex;flex-direction:column}
.model-row{display:flex;align-items:center;gap:12px;padding:13px 0;border-top:1px solid var(--hairline);flex-wrap:wrap}
.model-row:first-child{border-top:none;padding-top:2px}
.model-name{display:inline-flex;align-items:center;gap:8px;font-weight:700;font-size:13.5px;min-width:96px}
.model-name::before{content:"";width:8px;height:8px;border-radius:3px;background:var(--grad);flex:0 0 8px;opacity:.85}
.model-id{font-family:ui-monospace,"Cascadia Code","SF Mono",SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;color:var(--text-3);flex:1;min-width:120px;word-break:break-all}
.info-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin-bottom:16px}
@media (max-width:760px){.info-grid{grid-template-columns:1fr}}
.info-tile{padding:14px 16px;border-radius:16px;background:var(--field);border:1px solid var(--hairline)}
.info-tile .k{margin:0 0 4px;font-size:11.5px;font-weight:650;color:var(--text-3);letter-spacing:.04em}
.info-tile .v{margin:0;font-size:14px;font-weight:650;word-break:break-all}
.step-list{margin:0;padding:0;list-style:none;counter-reset:st}
.step-list li{position:relative;padding:2px 0 14px 38px;counter-increment:st;font-size:13.5px;color:var(--text-2);line-height:1.65}
.step-list li:last-child{padding-bottom:0}
.step-list li::before{content:counter(st);position:absolute;left:0;top:0;width:25px;height:25px;border-radius:8px;background:var(--grad);color:#fff;font-size:12px;font-weight:750;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 12px -5px rgba(99,102,241,.55)}
.step-list b{color:var(--text);font-weight:650}
code.inline{font-family:ui-monospace,"Cascadia Code","SF Mono",SFMono-Regular,Menlo,Consolas,monospace;font-size:.9em;background:var(--surface-2);border:1px solid var(--hairline);padding:1px 6px;border-radius:6px}
.actions-row{display:flex;gap:9px;flex-wrap:wrap}
/* setup / agent / picker extras */
.setup-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px}
.setup-row .sn{font-weight:650;font-size:13.5px;min-width:84px}
.setup-input{flex:1;min-width:140px;height:34px;border:1px solid var(--hairline);background:var(--field);color:var(--text);border-radius:10px;padding:0 12px;font-size:12.5px;font-family:inherit;outline:none;transition:border-color .2s ease,box-shadow .2s ease}
.setup-input:focus{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft)}
.setup-row .opt-hint{font-size:11.5px;color:var(--text-3);flex:0 0 auto}
.setup-chair{display:flex;gap:10px;align-items:center;margin-top:14px}
.setup-chair .sn{font-weight:650;font-size:13.5px;min-width:84px}
.setup-chair select{height:34px;border:1px solid var(--hairline);background-color:var(--field);color:var(--text);border-radius:10px;padding:0 10px;font-size:12.5px;font-family:inherit;outline:none}
.agent-path{font-family:ui-monospace,"Cascadia Code","SF Mono",SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;color:var(--text-3);flex:1;min-width:160px;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
details.agent-details{margin-top:14px;border-top:1px solid var(--hairline);padding-top:12px}
details.agent-details summary{cursor:pointer;font-size:12.5px;font-weight:600;color:var(--text-2);list-style:none;display:flex;align-items:center;gap:6px}
details.agent-details summary::-webkit-details-marker{display:none}
details.agent-details summary::before{content:"＋";color:var(--text-3)}
details.agent-details[open] summary::before{content:"－"}
.agent-prompt{margin:10px 0 0;padding:14px 16px;border-radius:12px;background:var(--code);border:1px solid rgba(255,255,255,.06);color:var(--code-fg);font-family:ui-monospace,"Cascadia Code","SF Mono",SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:1.65;white-space:pre-wrap;word-break:break-word;max-height:260px;overflow:auto}
.kbd{font-family:ui-monospace,"Cascadia Code","SF Mono",SFMono-Regular,Menlo,Consolas,monospace;font-size:10.5px;border:1px solid var(--hairline);border-bottom-width:2px;border-radius:5px;padding:0 5px;background:var(--surface-2);color:var(--text-2)}
/* ---------- sidebar tasks ---------- */
.side-tasks{flex:1;min-height:0;display:flex;flex-direction:column;margin-top:6px;-webkit-app-region:no-drag}
.side-tasks-head{display:flex;align-items:center;justify-content:space-between;margin:10px 10px 6px;font-size:10.5px;font-weight:700;letter-spacing:.18em;color:rgba(255,255,255,.34)}
.side-tasks-head button{border:none;background:transparent;color:rgba(255,255,255,.42);font-family:inherit;font-size:10.5px;font-weight:600;cursor:pointer;padding:2px 6px;border-radius:6px;letter-spacing:0;transition:background .16s ease,color .16s ease}
.side-tasks-head button:hover{color:#fff;background:rgba(255,255,255,.08)}
.side-tasks-list{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:3px;padding:0 2px 6px 0}
.side-tasks-list::-webkit-scrollbar{width:6px}
.side-tasks-list::-webkit-scrollbar-thumb{background:rgba(255,255,255,.14);border-radius:999px}
.side-tasks-empty{margin:4px 10px;font-size:11.5px;color:rgba(255,255,255,.32);line-height:1.65}
.task-item{display:flex;align-items:flex-start;gap:8px;width:100%;border:1px solid transparent;background:transparent;color:inherit;font-family:inherit;text-align:left;padding:7px 9px;border-radius:11px;cursor:pointer;transition:background .16s ease,border-color .16s ease}
.task-item:hover{background:rgba(255,255,255,.055)}
.task-item.selected{background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.12)}
.task-state{width:15px;height:15px;flex:0 0 15px;margin-top:1px;display:inline-flex;align-items:center;justify-content:center}
.task-dot{width:7px;height:7px;border-radius:50%;background:rgba(255,255,255,.3)}
.task-dot.done{background:#34d399;box-shadow:0 0 8px rgba(52,211,153,.7)}
.task-dot.error{background:#f87171}
.task-dot.queued{background:#fbbf24}
.task-spin{width:12px;height:12px;border-radius:50%;border:1.6px solid rgba(255,255,255,.16);border-top-color:#8fb4ff;animation:spin .8s linear infinite}
.task-body{min-width:0;flex:1}
.task-title{display:block;font-size:12px;font-weight:600;color:rgba(255,255,255,.8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.4}
.task-item.selected .task-title{color:#fff}
.task-sub{display:block;margin-top:1px;font-size:10.5px;color:rgba(255,255,255,.38);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.task-item.running .task-sub{color:#9bbcff}
/* ---------- task live panel & per-AI process ---------- */
.task-live-head{display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:14px}
.task-live-head .spinner{width:40px;height:40px;flex:0 0 40px}
.task-live-sub{margin:3px 0 0;font-size:12.5px;color:var(--text-2);line-height:1.55}
.task-live-card .shimmer{margin-top:2px;margin-bottom:16px}
.stage-stepper{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:0 0 4px}
.stage-pill{display:inline-flex;align-items:center;gap:7px;padding:6px 13px;border-radius:999px;font-size:12px;font-weight:650;background:var(--field);border:1px solid var(--hairline);color:var(--text-3)}
.stage-pill .sp-dot{width:7px;height:7px;border-radius:50%;background:var(--hairline-strong)}
.stage-pill.active{color:var(--accent);border-color:rgba(59,130,246,.35);background:var(--accent-soft)}
.stage-pill.active .sp-dot{background:var(--accent);box-shadow:0 0 8px rgba(59,130,246,.8);animation:pulse 1.2s ease-in-out infinite}
.stage-pill.done{color:var(--ok);border-color:rgba(16,185,129,.25);background:var(--ok-bg)}
.stage-pill.done .sp-dot{background:var(--ok)}
.stage-pill.skipped{opacity:.55}
.stage-arrow{color:var(--text-3);opacity:.5;font-size:11px}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.35}}
.stage-section{margin-top:18px}
.stage-head{display:flex;align-items:center;gap:9px;margin:0 0 10px;font-size:13px;font-weight:700;color:var(--text-2);letter-spacing:.01em}
.stage-head .sh-num{width:21px;height:21px;border-radius:7px;background:var(--grad);color:#fff;font-size:10.5px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 4px 10px -4px rgba(99,102,241,.6)}
.stage-head .sh-meta{margin-left:auto;font-weight:500;font-size:11.5px;color:var(--text-3)}
.ai-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:12px}
.ai-card{position:relative;border:1px solid var(--hairline);background:var(--field);border-radius:16px;padding:14px 15px;min-width:0;display:flex;flex-direction:column;gap:4px;transition:border-color .2s ease,box-shadow .2s ease}
.ai-card.busy{border-color:rgba(59,130,246,.32);box-shadow:0 0 0 3px var(--accent-soft)}
.ai-card.ok{border-color:rgba(16,185,129,.22)}
.ai-card.fail{border-color:rgba(239,68,68,.26)}
.ai-card.chair{background:linear-gradient(180deg,var(--accent-soft),var(--field) 56%);border-color:rgba(99,102,241,.2)}
.ai-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ai-av{width:28px;height:28px;flex:0 0 28px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;color:#fff;background:linear-gradient(135deg,#5b96ff,#6f6bff);box-shadow:0 4px 10px -4px rgba(92,110,255,.5)}
.ai-grid .ai-card:nth-child(3n+2) .ai-av{background:linear-gradient(135deg,#7c5cff,#a855f7)}
.ai-grid .ai-card:nth-child(3n) .ai-av{background:linear-gradient(135deg,#0ea5e9,#22d3ee)}
.ai-card.chair .ai-av{background:var(--grad)}
.ai-name{font-weight:700;font-size:13px;line-height:1.25;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ai-model{font-family:ui-monospace,"Cascadia Code","SF Mono",SFMono-Regular,Menlo,Consolas,monospace;font-size:10.5px;color:var(--text-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:150px}
.ai-status{margin-left:auto;display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:650;white-space:nowrap}
.ai-status.pending{color:var(--text-3)}
.ai-status.running{color:var(--accent)}
.ai-status.ok{color:var(--ok)}
.ai-status.fail{color:var(--err)}
.ai-status .mini-spin{width:11px;height:11px;border-radius:50%;border:1.5px solid rgba(59,130,246,.25);border-top-color:var(--accent);animation:spin .8s linear infinite}
.ai-block{margin-top:9px;border-top:1px dashed var(--hairline);padding-top:8px}
.ai-block summary{cursor:pointer;font-size:11.5px;font-weight:650;color:var(--text-2);list-style:none;display:flex;align-items:center;gap:6px}
.ai-block summary::-webkit-details-marker{display:none}
.ai-block summary::before{content:"＋";font-size:11px;color:var(--text-3)}
.ai-block[open] summary::before{content:"－"}
.ai-block summary em{font-style:normal;font-weight:500;font-size:10.5px;color:var(--text-3);margin-left:auto}
.ai-think{margin:8px 0 0;padding:10px 12px;border-left:3px solid rgba(124,92,255,.45);border-radius:0 10px 10px 0;background:var(--surface-2);color:var(--text-2);font-size:11.5px;line-height:1.7;white-space:pre-wrap;word-break:break-word;max-height:170px;overflow:auto}
.ai-body{margin:8px 0 0;padding:11px 12px;border-radius:11px;background:var(--surface-solid);border:1px solid var(--hairline);color:var(--text);font-size:11.5px;line-height:1.7;white-space:pre-wrap;word-break:break-word;max-height:230px;overflow:auto;font-family:ui-monospace,"Cascadia Code","SF Mono",SFMono-Regular,Menlo,Consolas,monospace}
.ai-error{margin:9px 0 0;font-size:11.5px;color:var(--err);line-height:1.6;white-space:pre-wrap;word-break:break-word}
.ai-skeleton{height:46px;margin-top:9px;border-radius:10px;background:linear-gradient(90deg,var(--surface-2) 25%,var(--surface-solid) 37%,var(--surface-2) 63%);background-size:400% 100%;animation:sk 1.3s ease infinite}
@keyframes sk{0%{background-position:100% 0}100%{background-position:0 0}}
.process-wrap{margin-top:16px;border-top:1px solid var(--hairline);padding-top:14px}
.process-cap{display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;color:var(--text-2);letter-spacing:.01em;margin:0 0 10px}
.process-cap::before{content:"";width:4px;height:13px;border-radius:999px;background:var(--grad)}
body:not(.is-desktop) .desktop-only{display:none!important}
body.is-desktop .web-only{display:none!important}
`;

const SVG = {
  compose: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  history: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.01a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.01a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>',
  inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13h4l2 3h4l2-3h4"/><path d="M6 5h12l2 8v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5Z"/></svg>',
  min: '<svg viewBox="0 0 12 12"><path d="M2 6h8" stroke="currentColor" stroke-width="1.2"/></svg>',
  max: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1"/></svg>',
  close: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="m2.5 2.5 7 7m0-7-7 7"/></svg>',
};

const CLIENT_JS = `
(function () {
  var root = document.documentElement;
  try { var saved = localStorage.getItem("pst-theme"); if (saved === "light" || saved === "dark") root.setAttribute("data-theme", saved); } catch (e) {}
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function fmtTime(iso) { if (!iso) return ""; var d = new Date(iso); return isNaN(d.getTime()) ? String(iso) : d.toLocaleString("zh-CN", { hour12: false }); }
  function api(path, opts) {
    opts = opts || {};
    var headers = Object.assign({}, opts.headers || {});
    if (opts.body && !headers["content-type"]) headers["content-type"] = "application/json";
    return fetch(path, Object.assign({}, opts, { headers: headers })).then(function (res) {
      return res.text().then(function (text) {
        var json = null; try { json = JSON.parse(text); } catch (e) {}
        if (!res.ok) { var err = new Error((json && json.error) || text || ("HTTP " + res.status)); err.status = res.status; throw err; }
        return json;
      });
    });
  }

  var desk = window.pingshentuanDesktop || null;
  if (desk && desk.isDesktop) {
    document.body.classList.add("is-desktop");
    document.querySelectorAll(".win-btn").forEach(function (btn) {
      btn.addEventListener("click", function () { desk.windowControl(btn.getAttribute("data-win")); });
    });
  } else {
    document.querySelectorAll(".win-controls").forEach(function (el) { el.style.display = "none"; });
  }

  // ---------- navigation ----------
  var navButtons = Array.prototype.slice.call(document.querySelectorAll(".nav-item"));
  function go(page) {
    navButtons.forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-page") === page); });
    document.querySelectorAll(".page").forEach(function (p) { p.classList.toggle("active", p.id === "page-" + page); });
    var content = document.querySelector(".content");
    if (content) content.scrollTop = 0;
    try { if (location.hash.replace(/^#/, "") !== page) history.replaceState(null, "", "#" + page); } catch (e) {}
    if (page === "history") loadReports();
    if (page === "settings") loadMeta();
  }
  navButtons.forEach(function (b) { b.addEventListener("click", function () { go(b.getAttribute("data-page")); }); });
  document.querySelectorAll("[data-goto]").forEach(function (b) { b.addEventListener("click", function () { go(b.getAttribute("data-goto")); }); });

  // ---------- compose state ----------
  var PREFS_KEY = "pst-compose-prefs";
  var state = {
    mode: "path", template: "general", rounds: 2, lang: "zh", focus: [], images: [],
    submitting: false, reviewers: [], chair: "", reviewersInitialized: false, followUp: null, activeTaskId: null,
  };
  function loadPrefs() {
    try { var raw = localStorage.getItem(PREFS_KEY); var p = raw ? JSON.parse(raw) : null; return p && typeof p === "object" ? p : {}; } catch (e) { return {}; }
  }
  function savePrefs() {
    try {
      var cp = $("custom-prompt");
      localStorage.setItem(PREFS_KEY, JSON.stringify({
        template: state.template, rounds: state.rounds, lang: state.lang, focus: state.focus,
        prompt: cp ? cp.value : "", only: state.reviewers, chair: state.chair,
      }));
    } catch (e) {}
  }
  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll("#mode-seg button").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-mode") === mode); });
    $("mode-path").hidden = mode !== "path";
    $("mode-text").hidden = mode !== "text";
  }
  // 恢复上次使用的评审设置（模板 / 轮次 / 语言 / 维度 / 提示词 / 评审团 / 主席）
  (function restorePrefs() {
    var p = loadPrefs();
    if (typeof p.template === "string") {
      var tc = document.querySelector('#template-chips .chip[data-val="' + p.template + '"]');
      if (tc) { state.template = p.template; document.querySelectorAll("#template-chips .chip").forEach(function (x) { x.classList.toggle("active", x === tc); }); }
    }
    if (p.rounds === 1 || p.rounds === 2) {
      state.rounds = p.rounds;
      document.querySelectorAll("#rounds-seg button").forEach(function (x) { x.classList.toggle("active", Number(x.getAttribute("data-val")) === p.rounds); });
    }
    if (p.lang === "zh" || p.lang === "en") {
      state.lang = p.lang;
      document.querySelectorAll("#lang-seg button").forEach(function (x) { x.classList.toggle("active", x.getAttribute("data-val") === p.lang); });
    }
    if (Array.isArray(p.focus)) {
      var known = Array.prototype.map.call(document.querySelectorAll("#focus-wrap .chip"), function (c) { return c.getAttribute("data-val"); });
      state.focus = p.focus.filter(function (v, i, a) { return known.indexOf(v) !== -1 && a.indexOf(v) === i; });
      document.querySelectorAll("#focus-wrap .chip").forEach(function (c) { c.classList.toggle("active", state.focus.indexOf(c.getAttribute("data-val")) !== -1); });
    }
    if (typeof p.prompt === "string" && $("custom-prompt")) $("custom-prompt").value = p.prompt;
    if (typeof p.chair === "string") state.chair = p.chair;
  })();

  // mode seg
  document.querySelectorAll("#mode-seg button").forEach(function (btn) {
    btn.addEventListener("click", function () { setMode(btn.getAttribute("data-mode")); });
  });
  // template chips
  document.querySelectorAll("#template-chips .chip").forEach(function (c) {
    c.addEventListener("click", function () {
      state.template = c.getAttribute("data-val");
      document.querySelectorAll("#template-chips .chip").forEach(function (x) { x.classList.toggle("active", x === c); });
      savePrefs();
      renderBrief();
    });
  });
  // rounds seg
  document.querySelectorAll("#rounds-seg button").forEach(function (b) {
    b.addEventListener("click", function () {
      state.rounds = Number(b.getAttribute("data-val"));
      document.querySelectorAll("#rounds-seg button").forEach(function (x) { x.classList.toggle("active", x === b); });
      savePrefs();
      renderBrief();
    });
  });
  // lang seg
  document.querySelectorAll("#lang-seg button").forEach(function (b) {
    b.addEventListener("click", function () {
      state.lang = b.getAttribute("data-val");
      document.querySelectorAll("#lang-seg button").forEach(function (x) { x.classList.toggle("active", x === b); });
      savePrefs();
    });
  });
  // focus chips
  document.querySelectorAll("#focus-wrap .chip").forEach(function (c) {
    c.addEventListener("click", function () {
      var val = c.getAttribute("data-val");
      var i = state.focus.indexOf(val);
      if (i === -1) state.focus.push(val); else state.focus.splice(i, 1);
      c.classList.toggle("active", i === -1);
      savePrefs();
    });
  });
  if ($("custom-prompt")) $("custom-prompt").addEventListener("input", savePrefs);
  // native file picker
  if (desk && desk.pickDocument) {
    var pick = $("pick-doc");
    if (pick) {
      pick.hidden = false;
      pick.addEventListener("click", function () {
        desk.pickDocument().then(function (p) { if (p) $("doc-path").value = p; }).catch(function () {});
      });
    }
  }
  if (desk && desk.pickFolder) {
    var pickFolder = $("pick-folder");
    if (pickFolder) {
      pickFolder.hidden = false;
      pickFolder.addEventListener("click", function () {
        desk.pickFolder().then(function (p) { if (p) $("doc-path").value = p; }).catch(function () {});
      });
    }
  }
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

  // ---------- reviewer & chair picker ----------
  var reviewerData = null;
  function isReviewerReady(r) { return r.keyStatus !== "missing"; }
  function setupReviewers(m) {
    reviewerData = m;
    var reviewers = m.reviewers || [];
    var names = reviewers.map(function (r) { return r.name; });
    var firstLoad = !state.reviewersInitialized;
    var prefs = loadPrefs();
    var prev = state.reviewers.length ? state.reviewers : (Array.isArray(prefs.only) ? prefs.only : []);
    var selected = prev.filter(function (n) { return names.indexOf(n) !== -1; });
    if (!selected.length) {
      var ready = reviewers.filter(isReviewerReady).map(function (r) { return r.name; });
      selected = ready.length ? ready : names.slice();
    }
    state.reviewers = selected;
    state.reviewersInitialized = true;
    var chairNames = names.slice();
    if (m.chairman && chairNames.indexOf(m.chairman) === -1) chairNames.push(m.chairman);
    var wantChair = state.chair || (firstLoad ? prefs.chair || "" : "") || m.chairman || chairNames[0] || "";
    if (chairNames.indexOf(wantChair) === -1) wantChair = m.chairman && chairNames.indexOf(m.chairman) !== -1 ? m.chairman : chairNames[0] || "";
    state.chair = wantChair;
    renderReviewers();
    savePrefs();
  }
  function renderReviewers() {
    if (!reviewerData) return;
    var reviewers = reviewerData.reviewers || [];
    var box = $("reviewer-chips");
    box.innerHTML = reviewers.map(function (r) {
      var on = state.reviewers.indexOf(r.name) !== -1;
      var missing = !isReviewerReady(r);
      var tip = r.name + " · " + (r.model || "") + (missing ? "（缺少 API Key，选中后会调用失败）" : "");
      return '<button type="button" class="chip' + (on ? " active" : "") + (missing ? " warn-key" : "") + '" data-name="' + esc(r.name) + '" title="' + esc(tip) + '" aria-pressed="' + (on ? "true" : "false") + '">' + esc(r.name) + "</button>";
    }).join("") || '<span class="hint" style="margin:0">未配置评审模型</span>';
    box.querySelectorAll("button").forEach(function (b) {
      b.addEventListener("click", function () {
        var name = b.getAttribute("data-name");
        var i = state.reviewers.indexOf(name);
        if (i === -1) state.reviewers.push(name);
        else if (state.reviewers.length > 1) state.reviewers.splice(i, 1);
        else {
          var h0 = $("reviewer-hint");
          if (h0) { h0.style.color = "var(--warn)"; h0.textContent = "至少保留 1 位评审"; }
          return;
        }
        renderReviewers();
        savePrefs();
      });
    });
    var sel = $("chair-select");
    var chairNames = reviewers.map(function (r) { return r.name; });
    if (reviewerData.chairman && chairNames.indexOf(reviewerData.chairman) === -1) chairNames.push(reviewerData.chairman);
    if (chairNames.indexOf(state.chair) === -1) state.chair = chairNames[0] || "";
    sel.innerHTML = chairNames.map(function (n) {
      var r = reviewers.filter(function (x) { return x.name === n; })[0];
      var label = n + (r && r.model ? " · " + r.model : "");
      return '<option value="' + esc(n) + '"' + (n === state.chair ? " selected" : "") + ">" + esc(label) + "</option>";
    }).join("");
    var counter = $("reviewer-counter");
    if (counter) counter.textContent = reviewers.length ? "已选 " + state.reviewers.length + " / " + reviewers.length + " · 可多选" : "";
    var hint = $("reviewer-hint");
    if (hint) {
      hint.style.color = "";
      var missingPicked = reviewers.filter(function (r) { return state.reviewers.indexOf(r.name) !== -1 && !isReviewerReady(r); }).map(function (r) { return r.name; });
      var readyCount = reviewers.filter(isReviewerReady).length;
      if (!reviewers.length) hint.textContent = "请先到「模型与接入」配置模型";
      else if (missingPicked.length) { hint.style.color = "var(--warn)"; hint.textContent = "含未配置 Key 的模型：" + missingPicked.join("、") + "，调用会失败，建议先配置"; }
      else if (!readyCount) { hint.style.color = "var(--warn)"; hint.textContent = "没有已配置 Key 的模型，请到「模型与接入」填写"; }
      else hint.textContent = "未勾选的不参与本次评审；主席可选任意已配置模型";
    }
    renderBrief();
  }
  function renderBrief() {
    var box = $("review-brief");
    if (!box) return;
    if (!reviewerData) { box.hidden = true; return; }
    box.hidden = false;
    var reviewers = reviewerData.reviewers || [];
    var picked = reviewers.filter(function (r) { return state.reviewers.indexOf(r.name) !== -1; });
    var tplEl = document.querySelector("#template-chips .chip.active");
    var tpl = tplEl ? tplEl.textContent : state.template;
    var avatars = picked.slice(0, 4).map(function (r, i) {
      var ch = String(r.name).replace(/^模拟评审 /, "").slice(0, 1) || "?";
      return '<span class="b-av av-' + ((i % 4) + 1) + '">' + esc(ch) + "</span>";
    }).join("");
    if (picked.length > 4) avatars += '<span class="b-av more">+' + (picked.length - 4) + "</span>";
    var names = picked.length ? picked.map(function (r) { return r.name; }).join("、") : "未选择评审";
    box.innerHTML = '<div class="brief-cap">本次评审</div><div class="brief-main"><div class="brief-avatars">' + avatars + '</div>' +
      '<div class="brief-text"><b title="' + esc(names) + '">' + esc(names) + "</b><span>" + state.rounds + " 轮 · " + esc(tpl) + " · 主席 " + esc(state.chair || "—") + "</span></div></div>";
  }
  var chairSel = $("chair-select");
  if (chairSel) chairSel.addEventListener("change", function () { state.chair = chairSel.value; savePrefs(); renderBrief(); });

  // ---------- follow-up mode ----------
  function updateFollowUpBanner() {
    var banner = $("followup-banner");
    var text = $("followup-text");
    if (!banner) return;
    if (state.followUp) {
      banner.hidden = false;
      if (text) text.textContent = "复审模式：将对照上一轮报告「" + state.followUp + "」逐条核销上轮问题，请提交修改后的文档。";
    } else {
      banner.hidden = true;
    }
  }
  function startFollowUp(run) {
    state.followUp = run;
    updateFollowUpBanner();
    go("compose");
    var content = document.querySelector(".content");
    if (content) content.scrollTop = 0;
    if (state.mode === "path" && $("doc-path")) $("doc-path").focus(); else if ($("doc-text")) $("doc-text").focus();
  }
  var followupCancel = $("followup-cancel");
  if (followupCancel) followupCancel.addEventListener("click", function () { state.followUp = null; updateFollowUpBanner(); });

  // ---------- drag & drop ----------
  var docCard = document.querySelector(".doc-card");
  window.addEventListener("dragover", function (e) { e.preventDefault(); });
  window.addEventListener("drop", function (e) { e.preventDefault(); });
  if (docCard) {
    docCard.addEventListener("dragenter", function (e) { e.preventDefault(); docCard.classList.add("dragging"); });
    docCard.addEventListener("dragover", function (e) { e.preventDefault(); docCard.classList.add("dragging"); });
    docCard.addEventListener("dragleave", function (e) { if (!docCard.contains(e.relatedTarget)) docCard.classList.remove("dragging"); });
    docCard.addEventListener("drop", function (e) {
      e.preventDefault();
      e.stopPropagation();
      docCard.classList.remove("dragging");
      var files = e.dataTransfer && e.dataTransfer.files ? Array.prototype.slice.call(e.dataTransfer.files) : [];
      if (!files.length) return;
      var file = files[0];
      if (file.type && file.type.indexOf("image/") === 0) {
        if (state.images.length >= 6) return;
        var ri = new FileReader();
        ri.onload = function () { state.images.push({ name: file.name, dataUrl: ri.result }); renderThumbs(); };
        ri.readAsDataURL(file);
        return;
      }
      var pathValue = "";
      if (desk && desk.getPathForFile) { try { pathValue = desk.getPathForFile(file) || ""; } catch (err) {} }
      if (pathValue) { setMode("path"); $("doc-path").value = pathValue; return; }
      var rt = new FileReader();
      rt.onload = function () { setMode("text"); $("doc-text").value = String(rt.result || ""); };
      rt.readAsText(file);
    });
  }

  // ---------- Ctrl / Cmd + Enter ----------
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      var compose = $("page-compose");
      if (compose && compose.classList.contains("active") && !state.submitting) { e.preventDefault(); $("submit").click(); }
    }
  });

  function showError(message) {
    var box = $("error-box");
    box.hidden = false;
    box.textContent = message;
  }
  function clearError() { var box = $("error-box"); box.hidden = true; box.textContent = ""; }

  var VERDICT = {
    pass: { label: "建议通过", cls: "pass" },
    revise: { label: "需要修改", cls: "revise" },
    reject: { label: "不建议通过", cls: "reject" },
  };

  // ---------- tasks: sidebar list + live per-AI process ----------
  var tasksList = [];
  var activeTask = null;
  var pollTimer = null;
  var liveTimer = null;
  var lastLiveSig = "";

  function taskAgentInfo(task) {
    var a = (task && task.agents) || {};
    return {
      reviewers: Array.isArray(a.reviewers) ? a.reviewers : [],
      chairman: a.chairman || { name: "", model: "" },
      rounds: Number(task && task.options && task.options.rounds) || 2,
      followUp: Boolean(task && ((task.meta && task.meta.followUp) || (task.options && task.options.followUp))),
    };
  }
  function processModel(task) {
    var events = (task && task.events) || [];
    var reviews = {};
    var critiques = {};
    var finalEv = null;
    var flags = { critiques: false, final: false, followup: false };
    events.forEach(function (ev) {
      if (!ev) return;
      if (ev.type === "stage") {
        if (ev.stage === "critiques") flags.critiques = true;
        if (ev.stage === "final") flags.final = true;
        if (ev.stage === "followup") flags.followup = true;
      }
      if (ev.type === "result") {
        if (ev.stage === "review" || ev.stage === "followup") {
          reviews[ev.name] = ev;
          if (ev.stage === "followup") flags.followup = true;
        } else if (ev.stage === "critiques") {
          critiques[ev.name] = ev;
          flags.critiques = true;
        } else if (ev.stage === "final" || ev.stage === "chairman" || ev.stage === "chairmanFollowup") {
          finalEv = ev;
          flags.final = true;
        }
      }
    });
    return { reviews: reviews, critiques: critiques, finalEv: finalEv, flags: flags };
  }
  function aiCardHtml(o) {
    var res = o.ev;
    var cls = "ai-card" + (o.kind === "final" ? " chair" : "");
    var statusHtml;
    if (res) {
      if (res.ok) {
        cls += " ok";
        var dur = typeof res.durationMs === "number" && res.durationMs > 0 ? (Math.round(res.durationMs / 100) / 10) + "s" : "";
        var word = res.cached ? "缓存命中" : (res.skipped ? "已复用" : "完成");
        statusHtml = '<span class="ai-status ok">✓ ' + word + (dur ? " · " + esc(dur) : "") + "</span>";
      } else {
        cls += " fail";
        statusHtml = '<span class="ai-status fail">✗ 失败</span>';
      }
    } else if (o.pending === "thinking") {
      cls += " busy";
      statusHtml = '<span class="ai-status running"><span class="mini-spin"></span>思考中…</span>';
    } else {
      statusHtml = '<span class="ai-status pending">等待中</span>';
    }
    var ch = String(o.name || "?").slice(0, 1) || "?";
    var body = "";
    if (res && res.ok) {
      if (res.reasoning) {
        body += '<details class="ai-block" open><summary>思考过程<em>' + esc(String(res.reasoning).length) + ' 字</em></summary><div class="ai-think">' + esc(res.reasoning) + "</div></details>";
      }
      var cap = o.kind === "final" ? "汇总意见" : o.kind === "critique" ? "交叉质疑" : "评审意见";
      body += '<details class="ai-block" open><summary>' + cap + "<em>" + esc(String(res.content || "").length) + ' 字</em></summary><pre class="ai-body">' + esc(res.content || "") + "</pre></details>";
    } else if (res && !res.ok) {
      body += '<p class="ai-error">' + esc(res.error || "调用失败") + "</p>";
    } else if (o.pending === "thinking") {
      body += '<div class="ai-skeleton"></div>';
    }
    return '<div class="' + cls + '"><div class="ai-top"><span class="ai-av">' + esc(ch) + "</span>" +
      '<span class="ai-name" title="' + esc(o.name || "") + '">' + esc(o.name || "—") + (o.kind === "final" ? " · 主席" : "") + "</span>" +
      '<span class="ai-model" title="' + esc(o.model || "") + '">' + esc(o.model || "") + "</span>" + statusHtml + "</div>" + body + "</div>";
  }
  function buildProcessHtml(task) {
    var info = taskAgentInfo(task);
    var model = processModel(task);
    var st = task ? task.status : "done";
    var running = st === "running";
    var followUp = info.followUp || model.flags.followup;
    var rounds = info.rounds;
    var reviews = info.reviewers.map(function (r) { return { name: r.name, model: r.model, ev: model.reviews[r.name] }; });
    var doneCount = reviews.filter(function (r) { return Boolean(r.ev); }).length;
    var okList = reviews.filter(function (r) { return r.ev && r.ev.ok; });
    var reviewDone = reviews.length > 0 && doneCount === reviews.length;
    var reviewActive = !reviewDone && (running || doneCount > 0 || st === "error");
    var critDone = okList.filter(function (r) { return Boolean(model.critiques[r.name]); }).length;
    var critStarted = model.flags.critiques;
    var finalStarted = model.flags.final;
    var critSkip = rounds < 2 || (reviewDone && okList.length < 2 && !critStarted);
    var critActive = !critSkip && critStarted && !finalStarted && !(okList.length && critDone >= okList.length);
    var finalActive = !model.finalEv && finalStarted;

    var html = '<div class="stage-stepper">';
    html += '<span class="stage-pill ' + (reviewDone ? "done" : reviewActive ? "active" : "") + '"><span class="sp-dot"></span>' + (followUp ? "① 复审" : "① 独立评审") + (reviews.length ? " " + doneCount + "/" + reviews.length : "") + "</span>";
    html += '<span class="stage-arrow">→</span>';
    var critState = critSkip ? "skipped" : critStarted ? (critActive ? "active" : "done") : "";
    html += '<span class="stage-pill ' + critState + '"><span class="sp-dot"></span>② 交叉质疑' + (okList.length ? " " + critDone + "/" + okList.length : "") + "</span>";
    html += '<span class="stage-arrow">→</span>';
    var finalState = model.finalEv ? (model.finalEv.ok ? "done" : "") : finalActive ? "active" : "";
    html += '<span class="stage-pill ' + finalState + '"><span class="sp-dot"></span>③ 主席汇总</span>';
    html += "</div>";

    html += '<div class="stage-section"><h3 class="stage-head"><span class="sh-num">1</span>' + (followUp ? "复审（逐条核销）" : "独立评审") + '<span class="sh-meta">' + doneCount + " / " + reviews.length + " 完成</span></h3>";
    html += '<div class="ai-grid">' + reviews.map(function (r) {
      var pending = !r.ev && reviewActive && running ? "thinking" : "wait";
      return aiCardHtml({ name: r.name, model: r.model, ev: r.ev, kind: "review", pending: pending });
    }).join("") + "</div></div>";

    if (!(critSkip && rounds < 2)) {
      html += '<div class="stage-section"><h3 class="stage-head"><span class="sh-num">2</span>匿名交叉质疑<span class="sh-meta">' + (okList.length ? critDone + " / " + okList.length + " 完成" : "等待独立评审") + "</span></h3>";
      if (reviewDone && okList.length < 2 && !critStarted) {
        html += '<p class="hint" style="margin:0">有效评审不足 2 个，已跳过交叉质疑环节。</p>';
      } else if (!okList.length) {
        html += '<p class="hint" style="margin:0">独立评审完成后，通过评审的 AI 将匿名互评彼此的意见。</p>';
      } else {
        html += '<div class="ai-grid">' + okList.map(function (r) {
          var ev = model.critiques[r.name];
          var pending = !ev && critActive && running ? "thinking" : "wait";
          return aiCardHtml({ name: r.name, model: r.model, ev: ev, kind: "critique", pending: pending });
        }).join("") + "</div>";
      }
      html += "</div>";
    }

    html += '<div class="stage-section"><h3 class="stage-head"><span class="sh-num">3</span>主席汇总<span class="sh-meta">' + (model.finalEv && model.finalEv.ok ? "完成" : finalActive ? "汇总中" : "等待评审完成") + '</span></h3><div class="ai-grid">';
    html += aiCardHtml({ name: info.chairman.name || "主席", model: info.chairman.model || "", ev: model.finalEv, kind: "final", pending: finalActive && running ? "thinking" : "wait" });
    html += "</div></div>";
    return html;
  }

  function stopLiveTimer() {
    if (liveTimer) { clearInterval(liveTimer); liveTimer = null; }
  }
  function tickElapsed() {
    document.querySelectorAll("[data-elapsed-start]").forEach(function (el) {
      var start = new Date(el.getAttribute("data-elapsed-start")).getTime();
      if (isNaN(start)) return;
      el.textContent = Math.max(0, Math.round((Date.now() - start) / 1000)) + "s";
    });
  }
  function startLiveTimer() {
    stopLiveTimer();
    tickElapsed();
    liveTimer = setInterval(tickElapsed, 500);
  }

  function renderLiveTask(task, opts) {
    opts = opts || {};
    var area = $("result-area");
    if (!area) return;
    var queued = task.status === "queued";
    var info = taskAgentInfo(task);
    var steps = info.rounds >= 2 ? "独立评审 → 交叉质疑 → 主席汇总" : "独立评审 → 主席汇总";
    area.innerHTML =
      '<div class="card result-card task-live-card">' +
        '<div class="task-live-head"><div class="spinner"></div>' +
        '<div style="min-width:0;flex:1"><p class="running-title">' + (queued ? "排队中…" : "评审团正在评审…") + "</p>" +
        '<p class="task-live-sub">' + esc(task.title || task.docName || "评审任务") + ' · 已用时 <span data-elapsed-start="' + esc(task.startedAt || task.createdAt || "") + '">0s</span> · ' + esc(steps) + "</p></div>" +
        '<span class="pill accent">' + (queued ? "排队中" : "进行中") + "</span></div>" +
        '<div class="shimmer"></div>' +
        buildProcessHtml(task) +
      "</div>";
    startLiveTimer();
    if (opts.scroll) { try { area.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {} }
  }

  function renderTaskError(task) {
    stopLiveTimer();
    var html = '<div class="card result-card"><div class="result-top"><span class="verdict reject">任务失败</span><h2 class="result-title">' + esc(task.title || task.docName || "评审任务") + '</h2><span class="run-pill">' + esc(task.id || "") + "</span></div>" +
      '<div class="alert error" style="margin-top:4px">' + esc(task.error || "评审失败") + "</div>";
    if (task.events && task.events.length) html += '<div class="process-wrap"><div class="process-cap">已执行的评审过程</div>' + buildProcessHtml(task) + "</div>";
    html += "</div>";
    $("result-area").innerHTML = html;
    try { $("result-area").scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {}
  }

  function showTask(task, opts) {
    opts = opts || {};
    if (!task) return;
    activeTask = task;
    lastLiveSig = "";
    if (task.status === "running" || task.status === "queued") {
      renderLiveTask(task, opts);
    } else if (task.status === "done" && task.result) {
      stopLiveTimer();
      renderResult(task.result, task, opts);
    } else {
      renderTaskError(task);
    }
  }

  function taskTimeLabel(task) {
    var iso = task.finishedAt || task.startedAt || task.createdAt;
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    var pad = function (n) { return ("0" + n).slice(-2); };
    var hm = pad(d.getHours()) + ":" + pad(d.getMinutes());
    var now = new Date();
    if (d.toDateString() === now.toDateString()) return hm;
    return (d.getMonth() + 1) + "/" + d.getDate() + " " + hm;
  }
  function taskStageLabel(task) {
    if (task.status === "queued") return "排队中";
    var st = task.stage;
    if (st === "critiques") return "交叉质疑中…";
    if (st === "final") return "主席汇总中…";
    if (st === "followup") return "复审中…";
    if (st === "review") return "评审中…";
    return "准备中…";
  }
  function renderTaskList() {
    var box = $("task-list");
    if (!box) return;
    if (!tasksList.length) {
      box.innerHTML = '<p class="side-tasks-empty">暂无任务。发起评审后，进行中与已完成的任务会显示在这里。</p>';
    } else {
      box.innerHTML = tasksList.slice(0, 40).map(function (t) {
        var selected = t.id === state.activeTaskId ? " selected" : "";
        var runningCls = t.status === "running" ? " running" : "";
        var icon = t.status === "running" ? '<span class="task-spin"></span>' : t.status === "queued" ? '<span class="task-dot queued"></span>' : t.status === "done" ? '<span class="task-dot done"></span>' : '<span class="task-dot error"></span>';
        var sub;
        if (t.status === "running" || t.status === "queued") sub = taskStageLabel(t) + (t.demo ? " · demo" : "");
        else if (t.status === "error") sub = "失败 · " + taskTimeLabel(t);
        else sub = taskTimeLabel(t) + (t.demo ? " · demo" : "");
        return '<button type="button" class="task-item' + selected + runningCls + '" data-task="' + esc(t.id) + '" title="' + esc(t.title || t.docName || t.id) + '">' +
          '<span class="task-state">' + icon + '</span><span class="task-body"><span class="task-title">' + esc(t.title || t.docName || "评审任务") + '</span><span class="task-sub">' + esc(sub) + "</span></span></button>";
      }).join("");
      box.querySelectorAll("[data-task]").forEach(function (b) {
        b.addEventListener("click", function () { openTask(b.getAttribute("data-task")); });
      });
    }
    var clearBtn = $("tasks-clear");
    if (clearBtn) clearBtn.hidden = !tasksList.some(function (t) { return t.status !== "running" && t.status !== "queued"; });
  }

  function schedulePoll(delay) {
    if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
    var hasActive = tasksList.some(function (t) { return t.status === "running" || t.status === "queued"; });
    if (!hasActive) return;
    pollTimer = setTimeout(function () { refreshTasks(); }, delay || 1000);
  }
  function refreshTasks() {
    return api("/api/tasks").then(function (data) {
      tasksList = (data && data.tasks) || [];
      renderTaskList();
      if (state.activeTaskId && activeTask && activeTask.id === state.activeTaskId) {
        var cur = tasksList.filter(function (t) { return t.id === state.activeTaskId; })[0];
        if (cur) {
          var wasActive = activeTask.status === "running" || activeTask.status === "queued";
          var nowActive = cur.status === "running" || cur.status === "queued";
          if (nowActive && cur.events) {
            var sig = cur.status + "|" + cur.events.length + "|" + (cur.stage || "") + "|" + (cur.startedAt || "");
            if (sig !== lastLiveSig) {
              lastLiveSig = sig;
              activeTask = Object.assign({}, activeTask, {
                status: cur.status, stage: cur.stage, events: cur.events, progress: cur.progress,
                startedAt: cur.startedAt || activeTask.startedAt, agents: cur.agents || activeTask.agents,
                options: cur.options || activeTask.options, meta: cur.meta || activeTask.meta, title: cur.title || activeTask.title,
              });
              renderLiveTask(activeTask, { scroll: false });
            }
          } else if (wasActive && !nowActive) {
            openTask(cur.id, { silentScroll: true });
          }
        }
      }
      schedulePoll(900);
    }).catch(function () { schedulePoll(2500); });
  }

  function openTask(id, opts) {
    opts = opts || {};
    if (!id) return;
    state.activeTaskId = id;
    renderTaskList();
    go("compose");
    return api("/api/tasks/" + encodeURIComponent(id)).then(function (data) {
      if (!data || !data.task) throw new Error("任务不存在或已被清空");
      showTask(data.task, { scroll: !opts.silentScroll });
      if (data.task.status === "done") loadReports();
      refreshTasks();
    }).catch(function (err) { showError(err.message || String(err)); });
  }

  var tasksClearBtn = $("tasks-clear");
  if (tasksClearBtn) tasksClearBtn.addEventListener("click", function () {
    api("/api/tasks/clear", { method: "POST", body: "{}" }).then(function (data) {
      tasksList = (data && data.tasks) || [];
      if (state.activeTaskId && !tasksList.some(function (t) { return t.id === state.activeTaskId; })) state.activeTaskId = null;
      renderTaskList();
    }).catch(function () {});
  });

  function reviewerLine(payload) {
    var stages = payload.meta && payload.meta.stages ? payload.meta.stages : {};
    var reviews = Array.isArray(stages.reviews) ? stages.reviews : [];
    var fin = stages.final || null;
    if (!reviews.length && !fin) return "";
    var html = '<div class="reviewer-line"><span class="rl-label">评审团</span>';
    reviews.forEach(function (r) {
      var ok = r.status === "ok";
      var dur = typeof r.durationMs === "number" && r.durationMs > 0 ? (Math.round(r.durationMs / 100) / 10) + "s" : "";
      var tip = (r.model || "") + (r.error ? " · " + String(r.error).slice(0, 90) : "");
      html += '<span class="reviewer-tag ' + (ok ? "ok" : "fail") + '" title="' + esc(tip) + '">' + (ok ? "✓ " : "✗ ") + esc(r.name) + (dur ? "<small>" + esc(dur) + "</small>" : "") + "</span>";
    });
    if (fin) {
      var fok = fin.status === "ok";
      html += '<span class="reviewer-tag chair" title="主席 · ' + esc(fin.model || "") + '">主席 · ' + esc(fin.name) + (fok ? "" : " ✗") + "</span>";
    }
    html += "</div>";
    return html;
  }

  function renderResult(payload, task, opts) {
    opts = opts || {};
    var ch = payload.stats && payload.stats.chairman ? payload.stats.chairman : {};
    var v = ch.parsed && VERDICT[ch.verdict] ? VERDICT[ch.verdict] : { label: "评审完成", cls: "none" };
    var run = encodeURIComponent(payload.run);
    var stats = ch.parsed
      ? '<div class="stat-grid">' +
          '<div class="stat"><p class="k">共识问题</p><p class="v">' + esc(ch.consensus) + '<span style="font-size:15px;color:var(--text-3);font-weight:600"> / ' + esc(ch.issueCount) + '</span></p></div>' +
          '<div class="stat"><p class="k">共识率</p><p class="v">' + esc(ch.consensusRate == null ? "—" : ch.consensusRate + "%") + '</p></div>' +
          '<div class="stat"><p class="k">分歧</p><p class="v">' + esc(ch.disputeCount) + '</p></div>' +
          '<div class="stat"><p class="k">行动项</p><p class="v">' + esc(ch.actionCount) + '</p></div>' +
        '</div>'
      : '';
    var foot = [];
    if (payload.meta && payload.meta.followUp) foot.push("复审 · 对照上一轮报告" + (payload.meta.followUp.previousTitle ? "《" + payload.meta.followUp.previousTitle + "》" : ""));
    if (payload.stats && ch.parsed && ch.bySeverity) foot.push("P0 × " + ch.bySeverity.P0 + " · P1 × " + ch.bySeverity.P1 + " · P2 × " + ch.bySeverity.P2);
    if (payload.meta && payload.meta.lint) foot.push("机器检查 " + payload.meta.lint.findings.length + " 条提示");
    if (payload.meta && payload.meta.cost) foot.push("费用估算 ≈ " + payload.meta.cost.currency + " " + Number(payload.meta.cost.total).toFixed(4));
    var processHtml = task && task.events && task.events.length ? '<div class="process-wrap"><div class="process-cap">评审与思考过程（逐 AI）</div>' + buildProcessHtml(task) + "</div>" : "";
    $("result-area").innerHTML =
      '<div class="card result-card">' +
        '<div class="result-top"><span class="verdict ' + v.cls + '">' + esc(v.label) + '</span>' +
        '<h2 class="result-title">' + esc(payload.title || payload.run) + '</h2>' +
        '<span class="run-pill">' + esc(payload.run) + '</span></div>' +
        reviewerLine(payload) +
        stats +
        '<div class="result-actions">' +
          '<a class="btn-primary small" style="text-decoration:none" target="_blank" rel="noopener" href="/api/reports/' + run + '/html">打开可视化报告</a>' +
          '<button class="btn-ghost" type="button" data-followup="' + esc(payload.run) + '">用修改稿复审</button>' +
          '<a class="btn-ghost" href="/api/reports/' + run + '/export?format=docx">Word</a>' +
          '<a class="btn-ghost" href="/api/reports/' + run + '/export?format=md">Markdown</a>' +
          '<a class="btn-ghost" href="/api/reports/' + run + '/export?format=html">HTML</a>' +
        '</div>' +
        (foot.length ? '<p class="result-foot">' + esc(foot.join("　·　")) + '</p>' : '') +
        processHtml +
        '<details class="result-details"><summary>查看合并评审意见原文</summary><pre class="result-pre">' + esc(payload.finalReview || "") + '</pre></details>' +
      '</div>';
    var fuBtn = $("result-area").querySelector("[data-followup]");
    if (fuBtn) fuBtn.addEventListener("click", function () { startFollowUp(payload.run); });
    if (opts.scroll !== false) { try { $("result-area").scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {} }
  }

  function reportDetailsToTask(d) {
    var stages = (d && d.stages) || {};
    var reviews = stages.reviews || [];
    var critiques = stages.critiques || [];
    var fin = (stages.final || [])[0] || null;
    var meta = (d && d.meta) || {};
    var followUp = Boolean(meta.followUp);
    var events = [];
    reviews.forEach(function (r) {
      events.push({ type: "result", stage: followUp ? "followup" : "review", name: r.name, model: r.model, ok: r.status === "ok", durationMs: r.durationMs, error: r.error || undefined, cached: r.cached || undefined, skipped: r.reused || undefined, content: r.content || undefined, reasoning: r.reasoning || undefined });
    });
    if (critiques.length) events.push({ type: "stage", stage: "critiques" });
    critiques.forEach(function (r) {
      events.push({ type: "result", stage: "critiques", name: r.name, model: r.model, ok: r.status === "ok", durationMs: r.durationMs, error: r.error || undefined, content: r.content || undefined, reasoning: r.reasoning || undefined });
    });
    if (fin) events.push({ type: "stage", stage: "final" });
    if (fin) events.push({ type: "result", stage: "final", name: fin.name, model: fin.model, ok: fin.status === "ok", durationMs: fin.durationMs, error: fin.error || undefined, content: fin.content || undefined, reasoning: fin.reasoning || undefined });
    return {
      status: "done",
      agents: { reviewers: reviews.map(function (r) { return { name: r.name, model: r.model }; }), chairman: fin ? { name: fin.name, model: fin.model } : { name: meta.chairman || "", model: "" } },
      events: events,
      options: { rounds: (meta.options && meta.options.rounds) || (critiques.length ? 2 : 1) },
      meta: { followUp: followUp },
      title: (d && d.title) || (d && d.run) || "",
    };
  }
  function renderReportDetails(d) {
    var synth = reportDetailsToTask(d);
    var ch = d.stats && d.stats.chairman ? d.stats.chairman : {};
    var v = ch.parsed && VERDICT[ch.verdict] ? VERDICT[ch.verdict] : { label: "历史报告", cls: "none" };
    var run = encodeURIComponent(d.run);
    var stats = ch.parsed
      ? '<div class="stat-grid">' +
          '<div class="stat"><p class="k">共识问题</p><p class="v">' + esc(ch.consensus) + '<span style="font-size:15px;color:var(--text-3);font-weight:600"> / ' + esc(ch.issueCount) + '</span></p></div>' +
          '<div class="stat"><p class="k">共识率</p><p class="v">' + esc(ch.consensusRate == null ? "—" : ch.consensusRate + "%") + '</p></div>' +
          '<div class="stat"><p class="k">分歧</p><p class="v">' + esc(ch.disputeCount) + '</p></div>' +
          '<div class="stat"><p class="k">行动项</p><p class="v">' + esc(ch.actionCount) + '</p></div>' +
        '</div>'
      : "";
    $("result-area").innerHTML =
      '<div class="card result-card">' +
        '<div class="result-top"><span class="verdict ' + v.cls + '">' + esc(v.label) + '</span><h2 class="result-title">' + esc(d.title || d.run) + '</h2><span class="run-pill">' + esc(d.run) + '</span></div>' +
        stats +
        '<div class="result-actions">' +
          '<a class="btn-primary small" style="text-decoration:none" target="_blank" rel="noopener" href="/api/reports/' + run + '/html">打开可视化报告</a>' +
          '<a class="btn-ghost" href="/api/reports/' + run + '/export?format=docx">Word</a>' +
          '<a class="btn-ghost" href="/api/reports/' + run + '/export?format=md">Markdown</a>' +
          '<a class="btn-ghost" href="/api/reports/' + run + '/export?format=html">HTML</a>' +
        '</div>' +
        '<div class="process-wrap"><div class="process-cap">评审与思考过程（逐 AI）</div>' + buildProcessHtml(synth) + '</div>' +
      '</div>';
    try { $("result-area").scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {}
  }
  function openReportDetails(run) {
    if (!run) return;
    state.activeTaskId = null;
    renderTaskList();
    go("compose");
    api("/api/reports/" + encodeURIComponent(run) + "/details").then(function (d) {
      stopLiveTimer();
      renderReportDetails(d);
    }).catch(function (err) { showError(err.message || String(err)); });
  }

  $("submit").addEventListener("click", function () {
    if (state.submitting) return;
    clearError();
    var body = { rounds: state.rounds, template: state.template, lang: state.lang, focus: state.focus.slice() };
    if (reviewerData && state.reviewers.length) body.only = state.reviewers.slice();
    if (state.chair) body.chair = state.chair;
    if (state.followUp) body.followUp = state.followUp;
    var cpEl = $("custom-prompt");
    var cp = cpEl ? cpEl.value.trim() : "";
    if (cp) body.prompt = cp;
    if (state.mode === "path") {
      var p = $("doc-path").value.trim();
      if (p) body.path = p;
    } else {
      var t = $("doc-text").value;
      if (t.trim()) body.text = t;
    }
    if (state.images.length) body.images = state.images.map(function (i) { return i.dataUrl; });
    if (!body.path && !body.text && !(body.images && body.images.length)) { showError("请填写文档路径、粘贴文本，或附加图片。"); return; }

    state.submitting = true;
    var btn = $("submit");
    btn.disabled = true;
    var label = btn.querySelector(".btn-label");
    if (label) label.textContent = "提交中…";

    api("/api/tasks", { method: "POST", body: JSON.stringify(body) }).then(function (res) {
      var task = res && res.task;
      if (!task) throw new Error("创建任务失败");
      if (state.followUp) { state.followUp = null; updateFollowUpBanner(); }
      activeTask = task;
      state.activeTaskId = task.id;
      lastLiveSig = "";
      showTask(task, { scroll: true });
      refreshTasks();
    }).catch(function (err) {
      showError(err.message || String(err));
    }).then(function () {
      state.submitting = false;
      btn.disabled = false;
      if (label) label.textContent = "开始评审";
    });
  });

  // ---------- history ----------
  var allReports = [];
  function renderReports() {
    var kw = ($("history-search").value || "").trim().toLowerCase();
    var list = allReports.filter(function (r) { return !kw || (String(r.title) + " " + r.run).toLowerCase().indexOf(kw) !== -1; });
    var box = $("history-list");
    if (!list.length) {
      box.innerHTML = '<div class="card"><div class="empty"><div class="empty-icon">' + '${SVG.inbox}' + '</div>' +
        '<p class="empty-title">' + (allReports.length ? "没有匹配的报告" : "还没有评审报告") + '</p>' +
        '<p class="empty-sub">' + (allReports.length ? "换个关键词试试" : "回到「新建评审」，把第一份文档交给评审团。") + '</p>' +
        (allReports.length ? "" : '<button class="btn-primary small" type="button" data-goto="compose">新建评审</button>') + '</div></div>';
      box.querySelectorAll("[data-goto]").forEach(function (b) { b.addEventListener("click", function () { go("compose"); }); });
      return;
    }
    box.innerHTML = list.map(function (r) {
      var vm = { pass: ["建议通过", "ok", "pass"], revise: ["需要修改", "warn", "revise"], reject: ["不建议通过", "err", "reject"] };
      var v = vm[r.verdict] || ["—", "", ""];
      var run = encodeURIComponent(r.run);
      var tags = (v[0] !== "—" ? '<span class="pill ' + v[1] + '">' + esc(v[0]) + '</span>' : "") +
        (r.followUp ? '<span class="pill accent">复审</span>' : "") +
        (r.demo ? '<span class="pill accent">demo</span>' : "");
      return '<article class="card history-item">' +
        '<div class="hi-main"><span class="hi-dot ' + v[2] + '"></span><div><h3 class="hi-title">' + esc(r.title || r.run) + '</h3>' +
        '<p class="hi-meta">' + esc(r.run) + ' · ' + esc(fmtTime(r.startedAt)) +
        (r.chairman ? ' · 主席 ' + esc(r.chairman) : "") +
        (r.reviewers && r.reviewers.length ? ' · ' + r.reviewers.length + ' 位评审' : "") + '</p></div></div>' +
        '<div class="hi-tags">' + tags + '</div>' +
        '<div class="hi-actions">' +
          '<a class="btn-primary small" style="text-decoration:none" target="_blank" rel="noopener" href="/api/reports/' + run + '/html">查看报告</a>' +
          '<button class="btn-ghost" type="button" data-process="' + esc(r.run) + '" title="查看每位 AI 的评审与思考过程">过程</button>' +
          '<button class="btn-ghost" type="button" data-followup="' + esc(r.run) + '" title="提交修改后的文档，逐条核销上轮问题">复审</button>' +
          '<a class="btn-ghost" href="/api/reports/' + run + '/export?format=docx">Word</a>' +
          '<a class="btn-ghost" href="/api/reports/' + run + '/export?format=md">MD</a>' +
        '</div></article>';
    }).join("");
    box.querySelectorAll("[data-followup]").forEach(function (btn) {
      btn.addEventListener("click", function () { startFollowUp(btn.getAttribute("data-followup")); });
    });
    box.querySelectorAll("[data-process]").forEach(function (btn) {
      btn.addEventListener("click", function () { openReportDetails(btn.getAttribute("data-process")); });
    });
  }
  function loadReports() {
    return api("/api/reports").then(function (data) {
      allReports = data.reports || [];
      var count = $("nav-count");
      if (count) count.textContent = String(allReports.length);
      renderReports();
    }).catch(function () {});
  }
  $("history-search").addEventListener("input", renderReports);
  $("refresh-history").addEventListener("click", loadReports);

  // ---------- status & settings ----------
  var KEY_LABEL = {
    set: ["已设置", "ok"],
    missing: ["未设置", "warn"],
    "not-required": ["无需 Key", "ok"],
    mock: ["模拟", "accent"],
  };
  var lastModels = null;
  function loadMeta() {
    api("/health").then(function (h) {
      $("status-dot").className = "dot on";
      $("status-title").textContent = h.demo ? "演示模式 · 服务正常" : "服务正常";
      $("status-sub").textContent = "v" + h.version + (desk && desk.isDesktop ? " · 桌面端" : "");
      $("set-status").innerHTML =
        '<div class="info-tile"><p class="k">服务状态</p><p class="v">' + (h.demo ? "演示模式（本地模拟）" : "运行中 · 真实模型") + '</p></div>' +
        '<div class="info-tile"><p class="k">版本</p><p class="v">pingshentuan v' + esc(h.version) + '</p></div>';
    }).catch(function () {
      $("status-dot").className = "dot err";
      $("status-title").textContent = "服务未连接";
      $("status-sub").textContent = "请重启应用";
    });
    api("/api/models").then(function (m) {
      lastModels = m;
      setupReviewers(m);
      var rows = (m.reviewers || []).map(function (r) {
        var kl = KEY_LABEL[r.keyStatus] || ["—", ""];
        return '<div class="model-row"><span class="model-name">' + esc(r.name) + '</span>' +
          '<span class="model-id">' + esc(r.model || "") + '</span>' +
          '<span class="pill ' + kl[1] + '">' + esc(kl[0]) + '</span></div>';
      }).join("");
      var isReviewer = (m.reviewers || []).some(function (r) { return r.name === m.chairman; });
      rows += '<div class="model-row"><span class="model-name">主席 · ' + esc(m.chairman || "—") + '</span><span class="model-id">' + (isReviewer ? "由评审兼任" : "独立配置") + '</span><span class="pill accent">chairman</span></div>';
      $("model-list").innerHTML = rows || '<p class="hint">未获取到模型配置</p>';
    }).catch(function () {
      if (!reviewerData) {
        var rb = $("reviewer-chips");
        if (rb) rb.innerHTML = '<span class="hint" style="margin:0">模型列表加载失败，请检查配置</span>';
      }
    });
  }
  var openWs = $("open-workspace");
  if (openWs) {
    openWs.addEventListener("click", function () { if (desk && desk.openWorkspace) desk.openWorkspace(); });
  }
  var openRep = $("open-reports");
  if (openRep) {
    openRep.addEventListener("click", function () { if (desk && desk.openReports) desk.openReports(); else go("history"); });
  }
  var openGuide = $("open-guide");
  if (openGuide) {
    openGuide.addEventListener("click", function () {
      if (desk && desk.openGuide) desk.openGuide();
      else window.open("/app", "_blank");
    });
  }
  var refreshModels = $("refresh-models");
  if (refreshModels) refreshModels.addEventListener("click", loadMeta);

  // ---------- setup wizard ----------
  var setupOptions = null;
  var setupSelected = [];
  function renderSetupProviders() {
    var box = $("setup-providers");
    if (!box || !setupOptions) return;
    box.innerHTML = setupOptions.providers.map(function (p) {
      var on = setupSelected.indexOf(p.preset) !== -1;
      return '<button type="button" class="chip' + (on ? " active" : "") + '" data-preset="' + esc(p.preset) + '">' + esc(p.name) + '</button>';
    }).join("");
    box.querySelectorAll("button").forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.getAttribute("data-preset");
        var i = setupSelected.indexOf(k);
        if (i === -1) setupSelected.push(k); else setupSelected.splice(i, 1);
        renderSetupProviders();
        renderSetupFields();
      });
    });
  }
  function renderSetupFields() {
    var box = $("setup-fields");
    if (!box || !setupOptions) return;
    var chosen = setupOptions.providers.filter(function (p) { return setupSelected.indexOf(p.preset) !== -1; });
    if (!chosen.length) { box.innerHTML = ""; return; }
    var html = chosen.map(function (p) {
      var keyPart = p.apiKeyOptional
        ? '<span class="opt-hint">无需 API Key</span>'
        : '<input class="setup-input" type="password" data-key="' + esc(p.preset) + '" placeholder="' + esc(p.apiKeyEnv) + '（留空则沿用已有）" autocomplete="off">';
      return '<div class="setup-row"><span class="sn">' + esc(p.name) + '</span>' +
        '<input class="setup-input" type="text" data-model="' + esc(p.preset) + '" placeholder="模型名（默认 ' + esc(p.defaultModel) + '）" style="max-width:220px" spellcheck="false">' +
        keyPart + '</div>';
    }).join("");
    html += '<div class="setup-chair"><span class="sn">主席模型</span><select id="setup-chair">' +
      chosen.map(function (p) { return '<option value="' + esc(p.name) + '">' + esc(p.name) + '</option>'; }).join("") + '</select></div>';
    box.innerHTML = html;
  }
  function loadSetupOptions() {
    return api("/api/setup").then(function (data) {
      setupOptions = data;
      if (!setupSelected.length) setupSelected = (data.providers || []).slice(0, 1).map(function (p) { return p.preset; });
      renderSetupProviders();
      renderSetupFields();
      var hint = $("setup-demo-hint");
      if (hint) hint.textContent = data.demo ? "当前为演示模式：请先取消演示模式重启后再保存" : "";
    }).catch(function () {});
  }
  var setupSave = $("setup-save");
  if (setupSave) {
    setupSave.addEventListener("click", function () {
      if (!setupOptions) return;
      var msg = $("setup-msg");
      if (!setupSelected.length) { msg.style.color = "var(--err)"; msg.textContent = "请至少选择一个服务商"; return; }
      var chairEl = $("setup-chair");
      var body = { providers: setupSelected.slice(), models: {}, keys: {}, chairman: chairEl ? chairEl.value : null };
      document.querySelectorAll("#setup-fields [data-model]").forEach(function (el) {
        var v = el.value.trim();
        if (v) body.models[el.getAttribute("data-model")] = v;
      });
      document.querySelectorAll("#setup-fields [data-key]").forEach(function (el) {
        var v = el.value.trim();
        if (v) body.keys[el.getAttribute("data-key")] = v;
      });
      setupSave.disabled = true;
      msg.style.color = "var(--text-3)";
      msg.textContent = "正在保存…";
      api("/api/setup", { method: "POST", body: JSON.stringify(body) }).then(function (res) {
        msg.style.color = "var(--ok)";
        msg.textContent = "✓ 已保存，生成 " + (res.files || []).length + " 个接入模板";
        loadMeta();
        loadSetupOptions();
      }).catch(function (err) {
        msg.style.color = "var(--err)";
        msg.textContent = err.message || String(err);
      }).then(function () { setupSave.disabled = false; });
    });
  }

  // ---------- agent direct connect ----------
  var agentData = null;
  function agentPill(t) {
    if (t.installed) return '<span class="pill ok">已接入</span>';
    if (t.detected) return '<span class="pill accent">已检测</span>';
    if (t.scope === "project") return '<span class="pill">可选</span>';
    return '<span class="pill">未检测</span>';
  }
  function renderAgentClients() {
    var box = $("agent-list");
    if (!box || !agentData) return;
    var list = agentData.targets || [];
    var isVisible = function (t) { return t.scope === "project" || t.detected || t.installed; };
    var visible = list.filter(isVisible);
    var hidden = list.filter(function (t) { return !isVisible(t); });
    var row = function (t) {
      return '<div class="model-row"><span class="model-name">' + esc(t.label) + '</span>' +
        '<span class="agent-path" title="' + esc(t.path) + '">' + esc(t.path) + '</span>' + agentPill(t) + '</div>';
    };
    var html = visible.map(row).join("");
    if (hidden.length) {
      html += '<details class="agent-details" style="margin-top:8px;border-top:none;padding-top:4px"><summary>其他支持的客户端（未检测到）</summary>' + hidden.map(row).join("") + '</details>';
    }
    box.innerHTML = html || '<p class="hint">未检测到本机 Agent 客户端</p>';
    var installedCount = list.filter(function (t) { return t.installed; }).length;
    var detectedCount = list.filter(function (t) { return t.scope === "user" && t.detected; }).length;
    var summary = $("agent-summary");
    if (summary) summary.textContent = installedCount ? "已接入 " + installedCount + " 个" : detectedCount ? "检测到 " + detectedCount + " 个客户端" : "未检测到常见客户端";
    var un = $("agent-uninstall");
    if (un) un.hidden = !installedCount;
    var pre = $("agent-prompt");
    if (pre) pre.textContent = agentData.prompt || "";
    var httpCode = $("agent-http-url");
    if (httpCode && agentData.mcpHttpUrl) httpCode.textContent = agentData.mcpHttpUrl;
  }
  function loadAgentClients() {
    return api("/api/agent/clients").then(function (data) {
      agentData = data;
      renderAgentClients();
    }).catch(function () {
      var box = $("agent-list");
      if (box) box.innerHTML = '<p class="hint">检测失败，请确认服务已启动</p>';
    });
  }
  var agentInstallBtn = $("agent-install");
  if (agentInstallBtn) {
    agentInstallBtn.addEventListener("click", function () {
      var msg = $("agent-msg");
      var hasDetected = agentData && (agentData.targets || []).some(function (t) { return t.scope === "user" && t.detected; });
      if (!hasDetected) {
        msg.style.color = "var(--warn)";
        msg.textContent = "未检测到本机 Agent 客户端：可点「复制给 Agent 的提示词」直接使用";
        return;
      }
      agentInstallBtn.disabled = true;
      msg.style.color = "var(--text-3)";
      msg.textContent = "正在写入…";
      api("/api/agent/install", { method: "POST", body: JSON.stringify({ targets: "auto" }) }).then(function (res) {
        var ok = (res.results || []).filter(function (r) { return r.ok; });
        var failed = (res.results || []).filter(function (r) { return !r.ok; });
        if (failed.length) {
          msg.style.color = "var(--err)";
          msg.textContent = "已写入 " + ok.length + " 个，" + failed.length + " 个失败：" + failed.map(function (r) { return r.label + "（" + r.error + "）"; }).join("；");
        } else {
          msg.style.color = "var(--ok)";
          msg.textContent = "✓ 已接入 " + ok.length + " 个客户端，重启 Agent 后生效";
        }
        loadAgentClients();
      }).catch(function (err) {
        msg.style.color = "var(--err)";
        msg.textContent = err.message || String(err);
      }).then(function () { agentInstallBtn.disabled = false; });
    });
  }
  var agentUninstallBtn = $("agent-uninstall");
  if (agentUninstallBtn) {
    agentUninstallBtn.addEventListener("click", function () {
      var msg = $("agent-msg");
      agentUninstallBtn.disabled = true;
      api("/api/agent/uninstall", { method: "POST", body: JSON.stringify({ targets: "auto" }) }).then(function (res) {
        msg.style.color = "var(--ok)";
        msg.textContent = "✓ 已移除 " + (res.results || []).filter(function (r) { return r.action === "removed"; }).length + " 个配置";
        loadAgentClients();
      }).catch(function (err) {
        msg.style.color = "var(--err)";
        msg.textContent = err.message || String(err);
      }).then(function () { agentUninstallBtn.disabled = false; });
    });
  }
  var agentCopyBtn = $("agent-copy");
  if (agentCopyBtn) {
    agentCopyBtn.addEventListener("click", function () {
      var msg = $("agent-msg");
      var text = (agentData && agentData.prompt) || "";
      if (!text) { msg.style.color = "var(--err)"; msg.textContent = "提示词尚未加载"; return; }
      var done = function () { msg.style.color = "var(--ok)"; msg.textContent = "✓ 已复制提示词，粘贴给任意 Agent 即可"; };
      var fallback = function () {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); } catch (e) {}
        document.body.removeChild(ta);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () { fallback(); done(); });
      } else {
        fallback();
        done();
      }
    });
  }
  var agentCopyUrlBtn = $("agent-copy-url");
  if (agentCopyUrlBtn) {
    agentCopyUrlBtn.addEventListener("click", function () {
      var msg = $("agent-msg");
      var url = (agentData && agentData.mcpHttpUrl) || "";
      if (!url) { msg.style.color = "var(--err)"; msg.textContent = "MCP 地址尚未加载"; return; }
      var done = function () { msg.style.color = "var(--ok)"; msg.textContent = "✓ 已复制 " + url + "，填入 HTTP 类型自定义连接器即可"; };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(function () { done(); });
      } else {
        done();
      }
    });
  }

  loadMeta();
  loadReports();
  loadSetupOptions();
  loadAgentClients();
  refreshTasks();
  var initialPage = (location.hash || "").replace(/^#/, "");
  if (initialPage === "history" || initialPage === "settings") go(initialPage);
})();
`;

export function renderDesktopAppHtml({ version = "0.0.0" } = {}) {
  const templates = [
    ["general", "通用"],
    ["prd", "PRD"],
    ["paper", "论文"],
    ["pitch", "路演"],
    ["resume", "简历"],
    ["report", "复盘"],
  ];
  const focuses = [
    ["logic", "逻辑"],
    ["facts", "事实"],
    ["compliance", "合规"],
    ["metrics", "指标"],
    ["structure", "结构"],
    ["feasibility", "可行性"],
    ["competitive", "竞争"],
    ["writing", "文风"],
  ];
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>评审团 · 桌面端</title>
<style>${CSS}</style>
</head>
<body>
<div class="app">
  <aside class="sidebar">
    <div class="brand">
      <span class="brand-mark">${esc("评")}</span>
      <div><div class="brand-name">评审团</div><div class="brand-sub">Pingshentuan</div></div>
    </div>
    <div class="nav-label">工作台</div>
    <nav class="nav">
      <button class="nav-item active" type="button" data-page="compose">${SVG.compose}<span>新建评审</span></button>
      <button class="nav-item" type="button" data-page="history">${SVG.history}<span>历史报告</span><span class="nav-count" id="nav-count">0</span></button>
      <button class="nav-item" type="button" data-page="settings">${SVG.settings}<span>模型与接入</span></button>
    </nav>
    <div class="side-tasks">
      <div class="side-tasks-head"><span>任务</span><button id="tasks-clear" type="button" title="清空已结束的任务记录（不删除报告）" hidden>清空已完成</button></div>
      <div class="side-tasks-list" id="task-list"><p class="side-tasks-empty">暂无任务。发起评审后，进行中与已完成的任务会显示在这里。</p></div>
    </div>
    <div class="sidebar-foot">
      <div class="sidebar-tag">本地运行 · 数据在本机</div>
      <div class="status-card">
        <span class="dot" id="status-dot"></span>
        <div><div class="status-title" id="status-title">连接中…</div><div class="status-sub" id="status-sub">v${esc(version)}</div></div>
      </div>
    </div>
  </aside>

  <main class="main">
    <header class="titlebar">
      <div class="win-controls">
        <button class="win-btn" type="button" data-win="minimize" aria-label="最小化">${SVG.min}</button>
        <button class="win-btn" type="button" data-win="maximize" aria-label="最大化">${SVG.max}</button>
        <button class="win-btn close" type="button" data-win="close" aria-label="关闭">${SVG.close}</button>
      </div>
    </header>

    <div class="content">
      <!-- ============ 新建评审 ============ -->
      <section class="page active" id="page-compose">
        <div class="page-head">
          <p class="eyebrow">NEW REVIEW</p>
          <h1>把文档交给评审团</h1>
          <p class="lead">多个模型独立评审、匿名交叉质疑、主席汇总成一份可执行的修改清单——报告同时生成 HTML 与 Word。</p>
        </div>

        <div class="compose-grid">
          <div class="card doc-card">
            <div class="seg" id="mode-seg">
              <button type="button" class="active" data-mode="path">文档路径</button>
              <button type="button" data-mode="text">粘贴文本</button>
            </div>
            <div class="followup-banner" id="followup-banner" hidden>
              <span id="followup-text"></span>
              <button type="button" id="followup-cancel">取消复审</button>
            </div>
            <div id="mode-path">
              <div class="drop-zone">
                <span class="drop-ico">${SVG.folder}</span>
                <p class="drop-title">把文档、文件夹或压缩包拖到这里，或填写下方路径</p>
                <p class="drop-sub">支持 Markdown / 纯文本 / .docx / 图片 / 文件夹 / .zip 压缩包（自动收集并合并为一份「文档集合」）</p>
                <div class="path-field">
                  <input type="text" id="doc-path" placeholder="输入或选择路径：.md / .docx / 图片 / 文件夹 / .zip 压缩包…" autocomplete="off" spellcheck="false">
                  <button class="btn-ghost desk-only" id="pick-folder" type="button" hidden>文件夹…</button>
                  <button class="btn-ghost desk-only" id="pick-doc" type="button" hidden>浏览…</button>
                </div>
              </div>
            </div>
            <div id="mode-text" hidden>
              <textarea id="doc-text" placeholder="# 我的方案&#10;&#10;在这里粘贴要评审的内容…" spellcheck="false"></textarea>
              <p class="hint">粘贴的内容会按纯文本 / Markdown 处理，适合没有保存成文件的草稿。</p>
            </div>
            <div class="attach-row">
              <div class="thumbs" id="thumbs"></div>
              <label class="btn-ghost" for="image-file">＋ 附加图片（可选）</label>
              <input type="file" id="image-file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden>
              <span class="hint" style="margin:0">最多 6 张，视觉模型会看图</span>
            </div>
            <div class="brief" id="review-brief" hidden></div>
            <div class="flow">
              <span class="flow-cap">评审流程</span>
              <div class="flow-step"><span class="flow-num">1</span><div><b>独立评审</b><small>多位评审各自挑错与打分</small></div></div>
              <span class="flow-arrow">→</span>
              <div class="flow-step"><span class="flow-num">2</span><div><b>匿名交叉质疑</b><small>互评去偏见，标出分歧</small></div></div>
              <span class="flow-arrow">→</span>
              <div class="flow-step"><span class="flow-num">3</span><div><b>主席汇总</b><small>输出可执行的修改清单</small></div></div>
            </div>
          </div>

          <div class="card options-card">
            <h2 class="card-title">评审设置</h2>
            <div class="opt-block">
              <div class="opt-label"><span>评审团</span><em id="reviewer-counter" style="margin-left:auto"></em></div>
              <div class="chips-row" id="reviewer-chips"><span class="hint" style="margin:0">加载模型…</span></div>
              <div class="chair-row">
                <span class="opt-label">主席</span>
                <select id="chair-select" class="model-select" aria-label="主席模型"></select>
                <span class="hint" id="reviewer-hint" style="margin:0;flex:1;min-width:160px"></span>
              </div>
            </div>
            <div class="opt-block">
              <span class="opt-label">评审模板</span>
              <div class="chips-row" id="template-chips">
                ${templates.map(([val, label], i) => `<button type="button" class="chip${i === 0 ? " active" : ""}" data-val="${val}">${esc(label)}</button>`).join("")}
              </div>
            </div>
            <div class="opt-inline">
              <div class="opt-block">
                <span class="opt-label">轮次</span>
                <div class="seg" id="rounds-seg">
                  <button type="button" class="active" data-val="2">2 轮 · 含交叉质疑</button>
                  <button type="button" data-val="1">1 轮</button>
                </div>
              </div>
              <div class="opt-block">
                <span class="opt-label">语言</span>
                <div class="seg" id="lang-seg">
                  <button type="button" class="active" data-val="zh">中文</button>
                  <button type="button" data-val="en">English</button>
                </div>
              </div>
            </div>
            <div class="opt-block">
              <span class="opt-label">关注维度 <em>可选</em></span>
              <div class="chips-row" id="focus-wrap">
                ${focuses.map(([val, label]) => `<button type="button" class="chip" data-val="${val}">${esc(label)}</button>`).join("")}
              </div>
            </div>
            <div class="opt-block">
              <span class="opt-label">自定义提示词 <em>可选</em></span>
              <textarea id="custom-prompt" class="prompt-area" placeholder="例如：请以投资人视角评审，重点看商业模式与壁垒…" spellcheck="false"></textarea>
            </div>
            <button class="btn-primary" id="submit" type="button"><span class="btn-label">开始评审</span><span class="btn-arrow">→</span></button>
            <p class="hint center">演示即时完成 · 真实模型 10 秒–3 分钟 · <span class="kbd">Ctrl/⌘</span>+<span class="kbd">Enter</span></p>
          </div>
        </div>

        <div class="alert error" id="error-box" hidden></div>
        <div class="result-area" id="result-area"></div>
      </section>

      <!-- ============ 历史报告 ============ -->
      <section class="page" id="page-history">
        <div class="page-head">
          <p class="eyebrow">HISTORY</p>
          <h1>历史报告</h1>
          <p class="lead">每一次评审的结论、可视化报告与 Word 文档都在这里。</p>
        </div>
        <div class="toolbar">
          <div class="search-box">${SVG.search}<input type="text" id="history-search" placeholder="搜索标题或目录名…" autocomplete="off"></div>
          <button class="btn-ghost" id="refresh-history" type="button">刷新</button>
        </div>
        <div class="history-list" id="history-list"></div>
      </section>

      <!-- ============ 模型与接入 ============ -->
      <section class="page" id="page-settings">
        <div class="page-head">
          <p class="eyebrow">SETTINGS</p>
          <h1>模型与接入</h1>
          <p class="lead">评审团使用你自己的模型 API Key——没有账号、没有服务器，所有数据都在本机。</p>
        </div>

        <div class="card">
          <h2 class="card-title">运行状态</h2>
          <div class="info-grid" id="set-status">
            <div class="info-tile"><p class="k">服务状态</p><p class="v">加载中…</p></div>
            <div class="info-tile"><p class="k">版本</p><p class="v">pingshentuan v${esc(version)}</p></div>
          </div>
          <div class="actions-row">
            <button class="btn-ghost desk-only" id="open-workspace" type="button">打开配置目录（.env / council.config.json）</button>
            <button class="btn-ghost" id="open-reports" type="button">打开报告目录</button>
            <button class="btn-ghost" id="open-guide" type="button">API 接入指南</button>
          </div>
        </div>

        <div class="card">
          <h2 class="card-title"><span>快速接入向导</span><span class="ct-note" id="setup-demo-hint"></span></h2>
          <p class="hint" style="margin:0 0 12px">勾选要用的模型服务商并填入 API Key（Ollama 无需 Key），保存后会自动写入 <code class="inline">council.config.json</code> 与 <code class="inline">.env</code>，并生成 MCP / GitHub Action 接入模板。</p>
          <div class="chips-row" id="setup-providers"></div>
          <div id="setup-fields"></div>
          <div class="actions-row" style="margin-top:14px;align-items:center">
            <button class="btn-primary small" id="setup-save" type="button">保存配置并生效</button>
            <span class="hint" id="setup-msg" style="margin:0"></span>
          </div>
        </div>

        <div class="card">
          <h2 class="card-title"><span>Agent 直接接入</span><span class="ct-note" id="agent-summary"></span></h2>
          <p class="hint" style="margin:0 0 12px">检测本机 Agent 客户端（Qoder CN / WorkBuddy / CodeBuddy / Codex / OpenCode / Claude Code 等）并一键写入 MCP 配置（原文件自动备份为 <code class="inline">*.pingshentuan.bak</code>）；重启 Agent 后即可直接调用 <code class="inline">review_document</code> 等工具。不想配置 MCP 时，复制提示词粘贴给任意 Agent 也能用。</p>
          <div class="model-list" id="agent-list"><p class="hint">正在检测本机 Agent 客户端…</p></div>
          <div class="actions-row" style="margin-top:14px;align-items:center">
            <button class="btn-primary small" id="agent-install" type="button">一键接入已检测的客户端</button>
            <button class="btn-ghost small" id="agent-uninstall" type="button" hidden>移除已接入</button>
            <button class="btn-ghost small" id="agent-copy" type="button">复制给 Agent 的提示词</button>
            <button class="btn-ghost small" id="agent-copy-url" type="button">复制 MCP 地址</button>
            <span class="hint" id="agent-msg" style="margin:0"></span>
          </div>
          <p class="hint" style="margin:12px 0 0">豆包 / 千问办公等只能在应用内添加连接器的客户端：新建自定义连接器 → 选 <b>HTTP（Streamable HTTP）</b>，URL 填 <code class="inline" id="agent-http-url">http://127.0.0.1:8787/mcp</code>（桌面端或 <code class="inline">pingshentuan serve</code> 运行时可用）；也可选 STDIO，按下方提示词里的命令 / 参数 / 环境变量填写。</p>
          <details class="agent-details">
            <summary>通用提示词（粘贴给任意 Agent，不依赖 MCP 也能调用评审团）</summary>
            <pre class="agent-prompt" id="agent-prompt"></pre>
          </details>
        </div>

        <div class="card">
          <h2 class="card-title"><span>当前模型</span><span class="ct-note"><button class="btn-ghost small" id="refresh-models" type="button">刷新</button></span></h2>
          <div class="model-list" id="model-list"><p class="hint">加载中…</p></div>
        </div>

        <div class="card">
          <h2 class="card-title">三步完成接入</h2>
          <ol class="step-list">
            <li><b>准备 API Key</b>：在「评审团 → 打开配置目录」里编辑 <code class="inline">.env</code>，填入至少一个模型的 Key（如 <code class="inline">DEEPSEEK_API_KEY=sk-xxx</code>）。也可以先用菜单里的「演示模式」离线体验。</li>
            <li><b>重启应用</b>：修改 <code class="inline">.env</code> 或 <code class="inline">council.config.json</code> 后，点击菜单「评审团 → 重启应用」使其生效。</li>
            <li><b>开始评审</b>：回到「新建评审」，选择文档并点击「开始评审」，报告与 Word 文档会保存在报告目录中。</li>
          </ol>
          <p class="hint">详细字段（模板、维度、价格表、自定义网关等）见仓库内 README 与 docs/api-access.html；页面右上角 Web 版另有「API 接入指南」。</p>
        </div>
      </section>
    </div>
  </main>
</div>
<script>${CLIENT_JS}</script>
</body>
</html>
`;
}
