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
    root.innerHTML = '<div class="bn-chat"><div class="bn-chat-head"><div><div><strong>BOOK.NOW Support</strong><div class="bn-chat-muted">Private chat with the BOOK.NOW founder</div></div></div><span data-chat-state>Connecting…</span></div><div class="bn-chat-messages" data-chat-messages aria-live="polite"><div class="bn-chat-muted">Your messages will appear here.</div></div><div class="bn-chat-composer"><textarea data-chat-text maxlength="4000" placeholder="Type your message…"></textarea><div class="bn-chat-file" data-chat-file></div><div class="bn-chat-actions"><input data-chat-input type="file" accept="image/jpeg,image/png,image/webp,image/gif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,audio/*" hidden><button type="button" class="bn-chat-btn secondary" data-chat-attach>＋ Attach</button><button type="button" class="bn-chat-btn secondary" data-chat-record>🎙 Voice note</button><button type="button" class="bn-chat-btn" data-chat-send>Send ↗</button></div><div class="bn-chat-status" data-chat-status role="status" aria-live="polite"></div></div></div>';

    const messagesEl = root.querySelector("[data-chat-messages]");
    const stateEl = root.querySelector("[data-chat-state]");
    const textEl = root.querySelector("[data-chat-text]");
    const fileInput = root.querySelector("[data-chat-input]");
    const fileLabel = root.querySelector("[data-chat-file]");
    const statusEl = root.querySelector("[data-chat-status]");
    const sendBtn = root.querySelector("[data-chat-send]");
    const recordBtn = root.querySelector("[data-chat-record]");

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

    async function renderMessages() {
      if (!conversationId || destroyed) return;
      const { data, error } = await db.from("support_messages").select("*")
        .eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      messagesEl.replaceChildren();
      const rows = (data || []).reverse();
      if (!rows.length) messagesEl.appendChild(node("div", "bn-chat-muted", "No messages yet. Send a message to start the conversation."));
      for (const message of rows) {
        const bubble = node("article", "bn-chat-bubble" + (message.sender_id === user.id ? " mine" : ""));
        if (message.body) bubble.appendChild(node("p", "", message.body));
        if (message.attachment_path) {
          const { data: signed, error: signedError } = await db.storage.from(BUCKET).createSignedUrl(message.attachment_path, 600);
          if (!signedError && signed && signed.signedUrl) {
            if (message.message_type === "photo") {
              const img = node("img", "bn-chat-image");
              img.src = signed.signedUrl;
              img.alt = message.attachment_name || "Photo attachment";
              img.loading = "lazy";
              bubble.appendChild(img);
            } else if (message.message_type === "voice") {
              const audio = node("audio", "bn-chat-audio");
              audio.controls = true;
              audio.preload = "none";
              audio.src = signed.signedUrl;
              bubble.appendChild(audio);
            } else {
              const link = node("a", "bn-chat-attachment", "Download " + (message.attachment_name || "document"));
              link.href = signed.signedUrl;
              link.target = "_blank";
              link.rel = "noopener";
              bubble.appendChild(link);
            }
          } else {
            bubble.appendChild(node("div", "bn-chat-muted", "Attachment could not be opened. Refresh and try again."));
          }
        }
        const sender = message.sender_role === "founder" ? "BOOK.NOW Founder" : "Shop owner";
        bubble.appendChild(node("div", "bn-chat-meta", sender + " · " + formatTime(message.created_at)));
        messagesEl.appendChild(bubble);
      }
      messagesEl.scrollTop = messagesEl.scrollHeight;
      if (typeof opts.onUnread === "function") {
        const column = role === "owner" ? "owner_unread_count" : "founder_unread_count";
        const { data: meta } = await db.from("support_conversations").select(column).eq("id", conversationId).maybeSingle();
        opts.onUnread(meta ? Number(meta[column] || 0) : 0);
      }
      await db.rpc("mark_support_messages_read", { p_conversation_id: conversationId });
      if (typeof opts.onUnread === "function") opts.onUnread(0);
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
      let uploadedPath = null;
      try {
        await ensureConversation();
        let attachment = {};
        if (file) {
          const path = conversationId + "/" + (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2)) + "_" + safeName(file.name);
          const { error: uploadError } = await db.storage.from(BUCKET).upload(path, file, { contentType: normalizedMime(file.type), upsert: false });
          if (uploadError) throw uploadError;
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
        textEl.value = "";
        selectedFile = null;
        fileInput.value = "";
        fileLabel.textContent = "";
        await renderMessages();
        status("Message sent.");
      } catch (error) {
        status(error.message || "Message could not be sent. Please try again.", true);
      } finally {
        sending = false;
        sendBtn.disabled = false;
      }
    }

    async function startRecording() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
        status("Voice recording is not available in this app version. You can attach an existing audio file instead.", true);
        return;
      }
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        let mime = "";
        ["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus"].some(type => {
          if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(type)) { mime = type; return true; }
          return false;
        });
        recorder = mime ? new MediaRecorder(mediaStream, { mimeType: mime }) : new MediaRecorder(mediaStream);
        recordingParts = [];
        recorder.ondataavailable = event => { if (event.data && event.data.size) recordingParts.push(event.data); };
        recorder.onstop = () => {
          const type = recorder && recorder.mimeType ? recorder.mimeType : (recordingParts[0] && recordingParts[0].type) || "audio/webm";
          const ext = type.indexOf("mp4") >= 0 ? "m4a" : type.indexOf("ogg") >= 0 ? "ogg" : "webm";
          const blob = new Blob(recordingParts, { type });
          selectedFile = new File([blob], "voice-note-" + Date.now() + "." + ext, { type });
          fileLabel.textContent = "Voice note ready · " + Math.ceil(selectedFile.size / 1024) + " KB";
          mediaStream.getTracks().forEach(track => track.stop());
          mediaStream = null;
          recordBtn.textContent = "Record voice note";
          recordBtn.classList.remove("recording");
          status("Voice note ready to send.");
        };
        recorder.start();
        recordBtn.textContent = "Stop recording";
        recordBtn.classList.add("recording");
        status("Recording… tap Stop recording when finished.");
      } catch (error) {
        if (mediaStream) mediaStream.getTracks().forEach(track => track.stop());
        mediaStream = null;
        status("Microphone permission was not granted or recording could not start.", true);
      }
    }

    root.querySelector("[data-chat-attach]").addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => {
      selectedFile = fileInput.files && fileInput.files[0] || null;
      fileLabel.textContent = selectedFile ? selectedFile.name + " · " + Math.ceil(selectedFile.size / 1024) + " KB" : "";
    });
    sendBtn.addEventListener("click", sendMessage);
    textEl.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(); }
    });
    recordBtn.addEventListener("click", () => {
      if (recorder && recorder.state === "recording") recorder.stop();
      else startRecording();
    });

    const init = async () => {
      const { data, error } = await db.auth.getUser();
      if (error || !data || !data.user) throw error || new Error("Please sign in again.");
      user = data.user;
      await load();
      if (!destroyed && conversationId) {
        channel = db.channel("support-chat-" + role + "-" + conversationId)
          .on("postgres_changes", { event:"INSERT", schema:"public", table:"support_messages", filter:"conversation_id=eq." + conversationId }, payload => {
            if (payload.new && payload.new.sender_id !== user.id) renderMessages().catch(error => status(error.message, true));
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
        if (recorder && recorder.state === "recording") recorder.stop();
        if (mediaStream) mediaStream.getTracks().forEach(track => track.stop());
      }
    };
  }

  function mountOwner(options) {
    return mountThread({ db:options.db, role:"owner", storeId:options.storeId, root:options.root, onUnread:options.onUnread });
  }

  function mountFounder(options) {
    const db = options.db;
    const root = options.root;
    addStyles();
    root.innerHTML = '<div class="bn-chat-founder-layout"><div class="bn-chat-founder-list"><div class="bn-chat-head"><div><strong>Support Inbox</strong><div class="bn-chat-muted">Shop owner conversations</div></div><button type="button" class="bn-chat-btn secondary" data-inbox-refresh>↻ Refresh</button></div><div class="bn-chat-inbox" data-inbox-list><div class="bn-chat-muted">Loading conversations…</div></div></div><div class="bn-chat-thread-column"><button type="button" class="bn-chat-mobile-back" data-inbox-back>← All conversations</button><div class="bn-chat-thread-wrap" data-thread-wrap><div class="bn-chat bn-chat-muted">Choose a shop to open its private conversation.</div></div></div></div>';
    const list = root.querySelector("[data-inbox-list]");
    const threadWrap = root.querySelector("[data-thread-wrap]");
    let activeId = null;
    let thread = null;
    let channel = null;
    let destroyed = false;

    async function loadInbox() {
      const { data, error } = await db.from("support_conversations")
        .select("id,store_id,last_message_at,last_message_preview,founder_unread_count,stores(store_name)")
        .order("last_message_at", { ascending:false, nullsFirst:false });
      if (error) {
        list.replaceChildren(node("div","bn-chat-muted","Could not load support inbox. " + error.message));
        return;
      }
      list.replaceChildren();
      if (typeof options.onUnread === "function") options.onUnread((data || []).reduce((sum, item) => sum + Number(item.founder_unread_count || 0), 0));
      if (!data || !data.length) {
        list.appendChild(node("div","bn-chat-muted","No shop owners have started a conversation yet."));
        return;
      }
      data.forEach(conversation => {
        const store = Array.isArray(conversation.stores) ? conversation.stores[0] : conversation.stores;
        const name = store && store.store_name ? store.store_name : "Shop";
        const button = node("button","bn-chat-inbox-item" + (activeId === conversation.id ? " active" : ""));
        button.type = "button";
        const title = node("strong","",name);
        if (conversation.founder_unread_count > 0) title.appendChild(node("span","bn-chat-unread",String(conversation.founder_unread_count)));
        button.appendChild(title);
        button.appendChild(node("span","",conversation.last_message_preview || "No messages yet"));
        button.appendChild(node("span","",conversation.last_message_at ? formatTime(conversation.last_message_at) : "Conversation started"));
        button.addEventListener("click", () => openConversation(conversation.id));
        list.appendChild(button);
      });
    }

    async function openConversation(id) {
      if (thread) thread.destroy();
      activeId = id;
      root.querySelector(".bn-chat-founder-layout").classList.add("thread-open");
      thread = mountThread({ db, role:"founder", conversationId:id, root:threadWrap });
      await loadInbox();
    }

    root.querySelector("[data-inbox-refresh]").addEventListener("click", loadInbox);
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

  window.BookNowSupportChat = { mountOwner, mountFounder };
})();
// Support chat feature branch verification
