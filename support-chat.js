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
    style.textContent = [
      ".bn-chat{display:flex;flex-direction:column;gap:12px;min-height:480px;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;color:#0f172a}",
      ".bn-chat-head{display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid #e2e8f0;padding-bottom:10px}",
      ".bn-chat-head strong{font-size:15px}.bn-chat-muted{font-size:11px;color:#64748b;line-height:1.5}",
      ".bn-chat-messages{display:flex;flex-direction:column;gap:9px;flex:1;min-height:260px;max-height:54vh;overflow-y:auto;padding:4px 2px}",
      ".bn-chat-bubble{max-width:88%;align-self:flex-start;background:#f1f5f9;border:1px solid #e2e8f0;border-radius:13px;padding:10px 12px;overflow-wrap:anywhere}",
      ".bn-chat-bubble.mine{align-self:flex-end;background:#eff6ff;border-color:#bfdbfe}",
      ".bn-chat-bubble p{margin:0;white-space:pre-wrap;font-size:13px;line-height:1.5}",
      ".bn-chat-meta{font-size:10px;color:#64748b;margin-top:6px}",
      ".bn-chat-attachment{display:block;margin-top:8px;font-size:12px;color:#1d4ed8;overflow-wrap:anywhere}",
      ".bn-chat-image{display:block;max-width:220px;max-height:220px;object-fit:contain;border-radius:9px;margin-top:8px}",
      ".bn-chat-audio{display:block;max-width:230px;width:100%;margin-top:8px}",
      ".bn-chat-composer{display:flex;flex-direction:column;gap:8px;border-top:1px solid #e2e8f0;padding-top:12px}",
      ".bn-chat-composer textarea{width:100%;min-height:68px;resize:vertical;border:1px solid #cbd5e1;border-radius:10px;padding:10px;font:inherit;font-size:13px}",
      ".bn-chat-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap}",
      ".bn-chat-btn{border:0;border-radius:9px;padding:10px 12px;background:#2563eb;color:#fff;font-size:12px;font-weight:700}",
      ".bn-chat-btn.secondary{background:#f1f5f9;color:#0f172a;border:1px solid #e2e8f0}",
      ".bn-chat-btn.recording{background:#b91c1c;color:#fff}",
      ".bn-chat-btn:disabled{opacity:.55}",
      ".bn-chat-file{font-size:11px;color:#475569;overflow-wrap:anywhere}",
      ".bn-chat-status{font-size:12px;color:#64748b;min-height:16px}",
      ".bn-chat-inbox{display:flex;flex-direction:column;gap:8px}",
      ".bn-chat-inbox-item{width:100%;text-align:left;background:#fff;border:1px solid #e2e8f0;border-radius:11px;padding:12px;color:#0f172a}",
      ".bn-chat-inbox-item.active{border-color:#2563eb;background:#eff6ff}",
      ".bn-chat-inbox-item strong{display:block;font-size:13px}.bn-chat-inbox-item span{display:block;font-size:11px;color:#64748b;margin-top:4px;overflow-wrap:anywhere}",
      ".bn-chat-unread{display:inline-block;background:#2563eb;color:#fff;border-radius:20px;padding:2px 7px;font-size:10px;margin-left:6px}",
      ".bn-chat-founder-layout{display:grid;grid-template-columns:minmax(0,260px) minmax(0,1fr);gap:12px}",
      ".bn-chat-founder-list{min-width:0}.bn-chat-thread-wrap{min-width:0}",
      "@media(max-width:650px){.bn-chat-founder-layout{grid-template-columns:1fr}.bn-chat-founder-list{max-height:240px;overflow:auto}.bn-chat{padding:10px}.bn-chat-messages{max-height:46vh}}"
    ].join("");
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
    root.innerHTML = '<div class="bn-chat"><div class="bn-chat-head"><div><strong>BOOK.NOW Support</strong><div class="bn-chat-muted">Private conversation with the BOOK.NOW founder</div></div><span class="bn-chat-muted" data-chat-state>Connecting…</span></div><div class="bn-chat-messages" data-chat-messages aria-live="polite"><div class="bn-chat-muted">Loading conversation…</div></div><div class="bn-chat-composer"><textarea data-chat-text maxlength="4000" placeholder="Write a message…"></textarea><div class="bn-chat-file" data-chat-file></div><div class="bn-chat-actions"><input data-chat-input type="file" accept="image/jpeg,image/png,image/webp,image/gif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,audio/*" hidden><button type="button" class="bn-chat-btn secondary" data-chat-attach>Attach file</button><button type="button" class="bn-chat-btn secondary" data-chat-record>Record voice note</button><button type="button" class="bn-chat-btn" data-chat-send>Send</button></div><div class="bn-chat-status" data-chat-status role="status" aria-live="polite"></div></div></div>';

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
    root.innerHTML = '<div class="bn-chat-founder-layout"><div class="bn-chat-founder-list"><div class="bn-chat-head"><div><strong>Support Inbox</strong><div class="bn-chat-muted">Shop owner conversations</div></div><button type="button" class="bn-chat-btn secondary" data-inbox-refresh>Refresh</button></div><div class="bn-chat-inbox" data-inbox-list><div class="bn-chat-muted">Loading conversations…</div></div></div><div class="bn-chat-thread-wrap" data-thread-wrap><div class="bn-chat bn-chat-muted">Select a shop conversation to reply.</div></div></div>';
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
      thread = mountThread({ db, role:"founder", conversationId:id, root:threadWrap });
      await loadInbox();
    }

    root.querySelector("[data-inbox-refresh]").addEventListener("click", loadInbox);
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