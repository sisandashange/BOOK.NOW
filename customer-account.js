(() => {
  "use strict";
  const URL = "https://pvplhsiafklaoqrpdhpd.supabase.co";
  const KEY = "sb_publishable_VKlDPkR9JvJr6E4bcz1HSg_OG5_xy5r";
  const ACCOUNT_REDIRECT_URL = "https://getbooknow.co.za/account.html";
  if (!window.supabase || !window.supabase.createClient) return;
  const db = window.supabase.createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  window.BOOKNOW_CUSTOMER_AUTH = db;
  const $ = id => document.getElementById(id);
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const nameInitials = value => String(value || "BOOK.NOW").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase() || "B";
  const isAccountPage = document.body.dataset.customerAccount === "true";
  let currentSession = null;
  let nativeCustomerIdentity = null;
  let desiredNativeCustomerIdentity = null;
  let nativeIdentityQueue = Promise.resolve();

  function syncNativeCustomerIdentity(session) {
    desiredNativeCustomerIdentity = session?.user?.id || null;
    const oneSignal = window.median?.onesignal;
    if (!oneSignal) return;
    nativeIdentityQueue = nativeIdentityQueue.then(async () => {
      const targetId = desiredNativeCustomerIdentity;
      if (targetId === nativeCustomerIdentity) return;
      if (targetId && typeof oneSignal.login === "function") {
        await oneSignal.login(targetId);
        nativeCustomerIdentity = targetId;
      } else if (!targetId && nativeCustomerIdentity && typeof oneSignal.logout === "function") {
        await oneSignal.logout();
        nativeCustomerIdentity = null;
      }
    }).catch(error => console.warn("Customer OneSignal identity sync:", error));
  }

  window.BOOKNOW_IS_CUSTOMER_BOOKING = async function (bookingId) {
    if (!bookingId) return false;
    const { data: { session }, error } = await db.auth.getSession();
    if (error) throw error;
    if (!session?.user?.id) return false;
    const { data, error: receiptError } = await db.rpc("list_my_customer_booking_receipts");
    if (receiptError) throw receiptError;
    return Array.isArray(data) && data.some(row => String(row.booking_id) === String(bookingId));
  };

  window.BOOKNOW_ENABLE_CUSTOMER_PUSH = async function () {
    const { data: { session }, error } = await db.auth.getSession();
    if (error) throw error;
    if (!session?.user?.id) throw new Error("Sign in to your BOOK.NOW account to enable notifications.");
    const oneSignal = window.median?.onesignal;
    if (!oneSignal) return "browser";
    if (typeof oneSignal.login !== "function") throw new Error("The BOOK.NOW app notification service is unavailable. Please update the app.");
    syncNativeCustomerIdentity(session);
    await nativeIdentityQueue;
    if (nativeCustomerIdentity !== session.user.id) throw new Error("We couldn't link notifications to your account. Please sign in again and retry.");
    // Mirror the working Partner Portal flow; do not depend on the failing info lookup.
    // Median's register() triggers the permission prompt when registration is not already enabled.
    if (typeof oneSignal.register === "function") await oneSignal.register();
    return "native";
  };
  let drawerOpen = false;
  let touchStart = null;
  let authBusy = false;
  const VIEW_MODE_KEY = "booknow_view_mode_v1";
  let desktopView = false;

  function applyViewMode(mode, persist = false) {
    desktopView = mode === "desktop";
    document.documentElement.classList.toggle("booknow-desktop-view", desktopView);
    let viewport = document.querySelector('meta[name="viewport"]');
    if (!viewport) { viewport = document.createElement("meta"); viewport.name = "viewport"; document.head.appendChild(viewport); }
    if (!viewport.dataset.booknowMobileContent) viewport.dataset.booknowMobileContent = viewport.content || "width=device-width, initial-scale=1.0";
    // Chrome-style desktop site: request a wide layout viewport, then use Median's
    // native WebView zoom so the full desktop page fits the phone screen.
    const screenWidth = Math.max(320, Number(window.screen && window.screen.width) || window.innerWidth || 393);
    const desktopViewportWidth = Math.max(980, screenWidth);
    viewport.content = desktopView
      ? "width=" + desktopViewportWidth + ", initial-scale=1.0, maximum-scale=5.0, user-scalable=yes"
      : viewport.dataset.booknowMobileContent;
    const applyNativeZoom = () => {
      if (!window.median || !window.median.webview || typeof window.median.webview.setZoom !== "function") return;
      const zoom = desktopView ? Math.min(1, screenWidth / desktopViewportWidth) : 1;
      try { window.median.webview.setZoom(zoom); } catch (error) { console.warn("BOOK.NOW WebView zoom unavailable", error); }
    };
    // Median invokes this callback after its native bridge becomes available.
    window.median_library_ready = function () {
      applyNativeZoom();
      syncNativeCustomerIdentity(currentSession);
    };
    applyNativeZoom();
    if (desktopView) window.setTimeout(applyNativeZoom, 250);
    const button = document.getElementById("booknow-view-mode-toggle");
    if (button) {
      button.innerHTML = desktopView ? '<i class="ph ph-device-mobile"></i> Mobile view <span class="booknow-view-mode-state">On</span>' : '<i class="ph ph-monitor"></i> Desktop view <span class="booknow-view-mode-state">Off</span>';
      button.setAttribute("aria-pressed", String(desktopView));
    }
    if (persist) { try { localStorage.setItem(VIEW_MODE_KEY, desktopView ? "desktop" : "mobile"); } catch (_) {} }
  }

  function initViewMode() {
    let saved = "mobile";
    try { saved = localStorage.getItem(VIEW_MODE_KEY) || "mobile"; } catch (_) {}
    applyViewMode(saved === "desktop" ? "desktop" : "mobile");
  }

  function mountDrawer() {
    const nav = document.querySelector(".top-nav");
    if (!nav || $("customer-drawer-backdrop")) return;
    const backdrop = document.createElement("div");
    backdrop.className = "customer-drawer-backdrop";
    backdrop.id = "customer-drawer-backdrop";
    backdrop.setAttribute("aria-hidden","true");
    backdrop.innerHTML = '<nav class="customer-drawer" id="customer-drawer" aria-label="Customer navigation" aria-modal="true" role="dialog"><div class="customer-drawer-head"><div class="customer-drawer-brand">BOOK.NOW</div><button type="button" class="customer-drawer-close" aria-label="Close menu">&times;</button></div><a class="customer-drawer-account" href="account.html"><span class="customer-drawer-avatar" id="customer-drawer-avatar">B</span><span><strong id="customer-drawer-name">Sign in or create an account<span class="customer-account-badge" id="customer-drawer-badge" role="img" aria-label="Registered BOOK.NOW account" title="Registered BOOK.NOW account" hidden><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12.00 1.20 L14.50 2.68 L17.40 2.65 L18.82 5.18 L21.35 6.60 L21.32 9.50 L22.80 12.00 L21.32 14.50 L21.35 17.40 L18.82 18.82 L17.40 21.35 L14.50 21.32 L12.00 22.80 L9.50 21.32 L6.60 21.35 L5.18 18.82 L2.65 17.40 L2.68 14.50 L1.20 12.00 L2.68 9.50 L2.65 6.60 L5.18 5.18 L6.60 2.65 L9.50 2.68 Z" fill="currentColor"></path><path d="m6.8 12.2 3.3 3.1 7.1-7.2" fill="none" stroke="#fff" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round"></path></svg></span></strong><small id="customer-drawer-subtitle">Your bookings, all in one place</small></span></a><section><p class="customer-drawer-label">Discover</p><div class="customer-drawer-links"><a class="customer-drawer-link" href="index.html"><i class="ph ph-house"></i>Home</a><a class="customer-drawer-link" href="index.html#store-grid"><i class="ph ph-storefront"></i>Find a shop</a><a class="customer-drawer-link" href="index.html#saved-shops"><i class="ph ph-heart"></i>Saved shops</a></div></section><section><p class="customer-drawer-label">Your account</p><div class="customer-drawer-links"><a class="customer-drawer-link" href="account.html#bookings"><i class="ph ph-calendar-check"></i>My bookings & history</a><a class="customer-drawer-link" href="account.html#profile"><i class="ph ph-user-circle"></i>My profile</a><a class="customer-drawer-link" href="manage.html"><i class="ph ph-magnifying-glass"></i>Manage a guest booking</a></div></section><section><p class="customer-drawer-label">More</p><div class="customer-drawer-links"><a class="customer-drawer-link" href="privacy.html"><i class="ph ph-shield-check"></i>Privacy policy</a><a class="customer-drawer-link" href="terms.html"><i class="ph ph-file-text"></i>Terms of use</a><a class="customer-drawer-link" href="mailto:mfanarhshange43@gmail.com?subject=BOOK.NOW%20support%20request"><i class="ph ph-envelope"></i>Contact BOOK.NOW support</a><a class="customer-drawer-link" href="https://wa.me/27813705158?text=Hi%20BOOK.NOW%20support%2C%20I%20need%20help%20with%20a%20booking%20or%20account."><i class="ph ph-whatsapp-logo"></i>WhatsApp BOOK.NOW support</a><a class="customer-drawer-link" href="vendor.html"><i class="ph ph-storefront"></i>Partner portal</a><a class="customer-drawer-link" href="apps.html"><i class="ph ph-download-simple"></i>Get the app</a><button class="customer-drawer-link customer-view-mode" id="booknow-view-mode-toggle" type="button" aria-pressed="false"><i class="ph ph-monitor"></i>Desktop view <span class="booknow-view-mode-state">Off</span></button></div></section><div class="customer-drawer-footer">BOOK.NOW · Your bookings, made easier</div></nav>';
    document.body.appendChild(backdrop);
    const menuButton = document.createElement("button");
    menuButton.type = "button";
    menuButton.id = "customer-menu-toggle";
    menuButton.className = "customer-menu-toggle";
    menuButton.textContent = "☰ Menu";
    menuButton.setAttribute("aria-label", "Open customer menu");
    menuButton.setAttribute("aria-controls", "customer-drawer");
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.style.cssText = "border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;color:#0f172a;padding:8px 11px;font:700 12px inherit;cursor:pointer;white-space:nowrap";
    const cta = nav.querySelector(".top-nav-cta");
    if (cta) nav.insertBefore(menuButton, cta); else nav.appendChild(menuButton);
    menuButton.addEventListener("click", () => setDrawer(!drawerOpen));
    const viewModeToggle = $("booknow-view-mode-toggle");
    if (viewModeToggle) viewModeToggle.addEventListener("click", () => applyViewMode(desktopView ? "mobile" : "desktop", true));
    const close = () => setDrawer(false);
    backdrop.addEventListener("click", event => { if (event.target === backdrop || event.target.closest(".customer-drawer-close")) close(); });
    backdrop.querySelectorAll("a").forEach(a => a.addEventListener("click", close));
    document.addEventListener("keydown", event => {
      if (!drawerOpen) return;
      if (event.key === "Escape") { close(); return; }
      if (event.key === "Tab") {
        const focusable = Array.from(backdrop.querySelectorAll('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])'));
        if (!focusable.length) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });
    document.addEventListener("touchstart", event => {
      if (event.touches.length !== 1) return;
      const x = event.touches[0].clientX;
      touchStart = {x, y:event.touches[0].clientY, open:drawerOpen};
    }, {passive:true});
    document.addEventListener("touchend", event => {
      if (!touchStart || event.changedTouches.length !== 1) return;
      const dx = event.changedTouches[0].clientX - touchStart.x;
      const dy = event.changedTouches[0].clientY - touchStart.y;
      if (Math.abs(dx) > 75 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        if (!touchStart.open && dx > 0) setDrawer(true);
        else if (touchStart.open && dx < 0) setDrawer(false);
      }
      touchStart = null;
    }, {passive:true});
  }

  function setDrawer(open) {
    const backdrop = $("customer-drawer-backdrop");
    if (!backdrop) return;
    drawerOpen = !!open;
    backdrop.classList.toggle("open", drawerOpen);
    const menuButton = $("customer-menu-toggle");
    if (menuButton) { menuButton.setAttribute("aria-expanded", String(drawerOpen)); menuButton.setAttribute("aria-label", drawerOpen ? "Close customer menu" : "Open customer menu"); }
    backdrop.setAttribute("aria-hidden", String(!drawerOpen));
    document.body.classList.toggle("customer-drawer-open", drawerOpen);
    if (drawerOpen) backdrop.querySelector(".customer-drawer-close").focus();
  }

  function updateDrawer(session, profile) {
    const name = profile?.full_name || session?.user?.user_metadata?.full_name || session?.user?.email || "";
    const n = $("customer-drawer-name"), sub = $("customer-drawer-subtitle"), avatar = $("customer-drawer-avatar");
    if (!n || !sub || !avatar) return;
    n.firstChild.textContent = session ? (name || "My account") : "Sign in or create an account";
    const badge = $("customer-drawer-badge");
    if (badge) badge.hidden = !session;
    sub.textContent = session ? (session.user.email || "Customer account") : "Your bookings, all in one place";
    avatar.textContent = nameInitials(name);
  }

  async function getProfile(userId) {
    const {data,error} = await db.from("customer_profiles").select("id,full_name,phone,avatar_url").eq("id",userId).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function accountPageInit() {
    const authCard = $("customer-auth-card");
    if (!authCard) return;
    const setMessage = (message, kind="") => { const el=$("account-auth-message"); el.textContent=message; el.className="account-message"+(kind?" "+kind:""); };
    const setBusy = busy => { authBusy=busy; document.querySelectorAll("[data-auth-submit]").forEach(b=>{b.disabled=busy;b.textContent=busy?(b.dataset.busyText||"Please wait…"):(b.dataset.idleText||b.textContent);}); };
    const showSignedOut = () => {
      $("customer-auth-card").hidden=false; $("customer-account-content").hidden=true;
      updateDrawer(null,null);
    };
    function showAccountSection(section, updateHash=true) {
      const allowed = ["bookings", "profile", "link-booking"];
      const selected = allowed.includes(section) ? section : "bookings";
      document.querySelectorAll("[data-account-section]").forEach(el => {
        el.hidden = el.dataset.accountSection !== selected;
      });
      document.querySelectorAll("[data-account-nav]").forEach(link => {
        const active = link.dataset.accountNav === selected;
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      });
      const message = $("account-section-message");
      if (message) message.textContent = selected === "bookings" ? "Your booking history" : selected === "profile" ? "Your personal account details" : "Connect a previous guest booking to your account";
      if (updateHash && location.hash !== "#" + selected) history.replaceState(null, "", "#" + selected);
    }
    function syncAccountSection() {
      showAccountSection(location.hash.slice(1) || "bookings", false);
    }
    document.querySelectorAll("[data-account-nav]").forEach(link => {
      link.addEventListener("click", event => {
        event.preventDefault();
        showAccountSection(link.dataset.accountNav, true);
      });
    });
    window.addEventListener("hashchange", syncAccountSection);
    let bookingRenderPromise = null;
    let bookingsLoaded = false;
    async function renderBookings() {
      if (bookingRenderPromise) return bookingRenderPromise;
      const list=$("customer-booking-list");
      const request = (async () => {
      if(!bookingsLoaded) list.innerHTML='<div class="account-empty">Loading your bookings…</div>';
      const {data,error}=await db.rpc("list_my_customer_booking_receipts");
      if(error) throw error;
      if(!Array.isArray(data)||!data.length){
        list.innerHTML='<div class="account-empty">No bookings are linked to this account yet.<br>You can still book as a guest, or link an earlier booking below.</div>';
        bookingsLoaded = true;
        return;
      }
      list.replaceChildren();
      data.forEach(b=>{
        const item=document.createElement("article"); item.className="account-booking";
        const top=document.createElement("div"); top.className="account-booking-top";
        const title=document.createElement("h3"); title.textContent=b.store_name||"BOOK.NOW shop";
        const badge=document.createElement("span"); badge.className="account-status "+String(b.status||"").toLowerCase(); badge.textContent=b.status||"Pending";
        top.append(title,badge); item.append(top);
        const addLine=(label,value)=>{ if(value===null||value===undefined||value==="") return; const p=document.createElement("p"); p.textContent=label+": "+value; item.appendChild(p); };
        addLine("Service / order",b.service_title||(b.is_takeaway?"Takeaway order":"Booking"));
        addLine("Appointment",(b.booking_date||"")+(b.booking_time?" · "+b.booking_time:""));
        addLine("Customer",b.customer_name); addLine("Phone",b.customer_phone);
        addLine("Guests",Number(b.party_size)>1?String(b.party_size):"");
        addLine("Staff",b.staff_name?b.staff_name+(b.staff_job_title?" · "+b.staff_job_title:""):"");
        addLine("Queue number",b.queue_number?"#"+b.queue_number:"");
        addLine("Payment",String(b.payment_method||"EFT")+" · "+String(b.payment_status||"UNPAID"));
        addLine("Total","R"+Number(b.booked_price||0).toFixed(2)); addLine("Reference",b.payment_ref);
        addLine("Shop address",b.store_address); addLine("Shop phone",b.store_phone);
        if(b.comment) addLine("Your note",b.comment);
        const items=Array.isArray(b.items)?b.items:[];
        if(items.length){
          const order=document.createElement("div"); order.className="account-order-items";
          const heading=document.createElement("strong"); heading.textContent="Itemised order"; order.appendChild(heading);
          items.forEach(row=>{ const p=document.createElement("p"); p.textContent=Number(row.quantity||1)+" × "+String(row.title||"Item")+" — R"+Number(row.line_total||0).toFixed(2); order.appendChild(p); });
          item.appendChild(order);
        }
        const note=document.createElement("p"); note.className="account-receipt-note";
        if(b.receipt_active && b.booking_id && window.BNQR){
          const qr=document.createElement("div"); qr.className="account-receipt-qr"; qr.innerHTML=window.BNQR.svg(b.booking_id,{margin:2}); item.appendChild(qr);
          note.textContent="Show this QR code to the shop. It stays active until the booking is completed or cancelled.";
        }else{ note.textContent="This receipt has been closed. Your booking remains in your history."; }
        item.appendChild(note); list.appendChild(item);
      });
      bookingsLoaded = true;
      })();
      bookingRenderPromise = request;
      try {
        await request;
      } finally {
        if (bookingRenderPromise === request) bookingRenderPromise = null;
      }
    }
    // Refresh only after the page has actually been hidden and then reopened.
    // A normal initial WebView focus must not trigger a second first-load request.
    let accountPageWasHidden = false;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        accountPageWasHidden = true;
        return;
      }
      if (accountPageWasHidden) {
        accountPageWasHidden = false;
        if (currentSession && isAccountPage) renderBookings().catch(error => console.warn("Could not refresh customer receipts:", error));
      }
    });
    async function showSignedIn(session) {
      currentSession=session;
      $("customer-auth-card").hidden=true; $("customer-account-content").hidden=false;
      syncAccountSection();
      const user=session.user;
      let profile=await getProfile(user.id);
      if(!profile){
        const {error}=await db.from("customer_profiles").upsert({id:user.id,full_name:user.user_metadata?.full_name||"",phone:""});
        if(error) throw error;
        profile=await getProfile(user.id);
      }
      const profileName=profile?.full_name||"";
      $("profile-name").value=profileName;
      $("profile-phone").value=profile?.phone||"";
      $("profile-email").value=user.email||"";
      $("profile-avatar").textContent=nameInitials(profileName||user.email);
      $("profile-display-name").textContent=profileName||"Customer";
      $("profile-display-email").textContent=user.email||"";
      updateDrawer(session,profile);
      await renderBookings();
    }
    document.querySelectorAll("[data-auth-tab]").forEach(btn=>btn.addEventListener("click",()=>{
      document.querySelectorAll("[data-auth-tab]").forEach(x=>{
        const active=x===btn;
        x.classList.toggle("active",active);
        x.setAttribute("aria-selected",String(active));
      });
      const signup=btn.dataset.authTab==="signup";
      $("signup-name-wrap").hidden=!signup;
      $("auth-heading").textContent=signup?"Create your account":"Welcome back";
      $("auth-description").textContent=signup?"Set up your free customer account and keep your bookings organised.":"Sign in to manage your bookings and keep everything organised.";
      $("auth-submit").innerHTML=signup?'Create account <i class="ph ph-arrow-right" aria-hidden="true"></i>':'Sign in <i class="ph ph-arrow-right" aria-hidden="true"></i>';
      $("auth-submit").dataset.idleText=signup?"Create account":"Sign in";
      $("auth-password").autocomplete=signup?"new-password":"current-password";
      $("auth-password").placeholder=signup?"Create a password (8 characters minimum)":"Enter your password";
      $("auth-forgot").hidden=signup;
      $("auth-terms").textContent=signup?"An account is optional — you can always book as a guest. Create a free account to keep bookings organised.":"An account is optional — you can always book as a guest. Sign in to view your booking history.";
      setMessage("");
    }));
    $("customer-auth-form").addEventListener("submit",async event=>{
      event.preventDefault(); if(authBusy)return;
      const signup=document.querySelector('[data-auth-tab].active')?.dataset.authTab==="signup";
      const email=$("auth-email").value.trim().toLowerCase(), password=$("auth-password").value;
      if(!email||!password){setMessage("Enter your email and password.","error");return;}
      setBusy(true);
      try{
        if(signup){
          const fullName=$("auth-full-name").value.trim();
          if(fullName.length<2)throw new Error("Enter your name so your profile can be created.");
          if(password.length<8)throw new Error("Use a password with at least 8 characters.");
          const {data,error}=await db.auth.signUp({email,password,options:{emailRedirectTo:ACCOUNT_REDIRECT_URL,data:{full_name:fullName}}});
          if(error)throw error;
          if(data.session){await showSignedIn(data.session);setMessage("Your account is ready.","success");}
          else setMessage("Check your email for the confirmation link. You can keep booking as a guest while you wait.","success");
        }else{
          const {data,error}=await db.auth.signInWithPassword({email,password});
          if(error)throw error;
          await showSignedIn(data.session);
          setMessage("");
        }
      }catch(error){setMessage(error.message||"We couldn't complete that request. Please try again.","error");}
      finally{setBusy(false);}
    });
    const recoveryForm = $("customer-password-reset-form");
    const recoveryPending = /(?:^|[&#])type=recovery(?:&|$)/.test(location.hash);
    if (recoveryPending && recoveryForm) {
      recoveryForm.hidden=false;
      $("customer-auth-card").hidden=false;
      $("customer-account-content").hidden=true;
      setMessage("Choose a new password to finish resetting your account.","success");
    }
    if (recoveryForm) recoveryForm.addEventListener("submit",async event=>{
      event.preventDefault();
      const password=$("reset-new-password").value;
      if(password.length<8){$("reset-message").textContent="Use a password with at least 8 characters.";return;}
      setBusy(true);
      try{const {error}=await db.auth.updateUser({password});if(error)throw error;recoveryForm.hidden=true;$("reset-message").textContent="Your password has been updated. You can continue using BOOK.NOW.";setMessage("Password updated.","success");}
      catch(error){$("reset-message").textContent=error.message||"Password could not be updated.";}
      finally{setBusy(false);}
    });

    $("auth-forgot").addEventListener("click",async()=>{
      const email=$("auth-email").value.trim().toLowerCase();
      if(!email){setMessage("Enter your email address first.");return;}
      setBusy(true);
      try{const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:ACCOUNT_REDIRECT_URL});if(error)throw error;setMessage("If that email belongs to an account, a password reset link has been sent.","success");}
      catch(error){setMessage(error.message||"We couldn't send the reset email.","error");}
      finally{setBusy(false);}
    });
    $("customer-profile-form").addEventListener("submit",async event=>{
      event.preventDefault();if(authBusy||!currentSession)return;
      const full_name=$("profile-name").value.trim(),phone=$("profile-phone").value.trim();
      if(full_name.length<2){$("profile-message").textContent="Enter your full name.";return;}
      if(phone && !/^[+0-9()\s-]{9,20}$/.test(phone)){$("profile-message").textContent="Check your phone number.";return;}
      setBusy(true);
      try{
        const {error}=await db.from("customer_profiles").update({full_name,phone,updated_at:new Date().toISOString()}).eq("id",currentSession.user.id);
        if(error)throw error;
        updateDrawer(currentSession,{full_name});
        $("profile-avatar").textContent=nameInitials(full_name);
        $("profile-display-name").textContent=full_name;
        $("profile-display-email").textContent=currentSession.user.email||"";
        $("profile-message").textContent="Profile saved.";
        $("profile-message").className="account-message success";
      }catch(error){$("profile-message").textContent=error.message||"Profile could not be saved.";}
      finally{setBusy(false);}
    });
    $("customer-claim-form").addEventListener("submit",async event=>{
      event.preventDefault();if(authBusy||!currentSession)return;
      const p_ref=$("claim-ref").value.trim().toUpperCase(),p_phone=$("claim-phone").value.trim();
      if(!p_ref||!p_phone){$("claim-message").textContent="Enter the booking reference and the phone number used for that booking.";return;}
      setBusy(true);
      try{
        const {data,error}=await db.rpc("claim_customer_booking",{p_ref,p_phone});
        if(error)throw error;
        if(!data?.success)throw new Error(data?.message||"We couldn't verify that booking. Check the reference and phone number.");
        $("claim-ref").value="";$("claim-phone").value="";
        $("claim-message").textContent="Booking linked to your account.";
        await renderBookings();
      }catch(error){$("claim-message").textContent=error.message||"We couldn't link that booking.";}
      finally{setBusy(false);}
    });
    $("customer-signout").addEventListener("click",async()=>{
      const {error}=await db.auth.signOut();
      if(error){$("profile-message").textContent=error.message;return;}
      currentSession=null;showSignedOut();setMessage("You have signed out.");
    });
    // init() already resolved the current session before accountPageInit runs.
    // Render it once here; Supabase's INITIAL_SESSION callback below is ignored
    // when it represents that same user.
    const initialUserId = currentSession?.user?.id || null;
    if(currentSession && !recoveryPending){await showSignedIn(currentSession);}else if(!recoveryPending)showSignedOut();
    let accountAuthUserId = initialUserId;
    db.auth.onAuthStateChange((event,session)=>{
      const nextUserId = session?.user?.id || null;
      const userChanged = nextUserId !== accountAuthUserId;
      accountAuthUserId = nextUserId;
      currentSession=session;
      if(event==="PASSWORD_RECOVERY" && recoveryForm){
        recoveryForm.hidden=false;
        $("customer-auth-card").hidden=false;
        $("customer-account-content").hidden=true;
        $("reset-new-password").focus();
        return;
      }
      if(!session){if(userChanged)showSignedOut();return;}
      // INITIAL_SESSION and token refreshes for the already-rendered user must not
      // rebuild the account screen or fetch booking history a second time.
      if(!userChanged && event!=="USER_UPDATED") return;
      // Avoid awaiting Supabase calls inside the auth callback; render on the next task.
      Promise.resolve().then(()=>showSignedIn(session)).catch(error=>setMessage(error.message||"Account could not be loaded.","error"));
    });
    if(new URLSearchParams(location.search).has("code"))setMessage("Finishing your secure sign-in…");
  }

  async function init(){
    mountDrawer();
    initViewMode();
    const {data:{session}}=await db.auth.getSession();
    currentSession=session;
    syncNativeCustomerIdentity(session);
    updateDrawer(session,null);
    if(session){try{const profile=await getProfile(session.user.id);window.BOOKNOW_CUSTOMER_PROFILE=profile;updateDrawer(session,profile);window.dispatchEvent(new CustomEvent("booknow:customer-ready",{detail:{session,profile}}));}catch(_){}}
    db.auth.onAuthStateChange((_event,session)=>{currentSession=session;syncNativeCustomerIdentity(session);updateDrawer(session,null);if(session)getProfile(session.user.id).then(p=>{window.BOOKNOW_CUSTOMER_PROFILE=p;updateDrawer(session,p);window.dispatchEvent(new CustomEvent("booknow:customer-ready",{detail:{session,profile:p}}));}).catch(()=>{});else{window.BOOKNOW_CUSTOMER_PROFILE=null;window.dispatchEvent(new CustomEvent("booknow:customer-ready",{detail:{session:null,profile:null}}));}});
    if(isAccountPage)await accountPageInit();
  }
  init().catch(error=>{console.error("BOOK.NOW customer account init failed",error);const el=$("account-auth-message");if(el)el.textContent="Account services are temporarily unavailable. Guest booking is still available.";});
})();