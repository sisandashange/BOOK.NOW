(function () {
  "use strict";
  if (window.BookNowSupportChat) return;

  const BUCKET = "support-chat";
  const MAX_FILE = 10 * 1024 * 1024;
  const ALLOWED = new Set([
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

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function addStyles() {
    if (document.getElementById("booknow-support-chat-style")) return;
    const style = node("style");
    style.id = "booknow-support-chat-style";
    style.textContent = ".bn-chat{--bn-blue:#1769e0;display:flex;flex-direction:column;gap:0;min-height:560px;height:min(720px,76vh);background:#f4f7fb;border:1px solid #e5eaf2;border-radius:20px;overflow:hidden;padding:0;color:#172033;box-shadow:0 12px 34px rgba(15,35,70,.08)}\n.bn-chat-head{display:flex;align-items:center;justify-content:space-between;gap:12px;background:#fff;border:0;border-bottom:1px solid #e9eef5;padding:15px 18px;min-height:72px}\n.bn-chat-head strong{display:block;font-size:15px;letter-spacing:-.2px;color:#111827}.bn-chat-head .bn-chat-muted{font-size:11px;color:#8290a4;margin-top:3px}\n.bn-chat-head>div:first-child{display:flex;align-items:center;gap:11px}.bn-chat-head>div:first-child:before{content:'BN';display:grid;place-items:center;flex:0 0 40px;width:40px;height:40px;border-radius:14px;background:#eaf2ff;color:#1769e0;font-size:12px;font-weight:900;letter-spacing:-.5px}\n.bn-chat-head [data-chat-state]{white-space:nowrap;border-radius:30px;background:#edf8f1;color:#23834d;padding:6px 9px;font-size:10px;font-weight:700}\n.bn-chat-messages{display:flex;flex-direction:column;gap:10px;flex:1;min-height:260px;max-height:none;overflow-y:auto;padding:20px 16px;background-color:#f4f7fb;background-image:radial-gradient(#dfe6f0 .7px,transparent .7px);background-size:18px 18px;overscroll-behavior:contain}\n.bn-chat-bubble{max-width:min(82%,520px);align-self:flex-start;background:#fff;border:1px solid #e8edf4;border-radius:4px 17px 17px 17px;padding:11px 13px;overflow-wrap:anywhere;box-shadow:0 2px 6px rgba(15,35,70,.035)}\n.bn-chat-bubble.mine{align-self:flex-end;background:#e6f0ff;border-color:#d4e4ff;border-radius:17px 4px 17px 17px}\n.bn-chat-bubble p{margin:0;white-space:pre-wrap;font-size:13px;line-height:1.55;color:#243044}\n.bn-chat-meta{font-size:10px;color:#8a96a8;margin-top:7px;text-align:right}\n.bn-chat-attachment{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12px;color:#155fc7;overflow-wrap:anywhere;text-decoration:none;font-weight:700;background:rgba(255,255,255,.72);border:1px solid #dce7f7;border-radius:10px;padding:10px}\n.bn-chat-image{display:block;max-width:min(260px,100%);max-height:260px;object-fit:contain;border-radius:12px;margin-top:8px}\n.bn-chat-audio{display:block;max-width:280px;width:100%;margin-top:8px}\n.bn-chat-composer{display:flex;flex-direction:column;gap:9px;background:#fff;border-top:1px solid #e8edf4;padding:12px 14px calc(12px + env(safe-area-inset-bottom))}\n.bn-chat-composer textarea{box-sizing:border-box;width:100%;min-height:48px;max-height:120px;resize:vertical;border:1px solid #e1e7ef;border-radius:15px;padding:13px 14px;font:inherit;font-size:13px;line-height:1.45;color:#172033;background:#f8fafc;outline:none}\n.bn-chat-composer textarea:focus{border-color:#8bb8fa;background:#fff;box-shadow:0 0 0 3px rgba(23,105,224,.09)}\n.bn-chat-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}\n.bn-chat-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:40px;border:0;border-radius:12px;padding:10px 14px;background:#1769e0;color:#fff;font-size:12px;font-weight:800;box-shadow:0 3px 8px rgba(23,105,224,.16)}\n.bn-chat-btn.secondary{background:#f4f6fa;color:#46546a;border:1px solid #e7ebf1;box-shadow:none}\n.bn-chat-btn.recording{background:#c83232;color:#fff;box-shadow:0 3px 8px rgba(200,50,50,.18)}\n.bn-chat-btn:disabled{opacity:.5;box-shadow:none}\n.bn-chat-actions [data-chat-send]{margin-left:auto;min-width:94px}\n.bn-chat-file{font-size:11px;color:#52627a;overflow-wrap:anywhere;padding:0 4px}\n.bn-chat-status{font-size:11px;color:#7b8798;min-height:14px;padding:0 4px}\n.bn-chat-founder-layout{display:grid;grid-template-columns:minmax(220px,290px) minmax(0,1fr);gap:14px;align-items:stretch}\n.bn-chat-founder-list{min-width:0;background:#fff;border:1px solid #e7ecf3;border-radius:18px;padding:12px;box-shadow:0 8px 24px rgba(15,35,70,.045)}\n.bn-chat-founder-list .bn-chat-head{padding:5px 2px 13px;min-height:58px;border-bottom:1px solid #edf0f5}\n.bn-chat-founder-list .bn-chat-head>div:first-child:before{width:36px;height:36px;flex-basis:36px;border-radius:12px}\n.bn-chat-thread-wrap{min-width:0}.bn-chat-thread-column{min-width:0}\n.bn-chat-inbox{display:flex;flex-direction:column;gap:7px;padding-top:10px}\n.bn-chat-inbox-item{display:block;width:100%;text-align:left;background:#fff;border:1px solid transparent;border-radius:13px;padding:12px;color:#172033;transition:background .15s,border-color .15s}\n.bn-chat-inbox-item.active{border-color:#cfe0fb;background:#f0f6ff}\n.bn-chat-inbox-item strong{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;color:#182235}.bn-chat-inbox-item span{display:block;font-size:11px;color:#7a8799;margin-top:5px;overflow-wrap:anywhere;line-height:1.4}\n.bn-chat-unread{display:inline-flex;align-items:center;justify-content:center;min-width:19px;height:19px;background:#1769e0;color:#fff;border-radius:20px;padding:0 6px;font-size:10px;margin-left:6px}\n.bn-chat-mobile-back{display:none}\n@media(max-width:700px){.bn-chat{height:calc(100dvh - 170px);min-height:470px;border-radius:16px}.bn-chat-head{padding:12px 13px}.bn-chat-messages{padding:16px 11px}.bn-chat-bubble{max-width:88%}.bn-chat-composer{padding:10px 10px calc(10px + env(safe-area-inset-bottom))}.bn-chat-founder-layout{display:block}.bn-chat-founder-list{max-height:none;overflow:visible;margin-bottom:12px}.bn-chat-founder-layout.thread-open .bn-chat-founder-list{display:none}.bn-chat-founder-layout:not(.thread-open) .bn-chat-thread-column{display:none}.bn-chat-mobile-back{display:inline-flex;align-items:center;gap:7px;margin:0 0 9px;padding:9px 12px;border:1px solid #e3e9f1;border-radius:11px;background:#fff;color:#344258;font-size:12px;font-weight:800}.bn-chat-founder-list .bn-chat-head{padding:4px 2px 12px}}\n@media(max-width:380px){.bn-chat-actions{gap:6px}.bn-chat-btn{padding:9px 10px;font-size:11px}.bn-chat-actions [data-chat-send]{min-width:76px}}";
    style.textContent += ".bn-chat{height:min(760px,78vh);min-height:500px;position:relative}.bn-chat-head,.bn-chat-composer{flex:0 0 auto;position:relative;z-index:2}.bn-chat-messages{flex:1 1 auto;min-height:0;scroll-behavior:smooth}.bn-chat-bubble{max-width:min(80%,560px);background:#fff;border:0;border-radius:18px 18px 18px 5px;padding:10px 13px}.bn-chat-bubble.mine{background:#1769e0;color:#fff;border-radius:18px 18px 5px 18px}.bn-chat-bubble.mine p{color:#fff}.bn-chat-bubble.group-middle{margin-top:-7px;border-top-left-radius:6px}.bn-chat-bubble.mine.group-middle{border-top-right-radius:6px}.bn-chat-date{align-self:center;background:#e8eef7;color:#536176;border-radius:20px;padding:5px 11px;font-size:10px;font-weight:800;margin:10px 0}.bn-chat-meta{display:flex;justify-content:flex-end;gap:7px;align-items:center}.bn-chat-bubble.mine .bn-chat-meta{color:#dceaff}.bn-chat-receipt.read{color:#9ed0ff;font-weight:900}.bn-chat-new-pill{position:absolute;z-index:4;bottom:100px;left:50%;transform:translateX(-50%);border:0;border-radius:24px;padding:9px 14px;background:#172033;color:#fff;font-size:11px;font-weight:800}.bn-chat-new-pill[hidden]{display:none}.bn-chat-image{cursor:zoom-in;max-width:min(280px,100%);max-height:300px}.bn-chat-attachment{display:grid;grid-template-columns:30px minmax(0,1fr);align-items:center;color:#24344c}.bn-chat-attachment .file-icon{grid-row:span 2;font-size:22px}.bn-chat-attachment .file-name{font-weight:800;overflow-wrap:anywhere}.bn-chat-attachment .file-size{font-size:10px;color:#718096}.bn-voice-player{display:flex;align-items:center;gap:7px;min-width:200px;max-width:310px;margin-top:5px}.bn-voice-play{width:34px;height:34px;border:0;border-radius:50%;background:#1769e0;color:white;font-weight:900}.bn-chat-bubble.mine .bn-voice-play{background:white;color:#1769e0}.bn-voice-wave{height:30px;display:flex;align-items:center;gap:2px;flex:1;cursor:pointer}.bn-voice-wave i{display:block;width:3px;min-width:2px;border-radius:4px;background:#9aa9bd}.bn-voice-wave i.played{background:#1769e0}.bn-chat-bubble.mine .bn-voice-wave i{background:#9fc2fa}.bn-chat-bubble.mine .bn-voice-wave i.played{background:white}.bn-voice-time{font-size:10px;white-space:nowrap;color:#6b7890}.bn-chat-bubble.mine .bn-voice-time{color:#e4efff}.bn-voice-speed{border:1px solid #dbe3ee;border-radius:8px;background:white;font-size:10px;padding:4px}.bn-photo-viewer{position:fixed;inset:0;z-index:99999;background:#080e1df2;display:flex;align-items:center;justify-content:center;padding:22px}.bn-photo-viewer img{max-width:100%;max-height:100%;object-fit:contain}.bn-photo-close{position:absolute;right:18px;top:18px;width:42px;height:42px;border:0;border-radius:50%;background:white;color:#111;font-size:20px}.bn-chat-btn[data-chat-record]{touch-action:none;user-select:none;-webkit-user-select:none}.bn-chat-progress{height:5px;border-radius:9px;overflow:hidden;background:#e7edf5}.bn-chat-progress i{display:block;height:100%;width:0;background:#1769e0}.bn-chat-inbox-item.unread strong,.bn-chat-inbox-item.unread>span:first-of-type{font-weight:900;color:#24344c}@media(max-width:700px){.bn-chat{height:calc(100dvh - 130px);min-height:420px;max-height:calc(100dvh - 110px);border-radius:0;border-left:0;border-right:0}.bn-chat-messages{padding:14px 10px}.bn-chat-bubble{max-width:88%}.bn-chat-composer textarea{resize:none}}";
    style.textContent += `.bn-chat-founder-layout{grid-template-columns:minmax(280px,350px) minmax(0,1fr);gap:0;min-height:min(760px,calc(100dvh - 170px));background:#fff;border:1px solid #e5eaf2;border-radius:18px;overflow:hidden;box-shadow:0 10px 32px rgba(15,35,70,.07)}.bn-chat-founder-list{display:flex;flex-direction:column;min-height:0;height:100%;padding:0;border:0;border-right:1px solid #e8edf4;border-radius:0;box-shadow:none;overflow:hidden}.bn-chat-founder-list .bn-chat-head{padding:18px;min-height:72px}.bn-chat-founder-list .bn-chat-head strong{font-size:20px}.bn-chat-inbox-search{width:calc(100% - 28px);margin:13px 14px 5px;padding:11px 14px;border:1px solid #e7ebf1;border-radius:22px;background:#f5f7fa;font-size:12px}.bn-chat-inbox{gap:0;padding:4px 0 0;overflow-y:auto;min-height:0;flex:1}.bn-chat-inbox-item{position:relative;border:0;border-bottom:1px solid #f0f2f6;border-radius:0;padding:15px 16px;min-height:76px}.bn-chat-inbox-item.active{background:#edf4ff;border:0;border-bottom:1px solid #e1ebfb}.bn-chat-inbox-item>span:nth-child(2){white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-right:38px}.bn-chat-inbox-item>span:nth-child(3){position:absolute;right:16px;top:17px;margin:0;font-size:10px}.bn-chat-thread-column{display:flex;flex-direction:column;min-height:0}.bn-chat-thread-wrap{flex:1;min-height:0}.bn-chat-thread-wrap>.bn-chat{height:100%;min-height:0;max-height:none;border:0;border-radius:0;box-shadow:none}.bn-chat-mobile-back{margin:0;padding:11px 15px;border:0;border-bottom:1px solid #edf0f5;border-radius:0;background:#fff;color:#1769e0}@media(max-width:700px){.bn-chat-founder-layout{display:block;height:calc(100dvh - 105px);min-height:0;max-height:none;border:0;border-radius:0;box-shadow:none}.bn-chat-founder-list{height:100%;border:0}.bn-chat-founder-layout.thread-open .bn-chat-thread-column{display:flex;height:100%;min-height:0}.bn-chat-founder-layout.thread-open .bn-chat-thread-wrap{height:100%;min-height:0}.bn-chat-founder-layout.thread-open .bn-chat-thread-wrap>.bn-chat{height:100%;min-height:0;max-height:none}.bn-chat-founder-layout:not(.thread-open) .bn-chat-thread-column{display:none}.bn-chat{height:calc(100dvh - 105px);min-height:0;max-height:none;border-radius:0}.bn-chat-head{min-height:62px}.bn-chat-messages{min-height:0}.bn-chat-composer{padding-bottom:calc(12px + env(safe-area-inset-bottom))}}`;
    style.textContent += ".bn-chat-inbox-item strong{justify-content:flex-start;gap:9px;padding-right:54px}.bn-chat-inbox-avatar{display:inline-grid!important;place-items:center;flex:0 0 38px;width:38px;height:38px;border-radius:50%;background:#e8f1ff;color:#1769e0;font-size:14px!important;font-weight:900!important;margin:0!important}.bn-chat-inbox-item .bn-chat-unread{margin-left:auto;flex:0 0 auto}";
    document.head.appendChild(style);
  }

  function safeName(name) {
    return String(name || "attachment").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 100) || "attachment";
  }

  function normalizedMime(value) { return String(value || "").toLowerCase().split(";")[0].trim(); }

  function messageKind(file) {
    if (!file) return "text";
    if (file.type && file.type.indexOf("image/") === 0) return "photo";
    if (file.type && file.type.indexOf("audio/") === 0) return "voice";
    return "document";
  }

  function formatTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString("en-ZA", { day:"numeric", month:"short", hour:"2-digit", minute:"2-digit" });
  }

function chatDay(v){const d=new Date(v);return d.getFullYear()+"-"+d.getMonth()+"-"+d.getDate();}function chatDayLabel(v){const d=new Date(v),n=new Date(),y=new Date();y.setDate(n.getDate()-1);if(chatDay(d)===chatDay(n))return"Today";if(chatDay(d)===chatDay(y))return"Yesterday";return d.toLocaleDateString("en-ZA",{day:"numeric",month:"long",year:"numeric"});}function chatClock(v){return new Date(v).toLocaleTimeString("en-ZA",{hour:"2-digit",minute:"2-digit"});}function chatSize(v){v=Number(v||0);return v>=1048576?(v/1048576).toFixed(1)+" MB":Math.max(1,Math.round(v/1024))+" KB";}function chatVoice(url){const w=node("div","bn-voice-player"),b=node("button","bn-voice-play","▶"),wave=node("div","bn-voice-wave"),t=node("span","bn-voice-time","0:00"),speed=node("select","bn-voice-speed"),a=node("audio","");a.src=url;a.preload="metadata";a.hidden=true;b.type="button";for(let i=0;i<24;i++){const x=node("i","");x.style.height=(6+i*11%18)+"px";wave.appendChild(x);}["1","1.5","2"].forEach(v=>{const o=node("option","",v+"x");o.value=v;speed.appendChild(o);});const fmt=n=>Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0"),paint=()=>{const d=Number.isFinite(a.duration)?a.duration:0;wave.querySelectorAll("i").forEach((x,i)=>x.classList.toggle("played",d>0&&i/24<=a.currentTime/d));t.textContent=fmt(a.currentTime)+" / "+fmt(d);};b.onclick=()=>{if(a.paused){a.play().catch(()=>{});b.textContent="Ⅱ";}else{a.pause();b.textContent="▶";}};a.addEventListener("pause",()=>b.textContent="▶");a.addEventListener("ended",()=>b.textContent="▶");a.addEventListener("timeupdate",paint);a.addEventListener("loadedmetadata",paint);wave.onclick=e=>{const r=wave.getBoundingClientRect();if(Number.isFinite(a.duration))a.currentTime=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*a.duration;};speed.onchange=()=>a.playbackRate=Number(speed.value)||1;w.append(b,wave,t,speed,a);return w;}function chatPhoto(src,alt){const v=node("div","bn-photo-viewer"),img=node("img",""),c=node("button","bn-photo-close","✕");img.src=src;img.alt=alt||"Photo";v.append(c,img);document.body.appendChild(v);const done=()=>{v.remove();document.removeEventListener("keydown",key);},key=e=>{if(e.key==="Escape")done();};c.onclick=done;v.onclick=e=>{if(e.target===v)done();};document.addEventListener("keydown",key);}
  function mountThread(opts) {
    const db = opts.db;
    const role = opts.role;
    const root = opts.root;
    let conversationId = opts.conversationId || null;
    let user = null;
    let channel = null;
    let selectedFile = null;
    let recorder = null;
    let mediaStream = null;
    let recordingParts = [];
    let sending = false;
    let destroyed = false;

    addStyles();
    root.innerHTML = '<div class="bn-chat"><div class="bn-chat-head"><div><div><strong data-chat-title>BOOK.NOW Support</strong><div class="bn-chat-muted" data-chat-subtitle>Private chat with the BOOK.NOW founder</div></div></div><span data-chat-state>Connecting…</span></div><div class="bn-chat-messages" data-chat-messages aria-live="polite"><div class="bn-chat-muted">Your messages will appear here.</div></div><button type="button" class="bn-chat-new-pill" data-chat-new hidden>↓ New messages</button><div class="bn-chat-composer"><textarea data-chat-text maxlength="4000" placeholder="Type your message…"></textarea><div class="bn-chat-file" data-chat-file></div><div class="bn-chat-preview" data-chat-preview></div><div class="bn-chat-progress" data-chat-progress hidden><i></i></div><div class="bn-chat-actions"><input data-chat-input type="file" accept="image/jpeg,image/png,image/webp,image/gif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,audio/*" hidden><button type="button" class="bn-chat-btn secondary" data-chat-attach>＋ Attach</button><button type="button" class="bn-chat-btn secondary" data-chat-record>🎙 Hold to record</button><button type="button" class="bn-chat-btn" data-chat-send>Send ↗</button></div><div class="bn-chat-status" data-chat-status role="status" aria-live="polite"></div></div></div>';

    const messagesEl = root.querySelector("[data-chat-messages]");
    const stateEl = root.querySelector("[data-chat-state]");
    const titleEl=root.querySelector("[data-chat-title]"),subtitleEl=root.querySelector("[data-chat-subtitle]");
    if(titleEl)titleEl.textContent=opts.conversationName||"BOOK.NOW Support";
    if(subtitleEl)subtitleEl.textContent=role==="founder"?"Private conversation with this shop owner":"Private chat with the BOOK.NOW founder";
    const textEl = root.querySelector("[data-chat-text]");
    const fileInput = root.querySelector("[data-chat-input]");
    const fileLabel = root.querySelector("[data-chat-file]");
    const statusEl = root.querySelector("[data-chat-status]");
    const sendBtn = root.querySelector("[data-chat-send]");
    const recordBtn = root.querySelector("[data-chat-record]");
    const newPill=root.querySelector("[data-chat-new]"),progressEl=root.querySelector("[data-chat-progress]"),progressBar=progressEl.querySelector("i"),previewEl=root.querySelector("[data-chat-preview]");
    let initialRender=true,recordHold=false,cancelRecording=false,recordTimer=null,recordStarted=0,pendingBubble=null;

    function status(message, error) {
      statusEl.textContent = message || "";
      statusEl.style.color = error ? "#b91c1c" : "#64748b";
    }

    async function ensureConversation() {
      if (conversationId) return conversationId;
      const { data: existing, error: readError } = await db.from("support_conversations")
        .select("id").eq("store_id", opts.storeId).maybeSingle();
      if (readError) throw readError;
      if (existing) {
        conversationId = existing.id;
        return conversationId;
      }
      const { data: created, error: insertError } = await db.from("support_conversations")
        .insert({ store_id: opts.storeId }).select("id").single();
      if (!insertError && created) {
        conversationId = created.id;
        return conversationId;
      }
      if (insertError && insertError.code === "23505") {
        const { data: raced, error: retryError } = await db.from("support_conversations")
          .select("id").eq("store_id", opts.storeId).single();
        if (retryError) throw retryError;
        conversationId = raced.id;
        return conversationId;
      }
      throw insertError || new Error("Could not start support conversation.");
    }

    async function renderMessages(){
      if(!conversationId||destroyed)return;
      const stick=initialRender||(messagesEl.scrollHeight-messagesEl.scrollTop-messagesEl.clientHeight<90),oldHeight=messagesEl.scrollHeight;
      const {data,error}=await db.from("support_messages").select("*").eq("conversation_id",conversationId).order("created_at",{ascending:true}).limit(100);
      if(error)throw error;messagesEl.replaceChildren();const rows=data||[];let lastDay="";
      if(!rows.length)messagesEl.appendChild(node("div","bn-chat-muted","No messages yet. Send a message to start the conversation."));
      for(let i=0;i<rows.length;i++){const m=rows[i],p=rows[i-1],n=rows[i+1],day=chatDay(m.created_at),mine=m.sender_id===user.id;
        if(day!==lastDay){messagesEl.appendChild(node("div","bn-chat-date",chatDayLabel(m.created_at)));lastDay=day;}
        const sp=!!p&&p.sender_id===m.sender_id&&chatDay(p.created_at)===day,sn=!!n&&n.sender_id===m.sender_id&&chatDay(n.created_at)===day;
        const bubble=node("article",["bn-chat-bubble",mine?"mine":"theirs",sp?"group-middle":"group-start",sn?"group-middle":"group-end"].join(" "));
        if(m.body)bubble.appendChild(node("p","",m.body));
        if(m.attachment_path){const {data:signed,error:se}=await db.storage.from(BUCKET).createSignedUrl(m.attachment_path,600);
          if(!se&&signed&&signed.signedUrl){if(m.message_type==="photo"){const img=node("img","bn-chat-image");img.src=signed.signedUrl;img.alt=m.attachment_name||"Photo";img.loading="lazy";img.onclick=()=>chatPhoto(signed.signedUrl,img.alt);bubble.appendChild(img);}
            else if(m.message_type==="voice")bubble.appendChild(chatVoice(signed.signedUrl));
            else{const a=node("a","bn-chat-attachment");a.href=signed.signedUrl;a.target="_blank";a.rel="noopener";a.appendChild(node("span","file-icon","📄"));a.appendChild(node("span","file-name",m.attachment_name||"Document"));a.appendChild(node("span","file-size",chatSize(m.attachment_size)));bubble.appendChild(a);}
          }else bubble.appendChild(node("div","bn-chat-muted","Attachment could not be opened. Reopen the chat to retry."));}
        if(!sn){const meta=node("div","bn-chat-meta",chatClock(m.created_at));if(mine){const tick=node("span","bn-chat-receipt"+(m.read_at?" read":""),m.read_at?"✓✓":"✓");tick.setAttribute("aria-label",m.read_at?"Read":"Sent");meta.appendChild(tick);}bubble.appendChild(meta);}
        messagesEl.appendChild(bubble);
      }
      if(stick){messagesEl.scrollTop=messagesEl.scrollHeight;newPill.hidden=true;}else if(messagesEl.scrollHeight>oldHeight)newPill.hidden=false;
      initialRender=false;const {error:re}=await db.rpc("mark_support_messages_read",{p_conversation_id:conversationId});if(re)throw re;if(typeof opts.onUnread==="function")opts.onUnread(0);
    }
    async function load() {
      try {
        if (role === "owner") await ensureConversation();
        await renderMessages();
        stateEl.textContent = "Live chat";
        status("");
      } catch (error) {
        stateEl.textContent = "Unavailable";
        messagesEl.replaceChildren(node("div", "bn-chat-muted", "Could not load support chat. " + (error.message || "Please refresh.")));
        status(error.message || "Could not load chat.", true);
      }
    }

    async function uploadWithProgress(path,file){
      const {data,error}=await db.auth.getSession();if(error||!data||!data.session)throw error||new Error("Session expired.");
      const base=(db.supabaseUrl||"").replace(/\/$/,"");if(!base||!db.supabaseKey)throw new Error("Upload configuration unavailable.");
      return new Promise((resolve,reject)=>{const x=new XMLHttpRequest(),p=path.split("/").map(encodeURIComponent).join("/");
        x.open("POST",base+"/storage/v1/object/"+encodeURIComponent(BUCKET)+"/"+p);x.setRequestHeader("apikey",db.supabaseKey);x.setRequestHeader("Authorization","Bearer "+data.session.access_token);x.setRequestHeader("Content-Type",normalizedMime(file.type)||"application/octet-stream");x.setRequestHeader("x-upsert","false");
        x.upload.onprogress=e=>{if(e.lengthComputable){progressEl.hidden=false;progressBar.style.width=Math.round(e.loaded/e.total*100)+"%";status("Uploading · "+Math.round(e.loaded/e.total*100)+"%");}};
        x.onload=()=>{progressEl.hidden=true;if(x.status>=200&&x.status<300)resolve();else{let m="Upload failed";try{m=JSON.parse(x.responseText).message||m;}catch(_){}reject(new Error(m));}};x.onerror=()=>reject(new Error("Network upload failed. Retry when connected."));x.send(file);
      });
    }
    async function sendMessage() {
      if (sending) return;
      const body = textEl.value.trim();
      const file = selectedFile;
      if (!body && !file) return status("Write a message or attach a file first.", true);
      if (file) {
        if (!ALLOWED.has(normalizedMime(file.type))) return status("That file type is not supported. Choose a photo, document or audio file.", true);
        if (file.size > MAX_FILE) return status("Files must be 10 MB or smaller.", true);
      }
      sending = true;
      sendBtn.disabled = true;
      status("Sending…");
      pendingBubble=node("article","bn-chat-bubble mine bn-chat-pending");
      if(body)pendingBubble.appendChild(node("p","",body));
      if(file)pendingBubble.appendChild(node("div","bn-chat-meta",file.name+" · Sending"));
      messagesEl.appendChild(pendingBubble);messagesEl.scrollTop=messagesEl.scrollHeight;
      let uploadedPath = null;
      try {
        await ensureConversation();
        let attachment = {};
        if (file) {
          const path = conversationId + "/" + (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2)) + "_" + safeName(file.name);
          await uploadWithProgress(path,file);
          uploadedPath = path;
          attachment = {
            attachment_path: path,
            attachment_name: safeName(file.name),
            attachment_mime: normalizedMime(file.type),
            attachment_size: file.size
          };
        }
        const { error } = await db.from("support_messages").insert({
          conversation_id: conversationId,
          sender_id: user.id,
          sender_role: role,
          message_type: messageKind(file),
          body: body || null,
          ...attachment
        });
        if (error) throw error;
        uploadedPath = null;
        textEl.value = "";
        selectedFile = null;
        fileInput.value = "";
        fileLabel.textContent = "";
        previewEl.replaceChildren();pendingBubble=null;
        await renderMessages();
        status("Message sent.");
      } catch (error) {
        if(uploadedPath) await db.storage.from(BUCKET).remove([uploadedPath]).catch(()=>{});
        if(pendingBubble){pendingBubble.classList.remove("bn-chat-pending");pendingBubble.classList.add("bn-chat-failed");pendingBubble.appendChild(node("div","bn-chat-meta","Not sent · "+(error.message||"Network error")));const retry=node("button","bn-chat-btn secondary","Retry");retry.type="button";retry.addEventListener("click",()=>{pendingBubble.remove();pendingBubble=null;sendMessage();});pendingBubble.appendChild(retry);}
        status(error.message || "Message could not be sent. Please try again.", true);
      } finally {
        sending = false;
        sendBtn.disabled = false;
        progressEl.hidden=true;progressBar.style.width="0%";
      }
    }

    async function startRecording(){
      if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!window.MediaRecorder){status("Voice recording is not available in this app version.",true);return;}
      try{
        mediaStream=await navigator.mediaDevices.getUserMedia({audio:true});let mime="";
        ["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus"].some(t=>{if(MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(t)){mime=t;return true;}return false;});
        recorder=mime?new MediaRecorder(mediaStream,{mimeType:mime}):new MediaRecorder(mediaStream);recordingParts=[];cancelRecording=false;
        recorder.ondataavailable=e=>{if(e.data&&e.data.size)recordingParts.push(e.data);};
        recorder.onstop=()=>{
          clearInterval(recordTimer);if(mediaStream)mediaStream.getTracks().forEach(t=>t.stop());mediaStream=null;recordBtn.classList.remove("recording");recordBtn.textContent="🎙 Hold to record";
          if(cancelRecording){recordingParts=[];status("Recording cancelled.");return;}
          const type=recorder.mimeType||(recordingParts[0]&&recordingParts[0].type)||"audio/webm",ext=type.includes("mp4")?"m4a":type.includes("ogg")?"ogg":"webm";
          selectedFile=new File([new Blob(recordingParts,{type})],"voice-note-"+Date.now()+"."+ext,{type});
          fileLabel.textContent="Voice note · "+chatSize(selectedFile.size);previewEl.replaceChildren(chatVoice(URL.createObjectURL(selectedFile)));
          status("Preview your voice note, then tap Send.");
        };
        recorder.start(250);recordStarted=Date.now();recordBtn.classList.add("recording");recordBtn.textContent="Release to finish";
        recordTimer=setInterval(()=>{const n=Math.min(120,Math.floor((Date.now()-recordStarted)/1000));status("● Recording "+Math.floor(n/60)+":"+String(n%60).padStart(2,"0")+" · slide left to cancel");if(n>=120){recordHold=false;stopRecording(false);}},250);
        if(!recordHold)stopRecording(true);
      }catch(e){if(mediaStream)mediaStream.getTracks().forEach(t=>t.stop());mediaStream=null;status("Microphone permission was not granted or recording could not start.",true);}
    }
    function stopRecording(cancel){if(!recorder||recorder.state!=="recording")return;cancelRecording=!!cancel;recorder.stop();}
    root.querySelector("[data-chat-attach]").addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change",()=>{selectedFile=fileInput.files&&fileInput.files[0]||null;fileLabel.textContent=selectedFile?selectedFile.name+" · "+chatSize(selectedFile.size):"";previewEl.replaceChildren();if(selectedFile&&selectedFile.type.startsWith("image/")){const img=node("img","bn-chat-image");img.src=URL.createObjectURL(selectedFile);img.alt="Selected photo preview";previewEl.appendChild(img);}else if(selectedFile&&selectedFile.type.startsWith("audio/"))previewEl.appendChild(chatVoice(URL.createObjectURL(selectedFile)));});
    sendBtn.addEventListener("click", sendMessage);
    messagesEl.addEventListener("scroll",()=>{if(messagesEl.scrollHeight-messagesEl.scrollTop-messagesEl.clientHeight<90)newPill.hidden=true;});
    newPill.addEventListener("click",()=>{messagesEl.scrollTo({top:messagesEl.scrollHeight,behavior:"smooth"});newPill.hidden=true;});
    textEl.addEventListener("input",()=>{textEl.style.height="auto";textEl.style.height=Math.min(textEl.scrollHeight,110)+"px";});
    textEl.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey&&window.matchMedia("(min-width: 701px)").matches){e.preventDefault();sendMessage();}});
    recordBtn.addEventListener("pointerdown",e=>{if(e.button!==undefined&&e.button!==0)return;e.preventDefault();recordHold=true;cancelRecording=false;try{recordBtn.setPointerCapture(e.pointerId);}catch(_){}startRecording();});
    recordBtn.addEventListener("pointermove",e=>{if(!recordHold||!recorder||recorder.state!=="recording")return;const r=recordBtn.getBoundingClientRect();cancelRecording=e.clientX<r.left-55;recordBtn.textContent=cancelRecording?"Release to cancel":"Release to finish";});
    const releaseRecord=()=>{if(!recordHold)return;recordHold=false;if(recorder&&recorder.state==="recording")stopRecording(cancelRecording);};
    recordBtn.addEventListener("pointerup",releaseRecord);recordBtn.addEventListener("pointercancel",()=>{recordHold=false;stopRecording(true);});

    const init = async () => {
      const { data, error } = await db.auth.getUser();
      if (error || !data || !data.user) throw error || new Error("Please sign in again.");
      user = data.user;
      await load();
      if (!destroyed && conversationId) {
        channel = db.channel("support-chat-" + role + "-" + conversationId)
          .on("postgres_changes", { event:"*", schema:"public", table:"support_messages", filter:"conversation_id=eq." + conversationId }, payload => {
            if (payload.new) renderMessages().catch(error => status(error.message, true));
          }).subscribe(channelStatus => {
            if (channelStatus === "SUBSCRIBED" && !destroyed) {
              renderMessages().catch(error => status(error.message, true));
            }
          });
      }
    };
    init().catch(error => {
      stateEl.textContent = "Unavailable";
      status(error.message || "Could not connect.", true);
    });

    return {
      destroy: function () {
        destroyed = true;
        if (channel) db.removeChannel(channel);
        clearInterval(recordTimer);
        if (recorder && recorder.state === "recording") { cancelRecording=true; recorder.stop(); }
        if (mediaStream) mediaStream.getTracks().forEach(track => track.stop());
      }
    };
  }

  function watchOwnerUnread(options) {
    const db=options.db;let dead=false,channel=null;
    async function refresh(){
      const {data,error}=await db.from("support_conversations").select("owner_unread_count").eq("store_id",options.storeId).maybeSingle();
      if(!dead&&!error&&typeof options.onUnread==="function")options.onUnread(Number(data&&data.owner_unread_count||0));
    }
    channel=db.channel("support-owner-unread-"+options.storeId)
      .on("postgres_changes",{event:"*",schema:"public",table:"support_conversations",filter:"store_id=eq."+options.storeId},()=>{if(!dead)refresh();})
      .subscribe();
    refresh();
    return {refresh,destroy(){dead=true;if(channel)db.removeChannel(channel);}};
  }

  function mountOwner(options) {
    const ownsUnread=!options.unreadWatcher;
    const unread=options.unreadWatcher||watchOwnerUnread({db:options.db,storeId:options.storeId,onUnread:options.onUnread});
    const thread=mountThread({db:options.db,role:"owner",storeId:options.storeId,root:options.root,onUnread:()=>unread.refresh(),conversationName:options.conversationName});
    return {destroy(){thread.destroy();if(ownsUnread)unread.destroy();}};
  }

  function mountFounder(options) {
    const db = options.db;
    const root = options.root;
    addStyles();
    root.innerHTML = '<div class="bn-chat-founder-layout"><div class="bn-chat-founder-list"><div class="bn-chat-head"><div><strong>Messages</strong><div class="bn-chat-muted">BOOK.NOW shop support</div></div></div><input class="bn-chat-inbox-search" type="search" data-inbox-search placeholder="Search conversations" aria-label="Search conversations"><div class="bn-chat-inbox" data-inbox-list><div class="bn-chat-muted">Loading conversations…</div></div></div><div class="bn-chat-thread-column"><button type="button" class="bn-chat-mobile-back" data-inbox-back>← All conversations</button><div class="bn-chat-thread-wrap" data-thread-wrap><div class="bn-chat bn-chat-muted">Choose a shop to open its private conversation.</div></div></div></div>';
    const list = root.querySelector("[data-inbox-list]");
    const threadWrap = root.querySelector("[data-thread-wrap]");
    let activeId = null;
    let thread = null;
    let channel = null;
    let destroyed = false;
    let inboxRows = [];
    const searchInput = root.querySelector("[data-inbox-search]");

    async function loadInbox() {
      const { data, error } = await db.from("support_conversations")
        .select("id,store_id,last_message_at,last_message_preview,founder_unread_count,stores(store_name)")
        .order("last_message_at", { ascending:false, nullsFirst:false });
      if (error) {
        list.replaceChildren(node("div","bn-chat-muted","Could not load support inbox. " + error.message));
        return;
      }
      inboxRows = data || [];
      if (typeof options.onUnread === "function") options.onUnread(inboxRows.reduce((sum, item) => sum + Number(item.founder_unread_count || 0), 0));
      renderInboxRows();
    }

    function renderInboxRows() {
      list.replaceChildren();
      const query = String(searchInput && searchInput.value || "").trim().toLowerCase();
      const rows = inboxRows.filter(conversation => {
        const store = Array.isArray(conversation.stores) ? conversation.stores[0] : conversation.stores;
        const name = store && store.store_name ? store.store_name : "Shop";
        return !query || name.toLowerCase().includes(query) || String(conversation.last_message_preview || "").toLowerCase().includes(query);
      });
      if (!rows.length) {
        list.appendChild(node("div","bn-chat-muted",inboxRows.length ? "No matching conversations." : "No shop owners have started a conversation yet."));
        return;
      }
      rows.forEach(conversation => {
        const store = Array.isArray(conversation.stores) ? conversation.stores[0] : conversation.stores;
        const name = store && store.store_name ? store.store_name : "Shop";
        const button = node("button","bn-chat-inbox-item" + (activeId === conversation.id ? " active" : "") + (conversation.founder_unread_count>0 ? " unread" : ""));
        button.type = "button";
        const title = node("strong","",name);
        title.prepend(node("span","bn-chat-inbox-avatar",String(name).trim().slice(0,1).toUpperCase()));
        if (conversation.founder_unread_count > 0) title.appendChild(node("span","bn-chat-unread",String(conversation.founder_unread_count)));
        button.appendChild(title);
        button.appendChild(node("span","",conversation.last_message_preview || "No messages yet"));
        button.appendChild(node("span","",conversation.last_message_at ? formatTime(conversation.last_message_at) : "Conversation started"));
        button.addEventListener("click", () => openConversation(conversation.id));
        list.appendChild(button);
      });
    }

    if (searchInput) searchInput.addEventListener("input", renderInboxRows);

    async function openConversation(id) {
      if (thread) thread.destroy();
      activeId = id;
      root.querySelector(".bn-chat-founder-layout").classList.add("thread-open");
      thread = mountThread({ db, role:"founder", conversationId:id, root:threadWrap });
      await loadInbox();
    }


    root.querySelector("[data-inbox-back]").addEventListener("click", () => {
      if (thread) thread.destroy();
      thread = null;
      activeId = null;
      root.querySelector(".bn-chat-founder-layout").classList.remove("thread-open");
      threadWrap.innerHTML = '<div class="bn-chat bn-chat-muted">Choose a shop to open its private conversation.</div>';
      loadInbox();
    });
    channel = db.channel("support-founder-inbox")
      .on("postgres_changes", { event:"*", schema:"public", table:"support_conversations" }, () => {
        if (!destroyed) loadInbox();
      })
      .on("postgres_changes", { event:"INSERT", schema:"public", table:"support_messages" }, () => {
        if (!destroyed) loadInbox();
      }).subscribe();

    db.auth.getUser().then(result => {
      if (result.error || !result.data || !result.data.user) {
        list.replaceChildren(node("div","bn-chat-muted","Founder session expired. Sign in again."));
        return;
      }
      loadInbox();
    }).catch(error => list.replaceChildren(node("div","bn-chat-muted",error.message || "Could not load inbox.")));

    return {
      destroy: function () {
        destroyed = true;
        if (thread) thread.destroy();
        if (channel) db.removeChannel(channel);
      }
    };
  }

  window.BookNowSupportChat = { mountOwner, mountFounder, watchOwnerUnread };
})();