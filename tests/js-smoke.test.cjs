"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function read(file) {
  return fs.readFileSync(file, "utf8");
}

function checkInlineScripts(file) {
  const source = read(file);
  const scripts = [...source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
    .filter(([, attrs, body]) => !/\bsrc\s*=/.test(attrs) && body.trim());
  for (let i = 0; i < scripts.length; i++) {
    new vm.Script(scripts[i][2], { filename: file + "#inline-" + (i + 1) });
  }
  return scripts.length;
}

const htmlFiles = ["index.html", "store.html", "manage.html", "vendor.html", "partners.html", "account.html"];
let inlineCount = 0;
for (const file of htmlFiles) inlineCount += checkInlineScripts(file);

for (const file of ["booking-utils.js", "qr.js", "i18n.js", "sw.js", "customer-account.js", "support-chat.js", "tutorial.js"]) {
  new vm.Script(read(file), { filename: file });
}

const utilityContext = { window: {}, TextEncoder };
vm.runInNewContext(read("booking-utils.js"), utilityContext);
const utils = utilityContext.window.BookingUtils;
assert.equal(utils.toMin("08:30"), 510);
assert.equal(utils.toMin("08:30:00"), 510);
assert.equal(utils.toMin("24:00"), 1440);
assert.ok(Number.isNaN(utils.toMin("24:01")));
assert.ok(Number.isNaN(utils.toMin("09:60")));
assert.ok(Number.isNaN(utils.toMin("not-a-time")));
assert.equal(utils.fmtMin(1440), "00:00");
assert.equal(utils.fmtMin(Number.NaN), "");
const expectedInstant = Date.parse("2026-02-28T00:00:00+02:00") + 1500 * 60_000;
assert.equal(utils.appointmentInstant("2026-02-28", 1500).getTime(), expectedInstant);
assert.ok(Number.isNaN(utils.appointmentInstant("2026-02-31", 600).getTime()));
assert.ok(Number.isNaN(utils.appointmentInstant("2026-02-28", Number.NaN).getTime()));

const qrContext = { window: {}, TextEncoder };
vm.runInNewContext(read("qr.js"), qrContext);
const qrSize = svg => {
  const match = svg.match(/viewBox="0 0 ([0-9]+) [0-9]+"/);
  assert.ok(match, "QR SVG should contain a viewBox");
  return Number(match[1]);
};
const asciiQrSize = qrSize(qrContext.window.BNQR.svg("A".repeat(50), { margin: 0 }));
const unicodeQrSize = qrSize(qrContext.window.BNQR.svg("🌸".repeat(25), { margin: 0 }));
assert.ok(unicodeQrSize > asciiQrSize, "QR encoder must count UTF-8 bytes for non-ASCII text");

const index = read("index.html");
assert.ok(index.indexOf('id="marketplace-status"') < index.indexOf('id="load-more-wrap"'),
  "Marketplace status must remain visible when pagination ends");
const customerNav = read("customer-account.js");
assert.ok(customerNav.includes('href="apps.html"'), "The navigation drawer must link to the separate apps page");
assert.ok(!index.includes("get-app-link") && !index.includes("partner-link"), "The homepage header must keep app and partner actions inside the drawer");
assert.ok(index.includes("store-favorite") && index.includes("customer_favorite_stores"), "Homepage must provide saved shop favourites");
assert.ok(index.includes('id="app-install-prompt"'), "Homepage must contain the app discovery prompt");
assert.ok(index.includes("booknow_app_download_started_at"), "Dismissed download prompts must stay suppressed after a download starts");
assert.ok(index.includes('new URLSearchParams(window.location.search).get("inapp") === "1"'), "The native wrapper can explicitly mark its in-app context");
assert.ok(!index.includes('class="app-downloads container"'), "Full APK cards must not remain on the homepage");
const apps = read("apps.html");
assert.ok(apps.includes("BOOK.NOW for Android"));
assert.ok(apps.includes("getbooknow.co.za"));
assert.ok(apps.includes("not Google Play Store listings"), "Direct APK distribution must be clearly disclosed");
assert.ok(apps.includes("BOOK.NOW.apk?download=BOOK.NOW.apk"), "Customer APK download must remain available");
assert.ok(apps.includes("BOOK.NOW%20PARTNER.apk?download=BOOK.NOW%20PARTNER.apk"), "Business APK download must remain available");
assert.ok(apps.includes("booknow_app_download_started_at"), "Starting an APK download must suppress later app prompts");
assert.ok(!apps.includes("window.location.replace(\"index.html\")"), "Apps page must remain accessible inside the installed app");
assert.ok(index.includes("MIN_REFRESH_GAP_MS"));
assert.match(index, /\.order\("created_at", \{ ascending: false \}\)\s*\.order\("id", \{ ascending: true \}\)/,
  "Marketplace pagination must use a stable unique tie-breaker");
assert.ok(index.includes("Top rated (loaded shops)"), "Sorting must remain usable before every shop is loaded");
assert.ok(index.includes("Name A to Z (loaded shops)"), "Name sorting must explain its loaded-results scope");
assert.ok(!/let\s+lastRefreshAt\s*=/.test(index));
assert.ok(!/Date\.now\(\)\s*-\s*lastRefreshAt/.test(index));

const store = read("store.html");
const manage = read("manage.html");
assert.ok(store.includes("const isShisanyamaOrder ="));
assert.ok(store.includes("Number(storeData.table_count)"));
assert.ok(store.includes("p_party_size: guests"));
assert.ok(!store.includes("Save receipt as image") && !store.includes("receipt-download"), "Booking confirmation must not export receipt images");
assert.ok(!manage.includes("Save receipt as image") && !manage.includes("receipt-download"), "Guest booking management must not export receipt images");
assert.ok(read("customer-account.js").includes('db.rpc("list_my_customer_booking_receipts")'), "Customer account must load in-app booking receipts");
assert.ok(read("account.html").includes('src="qr.js" defer'), "Customer account must load the QR renderer");

const vendor = read("vendor.html");
const sitemap = read("sitemap.xml");
assert.ok(["https://getbooknow.co.za/","https://getbooknow.co.za/partners.html","https://getbooknow.co.za/apps.html","https://getbooknow.co.za/privacy.html","https://getbooknow.co.za/terms.html"].every(url => sitemap.includes("<loc>" + url + "</loc>")),
  "XML sitemap must include all public static landing and policy pages");
assert.ok(read("account.html").includes('<meta name="robots" content="noindex, nofollow">') &&
  vendor.includes('<meta name="robots" content="noindex, nofollow">'),
  "Customer account and partner portal pages must not be indexed");
assert.ok(vendor.includes('.eq("status", "completed").eq("payment_status", "PAID")'),
  "Money Store must include only completed and paid bookings");
assert.ok(vendor.includes("confirmed your place among the first five launch businesses"),
  "First-five launch offer must be disclosed without granting it automatically");
assert.ok(vendor.includes('class:"staff-details"') && vendor.includes('class:"staff-summary"'),
  "Staff must be presented as a compact expandable directory");
assert.ok(vendor.includes('text:"Save weekly hours"') && vendor.includes('async function saveStaffWeek'),
  "Staff weekly hours must be saved together in one schedule action");
assert.ok(vendor.includes('.upsert(schedule, { onConflict: "staff_id,day_of_week" })'),
  "Weekly staff hours must retain the existing per-day upsert key");
assert.ok(vendor.includes('text:member.is_active?"Active":"Inactive"'),
  "Staff directory must show each worker's active status");
assert.ok(vendor.includes('text:"Permanently remove staff member"') && vendor.includes("async function deleteStaff(id,name,button)"),
  "Every staff member, including linked-login workers, must have a permanent removal action");
assert.ok(vendor.includes('.delete().eq("id",id).eq("store_id",storeId).select("id")'),
  "Permanent staff removal must be scoped to the active shop and verify the deletion");
assert.ok(vendor.includes("async function deleteService(service, button)") && vendor.includes("Service permanently deleted."),
  "Service removal must confirm permanent deletion and preserve booking history");

const sendPush = read("supabase/functions/send-push/index.ts");
assert.ok(sendPush.includes('const FOUNDER_DASHBOARD_URL = "https://sisandashange.github.io/founder.app/founder.html"') &&
  (sendPush.match(/url = FOUNDER_DASHBOARD_URL;/g) || []).length === 5,
  "All founder notifications must open the separate Founder Dashboard rather than a missing BOOK.NOW page");
assert.ok(sendPush.includes('kind === "subscription_expiring"') && sendPush.includes('"subscription_expiring"'), "Partner subscription-expiry alerts must be sent through the existing secure push function");
const subscriptionReminderMigration = read("supabase/migrations/20270101120100_subscription_expiry_reminders.sql");
assert.ok(subscriptionReminderMigration.includes("private.send_subscription_expiry_reminders()") && subscriptionReminderMigration.includes("'0 */6 * * *'"), "Subscription expiry reminders must run on a scheduled six-hour cadence");
assert.ok(subscriptionReminderMigration.includes("days_before IN (1, 5)") && subscriptionReminderMigration.includes("UNIQUE (store_id, subscription_expires_at, days_before)"), "Each shop must receive at most one reminder at each expiry milestone");
assert.ok(subscriptionReminderMigration.includes("h.content::jsonb ->> 'onesignal_sent'") && subscriptionReminderMigration.includes("h.content::jsonb ->> 'sent'"), "Reminder delivery must be acknowledged only when a push channel accepted it");

const supportChat = read("support-chat.js");
assert.ok(supportChat.includes("MediaRecorder"), "Support chat must support in-app voice-note recording");
assert.ok(supportChat.includes("createSignedUrl"), "Private attachments must be opened through short-lived signed URLs");
assert.ok(supportChat.includes("mark_support_messages_read"), "Support chat must acknowledge read messages through the protected RPC");

assert.ok(supportChat.includes("bn-day") && supportChat.includes("dayLabel"), "Support chat groups messages under South African date dividers");
assert.ok(supportChat.includes("bn-tick") && supportChat.includes("read_at"), "Support chat shows sent/read receipts from read_at");
assert.ok(supportChat.includes("bn-newdiv") && supportChat.includes("Unread messages"), "Support chat marks the first unread message");
assert.ok(supportChat.includes("bn-jump") && supportChat.includes("showJump"), "Support chat offers a jump-to-latest control when new messages arrive");
assert.ok(supportChat.includes("bn-voice") && supportChat.includes("bn-vspeed"), "Voice notes use the custom player with playback speed");
assert.ok(/MAX_VOICE\s*=\s*120/.test(supportChat) && supportChat.includes("startRec") && supportChat.includes("Cancel recording") && supportChat.includes("Send voice note"), "Voice notes use tap-to-record with explicit cancel/send controls and a two-minute limit");
assert.ok(supportChat.includes('.storage.from(BUCKET).upload(') && /MAX_FILE\s*=\s*10\s*\*\s*1024\s*\*\s*1024/.test(supportChat), "Support attachments upload directly and enforce the 10 MB client-side limit");
assert.ok(/_state\s*===\s*"failed"/.test(supportChat) && supportChat.includes("tap to retry"), "Failed support messages can be retried by tapping the message");
assert.ok(supportChat.includes("bn-inbox-item") && supportChat.includes("founder_unread_count"), "Founder inbox lists shops and their unread counts");
assert.ok(supportChat.includes("data-refresh") && supportChat.includes("loadInbox"), "Founder inbox provides manual refresh");
assert.ok(!supportChat.includes("data-inbox-refresh"), "Founder inbox does not use the previous automatic-refresh control");
assert.ok(!supportChat.includes("pointerdown") && !supportChat.includes("uploadWithProgress"), "Replacement intentionally uses tap-to-record and direct uploads rather than hold-to-record and upload-progress UI");
assert.ok(supportChat.includes("owner_unread_count") && supportChat.includes("support-owner-unread"), "Partner Support tab receives the owner's total unread count");
assert.ok(supportChat.includes("db.channel("), "Support chat must subscribe to realtime message updates");
assert.ok(supportChat.includes("reply_to_message_id") && supportChat.includes("setReply") && supportChat.includes("touchstart"),
  "Support chat must support swipe-right replies with persisted reply references");
const longPressDelay = supportChat.match(/longPressTimer\s*=\s*setTimeout\(function\s*\(\)\s*\{[\s\S]*?showMessageMenu\(wrap\._m,\s*wrap\);\s*\},\s*(\d+)\);/);
assert.ok(longPressDelay && Number(longPressDelay[1]) >= 400 && Number(longPressDelay[1]) <= 700,
  "Support chat must open message actions on a normal long-press delay");
assert.ok(!supportChat.includes("↩ Reply") && !supportChat.includes("＋ React") && !supportChat.includes("bn-msg-actions"),
  "Message bubbles must not show visible Reply or React action buttons");
assert.ok(supportChat.includes("support_message_reactions") && supportChat.includes("toggleReaction") && supportChat.includes("REACTIONS"),
  "Support chat must support persistent emoji reactions through the long-press menu");
assert.ok(supportChat.includes("Delete for you") && supportChat.includes("Delete for everyone") &&
  supportChat.includes("support_message_user_deletions") && supportChat.includes("deleted_for_everyone_at"),
  "Support chat must offer personal and sender-authorized global message deletion");
assert.ok(supportChat.includes("bn-reply-quote") && supportChat.includes("bn-replying"),
  "Support chat must show quoted messages and a reply composer preview");
const supportDeleteMigration = read("supabase/migrations/20261129234836_support_chat_message_delete_options.sql");
const supportDeletePrivilegeMigration = read("supabase/migrations/20261129235238_restrict_support_chat_trigger_function_execute.sql");
assert.ok(supportDeletePrivilegeMigration.includes("revoke all on function public.update_support_preview_after_global_delete()") &&
  supportDeletePrivilegeMigration.includes("from public, anon, authenticated"),
  "Support chat trigger functions must not be callable through the exposed Data API");
assert.ok(supportDeleteMigration.includes("support_message_user_deletions") &&
  supportDeleteMigration.includes("Message authors may delete their own messages for everyone") &&
  supportDeleteMigration.includes("deleted_for_everyone_by = (select auth.uid())"),
  "Message deletion must separate personal hides from sender-only global deletion");
assert.ok(supportDeleteMigration.includes("Message authors remove deleted private chat attachments") &&
  supportDeleteMigration.includes("support_message_user_deletions_user_conversation_idx"),
  "Deleted attachments must be restricted and personal deletion lookups indexed");

assert.ok(supportChat.includes("createSignedUrl"), "Private attachments must be opened through short-lived signed URLs");
assert.ok(supportChat.includes("mark_support_messages_read"), "Support chat must acknowledge read messages through the protected RPC");
assert.ok(vendor.includes('src="support-chat.js?v=') && vendor.includes('id="support-tab"'), "Partner dashboard must load the replacement support chat and expose its support tab");

const supportRepliesMigration = read("supabase/migrations/20261129233637_support_chat_replies_and_reactions.sql");
assert.ok(supportRepliesMigration.includes("reply_to_message_id") && supportRepliesMigration.includes("validate_support_message_reply"),
  "Support replies must be constrained to their original conversation");
assert.ok(supportRepliesMigration.includes("support_message_reactions") && supportRepliesMigration.includes("public.is_founder_mfa()"),
  "Support reactions must use a private table with owner/founder participant policies");
const supportReactionIndexMigration = read("supabase/migrations/20261129233912_index_support_message_reactions_user_id.sql");
assert.ok(supportReactionIndexMigration.includes("support_message_reactions_user_id_idx"),
  "Support reaction user foreign keys must be indexed");


const supportMigration = read("supabase/migrations/20261129205243_private_shop_owner_founder_support_chat.sql");
assert.ok(supportMigration.includes("public.is_founder_mfa()"), "Founder chat access must require the existing MFA helper");
assert.ok(supportMigration.includes("s.profile_id = (select auth.uid())"), "Owner chat access must be scoped to the owning profile");
assert.ok(supportMigration.includes("public.support_messages") && supportMigration.includes("support-chat"), "Support chat messages and private attachment storage must be provisioned");

const subscriptionIntegrityMigration = read("supabase/migrations/20261128090000_harden_subscription_payment_requests.sql");
assert.ok(subscriptionIntegrityMigration.includes("guard_subscription_payment_request_insert"),
  "Subscription requests must be validated server-side");
assert.ok(subscriptionIntegrityMigration.includes("file_size_limit = 5242880"),
  "Subscription proof uploads must have a server-side 5 MB limit");
assert.ok(subscriptionIntegrityMigration.includes("allowed_mime_types"),
  "Subscription proof uploads must have a server-side MIME allowlist");
assert.ok(subscriptionIntegrityMigration.includes("Partners and founders can read platform settings"),
  "Platform bank settings must be limited to partners and founders");
const earlyRenewalMigration = read("supabase/migrations/20270101110000_allow_early_subscription_renewal.sql");
assert.ok(earlyRenewalMigration.includes("interval '5 days'") && earlyRenewalMigration.includes("final 5 days"),
  "Active shops must be allowed to submit renewal proof only during their final five days");
assert.ok(earlyRenewalMigration.includes("greatest(coalesce(v_current_expiry, now()), now()) + interval '30 days'"),
  "Early renewal must preserve remaining subscription time and add 30 days after current expiry");
assert.ok(vendor.includes("subscription-renewal-banner") && vendor.includes("subscription-renewal-open-btn"),
  "Active shops must see an early-renewal prompt without losing dashboard access");
assert.ok(!vendor.includes('db.from("stores").update({ status: "pending_approval"'),
  "Submitting renewal proof must not hide an active shop while payment is reviewed");
const storeGuardMigration = read("supabase/migrations/20270101090000_guard_vendor_store_subscription_fields.sql");
assert.ok(storeGuardMigration.includes("guard_store_owner_subscription_fields") && storeGuardMigration.includes("BEFORE INSERT OR UPDATE ON public.stores"),
  "Store owners must not bypass founder-controlled subscription and moderation fields");
assert.ok(storeGuardMigration.includes("NEW.subscription_expires_at IS DISTINCT FROM OLD.subscription_expires_at") && storeGuardMigration.includes("NEW.is_hidden IS DISTINCT FROM OLD.is_hidden"),
  "Store owners must not extend subscriptions or override moderation");
assert.ok(storeGuardMigration.includes("NEW.profile_id IS DISTINCT FROM OLD.profile_id") && storeGuardMigration.includes("NEW.status IS DISTINCT FROM 'pending_approval'"),
  "Store ownership must remain immutable and only pending payment requests may enter review");
assert.ok(vendor.includes('db.from("booking_items").select("item_title,quantity,unit_price,line_total")'), "Owner scanner must load itemised orders");
assert.ok(vendor.includes('db.from("store_bank_details")'));
assert.ok(!vendor.includes('db.from("stores").update({\n          bank_name'));
assert.ok(vendor.includes("Reserved for you · Accept to confirm the assignment"));
assert.ok(vendor.includes('text: "Record no-show"') && vendor.includes('appointmentEnd < new Date()'), "Shops may record a no-show only after the appointment duration and a grace period");
assert.ok(vendor.includes('st !== "NO_SHOW"'), "A recorded no-show must not continue showing confirm, complete or payment actions as if still active");
assert.ok(vendor.includes('status !== "CANCELLED" && status !== "NO_SHOW"') && vendor.includes('text: "Record no-show"'), "Booking search must also allow shops to record overdue no-shows without showing active actions afterward");
assert.ok(read("supabase/migrations/20270101120000_record_customer_no_shows.sql").includes("NEW.no_show_at := now()") && read("supabase/migrations/20270101120000_record_customer_no_shows.sql").includes("NEW.no_show_by := auth.uid()"), "No-show records must include a database-owned timestamp and authenticated actor");
assert.ok(vendor.includes('does not automatically block or penalise the customer'), "No-show records must not automatically punish customers");
const noShowMigration = read("supabase/migrations/20270101120000_record_customer_no_shows.sql");
assert.ok(noShowMigration.includes("no_show_at timestamptz") && noShowMigration.includes("no_show_by uuid"), "No-show records must be auditable in the database");
assert.ok(noShowMigration.includes("does not automatically restrict the customer"), "No-show audit fields must explicitly avoid customer penalties");
assert.ok(noShowMigration.includes("OLD.appointment_at + make_interval") && noShowMigration.includes("15-minute grace period"), "The database must enforce appointment duration plus a 15-minute no-show grace period");
assert.ok(noShowMigration.includes("NEW.no_show_by := auth.uid()") && noShowMigration.includes("auth.uid() IS NULL"), "No-show records must be attributed to the authenticated shop account by the database");
assert.ok(noShowMigration.includes("NEW.no_show_at := now()"), "No-show audit timestamps must be assigned by the database, not the client");
assert.ok(vendor.includes("available.length + reservedForMe.length"));

assert.ok(manage.includes('e.key === "ArrowRight"'));
assert.ok(manage.includes("requestedInstant.getTime()"));

const sw = read("sw.js");
assert.ok(sw.includes("CORE_PATHS.has(url.pathname)"));
assert.ok(sw.includes("url.origin + url.pathname"));
assert.ok(sw.includes("await cache.put(cacheKey, response.clone())"));
assert.ok(!/event\.waitUntil\(caches\.open\(CACHE\)/.test(sw));

const tutorial = read("tutorial.js");
assert.ok(tutorial.includes("#bn-tutorial-spot") && tutorial.includes("scrollIntoView"), "Tutorial must spotlight and scroll to real controls");
assert.ok(tutorial.includes("#customer-menu-toggle") && tutorial.includes("#customer-drawer") && tutorial.includes("customer-drawer-backdrop"), "Customer tutorial must open and explain the navigation drawer");
assert.ok(tutorial.includes("toggle.click()") && tutorial.includes("close.click()"), "Tutorial must use real drawer controls to keep menu state and ARIA state synchronized");
assert.ok(read("store.html").includes('<script src="tutorial.js" defer></script>'), "Shop booking page must load the interactive customer tutorial");
assert.ok(read("account.html").includes('<script src="tutorial.js" defer></script>'), "Customer account page must load the interactive tutorial");
assert.ok(tutorial.includes("#customer-profile-form") && tutorial.includes("#customer-claim-form"), "Customer account tutorial must cover profile editing and guest booking linking");
assert.ok(tutorial.includes("#services-menu-box") && tutorial.includes("#confirm-booking-btn"), "Shop tutorial must cover the real service menu and booking confirmation controls");
assert.ok(store.includes("getPendingBookingReference") && store.includes("booknow_pending_booking_v1_"), "Customer booking attempts must reuse a stable reference after uncertain network failures");
assert.ok(store.includes("alreadyCreatedReceipt") && store.includes('createError.code !== "23505"'), "Duplicate payment references must recover the original booking instead of creating a second one");
assert.ok(store.includes("sessionStorage.removeItem(pendingReference.storageKey)"), "A recovered booking attempt must clear its temporary idempotency reference");
assert.ok(read("customer-account.js").includes("customer-menu-toggle"), "Customer pages must provide a visible accessible drawer toggle");
assert.ok(read("customer-account.js").includes("mailto:mfanarhshange43@gmail.com?subject=BOOK.NOW%20support%20request") && read("customer-account.js").includes("wa.me/27813705158"), "Customer drawer must expose the official BOOK.NOW support email and WhatsApp contact");
assert.ok(tutorial.includes("Contact BOOK.NOW support") && tutorial.includes("WhatsApp BOOK.NOW support"), "Customer walkthrough must explain both platform support routes");
assert.ok(tutorial.includes("Record a no-show") && tutorial.includes("five days and one day before expiry"), "Partner walkthrough must explain no-show recording and subscription reminders");
assert.ok(tutorial.includes("#tab-orders-btn") && tutorial.includes("#tab-support-btn"), "Partner tutorial must cover the real dashboard tabs");
assert.ok(tutorial.includes("#find-btn") && tutorial.includes("#actions"), "Booking management tutorial must cover lookup and booking actions");
assert.ok(tutorial.includes("booknow_tutorial_v2_"), "Interactive tutorial completion must be stored separately from the old text tour");
const serviceWorker = read("sw.js");
assert.ok(serviceWorker.includes('"./tutorial.js"'), "Offline app shell must cache the interactive tutorial script");
assert.ok(/booknow-shell-v44/.test(serviceWorker), "Service-worker cache version must change when core assets change");

for (const page of ["index.html", "manage.html", "store.html", "vendor.html", "account.html"]) {
  assert.ok(read(page).includes("@supabase/supabase-js@2.121.0/dist/umd/supabase.js"), page + " must use the pinned current Supabase browser SDK");
}
for (const fn of ["send-push", "invite-staff", "manage-staff-access"]) {
  const source = read("supabase/functions/" + fn + "/index.ts");
  assert.ok(source.includes('npm:@supabase/supabase-js@2.121.0'), fn + " must pin the Supabase SDK version");
  assert.ok(!source.includes('npm:@supabase/supabase-js@2"'), fn + " must not use a floating Supabase SDK version");
}
const i18n = read("i18n.js");
assert.ok(i18n.includes("Object.prototype.hasOwnProperty.call(D, text)"));

console.log("BOOK.NOW smoke checks passed: " + inlineCount + " inline scripts, shared date helpers, UTF-8 QR, marketplace, Shisanyama, vendor privacy, accessibility and service worker.");
