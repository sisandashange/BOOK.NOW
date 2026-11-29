"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("node:assert/strict");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const nav = read("customer-account.js");
const css = read("customer-account.css");
const account = read("account.html");
const migration = read("supabase/migrations/20261124003016_optional_customer_accounts.sql");
const favoritesMigration = read("supabase/migrations/20261124010959_customer_favorite_stores.sql");
const receiptMigration = read("supabase/migrations/20261124100000_customer_booking_receipts.sql");
const store = read("store.html");
const index = read("index.html");

assert.ok(nav.includes("touchstart") && nav.includes("touchend") && nav.includes("dx > 0") && !nav.includes("touchStart.x <= 26"), "Drawer must open with a right swipe starting anywhere on the page");
assert.ok(!nav.includes("customer-menu-trigger") && !nav.includes("ph-list"), "Drawer must not depend on a visible hamburger button");
assert.ok(nav.includes('href="apps.html"') && nav.includes('href="vendor.html"'), "Get the app and Partner Portal must be available inside the drawer");
assert.ok(!index.includes("get-app-link") && !index.includes("partner-link"), "Get the app and Partner Portal must not appear in the homepage header");
assert.ok(nav.includes("aria-modal") && nav.includes("Escape"), "Drawer must expose dialog semantics and keyboard close");
assert.ok(nav.includes('href="index.html#saved-shops"') && nav.includes("Saved shops"), "Customer drawer must link to Saved shops");
assert.ok(index.includes("store-favorite") && index.includes("ph-fill ph-heart"), "Shop cards must show a heart save control");
assert.ok(index.includes("FAVORITES_STORAGE_KEY") && index.includes("localStorage"), "Guests must be able to save shops on their device without an account");
assert.ok(index.includes("customer_favorite_stores") && index.includes("refreshFavoriteState"), "Signed-in customer favourites must sync with their account");
assert.ok(index.includes("booknow:customer-ready") && index.includes("loadSavedStores"), "Favourites must load after authentication and populate the Saved shops view");
assert.ok(favoritesMigration.includes("references auth.users(id) on delete cascade") && favoritesMigration.includes("references public.stores(id) on delete cascade"), "Saved shops must be tied to valid customers and shops");
assert.ok(favoritesMigration.includes("enable row level security") && favoritesMigration.includes("auth.uid()") && favoritesMigration.includes("for select") && favoritesMigration.includes("for insert") && favoritesMigration.includes("for delete"), "Saved shop rows must be protected by owner-only RLS");
assert.ok(!favoritesMigration.includes("to anon"), "Guests must not be able to access the private favourites table directly");
assert.ok(nav.includes("list_my_customer_booking_receipts"), "Account page must load private in-app booking receipts through RPC");
assert.ok(account.includes('src="qr.js" defer'), "Account page must render the booking QR code locally");
assert.ok(/FROM public\.bookings\s+WHERE customer_user_id = auth\.uid\(\)/.test(receiptMigration), "Receipt RPC must return only the signed-in customer’s bookings");
assert.ok(receiptMigration.includes("REVOKE ALL ON FUNCTION public.list_my_customer_booking_receipts() FROM PUBLIC, anon"), "Receipt RPC must not be publicly callable");
assert.ok(receiptMigration.includes("booking_items") && receiptMigration.includes("receipt_active"), "Receipt RPC must include saved order lines and active receipt state");
assert.ok(nav.includes("claim_customer_booking"), "Account page must support linking earlier guest bookings");
assert.ok(nav.includes("signUp") && nav.includes("signInWithPassword"), "Optional email/password account registration and login must work");
assert.ok(nav.includes("emailRedirectTo:ACCOUNT_REDIRECT_URL") && nav.includes("redirectTo:ACCOUNT_REDIRECT_URL"), "Email confirmation must return to the customer account page");
assert.ok(account.includes("An account is optional"), "Account page must clearly say registration is optional");
assert.ok(account.includes("Link an earlier guest booking"), "Account page must explain legacy booking linking");
assert.ok(account.includes('data-account-section="profile" hidden') && account.includes('data-account-section="bookings" hidden') && account.includes('data-account-section="link-booking" hidden'), "Profile, booking history and guest-link form must start as separate hidden sections");
assert.ok(account.includes('data-account-nav="bookings"') && account.includes('data-account-nav="profile"') && account.includes('data-account-nav="link-booking"'), "Customer account must provide navigation between individual sections");
assert.ok(nav.includes("showAccountSection") && nav.includes("syncAccountSection") && nav.includes("hashchange"), "Account navigation must show only the selected section and support direct drawer links");
assert.ok(nav.includes('showAccountSection(location.hash.slice(1) || "bookings", false)'), "Opening the account without a section link must default to booking history");

assert.ok(migration.includes("customer_user_id uuid") && migration.includes("REFERENCES auth.users"), "Bookings must support nullable auth ownership");
assert.ok(migration.includes("NEW.customer_user_id := auth.uid()"), "Database must derive booking owner from authenticated session");
assert.ok(migration.includes("customer_user_id = auth.uid()"), "History RPC must restrict records to the signed-in owner");
assert.ok(migration.includes("v_owner <> auth.uid()"), "Claiming must not steal a booking already linked to another account");
assert.ok(migration.includes("GRANT EXECUTE ON FUNCTION public.claim_customer_booking(text, text) TO authenticated"), "Claim RPC must not be available to guests");
assert.ok(!migration.includes("GRANT SELECT ON TABLE public.bookings TO authenticated"), "Customer accounts must not gain broad direct booking table access");
assert.ok(store.includes("customer-account.js") && index.includes("customer-account.js"), "Drawer must load on both marketplace and shop booking pages");
assert.ok(!store.includes("Save receipt as image") && !store.includes("receipt-download"), "Booking confirmation must not save receipt images");
assert.ok(account.includes("customer-password-reset-form"), "Password recovery must provide a form to set a new password");
assert.ok(nav.includes("PASSWORD_RECOVERY") && nav.includes("updateUser({password})"), "Password recovery must update the authenticated user's password");
assert.ok(store.includes('id="customer-name"') && store.includes('id="customer-phone"'), "Guest booking contact fields must remain available");
assert.ok(store.includes('required') && store.includes('Confirm Appointment'), "The existing guest booking form must remain usable without account registration");
assert.ok(read("privacy.html").includes("optional customer account"), "Privacy policy must disclose optional account data");
assert.ok(read("terms.html").includes("Creating a BOOK.NOW customer account is optional"), "Terms must preserve guest checkout as an explicit option");

const manage = read("manage.html");
const sendPush = read("supabase/functions/send-push/index.ts");
assert.ok(nav.includes("oneSignal.login(targetId)") && nav.includes("oneSignal.logout()"), "Customer OneSignal identity must follow authenticated account sign-in and sign-out");
assert.ok(nav.includes("BOOKNOW_IS_CUSTOMER_BOOKING") && nav.includes("list_my_customer_booking_receipts"), "Only bookings owned by the signed-in customer may expose notification controls");
assert.ok(nav.includes("BOOKNOW_ENABLE_CUSTOMER_PUSH") && nav.includes("oneSignal.register()"), "Signed-in customers must be able to enable native OneSignal notifications");
assert.ok(!nav.includes("await oneSignal.onesignalInfo"), "Customer notification registration must use the proven login/register bridge rather than the failing info lookup");
assert.ok(store.includes('display:none;width:100%') && store.includes("BOOKNOW_IS_CUSTOMER_BOOKING"), "Guest booking receipts must not display the notification button");
assert.ok(manage.includes("BOOKNOW_IS_CUSTOMER_BOOKING") && manage.includes("refreshManageAlertsVisibility"), "Manage booking must hide notification controls for guests and unrelated accounts");
assert.ok(sendPush.includes("customer_user_id") && sendPush.includes("include_aliases: { external_id: [customerExternalId] }"), "Customer notifications must target the authenticated OneSignal external ID");
assert.ok(sendPush.includes("Guest bookings do not receive customer notifications"), "Backend must reject customer push delivery for guest bookings");

console.log("Customer account and drawer regression checks passed.");

assert.ok(nav.includes("VIEW_MODE_KEY") && nav.includes("booknow_view_mode_v1"), "Customer view preference must persist on the device");
assert.ok(nav.includes('width=') && nav.includes("booknow-desktop-view"), "Desktop view must request a wide desktop viewport and Median WebView zoom");
assert.ok(nav.includes("applyViewMode(desktopView ? \"mobile\" : \"desktop\", true)"), "Customers must be able to switch between desktop and mobile view");
assert.ok(nav.includes('href="index.html#saved-shops"'), "Existing saved shops drawer link must remain available");

assert.ok(nav.includes("median.webview.setZoom") && nav.includes("median_library_ready"), "Desktop mode must use Median native WebView zoom when the bridge is ready");
assert.ok(nav.includes("Math.min(1, screenWidth / desktopViewportWidth)"), "Desktop zoom must fit the wide page to the device screen");

assert.ok(account.includes('id="profile-avatar"') && account.includes('id="profile-display-name"'), "Profile must show a clear customer identity header");
assert.ok(nav.includes('$("profile-avatar").textContent=nameInitials(profileName||user.email)'), "Profile identity must reflect the signed-in customer");
assert.ok(nav.includes('$("profile-display-name").textContent=full_name'), "Saved profile name must refresh the visible identity header");
assert.ok(account.includes("Your email address is used to sign in and cannot be changed here."), "Profile must explain why the sign-in email is read-only");
assert.ok(account.includes('id="customer-signout"') && account.includes("End your BOOK.NOW session on this device."), "Profile must retain an explicit sign-out action");

assert.ok(account.includes('class="customer-auth-card"') && account.includes('id="auth-heading"'), "Customer authentication must use the redesigned dedicated auth card");
assert.ok(account.includes('id="auth-description"') && account.includes('class="auth-tabs"'), "Sign-in and registration must have clear distinct screen headings and tabs");
assert.ok(nav.includes('$("auth-heading").textContent=signup?"Create your account":"Welcome back"'), "Switching auth tabs must update the heading");
assert.ok(nav.includes('$("auth-password").autocomplete=signup?"new-password":"current-password"'), "Password autocomplete must match sign-in versus registration");
assert.ok(account.includes('id="auth-forgot"') && account.includes('id="customer-password-reset-form"'), "Password reset entry and form must remain available");
assert.ok(account.includes("You can also continue booking as a guest."), "Guest booking must remain available from registration");
assert.ok(nav.includes('id="customer-drawer-badge"') && nav.includes('badge.hidden = !session'), "Only signed-in customer accounts must display the blue registered-account badge in the side menu");
assert.ok(nav.includes('aria-label="Registered BOOK.NOW account"'), "The customer account badge must have an accessible label");
assert.ok(nav.includes('viewBox="0 0 24 24"') && nav.includes('fill="currentColor"') && !nav.includes('<circle cx="10" cy="10" r="9"'), "The customer badge must use the scalloped blue verified-seal shape rather than a plain circle");
assert.ok(css.includes(".customer-account-badge") , "The registered-account badge must have dedicated styling");

assert.ok(nav.includes("let bookingRenderPromise = null") && nav.includes("if (bookingRenderPromise) return bookingRenderPromise"), "Concurrent customer receipt refreshes must share one in-flight request");
assert.ok(nav.includes("let bookingsLoaded = false") && nav.includes("if(!bookingsLoaded) list.innerHTML"), "Refreshing existing booking history must not replace it with a loading flash");
assert.ok(nav.includes('document.addEventListener("visibilitychange"') && !nav.includes('window.addEventListener("focus", () => {'), "Booking history must refresh only after a real background-to-foreground return, not initial focus");
assert.ok(nav.includes("const initialUserId = currentSession?.user?.id || null") && nav.includes('if(!userChanged && event!=="USER_UPDATED") return'), "Supabase INITIAL_SESSION and token refresh events must not trigger a second initial booking-history load");
