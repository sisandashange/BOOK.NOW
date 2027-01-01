(function () {
"use strict";
if(window.__BOOKNOW_TUTORIAL_LOADED__)return;window.__BOOKNOW_TUTORIAL_LOADED__=true;
const page=/vendor\.html$/i.test(location.pathname)?"partner":/manage\.html$/i.test(location.pathname)?"manage":/store\.html$/i.test(location.pathname)?"booking":/account\.html$/i.test(location.pathname)?"account":"customer";
const steps={
customer:[
["Search for a business","#search-input","Search by shop name, service or category. Matching businesses appear below."],
["Category filters",".filter-bar","Choose all spots, barbershops, salons or Shisanyama."],
["Area filter","#area-select","Narrow the marketplace to a town or suburb when area options are available."],
["Sort and open now",".filter-row","Sort loaded shops or show businesses marked as open."],
["Saved shops",".saved-shops-shortcut","Open the businesses you have saved. Use a shop card's heart to save or remove a favourite."],
["Shop cards","#store-grid","Open a business to see its details, services, prices and available booking times."],
["Open the customer menu","#customer-menu-toggle","Touch this Menu button to open the navigation drawer. The drawer slides in with the links explained in the next steps."],
["Customer menu","#customer-drawer","The drawer contains your account, discovery links, booking history, guest booking management, policies and app download."],
["Home","#customer-drawer a[href='index.html']","Return to the marketplace homepage."],
["Find a shop","#customer-drawer a[href='index.html#store-grid']","Jump to the available business list."],
["Saved shops","#customer-drawer a[href='index.html#saved-shops']","Open the shops you have saved."],
["My bookings and history","#customer-drawer a[href='account.html#bookings']","View bookings linked to your signed-in customer account."],
["My profile","#customer-drawer a[href='account.html#profile']","View or update your customer account profile."],
["Manage a guest booking","#customer-drawer a[href='manage.html']","Find a booking made without signing in using its reference and phone number."],
["Privacy policy","#customer-drawer a[href='privacy.html']","Read how BOOK.NOW handles personal information."],
["Terms of use","#customer-drawer a[href='terms.html']","Read the rules for using BOOK.NOW."],
["Contact BOOK.NOW support",'#customer-drawer a[href^="mailto:"]',"Email BOOK.NOW if you need help with a booking, payment or account."],
["WhatsApp BOOK.NOW support",'#customer-drawer a[href^="https://wa.me/27813705158"]',"Open WhatsApp to contact BOOK.NOW support. Include your booking reference when asking about a booking."],
["Partner portal","#customer-drawer a[href='vendor.html']","Open the separate business-owner portal."],
["Get the app","#customer-drawer a[href='apps.html']","See the Android apps and installation instructions."],
["Desktop view","#booknow-view-mode-toggle","Switch the customer website between mobile and desktop layouts."]
],
manage:[
["Booking reference","#ref","Enter the reference exactly as it appears on your booking receipt."],
["Phone number","#phone","Enter the same phone number used when you made the booking."],
["Find my booking","#find-btn","This button looks up the booking using the reference and phone number. The tutorial will not submit it."],
["Booking details","#result","After lookup, review the shop, service or order, date, time, price and payment status."],
["Receipt and QR code","#customer-receipt-card","Keep the receipt. The shop can scan its QR code to find your booking."],
["Booking alerts","#alerts-box","Where available, enable messages for booking updates and reminders."],
["Payment details","#pay-box","If payment is due, use the shop's instructions and booking reference. Pay the business directly."],
["Change or cancel","#actions","These controls appear when booking rules allow. The normal cut-off is two hours before the appointment. Only cancel if you intend to."],
["Refund or store credit","#paid-cancel-options","For eligible paid bookings, choose the offered resolution. The shop handles refunds directly; allow 3–5 working days."],
["Contact the shop","#wa-shop","Where shown, this opens WhatsApp to contact the business."],
["Customer menu","#customer-menu-toggle","Open the customer drawer for your account, booking management and platform support."],
["Customer support","#customer-drawer a[href^='mailto:']","Email BOOK.NOW for help with booking, payment or account problems. Include your booking reference."],
["WhatsApp support",'#customer-drawer a[href^="https://wa.me/27813705158"]',"Message BOOK.NOW support on WhatsApp. Include your booking reference when relevant."]
],
booking:[
["Shop information","#store-hero-box","Check the business name, category, location, opening status and contact options before booking."],
["Search the menu","#store-item-search","Search this shop's services or food menu by name."],
["Services and menu items","#services-menu-box","Compare services or menu items, prices, photos and durations. Tap Book for a service. For Shisanyama, tap Add to order."],
["Your Shisanyama order","#shisa-cart-box","For Shisanyama, review the items and total here. Then choose Reserve seats & order or Order takeaway. This section may not appear for salons or barbers."],
["Booking form","#booking-modal","After choosing a service or opening Shisanyama checkout, this form appears. Enter your name and phone number, and choose a date and time."],
["Choose a worker","#staff-choice-field","If the shop offers staff selection, choose a specific worker or leave Any available worker selected."],
["Date and time","#booking-date, #booking-time","Choose an available appointment date and time. Full, closed or unavailable slots cannot be selected."],
["Party size and takeaway","#party-field, #takeaway-field","Some Shisanyama bookings ask how many people are coming or whether the order is takeaway."],
["Payment method","#pay-method-eft, #pay-method-cash","Choose direct EFT or cash, depending on the options offered by the shop. BOOK.NOW does not hold your payment."],
["Confirm your booking","#confirm-booking-btn","Review all details before confirming. The tutorial will not press this button or create a booking."],
["Customer menu","#customer-menu-toggle","Use the Menu button in the top navigation to open your customer drawer and find your account, saved shops and booking management."],
["Customer drawer","#customer-drawer","The drawer contains account and booking links, policies, app downloads and BOOK.NOW support."],
["Contact BOOK.NOW support",'#customer-drawer a[href^="mailto:"]',"Email BOOK.NOW for booking, payment or account help."],
["WhatsApp BOOK.NOW support",'#customer-drawer a[href^="https://wa.me/27813705158"]',"Open WhatsApp to contact BOOK.NOW support. Include your booking reference."]
],
account:{
guest:[
["Sign in or create an account","#customer-auth-card","Your BOOK.NOW account keeps bookings made while signed in together. An account is optional; you can still book as a guest."],
["Sign in","#customer-auth-form","Use the email address and password for your BOOK.NOW account."],
["Create account",'[data-auth-tab="signup"]',"Choose Create account to register. The form will ask for your name, email and a password."],
["Forgot password","#auth-forgot","Use this if you cannot remember your password. Follow the reset instructions sent to your email."],
["Customer menu","#customer-menu-toggle","Open the customer drawer to return to shops, saved businesses or guest booking management."],
["Customer support","#customer-drawer a[href^='mailto:']","Email BOOK.NOW for help with bookings, payments or account access."],
["WhatsApp support",'#customer-drawer a[href^="https://wa.me/27813705158"]',"Message BOOK.NOW support and include your booking reference if you have one."]
],
signedIn:[
["Account navigation",".account-section-nav","These tabs switch between your bookings, profile and linking a guest booking."],
["My bookings",'[data-account-nav="bookings"]',"Touch My bookings to view bookings made while signed in."],
["Booking history","#bookings","Your signed-in bookings and their current details appear here."],
["My profile",'[data-account-nav="profile"]',"Touch My profile to view and update your contact details."],
["Profile details","#customer-profile-form","Keep your name and optional phone number accurate so shops can contact you."],
["Save profile",'#customer-profile-form button[type="submit"]',"Save your profile changes. The tutorial will not submit the form."],
["Link a guest booking",'[data-account-nav="link-booking"]',"Use this when you made a booking before creating an account or while signed out."],
["Booking reference","#claim-ref","Enter the reference from your guest booking receipt."],
["Booking phone number","#claim-phone","Enter the same phone number used for that guest booking."],
["Link booking",'#customer-claim-form button[type="submit"]',"Submit the reference and phone number to link the matching guest booking to your account. The tutorial will not submit it."],
["Sign out","#customer-signout","Sign out of your customer account on this device."],
["Customer menu","#customer-menu-toggle","Open the customer drawer to return to the marketplace or manage another booking."],
["Customer support",'#customer-drawer a[href^="mailto:"]',"Email BOOK.NOW for help with bookings, payments or account access."],
["WhatsApp support",'#customer-drawer a[href^="https://wa.me/27813705158"]',"Message BOOK.NOW support and include your booking reference if you have one."]
]
},
partner:[
["Partner sign in","#auth-email","Enter the email address for your business account."],
["Password","#auth-password","Enter your password. Keep it private."],
["Register as a partner","#toggle-auth-btn","Switches the form to partner registration. Finish signing in or registering, then reopen Help & tutorial to walk through the live dashboard controls."],
["Your shop","#biz-display-name","The active business name and category appear here."],
["Switch shop","#vendor-select","If your account manages more than one business, choose which shop to manage."],
["Shop photo","#upload-store-photo-btn","Change the photo customers see on the marketplace."],
["Share your shop","#share-shop-btn","Share your public shop link with customers, including through WhatsApp."],
["Booking alerts","#alerts-toggle-btn","Turn booking notifications on or off for this device."],
["Scan receipt","#open-scanner-btn","Open the QR scanner to look up a customer's booking. This tutorial will not start the camera."],
["Add a shop","#open-add-biz-btn","Start adding another business. This tutorial will not open the form."],
["Bookings","#tab-orders-btn","View today's and upcoming bookings, search older bookings and review details."],
["Record a no-show","#orders-list","After the appointment duration and a 15-minute grace period, the shop can record that a customer did not arrive. This keeps an audit record and does not automatically penalise the customer."],
["Calendar","#tab-calendar-btn","See appointments by date and move between weeks."],
["Services and menu","#tab-services-btn","Add and manage services or food items customers can book."],
["Staff","#tab-staff-btn","Add workers, assign services and set weekly availability."],
["Profile and hours","#tab-profile-btn","Update shop details, capacity, opening hours and temporary closure settings."],
["Bank","#tab-bank-btn","Maintain the bank details customers use for direct EFT payment. BOOK.NOW does not hold payments."],
["Settlement","#tab-settlement-btn","Review the settlement information available to your business."],
["Money","#tab-moneystore-btn","Review eligible completed and paid booking revenue records."],
["Share","#tab-share-btn","Find your shop sharing tools and promotional material."],
["Stats","#tab-stats-btn","Review business performance statistics."],
["Support","#tab-support-btn","Contact BOOK.NOW support and review support conversations."],
["Subscription renewal","#subscription-renewal-banner","BOOK.NOW reminds the shop five days and one day before expiry. Submit proof during the final five days. A pending review does not hide an active shop before its current expiry."]
]};
const guide=steps[page],key="booknow_tutorial_v2_"+page;let activeSteps=Array.isArray(guide)?guide:(guide&&guide.guest)||[],i=0,overlay,panel,spot,target=null,focusBack=null;
const css="#bn-tutorial-help{position:fixed;right:14px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:998;border:0;border-radius:999px;background:#0f172a;color:#fff;padding:12px 16px;font-weight:800;font-size:12px;box-shadow:0 8px 25px #0f172a35;cursor:pointer}#bn-tutorial-overlay{position:fixed;inset:0;z-index:9998;display:none;pointer-events:none}#bn-tutorial-shade{position:fixed;inset:0;background:rgba(15,23,42,.68)}#bn-tutorial-spot{position:fixed;z-index:9999;border:3px solid #60a5fa;border-radius:13px;box-shadow:0 0 0 5px #2563eb33,0 0 0 9999px rgba(15,23,42,.68);pointer-events:none;transition:all .18s}#bn-tutorial-panel{position:fixed;z-index:10000;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));width:auto;max-width:460px;margin:auto;background:#fff;color:#0f172a;border:1px solid #dbeafe;border-radius:18px;padding:17px;box-shadow:0 18px 55px #0005;pointer-events:auto}#bn-tutorial-panel .k{font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#2563eb;margin-bottom:7px}#bn-tutorial-panel h2{font-size:18px;line-height:1.25;margin:0 0 7px}#bn-tutorial-panel p{font-size:12px;line-height:1.55;color:#475569;margin:0 0 12px}#bn-tutorial-panel .actions{display:flex;align-items:center;gap:7px}#bn-tutorial-panel button{border:0;border-radius:10px;padding:10px 12px;font-size:11px;font-weight:800;cursor:pointer}#bn-tutorial-panel .skip{background:transparent;color:#64748b;padding-left:0}#bn-tutorial-panel .back{background:#f1f5f9;color:#0f172a}#bn-tutorial-panel .next{background:#2563eb;color:#fff;margin-left:auto}#bn-tutorial-panel .progress{height:4px;background:#e2e8f0;border-radius:9px;overflow:hidden;margin-bottom:12px}#bn-tutorial-panel .progress span{display:block;height:100%;background:#2563eb}";
const st=document.createElement("style");st.textContent=css;document.head.appendChild(st);
function shown(el){if(!el||!el.isConnected)return false;const s=getComputedStyle(el),r=el.getBoundingClientRect();return s.display!=="none"&&s.visibility!=="hidden"&&r.width>0&&r.height>0}
function drawerOpen(){const b=document.getElementById("customer-drawer-backdrop");if(b&&!b.classList.contains("open")){const toggle=document.getElementById("customer-menu-toggle");if(toggle)toggle.click()}}
function drawerClose(){const b=document.getElementById("customer-drawer-backdrop");if(b&&b.classList.contains("open")){const close=b.querySelector(".customer-drawer-close");if(close)close.click();else{const toggle=document.getElementById("customer-menu-toggle");if(toggle)toggle.click()}}}
function find(sel){if(sel==="#customer-drawer"){drawerOpen();return document.querySelector(sel)}if(sel.startsWith("#customer-drawer "))drawerOpen();for(const q of sel.split(",")){const el=document.querySelector(q.trim());if(shown(el))return el}return null}
function place(el){target=el;if(!el){spot.style.display="none";return}el.scrollIntoView({block:"center",inline:"nearest",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});requestAnimationFrame(()=>{const r=el.getBoundingClientRect(),p=5;spot.style.display="block";spot.style.left=Math.max(3,r.left-p)+"px";spot.style.top=Math.max(3,r.top-p)+"px";spot.style.width=Math.min(innerWidth-6,r.width+p*2)+"px";spot.style.height=Math.min(innerHeight-6,r.height+p*2)+"px"})}
function render(){const s=activeSteps[i];panel.querySelector(".k").textContent=(page==="partner"?"Partner Portal":page==="manage"?"Booking management":page==="account"?"Customer account":"BOOK.NOW") +" · "+(i+1)+" of "+activeSteps.length;panel.querySelector("h2").textContent=s[0];panel.querySelector("p").textContent=s[2];panel.querySelector(".progress span").style.width=((i+1)/activeSteps.length*100)+"%";panel.querySelector(".back").style.visibility=i===0?"hidden":"visible";panel.querySelector(".next").textContent=i===activeSteps.length-1?"Finish":"Next";place(find(s[1]))}
function close(mark){overlay.style.display="none";drawerClose();if(mark)try{localStorage.setItem(key,"done")}catch(_){}if(focusBack&&focusBack.isConnected)focusBack.focus()}
function advance(){if(i<activeSteps.length-1){i++;render()}else close(true)}
function start(){focusBack=document.activeElement;activeSteps=page==="partner"?(shown(document.getElementById("dashboard-screen"))?guide.slice(3):guide.slice(0,3)):page==="account"?(shown(document.getElementById("customer-account-content"))?guide.signedIn:guide.guest):guide;i=0;overlay.style.display="block";render();panel.querySelector(".next").focus()}
function init(){const help=document.createElement("button");help.id="bn-tutorial-help";help.type="button";help.textContent=page==="partner"?"Help & tutorial":page==="account"?"Account help":"How BOOK.NOW works";help.addEventListener("click",start);document.body.appendChild(help);overlay=document.createElement("div");overlay.id="bn-tutorial-overlay";overlay.innerHTML='<div id="bn-tutorial-shade"></div><div id="bn-tutorial-spot"></div><section id="bn-tutorial-panel" role="dialog" aria-live="polite"><div class="k"></div><div class="progress"><span></span></div><h2></h2><p></p><div class="actions"><button class="skip" type="button">Skip</button><button class="back" type="button">Back</button><button class="next" type="button">Next</button></div></section>';document.body.appendChild(overlay);panel=overlay.querySelector("#bn-tutorial-panel");spot=overlay.querySelector("#bn-tutorial-spot");panel.querySelector(".skip").onclick=()=>close(true);panel.querySelector(".back").onclick=()=>{if(i){i--;render()}};panel.querySelector(".next").onclick=advance;document.addEventListener("keydown",e=>{if(overlay.style.display!=="block")return;if(e.key==="Escape")close(true);if(e.key==="ArrowRight")advance();if(e.key==="ArrowLeft"&&i){i--;render()}});window.addEventListener("resize",()=>{if(overlay.style.display==="block")place(target)});window.addEventListener("scroll",()=>{if(overlay.style.display==="block"&&target)place(target)},true);let seen=false;try{seen=localStorage.getItem(key)==="done"}catch(_){}if(!seen)setTimeout(start,1100)}
function boot(){if(!guide)return;if((page==="customer"||page==="account")&&!document.getElementById("customer-drawer-backdrop")){setTimeout(boot,250);return}init()}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();
})();