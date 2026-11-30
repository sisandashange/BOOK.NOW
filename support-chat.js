(function () {
  "use strict";
  if (window.BookNowSupportChat) return;

  var BUCKET = "support-chat";
  var MAX_FILE = 10 * 1024 * 1024;
  var PAGE = 40;
  var MAX_VOICE = 120;
  var TZ = "Africa/Johannesburg";
  var ALLOWED = new Set([
    "image/jpeg","image/png","image/webp","image/gif",
    "application/pdf","application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "text/plain","text/csv",
    "audio/webm","audio/mp4","audio/ogg","audio/mpeg","audio/wav","audio/x-wav",
    "audio/aac","audio/3gpp","audio/3gpp2"
  ]);

  /* ---------- icons ---------- */
  var P = {
    send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
    clip: '<path d="m21.4 11-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',
    play: '<path d="M7 4.5v15l13-7.5z"/>',
    pause: '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.2A8 8 0 1 1 21 12z"/>',
    tick: '<path d="m4 12.5 4.5 4.5L19 7"/>',
    tick2: '<path d="m1.5 12.5 4.5 4.5L16 7M8.5 15.5l1.5 1.5L21 6.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>'
  };
  function svg(name, size) {
    var filled = name === "play" || name === "pause";
    var s = size || 22;
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="' + (filled ? "currentColor" : "none") +
      '" stroke="' + (filled ? "none" : "currentColor") + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[name] + "</svg>";
  }

  /* ---------- helpers ---------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function iconBtn(cls, name, label) {
    var b = el("button", cls);
    b.type = "button";
    b.innerHTML = svg(name);
    b.setAttribute("aria-label", label);
    return b;
  }
  function safeName(name) { return String(name || "attachment").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 100) || "attachment"; }
  function mimeOf(v) { return String(v || "").toLowerCase().split(";")[0].trim(); }
  function kindOf(file) {
    if (!file) return "text";
    if (file.type && file.type.indexOf("image/") === 0) return "photo";
    if (file.type && file.type.indexOf("audio/") === 0) return "voice";
    return "document";
  }
  function uuid() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2);
  }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function time(v) { var d = new Date(v); return isNaN(d) ? "" : d.toLocaleTimeString("en-ZA", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }); }
  function dayKey(v) { var d = new Date(v); return isNaN(d) ? "" : new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d); }
  function dayLabel(v) {
    var k = dayKey(v), today = dayKey(new Date()), yest = dayKey(new Date(Date.now() - 86400000));
    if (k === today) return "Today";
    if (k === yest) return "Yesterday";
    return new Date(v).toLocaleDateString("en-ZA", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
  }
  function shortStamp(v) {
    if (!v) return "";
    var k = dayKey(v);
    if (k === dayKey(new Date())) return time(v);
    if (k === dayKey(new Date(Date.now() - 86400000))) return "Yesterday";
    return new Date(v).toLocaleDateString("en-ZA", { timeZone: TZ, day: "numeric", month: "short" });
  }
  function fmtSize(n) { n = Number(n) || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  function fmtDur(s) { s = Math.max(0, Math.round(Number(s) || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function linkify(text, parent) {
    String(text).split(/(https?:\/\/[^\s<]+)/g).forEach(function (part) {
      if (/^https?:\/\//.test(part)) {
        var a = el("a", "", part);
        a.href = part; a.target = "_blank"; a.rel = "noopener noreferrer";
        parent.appendChild(a);
      } else if (part) parent.appendChild(document.createTextNode(part));
    });
  }
  function lock(on) {
    var mobile = window.matchMedia && window.matchMedia("(max-width:700px)").matches;
    document.documentElement.style.overflow = on && mobile ? "hidden" : "";
  }
  function lightbox(url) {
    var o = el("div", "bn-lightbox");
    var img = el("img"); img.src = url; img.alt = "Photo";
    var x = iconBtn("bn-lb-x", "x", "Close");
    var onKey = function (e) { if (e.key === "Escape") close(); };
    var close = function () { o.remove(); document.removeEventListener("keydown", onKey); };
    o.addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    o.append(img, x);
    document.body.appendChild(o);
  }

  var currentAudio = null;

  /* ---------- styles ---------- */
  function addStyles() {
    if (document.getElementById("booknow-support-chat-style")) return;
    var s = el("style");
    s.id = "booknow-support-chat-style";
    s.textContent = [
      ".bn-chat,.bn-chat *{box-sizing:border-box}",
      ".bn-chat{position:relative;display:flex;flex-direction:column;height:min(720px,76vh);min-height:480px;background:#f7f8fa;border:1px solid #e0e6ef;border-radius:20px;overflow:hidden;color:#172033}",
      ".bn-chat button{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}",
      ".bn-chat [hidden]{display:none!important}",
      ".bn-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}",
      ".bn-head{display:flex;align-items:center;gap:10px;padding:10px 12px;background:#fff;border-bottom:1px solid #e6ebf2;flex:0 0 auto}",
      ".bn-back{display:none;place-items:center;width:38px;height:38px;border:0;border-radius:50%;background:transparent;color:#344258;margin-left:-6px}",
      ".bn-avatar{display:grid;place-items:center;flex:0 0 38px;width:38px;height:38px;border-radius:50%;background:#e6f0ff;color:#1769e0;font-weight:800;font-size:13px}",
      ".bn-head-text{display:flex;flex-direction:column;min-width:0;flex:1}",
      ".bn-head-text strong{font-size:15px;font-weight:600;color:#111827;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".bn-head-text span{font-size:12px;color:#667085;margin-top:1px}",
      ".bn-conn{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:600;color:#23834d;white-space:nowrap}",
      ".bn-conn i{width:7px;height:7px;border-radius:50%;background:#22a45d}",
      ".bn-conn.off{color:#a86405}.bn-conn.off i{background:#e0a020}",
      ".bn-body{position:relative;flex:1;min-height:0;display:flex}",
      ".bn-scroll{flex:1;min-width:0;overflow-y:auto;padding:10px 12px 8px;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}",
      ".bn-more{text-align:center;margin:2px 0 8px}",
      ".bn-more button{border:0;background:#fff;color:#1769e0;font-size:12px;font-weight:700;padding:7px 14px;border-radius:16px;box-shadow:0 1px 2px rgba(15,35,70,.08)}",
      ".bn-empty{text-align:center;color:#8290a4;font-size:13px;line-height:1.6;padding:48px 24px}",
      ".bn-empty svg{display:block;margin:0 auto 10px;color:#a9b6c9}",
      ".bn-day,.bn-newdiv{display:flex;justify-content:center;margin:14px 0 6px}",
      ".bn-day span,.bn-newdiv span{background:#fff;color:#667085;font-size:12px;font-weight:600;padding:3px 11px;border-radius:12px;border:1px solid #e7eaf0}",
      ".bn-newdiv span{background:#eaf2ff;color:#1769e0;border-color:transparent}",
      ".bn-msg{display:flex;flex-direction:column;align-items:flex-start;margin-top:2px}.bn-msg.first{margin-top:9px}.bn-msg.mine{align-items:flex-end}",
      ".bn-bubble{max-width:min(80%,480px);padding:7px 10px 5px;border-radius:14px;font-size:14px;line-height:1.42;overflow-wrap:anywhere}",
      ".bn-msg.theirs .bn-bubble{background:#fff;color:#172033;border:1px solid #e7eaf0}",
      ".bn-msg.mine .bn-bubble{background:#1769e0;color:#fff}",
      ".bn-msg.theirs.first .bn-bubble{border-top-left-radius:4px}.bn-msg.mine.first .bn-bubble{border-top-right-radius:4px}",
      ".bn-msg.failed .bn-bubble{background:#c83232}",
      ".bn-msg{touch-action:pan-y}",
      ".bn-msg.deleted-msg{margin-top:4px}",
      ".bn-msg.deleted-msg .bn-bubble{padding:5px 10px 4px;opacity:.72;font-size:12px;font-style:italic;background:#f1f5f9!important;color:#64748b!important;border:1px solid #e2e8f0!important}",
      ".bn-msg.mine.deleted-msg .bn-bubble{background:#e8eef7!important;color:#64748b!important;border-color:#dbe4f0!important}",
      ".bn-msg.deleted-msg .bn-meta{opacity:.55}",
      ".bn-msg.deleted-msg .bn-tick{display:none}",
      ".bn-deleted-stack{text-align:center;margin:8px 0;font-size:12px;color:#8290a4;font-weight:600}",
      ".bn-reply-quote{display:flex;flex-direction:column;gap:2px;padding:6px 8px;margin:0 0 6px;border-left:3px solid #8bb8fa;border-radius:5px;background:rgba(23,105,224,.08);font-size:12px;cursor:pointer}",
      ".bn-msg.mine .bn-reply-quote{border-left-color:#d7e8ff;background:rgba(255,255,255,.13)}",
      ".bn-reply-quote b{font-size:11px;font-weight:800;opacity:.9}",
      ".bn-reply-quote span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:.85}",
      ".bn-msg-extras{display:flex;flex-direction:column;align-items:flex-start;gap:3px;width:max-content;max-width:min(80%,480px);margin:2px 0 4px 5px}",
      ".bn-msg.mine .bn-msg-extras{align-items:flex-end;margin-left:auto;margin-right:5px}",
      ".bn-reactions{display:flex;flex-wrap:wrap;gap:4px}",
      ".bn-reaction{border:1px solid #dce5f1;border-radius:14px;padding:2px 7px;background:#fff;color:#26364d;font-size:12px;line-height:1.4}",
      ".bn-reaction.mine{border-color:#8bb8fa;background:#eaf2ff;color:#1459b8}",
      ".bn-msg-menu{display:flex;align-items:center;gap:7px;padding:5px 7px;background:#fff;border:1px solid #e2e8f0;border-radius:18px;box-shadow:0 3px 12px rgba(15,35,70,.14);width:max-content;max-width:100%}",
      ".bn-msg-menu[hidden]{display:none!important}",
      ".bn-deleted{margin:0;color:inherit;opacity:.72;font-style:italic;font-size:13px}",
      ".bn-msg-menu button{display:grid;place-items:center;border:0;background:transparent;color:#26364d;padding:4px;border-radius:10px;font-size:19px}",
      ".bn-msg-menu button:active{background:#edf2f8}",
      ".bn-msg-menu .bn-menu-delete{display:flex;align-items:center;gap:5px;padding:5px 8px;border-left:1px solid #e5eaf1;color:#b42318;font-size:12px;font-weight:700}",
      ".bn-delete-overlay{position:fixed;inset:0;z-index:500;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(8,14,26,.48)}",
      ".bn-delete-dialog{width:min(340px,100%);padding:18px;border-radius:18px;background:#fff;box-shadow:0 12px 36px rgba(0,0,0,.22);color:#172033}",
      ".bn-delete-dialog strong{display:block;font-size:16px;margin-bottom:6px}",
      ".bn-delete-dialog p{font-size:13px;color:#667085;line-height:1.45;margin:0 0 14px}",
      ".bn-delete-options{display:flex;flex-direction:column;gap:8px}",
      ".bn-delete-options button{min-height:42px;border:1px solid #dfe5ee;border-radius:11px;background:#fff;color:#26364d;font-weight:700;padding:8px 12px;text-align:left}",
      ".bn-delete-options .danger{color:#b42318;border-color:#f1c6c2}",
      ".bn-delete-options .cancel{background:#f5f7fa;text-align:center}",
      ".bn-replying{display:flex;align-items:center;gap:8px;padding:7px 9px;margin-bottom:7px;border-left:3px solid #1769e0;border-radius:9px;background:#eef4fc;color:#26364d;min-width:0}",
      ".bn-replying>div{display:flex;flex-direction:column;flex:1;min-width:0}",
      ".bn-replying b{font-size:11px;color:#1769e0}",
      ".bn-replying span{font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".bn-replying button{border:0;background:transparent;color:#68778d;padding:4px}",
      ".bn-text{margin:0;white-space:pre-wrap;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.bn-bubble,.bn-msg{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.bn-text a{color:inherit;text-decoration:underline}",
      ".bn-meta{display:flex;justify-content:flex-end;align-items:center;gap:4px;margin-top:2px;font-size:11px;opacity:.75;font-variant-numeric:tabular-nums}",
      ".bn-msg.mine .bn-meta{color:#fff}.bn-msg.theirs .bn-meta{color:#667085;opacity:1}",
      ".bn-tick{display:inline-flex}.bn-tick.read{color:#9fe6ff}",
      ".bn-photo{display:block;width:min(240px,62vw);min-height:110px;max-height:320px;object-fit:cover;border-radius:10px;margin:0 0 4px;background:#dfe6f0;cursor:zoom-in}",
      ".bn-fail{font-size:12px;opacity:.8;padding:6px 0}",
      ".bn-doc{display:flex;align-items:center;gap:10px;min-width:210px;padding:8px;margin-bottom:4px;border-radius:10px;background:rgba(0,0,0,.06);color:inherit;text-decoration:none}",
      ".bn-msg.mine .bn-doc{background:rgba(255,255,255,.16)}",
      ".bn-doc-ico{display:grid;place-items:center;flex:0 0 38px;height:38px;border-radius:9px;background:rgba(23,105,224,.12);color:#1769e0}",
      ".bn-msg.mine .bn-doc-ico{background:rgba(255,255,255,.22);color:#fff}",
      ".bn-doc-name{font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:190px}",
      ".bn-doc-sub{font-size:11px;opacity:.7;margin-top:1px}",
      ".bn-doc>div:last-child{min-width:0}",
      ".bn-voice{display:flex;align-items:center;gap:9px;min-width:215px;padding:2px 0 1px}",
      ".bn-vplay{display:grid;place-items:center;flex:0 0 34px;width:34px;height:34px;border:0;border-radius:50%;background:#1769e0;color:#fff}",
      ".bn-msg.mine .bn-vplay{background:#fff;color:#1769e0}",
      ".bn-wave{flex:1;display:flex;align-items:center;gap:2px;height:30px;cursor:pointer;color:#1769e0}",
      ".bn-msg.mine .bn-wave{color:#fff}",
      ".bn-wave b{display:block;flex:1;min-width:2px;max-width:4px;border-radius:2px;background:currentColor;opacity:.32}",
      ".bn-wave b.on{opacity:1}",
      ".bn-vtime{font-size:12px;font-variant-numeric:tabular-nums;min-width:30px;text-align:right}",
      ".bn-vspeed{border:1px solid currentColor;background:transparent;color:inherit;border-radius:10px;font-size:11px;font-weight:600;padding:1px 6px;opacity:.9}",
      ".bn-jump{position:absolute;right:14px;bottom:12px;display:grid;place-items:center;width:42px;height:42px;border:0;border-radius:50%;background:#fff;color:#344258;box-shadow:0 3px 10px rgba(15,35,70,.2)}",
      ".bn-jump b{position:absolute;top:-6px;right:-4px;min-width:19px;height:19px;padding:0 5px;border-radius:10px;background:#1769e0;color:#fff;font-size:10px;line-height:19px;text-align:center}",
      ".bn-compose{flex:0 0 auto;background:#fff;border-top:1px solid #e6ebf2;padding:8px 10px calc(8px + env(safe-area-inset-bottom))}",
      ".bn-row{display:flex;align-items:flex-end;gap:6px}",
      ".bn-icon{display:grid;place-items:center;flex:0 0 38px;width:38px;height:38px;border:0;border-radius:50%;background:transparent;color:#5b6a80}",
      ".bn-compose textarea{flex:1;min-width:0;min-height:38px;max-height:120px;resize:none;border:1px solid #dfe3ea;border-radius:19px;padding:9px 14px;font:inherit;font-size:14px;line-height:1.35;color:#172033;background:#f7f8fa;outline:none}",
      ".bn-compose textarea:focus{border-color:#8bb8fa;background:#fff}",
      ".bn-act{background:#1769e0;color:#fff}",
      ".bn-act:disabled{opacity:.5}",
      ".bn-chip{display:flex;align-items:center;gap:10px;padding:7px 8px;margin-bottom:8px;border-radius:12px;background:#f1f5fb}",
      ".bn-chip-thumb{display:grid;place-items:center;flex:0 0 40px;width:40px;height:40px;border-radius:8px;background:#e1eaf7;color:#1769e0;object-fit:cover}",
      ".bn-chip-text{flex:1;min-width:0}",
      ".bn-chip-text b{display:block;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".bn-chip-text span{font-size:11px;color:#7a8799}",
      ".bn-rec{display:flex;align-items:center;gap:10px;min-height:38px}",
      ".bn-rec-dot{width:10px;height:10px;border-radius:50%;background:#d93a3a;animation:bnpulse 1s infinite}",
      ".bn-rec-time{font-weight:800;font-variant-numeric:tabular-nums;font-size:15px}",
      ".bn-rec-hint{flex:1;font-size:12px;color:#7a8799}",
      ".bn-status{font-size:11px;color:#7b8798;padding:6px 6px 0}.bn-status.err{color:#b91c1c}",
      "@keyframes bnpulse{50%{opacity:.25}}",
      "@media(prefers-reduced-motion:reduce){.bn-rec-dot{animation:none}}",
      ".bn-lightbox{position:fixed;inset:0;z-index:400;display:flex;align-items:center;justify-content:center;background:rgba(8,14,26,.92);padding:16px}",
      ".bn-lightbox img{max-width:100%;max-height:100%;object-fit:contain;border-radius:6px}",
      ".bn-lb-x{position:absolute;top:calc(12px + env(safe-area-inset-top));right:12px;display:grid;place-items:center;width:42px;height:42px;border:0;border-radius:50%;background:rgba(255,255,255,.16);color:#fff}",
      /* founder inbox */
      ".bn-founder{display:grid;grid-template-columns:minmax(240px,300px) minmax(0,1fr);gap:14px;align-items:stretch}",
      ".bn-inbox-card{min-width:0;background:#fff;border:1px solid #e0e6ef;border-radius:20px;padding:8px;height:min(720px,76vh);min-height:480px;overflow-y:auto}",
      ".bn-inbox-head{display:flex;align-items:center;justify-content:space-between;padding:8px 8px 10px}",
      ".bn-inbox-head strong{font-size:15px;font-weight:600}",
      ".bn-inbox-head button{display:grid;place-items:center;width:32px;height:32px;border:0;border-radius:50%;background:#f1f4f9;color:#46546a;cursor:pointer}",
      ".bn-inbox-item{display:flex;align-items:center;gap:11px;width:100%;text-align:left;border:0;border-radius:13px;background:transparent;padding:10px;color:#172033;cursor:pointer}",
      ".bn-inbox-item:hover{background:#f6f8fb}.bn-inbox-item.active{background:#eaf2ff}.bn-inbox-item.active .bn-avatar{background:#fff}",
      ".bn-inbox-body{flex:1;min-width:0}",
      ".bn-inbox-row{display:flex;align-items:center;justify-content:space-between;gap:8px}",
      ".bn-inbox-row strong{font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".bn-inbox-row small{font-size:12px;color:#8290a4;white-space:nowrap}",
      ".bn-inbox-row span{font-size:13px;color:#667085;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:3px}",
      ".bn-inbox-item.unread .bn-inbox-row strong,.bn-inbox-item.unread .bn-inbox-row span{color:#111827;font-weight:700}",
      ".bn-inbox-item.unread .bn-inbox-row small{color:#1769e0;font-weight:700}",
      ".bn-badge{display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:#1769e0;color:#fff;font-size:12px;font-weight:700;flex:0 0 auto}",
      ".bn-inbox-empty{padding:28px 14px;text-align:center;color:#8290a4;font-size:13px;line-height:1.6}",
      ".bn-thread-col{min-width:0}",
      ".bn-thread-empty{display:flex;align-items:center;justify-content:center;height:min(720px,76vh);min-height:480px;border:1px dashed #d3dbe7;border-radius:18px;color:#8290a4;font-size:13px;text-align:center;padding:24px}",
      ".bn-thread-empty svg{display:block;margin:0 auto 10px;color:#a9b6c9}",
      "@media(max-width:700px){",
      ".bn-chat{height:calc(100dvh - 190px);min-height:420px;border-radius:14px}",
      ".bn-chat.has-back .bn-back{display:grid}",
      ".bn-founder{display:block}",
      ".bn-inbox-card{height:auto;min-height:0}",
      ".bn-thread-empty{display:none}",
      ".bn-founder.thread-open .bn-inbox-card{display:none}",
      ".bn-founder:not(.thread-open) .bn-thread-col{display:none}",
      ".bn-founder.thread-open .bn-thread-col{position:fixed;left:0;right:0;top:var(--bn-vv-top,0px);z-index:150;height:var(--bn-vv-height,100dvh);overflow:hidden;background:#f7f8fa}",
      ".bn-founder.thread-open .bn-thread-col>[data-wrap]{height:100%}",
      ".bn-founder.thread-open .bn-chat{height:100%;min-height:0;border:0;border-radius:0}",
      ".bn-founder.thread-open .bn-body{min-height:0}",
      "}"
    ].join("\n");
    document.head.appendChild(s);
  }

  /* ---------- one conversation ---------- */
  function mountThread(opts) {
    var db = opts.db, role = opts.role, root = opts.root;
    var cid = opts.conversationId || null;
    var user = null, channel = null, destroyed = false;
    var pendingFile = null, chipUrl = null;
    var atBottom = true, needsRead = true, unseen = 0;
    var hasMore = false, firstUnreadId = null, loadingMore = false;
    var pollTimer = null, statusTimer = null;
    var recorder = null, stream = null, parts = [], recSend = false, recTimer = null, recStart = 0;
    var msgs = new Map(), els = new Map(), urls = new Map();
    var hiddenMessageIds = new Set(), oldestCursor = null;
    var replyTo = null, reactionBusy = new Set();
    var sendLocked = false;
    var REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

    addStyles();
    var title = opts.title || "BOOK.NOW Support";
    var initials = opts.avatar || (role === "owner" ? "BN" : (title.trim().charAt(0) || "S").toUpperCase());
    root.innerHTML =
      '<div class="bn-chat' + (opts.onBack ? " has-back" : "") + '">' +
        '<div class="bn-head"><button type="button" class="bn-back" data-back aria-label="Back to conversations">' + svg("back") + '</button>' +
          '<div class="bn-avatar" data-avatar></div>' +
          '<div class="bn-head-text"><strong data-title></strong><span data-sub></span></div>' +
          '<span class="bn-conn off" data-conn><i></i><b>Connecting…</b></span></div>' +
        '<div class="bn-sr-only" data-live aria-live="polite" aria-atomic="true"></div>' +
        '<div class="bn-body"><div class="bn-scroll" data-scroll>' +
          '<div class="bn-more" data-more hidden><button type="button" data-more-btn>Load earlier messages</button></div>' +
          '<div data-list></div>' +
          '<div class="bn-empty" data-empty hidden>' + svg("chat", 34) + '<div data-empty-text></div></div></div>' +
          '<button type="button" class="bn-jump" data-jump hidden aria-label="Jump to latest message">' + svg("down") + '<b data-jump-n hidden></b></button></div>' +
        '<div class="bn-compose">' +
          '<div class="bn-replying" data-replying hidden></div>' +
          '<div class="bn-chip" data-chip hidden></div>' +
          '<div class="bn-rec" data-rec hidden></div>' +
          '<div class="bn-row" data-row>' +
            '<input type="file" data-file hidden accept="image/jpeg,image/png,image/webp,image/gif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,audio/*">' +
            '<button type="button" class="bn-icon" data-attach aria-label="Attach a file">' + svg("clip") + '</button>' +
            '<textarea data-text rows="1" maxlength="4000" placeholder="Type a message" aria-label="Message"></textarea>' +
            '<button type="button" class="bn-icon bn-act" data-action></button></div>' +
          '<div class="bn-status" data-status role="status" aria-live="polite" hidden></div></div></div>';

    var q = function (s) { return root.querySelector(s); };
    var scrollEl = q("[data-scroll]"), listEl = q("[data-list]"), emptyEl = q("[data-empty]");
    var jumpEl = q("[data-jump]"), jumpN = q("[data-jump-n]"), moreEl = q("[data-more]");
    var ta = q("[data-text]"), fileInput = q("[data-file]"), chip = q("[data-chip]");
    var rec = q("[data-rec]"), row = q("[data-row]"), statusEl = q("[data-status]"), replyEl = q("[data-replying]");
    var actionBtn = q("[data-action]"), connEl = q("[data-conn]");
    q("[data-avatar]").textContent = initials;
    q("[data-title]").textContent = title;
    q("[data-sub]").textContent = opts.subtitle || "";
    q("[data-empty-text]").textContent = role === "owner"
      ? "No messages yet. Ask the BOOK.NOW founder anything. You can send text, photos, documents and voice notes."
      : "No messages in this conversation yet.";

    /* status / connection */
    function flash(text, isErr) {
      clearTimeout(statusTimer);
      statusEl.textContent = text || "";
      statusEl.className = "bn-status" + (isErr ? " err" : "");
      statusEl.hidden = !text;
      if (text) statusTimer = setTimeout(function () { statusEl.hidden = true; }, 5000);
    }
    function announce(message) {
      var live = q("[data-live]");
      if (!live) return;
      live.textContent = "";
      requestAnimationFrame(function () { live.textContent = message; });
    }
    function setConn(ok) {
      connEl.className = "bn-conn" + (ok ? "" : " off");
      connEl.lastChild.textContent = ok ? "Live" : "Offline — retrying…";
      connEl.setAttribute("title", ok
        ? "Connected — new messages appear live"
        : "Connection lost. Messages will sync when you are back online.");
      var offlineText = "Live connection lost. Messages will sync when the connection returns.";
      if (!ok) {
        clearTimeout(statusTimer);
        statusEl.textContent = offlineText;
        statusEl.className = "bn-status";
        statusEl.hidden = false;
      } else if (statusEl.textContent === offlineText) {
        clearTimeout(statusTimer);
        statusEl.hidden = true;
        statusEl.textContent = "";
      }
    }

    /* signed urls */
    async function signed(path) {
      var c = urls.get(path);
      if (c && c.exp > Date.now()) return c.url;
      var res = await db.storage.from(BUCKET).createSignedUrl(path, 3600);
      if (res.error || !res.data) throw res.error || new Error("No URL");
      urls.set(path, { url: res.data.signedUrl, exp: Date.now() + 3300000 });
      return res.data.signedUrl;
    }
    function resolveUrl(m) { return m._localUrl ? Promise.resolve(m._localUrl) : signed(m.attachment_path); }

    /* scrolling */
    function scrollBottom() { scrollEl.scrollTop = scrollEl.scrollHeight; atBottom = true; unseen = 0; jumpEl.hidden = true; }
    function showJump() { jumpEl.hidden = false; jumpN.hidden = !unseen; jumpN.textContent = String(unseen); }
    scrollEl.addEventListener("scroll", function () {
      atBottom = scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight < 80;
      if (atBottom) { unseen = 0; jumpEl.hidden = true; maybeMarkRead(); }
      else showJump();
    });
    jumpEl.addEventListener("click", function () { scrollBottom(); maybeMarkRead(); });
    var vv = window.visualViewport;
    function onVV() { if (atBottom) scrollBottom(); }
    if (vv) vv.addEventListener("resize", onVV);

    /* building one message */
    var keyOf = function (m) { return m.id || m.key; };
    function tickEl(m) {
      var t = el("span", "bn-tick");
      if (m._state === "sending") t.innerHTML = svg("clock", 13);
      else if (m._state === "failed") t.innerHTML = svg("alert", 13);
      else if (m.read_at) { t.className = "bn-tick read"; t.innerHTML = svg("tick2", 15); }
      else t.innerHTML = svg("tick", 15);
      t.setAttribute("aria-label", m._state === "failed" ? "Not sent" : m.read_at ? "Read" : m._state === "sending" ? "Sending" : "Sent");
      return t;
    }
    function voiceEl(m) {
      var wrap = el("div", "bn-voice");
      var btn = el("button", "bn-vplay"); btn.type = "button"; btn.innerHTML = svg("play", 18); btn.setAttribute("aria-label", "Play voice note");
      var wave = el("div", "bn-wave");
      var h = hash(String(m.id || m.key)), bars = [];
      for (var i = 0; i < 30; i++) {
        h = (Math.imul(h, 1103515245) + 12345) >>> 0;
        var b = el("b"); b.style.height = (22 + (h % 78)) + "%";
        wave.appendChild(b); bars.push(b);
      }
      var tm = el("span", "bn-vtime");
      var sp = el("button", "bn-vspeed", "1x"); sp.type = "button"; sp.setAttribute("aria-label", "Playback speed");
      var mt = /-(\d+)s\.[a-z0-9]+$/i.exec(m.attachment_name || "");
      var dur = mt ? Number(mt[1]) : 0, audio = null, rates = [1, 1.5, 2], ri = 0;
      tm.textContent = fmtDur(dur);
      function fixDur(a, done) {
        function ok() { return isFinite(a.duration) && a.duration > 0; }
        if (ok()) return done(a.duration);
        a.addEventListener("timeupdate", function f() { a.removeEventListener("timeupdate", f); if (ok()) { var d = a.duration; a.currentTime = 0; done(d); } });
        try { a.currentTime = 1e101; } catch (e) {}
      }
      if (!dur) resolveUrl(m).then(function (u) {
        var a = new Audio(); a.preload = "metadata"; a.src = u;
        a.addEventListener("loadedmetadata", function () { fixDur(a, function (d) { dur = d; tm.textContent = fmtDur(dur); a.removeAttribute("src"); }); });
      }).catch(function () {});
      function paint(p) { var n = Math.round(p * bars.length); bars.forEach(function (x, i2) { x.classList.toggle("on", i2 < n); }); }
      async function ensure() {
        if (audio) return audio;
        audio = new Audio(); audio.preload = "metadata"; audio.volume = 0.92;
        audio.src = await resolveUrl(m);
        audio.addEventListener("loadedmetadata", function () { if (!dur) fixDur(audio, function (d) { dur = d; tm.textContent = fmtDur(dur); }); });
        audio.addEventListener("timeupdate", function () { if (dur) { paint(audio.currentTime / dur); tm.textContent = fmtDur(audio.paused ? dur : audio.currentTime); } });
        audio.addEventListener("play", function () { btn.innerHTML = svg("pause", 18); });
        audio.addEventListener("pause", function () { btn.innerHTML = svg("play", 18); });
        audio.addEventListener("ended", function () { btn.innerHTML = svg("play", 18); paint(0); tm.textContent = fmtDur(dur); });
        return audio;
      }
      btn.addEventListener("click", async function () {
        try {
          var a = await ensure();
          if (a.paused) {
            if (currentAudio && currentAudio !== a) currentAudio.pause();
            currentAudio = a; a.playbackRate = rates[ri]; a.volume = 0.92;
            await a.play();
          } else a.pause();
        } catch (e) { flash("This voice note could not be played.", true); }
      });
      wave.addEventListener("click", async function (e) {
        try {
          var a = await ensure();
          if (!dur) return;
          var r = wave.getBoundingClientRect();
          a.currentTime = Math.min(dur, Math.max(0, (e.clientX - r.left) / r.width * dur));
        } catch (er) {}
      });
      sp.addEventListener("click", function () { ri = (ri + 1) % rates.length; sp.textContent = rates[ri] + "x"; if (audio) audio.playbackRate = rates[ri]; });
      wrap.append(btn, wave, tm, sp);
      return wrap;
    }
    function attachEl(m) {
      if (m.message_type === "voice") return voiceEl(m);
      if (m.message_type === "photo") {
        var img = el("img", "bn-photo"); img.alt = m.attachment_name || "Photo"; img.loading = "lazy";
        img.addEventListener("load", function () { if (atBottom) scrollBottom(); });
        img.addEventListener("click", function () { if (img.src) lightbox(img.src); });
        resolveUrl(m).then(function (u) { img.src = u; }).catch(function () { img.replaceWith(el("div", "bn-fail", "Photo unavailable. Refresh to try again.")); });
        return img;
      }
      var a = el("a", "bn-doc"); a.target = "_blank"; a.rel = "noopener";
      var ico = el("div", "bn-doc-ico"); ico.innerHTML = svg("file", 20);
      var ext = (String(m.attachment_name || "").split(".").pop() || "file").toUpperCase().slice(0, 5);
      var txt = el("div"); txt.append(el("div", "bn-doc-name", m.attachment_name || "Document"), el("div", "bn-doc-sub", ext + " · " + fmtSize(m.attachment_size)));
      a.append(ico, txt);
      resolveUrl(m).then(function (u) { a.href = u; }).catch(function () { a.removeAttribute("href"); });
      return a;
    }
    function messagePreview(m) {
      if (!m) return "Original message";
      if (m.deleted_for_everyone_at) return "This message was deleted";
      if (m.body) return String(m.body).slice(0, 180);
      if (m.message_type === "photo") return "Photo";
      if (m.message_type === "voice") return "Voice note";
      if (m.message_type === "document") return m.attachment_name || "Document";
      return "Message";
    }
    function replyQuoteEl(m) {
      if (!m.reply_to_message_id) return null;
      var parent = m._replyParent || msgs.get(m.reply_to_message_id);
      var quote = el("div", "bn-reply-quote");
      quote.append(el("b", "", parent ? (parent.sender_role === "founder" ? "BOOK.NOW founder" : "Shop owner") : "Reply"),
        el("span", "", messagePreview(parent)));
      if (parent) quote.addEventListener("click", function () {
        var target = els.get(keyOf(parent));
        if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      return quote;
    }
    function setReply(m) {
      if (!m || !m.id) return;
      replyTo = m;
      replyEl.replaceChildren();
      var body = el("div");
      body.append(el("b", "", "Replying to " + (m.sender_role === "founder" ? "BOOK.NOW founder" : "shop owner")),
        el("span", "", messagePreview(m)));
      var close = iconBtn("bn-icon", "x", "Cancel reply");
      close.style.cssText = "width:30px;height:30px;flex-basis:30px";
      close.addEventListener("click", clearReply);
      replyEl.append(body, close);
      replyEl.hidden = false;
      ta.focus();
    }
    function clearReply() {
      replyTo = null;
      replyEl.hidden = true;
      replyEl.replaceChildren();
    }
    function paintReactions(m, wrap) {
      var host = wrap.querySelector("[data-reactions]");
      if (!host) return;
      host.replaceChildren();
      var grouped = {};
      (m.deleted_for_everyone_at ? [] : (m._reactions || [])).forEach(function (r) {
        if (!grouped[r.emoji]) grouped[r.emoji] = { count: 0, mine: false };
        grouped[r.emoji].count++;
        if (r.user_id === user.id) grouped[r.emoji].mine = true;
      });
      Object.keys(grouped).forEach(function (emoji) {
        var info = grouped[emoji], b = el("button", "bn-reaction" + (info.mine ? " mine" : ""), emoji + " " + info.count);
        b.type = "button"; b.setAttribute("aria-label", emoji + " reaction, " + info.count + " total");
        b.addEventListener("click", function (e) { e.stopPropagation(); toggleReaction(m, emoji); });
        host.appendChild(b);
      });
    }
    function renderMessageExtras(m, wrap) {
      var extras = wrap.querySelector(".bn-msg-extras");
      if (!extras) { extras = el("div", "bn-msg-extras"); wrap.appendChild(extras); }
      extras.replaceChildren();
      var reactions = el("div", "bn-reactions"); reactions.setAttribute("data-reactions", "");
      extras.appendChild(reactions);
      paintReactions(m, wrap);
      var menu = el("div", "bn-msg-menu"); menu.hidden = true;
      menu.setAttribute("aria-label", "Message actions");
      REACTIONS.forEach(function (emoji) {
        var b = el("button", "", emoji); b.type = "button"; b.setAttribute("aria-label", "React with " + emoji);
        b.addEventListener("click", function (e) { e.stopPropagation(); menu.hidden = true; toggleReaction(m, emoji); });
        menu.appendChild(b);
      });
      var del = el("button", "bn-menu-delete");
      del.type = "button"; del.innerHTML = svg("trash", 14) + "<span>Delete</span>";
      del.addEventListener("click", function (e) { e.stopPropagation(); menu.hidden = true; showDeleteOptions(m); });
      menu.appendChild(del);
      if (!m.deleted_for_everyone_at && m.id) extras.appendChild(menu);
    }
    function closeMessageMenus() {
      root.querySelectorAll(".bn-msg-menu").forEach(function (menu) { menu.hidden = true; });
    }
    function showMessageMenu(m, wrap) {
      if (!m || !m.id || m.deleted_for_everyone_at) return;
      closeMessageMenus();
      var menu = wrap.querySelector(".bn-msg-menu");
      if (menu) menu.hidden = false;
    }
    function showDeleteOptions(m) {
      if (!m || !m.id || m.deleted_for_everyone_at) return;
      var previouslyFocused = document.activeElement;
      var overlay = el("div", "bn-delete-overlay");
      var dialog = el("div", "bn-delete-dialog");
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
      dialog.setAttribute("aria-labelledby", "bn-del-title");
      var title = el("strong", "", "Delete message?");
      title.id = "bn-del-title";
      dialog.append(title,
        el("p", "", "Choose whether to remove this message only from your chat or from the shared conversation."));
      var options = el("div", "bn-delete-options");
      var forYou = el("button", "", "Delete for you");
      forYou.type = "button";
      forYou.addEventListener("click", function () { close(); deleteForYou(m); });
      options.appendChild(forYou);
      if (m.sender_id === user.id) {
        var everyone = el("button", "danger", "Delete for everyone");
        everyone.type = "button";
        everyone.addEventListener("click", function () { close(); deleteForEveryone(m); });
        options.appendChild(everyone);
      }
      var cancel = el("button", "cancel", "Cancel");
      cancel.type = "button";
      cancel.addEventListener("click", close);
      options.appendChild(cancel);
      dialog.appendChild(options);
      overlay.appendChild(dialog);
      function focusables() {
        return Array.prototype.slice.call(dialog.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )).filter(function (n) { return !n.disabled && n.offsetParent !== null; });
      }
      function close() {
        overlay.remove();
        document.removeEventListener("keydown", onKey);
        if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
      }
      function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); close(); return; }
        if (e.key !== "Tab") return;
        var list = focusables();
        if (!list.length) return;
        var first = list[0], last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault(); last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault(); first.focus();
        }
      }
      overlay.addEventListener("click", function (e) { if (e.target === overlay) close(); });
      document.addEventListener("keydown", onKey);
      document.body.appendChild(overlay);
      (focusables()[0] || cancel).focus();
    }
    function removeLocalMessage(m) {
      var key = keyOf(m), node = els.get(key);
      if (node) node.remove();
      els.delete(key); msgs.delete(key);
      decorate();
    }
    async function deleteForYou(m) {
      try {
        var r = await db.from("support_message_user_deletions").insert({
          conversation_id: cid, message_id: m.id, user_id: user.id
        });
        if (r.error && r.error.code !== "23505") throw r.error;
        hiddenMessageIds.add(m.id);
        removeLocalMessage(m);
      } catch (e) { flash((e && e.message) || "Could not delete this message for you.", true); }
    }
    async function deleteForEveryone(m) {
      if (m.sender_id !== user.id) return;
      try {
        var stamp = new Date().toISOString();
        var r = await db.from("support_messages")
          .update({ deleted_for_everyone_at: stamp, deleted_for_everyone_by: user.id })
          .eq("id", m.id).is("deleted_for_everyone_at", null).select("*").single();
        if (r.error) throw r.error;
        Object.assign(m, r.data);
        if (m.attachment_path) {
          var removed = await db.storage.from(BUCKET).remove([m.attachment_path]);
          if (removed.error) {
            console.warn("support-chat: attachment left after delete", m.attachment_path, removed.error);
            flash("Message deleted, but its attachment could not be removed.", true);
          } else urls.delete(m.attachment_path);
        }
        refresh(m);
      } catch (e) { flash((e && e.message) || "Could not delete this message for everyone.", true); }
    }
    function renderBubble(m, bubble) {
      bubble.replaceChildren();
      bubble.setAttribute("data-deleted", m.deleted_for_everyone_at ? "1" : "0");
      if (m.deleted_for_everyone_at) {
        bubble.appendChild(el("p", "bn-deleted", "This message was deleted"));
      } else {
        var quote = replyQuoteEl(m); if (quote) bubble.appendChild(quote);
        if (m.attachment_path || m._localUrl) bubble.appendChild(attachEl(m));
        if (m.body) { var p = el("p", "bn-text"); linkify(m.body, p); bubble.appendChild(p); }
      }
      var meta = el("div", "bn-meta");
      meta.appendChild(el("span", "bn-time", time(m.created_at)));
      if (m.sender_id === user.id) meta.appendChild(tickEl(m));
      bubble.appendChild(meta);
    }
    function build(m) {
      var mine = m.sender_id === user.id;
      var wrap = el("div", "bn-msg " + (mine ? "mine" : "theirs") + (m.deleted_for_everyone_at ? " deleted-msg" : ""));
      var bubble = el("div", "bn-bubble");
      renderBubble(m, bubble);
      wrap.appendChild(bubble);
      wrap._m = m;
      renderMessageExtras(m, wrap);
      var suppressClick = false, touchStart = null, swipeActive = false;
      var longPressTimer = null, longPressed = false;
      function cancelLongPress() {
        if (longPressTimer) clearTimeout(longPressTimer);
        longPressTimer = null;
      }
      function resetSwipe() {
        swipeActive = false;
        wrap.style.transition = "transform 180ms ease-out";
        wrap.style.transform = "";
      }
      wrap.addEventListener("click", function () {
        if (suppressClick || longPressed) { suppressClick = false; longPressed = false; return; }
        if (wrap._m._state === "failed" && !sendLocked) {
          sendLocked = true;
          updateAction();
          deliver(wrap._m).finally(function () {
            sendLocked = false;
            updateAction();
          });
        }
        else closeMessageMenus();
      });
      wrap.addEventListener("contextmenu", function (e) {
        if (e.target.closest("button,a,.bn-photo,.bn-wave")) return;
        e.preventDefault();
        suppressClick = true;
        showMessageMenu(wrap._m, wrap);
      });
      wrap.addEventListener("touchstart", function (e) {
        if (!e.touches || e.touches.length !== 1 || e.target.closest("button,a,.bn-photo,.bn-wave")) {
          cancelLongPress(); touchStart = null; return;
        }
        touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        swipeActive = false;
        longPressed = false;
        cancelLongPress();
        longPressTimer = setTimeout(function () {
          longPressTimer = null;
          longPressed = true;
          suppressClick = true;
          showMessageMenu(wrap._m, wrap);
        }, 520);
      }, { passive: true });
      wrap.addEventListener("touchmove", function (e) {
        if (!touchStart || !e.touches || !e.touches.length) return;
        var dx = e.touches[0].clientX - touchStart.x, dy = e.touches[0].clientY - touchStart.y;
        if (Math.abs(dx) > 10 || Math.abs(dy) > 10) cancelLongPress();
        if (longPressed) return;
        // A clear rightward swipe replies; vertical movement remains normal scrolling.
        if (dx > 12 && dx > Math.abs(dy)) {
          swipeActive = true;
          wrap.style.transition = "none";
          wrap.style.transform = "translate3d(" + Math.min(dx, 72) + "px,0,0)";
        } else if (swipeActive && dx <= 12) {
          wrap.style.transform = "";
          swipeActive = false;
        }
      }, { passive: true });
      wrap.addEventListener("touchend", function (e) {
        cancelLongPress();
        if (longPressed) {
          longPressed = false;
          resetSwipe(); touchStart = null;
          setTimeout(function () { suppressClick = false; }, 700);
          return;
        }
        if (!touchStart || !e.changedTouches || !e.changedTouches.length) {
          resetSwipe(); touchStart = null; return;
        }
        var dx = e.changedTouches[0].clientX - touchStart.x;
        var dy = e.changedTouches[0].clientY - touchStart.y;
        touchStart = null;
        resetSwipe();
        if (dx > 56 && Math.abs(dy) < 48) {
          suppressClick = true;
          setTimeout(function () { suppressClick = false; }, 700);
          setReply(wrap._m);
        }
      }, { passive: true });
      wrap.addEventListener("touchcancel", function () {
        cancelLongPress(); touchStart = null; resetSwipe();
      }, { passive: true });
      return wrap;
    }
    function refresh(m) {
      var e = els.get(keyOf(m));
      if (!e) return;
      e._m = m;
      e.classList.toggle("failed", m._state === "failed");
      e.classList.toggle("deleted-msg", !!m.deleted_for_everyone_at);
      var bubble = e.querySelector(".bn-bubble");
      if (bubble) {
        var deletedState = m.deleted_for_everyone_at ? "1" : "0";
        if (bubble.getAttribute("data-deleted") !== deletedState) renderBubble(m, bubble);
        else {
          var oldTick = bubble.querySelector(".bn-tick");
          if (oldTick) oldTick.replaceWith(tickEl(m));
          var stamp = bubble.querySelector(".bn-time");
          if (stamp) stamp.textContent = m._state === "failed" ? "Not sent · tap to retry" : time(m.created_at);
        }
      }
      renderMessageExtras(m, e);
    }
    var ts = function (m) { return Date.parse(m.created_at) || 0; };
    function place(e, m) {
      var i = listEl.lastElementChild;
      while (i && (!i._m || ts(i._m) > ts(m))) i = i.previousElementSibling;
      if (i) i.after(e); else listEl.prepend(e);
    }
    function decorate() {
      listEl.querySelectorAll(".bn-sep,.bn-deleted-stack").forEach(function (n) { n.remove(); });
      var children = Array.prototype.slice.call(listEl.children).filter(function (e) { return !!e._m; });
      var i = 0;
      while (i < children.length) {
        var m0 = children[i]._m;
        if (!m0.deleted_for_everyone_at) {
          children[i].hidden = false;
          i++;
          continue;
        }
        var j = i;
        while (j < children.length && children[j]._m.deleted_for_everyone_at) j++;
        var run = j - i;
        if (run === 1) {
          children[i].hidden = false;
        } else {
          for (var k = i; k < j; k++) children[k].hidden = true;
          var stack = el("div", "bn-deleted-stack bn-sep", run + " messages were deleted");
          listEl.insertBefore(stack, children[i]);
        }
        i = j;
      }
      var prev = null;
      Array.prototype.slice.call(listEl.children).forEach(function (e) {
        if (!e._m || e.hidden) return;
        var m = e._m, d = dayKey(m.created_at);
        var newDay = !prev || dayKey(prev.created_at) !== d;
        var isUnread = m.id && m.id === firstUnreadId;
        if (newDay) {
          var s1 = el("div", "bn-day bn-sep");
          s1.appendChild(el("span", "", dayLabel(m.created_at)));
          listEl.insertBefore(s1, e);
        }
        if (isUnread) {
          var s2 = el("div", "bn-newdiv bn-sep");
          s2.appendChild(el("span", "", "Unread messages"));
          listEl.insertBefore(s2, e);
        }
        e.classList.toggle("first", !prev || newDay || isUnread || prev.sender_id !== m.sender_id || ts(m) - ts(prev) > 300000);
        prev = m;
      });
      emptyEl.hidden = msgs.size > 0;
    }
    function upsert(m) {
      if (m.id && hiddenMessageIds.has(m.id)) return false;
      var k = keyOf(m), old = msgs.get(k);
      if (old) {
        if (m.read_at) old.read_at = m.read_at;
        refresh(old);
        return false;
      }
      m._state = m._state || "sent";
      msgs.set(k, m);
      var e = build(m); els.set(k, e); place(e, m);
      return true;
    }
    async function refreshHiddenMessages() {
      var r = await db.from("support_message_user_deletions").select("message_id")
        .eq("conversation_id", cid).eq("user_id", user.id);
      if (r.error) throw r.error;
      hiddenMessageIds = new Set((r.data || []).map(function (x) { return x.message_id; }));
      Array.from(msgs.values()).forEach(function (m) {
        if (m.id && hiddenMessageIds.has(m.id)) removeLocalMessage(m);
      });
    }
    async function hydrateReplies(rows) {
      var ids = [];
      rows.forEach(function (m) {
        if (!m.reply_to_message_id) return;
        var local = msgs.get(m.reply_to_message_id);
        if (local) m._replyParent = local;
        else if (ids.indexOf(m.reply_to_message_id) < 0) ids.push(m.reply_to_message_id);
      });
      if (!ids.length) return;
      try {
        var r = await db.from("support_messages")
          .select("id,conversation_id,sender_id,sender_role,message_type,body,attachment_name,deleted_for_everyone_at")
          .in("id", ids);
        if (r.error) return;
        var parents = new Map((r.data || []).map(function (m) { return [m.id, m]; }));
        rows.forEach(function (m) { if (m.reply_to_message_id) m._replyParent = parents.get(m.reply_to_message_id) || m._replyParent || null; });
      } catch (e) { /* Keep the chat usable if an old reply preview cannot be loaded. */ }
    }
    async function refreshReactions(showError) {
      var ids = [];
      msgs.forEach(function (m) { if (m.id) ids.push(m.id); });
      if (!ids.length) return;
      try {
        var r = await db.from("support_message_reactions")
          .select("message_id,user_id,emoji").in("message_id", ids);
        if (r.error) throw r.error;
        var grouped = new Map();
        (r.data || []).forEach(function (item) {
          if (!grouped.has(item.message_id)) grouped.set(item.message_id, []);
          grouped.get(item.message_id).push(item);
        });
        msgs.forEach(function (m) {
          m._reactions = m.id ? (grouped.get(m.id) || []) : [];
          var e = els.get(keyOf(m));
          if (e) paintReactions(m, e);
        });
      } catch (e) {
        if (showError) flash("Reactions could not be loaded. Please try again.", true);
      }
    }
    async function toggleReaction(m, emoji) {
      if (!m || !m.id || REACTIONS.indexOf(emoji) < 0) return;
      var key = m.id + ":" + emoji;
      if (reactionBusy.has(key)) return;
      reactionBusy.add(key);
      try {
        var mine = (m._reactions || []).some(function (r) { return r.user_id === user.id && r.emoji === emoji; });
        var result = mine
          ? await db.from("support_message_reactions").delete().eq("message_id", m.id).eq("user_id", user.id).eq("emoji", emoji)
          : await db.from("support_message_reactions").insert({ conversation_id: cid, message_id: m.id, user_id: user.id, emoji: emoji });
        if (result.error) throw result.error;
        await refreshReactions(true);
      } catch (e) {
        flash((e && e.message) || "Your reaction could not be saved.", true);
      } finally { reactionBusy.delete(key); }
    }

    /* loading */
    async function ensureConversation() {
      if (cid) return cid;
      var r = await db.from("support_conversations").select("id").eq("store_id", opts.storeId).maybeSingle();
      if (r.error) throw r.error;
      if (r.data) { cid = r.data.id; return cid; }
      var c = await db.from("support_conversations").insert({ store_id: opts.storeId }).select("id").single();
      if (!c.error && c.data) { cid = c.data.id; return cid; }
      if (c.error && c.error.code === "23505") {
        var again = await db.from("support_conversations").select("id").eq("store_id", opts.storeId).single();
        if (again.error) throw again.error;
        cid = again.data.id; return cid;
      }
      throw c.error || new Error("Could not start the conversation.");
    }
    async function fetchLatest() {
      var r = await db.from("support_messages").select("*").eq("conversation_id", cid).order("created_at", { ascending: false }).limit(PAGE);
      if (r.error) throw r.error;
      return r.data || [];
    }
    async function loadInitial() {
      var rows = await fetchLatest();
      hasMore = rows.length === PAGE;
      oldestCursor = rows.length ? rows[rows.length - 1].created_at : null;
      rows.reverse();
      await hydrateReplies(rows);
      var firstUnread = rows.find(function (m) { return m.sender_id !== user.id && !m.read_at; });
      firstUnreadId = firstUnread ? firstUnread.id : null;
      rows.forEach(upsert);
      await refreshReactions(false);
      decorate();
      moreEl.hidden = !hasMore;
      var div = listEl.querySelector(".bn-newdiv");
      if (div) { div.scrollIntoView({ block: "start" }); atBottom = false; scrollEl.dispatchEvent(new Event("scroll")); }
      else scrollBottom();
      needsRead = true;
      maybeMarkRead();
    }
    async function loadMore() {
      if (loadingMore || !hasMore) return;
      loadingMore = true;
      try {
        if (!oldestCursor) return;
        var r = await db.from("support_messages").select("*").eq("conversation_id", cid).lt("created_at", oldestCursor).order("created_at", { ascending: false }).limit(PAGE);
        if (r.error) throw r.error;
        var rows = r.data || [];
        if (rows.length) oldestCursor = rows[rows.length - 1].created_at;
        await hydrateReplies(rows);
        hasMore = rows.length === PAGE; moreEl.hidden = !hasMore;
        var before = scrollEl.scrollHeight;
        rows.reverse().forEach(upsert);
        await refreshReactions(false);
        decorate();
        scrollEl.scrollTop += scrollEl.scrollHeight - before;
      } catch (e) { flash("Could not load earlier messages.", true); }
      finally { loadingMore = false; }
    }
    q("[data-more-btn]").addEventListener("click", loadMore);
    async function catchUp() {
      if (!cid || destroyed) return;
      try {
        var stick = atBottom, incoming = false;
        var rows = (await fetchLatest()).reverse();
        await hydrateReplies(rows);
        rows.forEach(function (m) { if (upsert(m) && m.sender_id !== user.id) incoming = true; });
        await refreshReactions(false);
        decorate();
        if (incoming) { needsRead = true; if (stick) scrollBottom(); else { unseen++; showJump(); } maybeMarkRead(); }
      } catch (e) { /* retry on next poll */ }
    }
    async function maybeMarkRead() {
      if (!needsRead || !cid || !atBottom || document.hidden || destroyed) return;
      needsRead = false;
      try {
        var r = await db.rpc("mark_support_messages_read", { p_conversation_id: cid });
        if (r.error) throw r.error;
        if (typeof opts.onUnread === "function") opts.onUnread(0);
      } catch (e) { needsRead = true; }
    }

    /* realtime */
    function findTempMatch(row) {
      if (!row || row.sender_id !== user.id) return null;
      var clientKey = row.client_key ? String(row.client_key) : null;
      var candidates = Array.from(msgs.values()).filter(function (m) {
        return m._state === "sending" && !m.id && m.sender_id === user.id;
      });
      if (clientKey) {
        var byKey = candidates.find(function (m) { return m.key === clientKey; });
        if (byKey) return byKey;
      }
      var rowTime = Date.parse(row.created_at) || 0;
      return candidates.find(function (m) {
        return m.message_type === row.message_type
          && String(m.body || "") === String(row.body || "")
          && String(m.attachment_name || "") === String(row.attachment_name || "")
          && Math.abs((Date.parse(m.created_at) || 0) - rowTime) < 120000;
      }) || null;
    }
    async function onInsert(row) {
      if (!row) return;
      if (msgs.has(row.id)) {
        var existing = msgs.get(row.id);
        Object.assign(existing, row, { _state: "sent" });
        refresh(existing);
        return;
      }
      var temp = findTempMatch(row);
      if (temp) { swap(temp, row); return; }
      var mine = row.sender_id === user.id;
      var stick = atBottom;
      await hydrateReplies([row]);
      upsert(row);
      await refreshReactions(false);
      decorate();
      if (!mine) {
        needsRead = true;
        if (stick && !document.hidden) {
          scrollBottom();
          maybeMarkRead();
        } else {
          unseen++;
          showJump();
        }
        announce("New message");
      } else if (stick) scrollBottom();
    }
    function onUpdate(row) {
      var m = row && msgs.get(row.id);
      if (m) {
        Object.assign(m, row); refresh(m);
        msgs.forEach(function (reply) {
          if (reply.reply_to_message_id === row.id) { reply._replyParent = m; refresh(reply); }
        });
      }
    }
    function onHiddenMessage(row) {
      if (!row || row.user_id !== user.id) return;
      hiddenMessageIds.add(row.message_id);
      var m = msgs.get(row.message_id);
      if (m) removeLocalMessage(m);
    }
    function subscribe() {
      var f = "conversation_id=eq." + cid;
      channel = db.channel("support-thread-" + cid + "-" + Math.random().toString(36).slice(2, 7))
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "support_messages", filter: f }, function (p) { onInsert(p.new); })
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "support_messages", filter: f }, function (p) { onUpdate(p.new); })
        .on("postgres_changes", { event: "*", schema: "public", table: "support_message_reactions", filter: f }, function () { refreshReactions(false); })
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "support_message_user_deletions", filter: f }, function (p) { onHiddenMessage(p.new); })
        .subscribe(function (st) {
          if (st === "SUBSCRIBED") { setConn(true); catchUp(); }
          else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT" || st === "CLOSED") setConn(false);
        });
    }
    function onVisible() { if (!document.hidden) { catchUp(); maybeMarkRead(); } }
    document.addEventListener("visibilitychange", onVisible);

    /* sending */
    function validate(file) {
      if (!ALLOWED.has(mimeOf(file.type))) { flash("That file type is not supported. Choose a photo, document or audio file.", true); return false; }
      if (file.size > MAX_FILE) { flash("Files must be 10 MB or smaller.", true); return false; }
      return true;
    }
    function submit(text, file) {
      if (!user) { flash("Still loading the chat. Try again in a moment.", true); return; }
      if (sendLocked || (!text && !file)) return;
      if (file && !validate(file)) return;
      sendLocked = true;
      updateAction();
      var m = {
        key: "tmp-" + uuid(), id: null, conversation_id: cid, sender_id: user.id, sender_role: role,
        message_type: kindOf(file), body: text || null,
        attachment_name: file ? safeName(file.name) : null, attachment_size: file ? file.size : null, attachment_mime: file ? mimeOf(file.type) : null,
        created_at: new Date().toISOString(), read_at: null, reply_to_message_id: replyTo && replyTo.id || null, _replyParent: replyTo || null, _state: "sending", _file: file || null, _localUrl: file ? URL.createObjectURL(file) : null
      };
      clearComposer();
      upsert(m); decorate(); scrollBottom();
      deliver(m).finally(function () {
        sendLocked = false;
        updateAction();
      });
    }
    async function deliver(m) {
      m._state = "sending"; refresh(m);
      try {
        await ensureConversation();
        var att = {};
        if (m._file) {
          if (!m._path) m._path = cid + "/" + uuid() + "_" + m.attachment_name;
          var up = await db.storage.from(BUCKET).upload(m._path, m._file, { contentType: m.attachment_mime, upsert: true });
          if (up.error) throw up.error;
          att = { attachment_path: m._path, attachment_name: m.attachment_name, attachment_mime: m.attachment_mime, attachment_size: m.attachment_size };
        }
        var r = await db.from("support_messages").insert(Object.assign({
          conversation_id: cid, sender_id: user.id, sender_role: role, message_type: m.message_type, body: m.body, reply_to_message_id: m.reply_to_message_id || null
        }, att)).select("*").single();
        if (r.error) throw r.error;
        swap(m, r.data);
        if (!channel && cid) subscribe();
      } catch (e) {
        m._state = "failed"; refresh(m);
        flash((e && e.message) || "Message could not be sent. Tap it to try again.", true);
      }
    }
    function swap(m, row) {
      var oldKey = m.key, e = els.get(oldKey);
      var existing = msgs.get(row.id);
      if (existing && existing !== m) {
        msgs.delete(oldKey);
        els.delete(oldKey);
        if (e) e.remove();
        Object.assign(existing, row, { _state: "sent", _file: null });
        refresh(existing);
        decorate();
        return;
      }
      msgs.delete(oldKey);
      els.delete(oldKey);
      Object.assign(m, row, { _state: "sent", _file: null });
      msgs.set(row.id, m);
      if (e) {
        els.set(row.id, e);
        e.remove();
        place(e, m);
      } else if (!els.has(row.id)) {
        var node = build(m);
        els.set(row.id, node);
        place(node, m);
      }
      refresh(m);
      decorate();
    }

    /* composer */
    function hasContent() { return !!(ta.value.trim() || pendingFile); }
    function updateAction() {
      var send = hasContent();
      actionBtn.disabled = sendLocked;
      actionBtn.innerHTML = svg(send ? "send" : "mic");
      actionBtn.setAttribute("aria-label",
        sendLocked ? "Sending…" : (send ? "Send message" : "Record a voice note"));
    }
    function autosize() { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 120) + "px"; }
    function clearComposer() {
      ta.value = ""; autosize();
      pendingFile = null; fileInput.value = "";
      if (chipUrl) { URL.revokeObjectURL(chipUrl); chipUrl = null; }
      chip.hidden = true; chip.replaceChildren();
      clearReply();
      updateAction();
    }
    function setPending(f) {
      if (!f || !validate(f)) { fileInput.value = ""; return; }
      pendingFile = f;
      if (chipUrl) URL.revokeObjectURL(chipUrl);
      chip.replaceChildren();
      var thumb;
      if (f.type.indexOf("image/") === 0) { chipUrl = URL.createObjectURL(f); thumb = el("img", "bn-chip-thumb"); thumb.src = chipUrl; thumb.alt = ""; }
      else { chipUrl = null; thumb = el("div", "bn-chip-thumb"); thumb.innerHTML = svg(f.type.indexOf("audio/") === 0 ? "mic" : "file", 20); }
      var t = el("div", "bn-chip-text"); t.append(el("b", "", f.name), el("span", "", fmtSize(f.size)));
      var x = iconBtn("bn-icon", "x", "Remove attachment");
      x.style.cssText = "width:32px;height:32px;flex-basis:32px";
      x.addEventListener("click", function () { pendingFile = null; fileInput.value = ""; chip.hidden = true; updateAction(); });
      chip.append(thumb, t, x); chip.hidden = false;
      updateAction(); ta.focus();
    }
    actionBtn.addEventListener("click", function () { if (hasContent()) submit(ta.value.trim(), pendingFile); else startRec(); });
    q("[data-attach]").addEventListener("click", function () { fileInput.click(); });
    fileInput.addEventListener("change", function () { setPending(fileInput.files && fileInput.files[0]); });
    ta.addEventListener("input", function () { autosize(); updateAction(); });
    ta.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer:fine)").matches) {
        e.preventDefault();
        if (hasContent()) submit(ta.value.trim(), pendingFile);
      }
    });
    var backBtn = q("[data-back]");
    if (opts.onBack) backBtn.addEventListener("click", opts.onBack);

    /* voice recording */
    function recUI(on) {
      rec.hidden = !on; row.hidden = on;
      if (!on) { rec.replaceChildren(); return; }
      var trash = iconBtn("bn-icon", "trash", "Cancel recording");
      var timer = el("span", "bn-rec-time", "0:00");
      var send = iconBtn("bn-icon bn-act", "send", "Send voice note");
      rec.append(trash, el("span", "bn-rec-dot"), timer, el("span", "bn-rec-hint", "Recording…"), send);
      trash.addEventListener("click", function () { stopRec(false); });
      send.addEventListener("click", function () { stopRec(true); });
      recTimer = setInterval(function () {
        var s = (Date.now() - recStart) / 1000;
        timer.textContent = fmtDur(s);
        if (s >= MAX_VOICE) stopRec(true);
      }, 250);
    }
    function stopRec(send) { recSend = send; if (recorder && recorder.state === "recording") recorder.stop(); }
    function endRec() {
      clearInterval(recTimer); recTimer = null;
      if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null; recorder = null; recUI(false);
    }
    async function startRec() {
      if (!user) { flash("Still loading the chat. Try again in a moment.", true); return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
        flash("Voice notes are not supported here. Use the paperclip to attach an audio file.", true); return;
      }
      try {
        // Stop any playing voice note before opening the microphone to avoid speaker feedback.
        if (currentAudio) {
          try { currentAudio.pause(); } catch (pauseError) {}
        }
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
            sampleRate: { ideal: 48000 },
            googEchoCancellation: true,
            googNoiseSuppression: true,
            googAutoGainControl: true
          }
        });
        var mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find(function (t) {
          return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t);
        }) || "";
        var recOpts = mime
          ? { mimeType: mime, audioBitsPerSecond: 32000 }
          : { audioBitsPerSecond: 32000 };
        try {
          recorder = new MediaRecorder(stream, recOpts);
        } catch (recError) {
          recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        }
        parts = [];
        recSend = false;
        recorder.ondataavailable = function (e) {
          if (e.data && e.data.size) parts.push(e.data);
        };
        recorder.onstop = function () {
          var secs = Math.round((Date.now() - recStart) / 1000);
          var type = (recorder && recorder.mimeType) || (parts[0] && parts[0].type) || "audio/webm";
          var data = parts.slice();
          endRec();
          if (!recSend) return;
          if (secs < 1 || !data.length) {
            flash("Hold a bit longer to record.", true);
            return;
          }
          var ext = type.indexOf("mp4") >= 0 ? "m4a" : type.indexOf("ogg") >= 0 ? "ogg" : "webm";
          submit("", new File(data, "voice-" + Date.now() + "-" + secs + "s." + ext, { type: type }));
        };
        recorder.start(250);
        recStart = Date.now();
        recUI(true);
      } catch (e) {
        if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
        stream = null;
        flash("Microphone access was not allowed. Turn it on in your phone settings.", true);
      }
    }

    /* start */
    updateAction();
    (async function init() {
      try {
        var u = await db.auth.getUser();
        if (u.error || !u.data || !u.data.user) throw u.error || new Error("Please sign in again.");
        user = u.data.user;
        if (role === "owner") await ensureConversation();
        await refreshHiddenMessages();
        await loadInitial();
        if (destroyed) return;
        subscribe();
        pollTimer = setInterval(function () { if (!document.hidden) catchUp(); }, 20000);
      } catch (e) {
        setConn(false);
        emptyEl.hidden = false;
        q("[data-empty-text]").textContent = "Could not load the chat. " + ((e && e.message) || "Please refresh.");
      }
    })();

    return {
      destroy: function () {
        destroyed = true;
        document.removeEventListener("visibilitychange", onVisible);
        if (vv) vv.removeEventListener("resize", onVV);
        clearInterval(pollTimer); clearInterval(recTimer); clearTimeout(statusTimer);
        if (channel) db.removeChannel(channel);
        if (recorder && recorder.state === "recording") { recSend = false; try { recorder.stop(); } catch (e) {} }
        if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
        if (chipUrl) URL.revokeObjectURL(chipUrl);
        msgs.forEach(function (m) { if (m._localUrl) URL.revokeObjectURL(m._localUrl); });
        if (currentAudio) { try { currentAudio.pause(); } catch (e) {} }
      }
    };
  }

  /* ---------- vendor side ---------- */
  function mountOwner(o) {
    return mountThread({ db: o.db, role: "owner", storeId: o.storeId, root: o.root, onUnread: o.onUnread, title: "BOOK.NOW Support", subtitle: "Private chat with the founder" });
  }

  // Lets the vendor app show an unread badge on the Support tab without opening the chat.
  function watchOwnerUnread(o) {
    var channel = null;
    async function refresh() {
      try {
        var r = await o.db.from("support_conversations").select("owner_unread_count").eq("store_id", o.storeId).maybeSingle();
        o.onUnread(r.data ? Number(r.data.owner_unread_count || 0) : 0);
      } catch (e) {}
    }
    channel = o.db.channel("support-owner-unread-" + o.storeId + "-" + Math.random().toString(36).slice(2, 7))
      .on("postgres_changes", { event: "*", schema: "public", table: "support_conversations", filter: "store_id=eq." + o.storeId }, refresh)
      .subscribe();
    refresh();
    return { refresh: refresh, destroy: function () { if (channel) o.db.removeChannel(channel); } };
  }

  /* ---------- founder side ---------- */
  function mountFounder(o) {
    var db = o.db, root = o.root;
    addStyles();
    var EMPTY = '<div class="bn-thread-empty"><div>' + svg("chat", 34) + 'Choose a shop to open its conversation.</div></div>';
    root.innerHTML =
      '<div class="bn-founder"><aside class="bn-inbox-card"><div class="bn-inbox-head"><strong>Support inbox</strong>' +
      '<button type="button" data-refresh aria-label="Refresh">' + svg("refresh", 17) + '</button></div>' +
      '<div data-list><div class="bn-inbox-empty">Loading conversations…</div></div></aside>' +
      '<section class="bn-thread-col"><div data-wrap>' + EMPTY + '</div></section></div>';
    var layout = root.querySelector(".bn-founder"), list = root.querySelector("[data-list]"), wrap = root.querySelector("[data-wrap]");
    var activeId = null, thread = null, channel = null, destroyed = false, loadTimer = null;
    var viewport = window.visualViewport;
    function syncViewport() {
      if (!layout.classList.contains("thread-open")) return;
      layout.style.setProperty("--bn-vv-height", Math.max(0, viewport ? viewport.height : window.innerHeight) + "px");
      layout.style.setProperty("--bn-vv-top", Math.max(0, viewport ? viewport.offsetTop : 0) + "px");
    }
    if (viewport) { viewport.addEventListener("resize", syncViewport); viewport.addEventListener("scroll", syncViewport); }
    window.addEventListener("resize", syncViewport);

    function previewLabel(c) {
      var p = c.last_message_preview || "";
      if (!p) return "No messages yet";
      if (/^photo/i.test(p) || p === "Photo attachment") return "Photo";
      if (/^voice/i.test(p) || p === "Voice note") return "Voice note";
      if (/^document/i.test(p) || p === "Document attachment") return "Document";
      return p;
    }
    async function loadInbox() {
      if (destroyed) return;
      var r = await db.from("support_conversations")
        .select("id,store_id,last_message_at,last_message_preview,founder_unread_count,stores(store_name)")
        .order("last_message_at", { ascending: false, nullsFirst: false });
      if (r.error) { list.replaceChildren(el("div", "bn-inbox-empty", "Could not load the inbox. " + r.error.message)); return; }
      var rows = r.data || [];
      if (typeof o.onUnread === "function") o.onUnread(rows.reduce(function (n, c) { return n + Number(c.founder_unread_count || 0); }, 0));
      if (!rows.length) { list.replaceChildren(el("div", "bn-inbox-empty", "No shop owners have written to you yet.")); return; }
      list.replaceChildren.apply(list, rows.map(function (c) {
        var st = Array.isArray(c.stores) ? c.stores[0] : c.stores;
        var name = (st && st.store_name) || "Shop";
        var unread = Number(c.founder_unread_count || 0);
        var b = el("button", "bn-inbox-item" + (activeId === c.id ? " active" : "") + (unread ? " unread" : "")); b.type = "button";
        b.append(el("div", "bn-avatar", name.trim().charAt(0).toUpperCase()));
        var body = el("div", "bn-inbox-body");
        var r1 = el("div", "bn-inbox-row"); r1.append(el("strong", "", name), el("small", "", shortStamp(c.last_message_at)));
        var r2 = el("div", "bn-inbox-row"); r2.append(el("span", "", previewLabel(c)));
        if (unread) r2.appendChild(el("b", "bn-badge", unread > 99 ? "99+" : String(unread)));
        body.append(r1, r2); b.appendChild(body);
        b.addEventListener("click", function () { openConversation(c.id, name); });
        return b;
      }));
    }
    function loadSoon() { clearTimeout(loadTimer); loadTimer = setTimeout(loadInbox, 250); }
    function openConversation(id, name) {
      if (thread) thread.destroy();
      activeId = id;
      layout.classList.add("thread-open"); syncViewport(); lock(true);
      thread = mountThread({ db: db, role: "founder", conversationId: id, root: wrap, title: name, subtitle: "Shop owner", onBack: closeThread, onUnread: loadSoon });
      loadInbox();
    }
    function closeThread() {
      if (thread) thread.destroy();
      thread = null; activeId = null;
      layout.classList.remove("thread-open"); layout.style.removeProperty("--bn-vv-height"); layout.style.removeProperty("--bn-vv-top"); lock(false);
      wrap.innerHTML = EMPTY;
      loadInbox();
    }
    root.querySelector("[data-refresh]").addEventListener("click", loadInbox);
    channel = db.channel("support-founder-inbox-" + Math.random().toString(36).slice(2, 7))
      .on("postgres_changes", { event: "*", schema: "public", table: "support_conversations" }, loadSoon)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "support_messages" }, loadSoon)
      .subscribe();
    db.auth.getUser().then(function (r) {
      if (r.error || !r.data || !r.data.user) { list.replaceChildren(el("div", "bn-inbox-empty", "Your session expired. Sign in again.")); return; }
      loadInbox();
    }).catch(function (e) { list.replaceChildren(el("div", "bn-inbox-empty", (e && e.message) || "Could not load the inbox.")); });

    return {
      destroy: function () {
        destroyed = true; clearTimeout(loadTimer); lock(false);
        if (viewport) { viewport.removeEventListener("resize", syncViewport); viewport.removeEventListener("scroll", syncViewport); }
        window.removeEventListener("resize", syncViewport);
        if (thread) thread.destroy();
        if (channel) db.removeChannel(channel);
      }
    };
  }

  window.BookNowSupportChat = { mountOwner: mountOwner, mountFounder: mountFounder, watchOwnerUnread: watchOwnerUnread };
})();
