(function () {
  "use strict";
  if (window.__BOOKNOW_TUTORIAL_LOADED__) return;
  window.__BOOKNOW_TUTORIAL_LOADED__ = true;

  const page = /vendor\.html$/i.test(location.pathname) ? "partner"
    : /manage\.html$/i.test(location.pathname) ? "manage" : "customer";
  const guides = {
    partner: {
      title: "Welcome to the Partner Portal",
      intro: "Take a quick tour of the tools that help you run your shop and manage bookings.",
      steps: [
        ["Sign in securely", "Use the account created for your business. Keep your login details private. If you manage more than one shop, check that the correct shop is selected."],
        ["Your shop profile", "Add a clear shop name, category, description, contact details, address and photos. Accurate details help customers recognise your business and find the right location."],
        ["Opening hours", "Set the days and hours you trade, including closing times and days off. Keep these updated so customers do not request times when you are closed."],
        ["Services and prices", "Add each service or menu item with a clear name, price and duration where applicable. Update prices when they change so customers know what to expect."],
        ["Capacity and time slots", "Set how many bookings you can accept in a time slot. For Shisanyama, manage seat/guest capacity and food orders so a slot closes when its capacity is reached."],
        ["Bookings", "Open the Bookings tab to review customer details, appointment times, payment status and references. Confirm, complete or manage bookings using the available actions."],
        ["Calendar and staff", "Use Calendar to see appointments by date. If staff management is enabled for your shop, assign staff and keep their availability accurate."],
        ["Shisanyama orders and takeaway", "Review the food order lines and guest count on each reservation. Check whether an order is takeaway before preparing it."],
        ["QR receipts and arrival", "Customers keep their booking receipt and QR code. Use the scanner in the Partner Portal to find and verify a booking when the customer arrives."],
        ["Payments, revenue and cancellations", "Check payment details and your revenue records. Customers pay your shop directly. For paid cancellations, review the customer's refund or store-credit request and only mark it completed after you have actually refunded or issued the credit."],
        ["Subscription and support", "Keep your subscription current. Renewal proof is reviewed by the BOOK.NOW team; an active shop remains visible until its current expiry date. Contact support from the portal if you need help."]
      ]
    },
    customer: {
      title: "Welcome to BOOK.NOW",
      intro: "Here is how to find a business and make a booking.",
      steps: [
        ["Find a shop", "Browse the available salons, barbershops and Shisanyama spots on the home page. Open a shop card to see its details."],
        ["Search and filter", "Use search, category filters and location options to narrow down the businesses. Check the address and contact details before booking."],
        ["Check services and prices", "Review the services, menu items, prices, opening hours and shop information. Availability depends on the times and capacity set by the shop."],
        ["Choose your booking", "Select the service or Shisanyama items, choose a date and available time, and enter the requested customer details. For Shisanyama, enter the number of guests and choose takeaway if offered."],
        ["Payment", "Follow the payment instructions shown for that shop. BOOK.NOW does not hold your payment; pay the business directly using its accepted method and use your booking reference where requested."],
        ["Your receipt and QR code", "Keep your booking reference and receipt. The QR code is shown on your receipt for the shop to scan when you arrive."],
        ["Manage your booking", "Use Manage booking with your payment reference and the phone number used when booking. You can view details, get alerts, or change/cancel when the booking's rules allow it."],
        ["Cancellations and paid bookings", "You can change or cancel up to the cut-off shown on your booking. If a paid booking offers a refund or store credit choice, select the option you want. The shop handles the refund or credit directly; refunds are expected within 3–5 working days."],
        ["Reviews and alerts", "Where available, turn on booking alerts and leave a review after your visit. Keep your phone number correct so the shop can contact you about your booking."]
      ]
    },
    manage: {
      title: "Managing your booking",
      intro: "This page lets you look up and manage an existing BOOK.NOW booking.",
      steps: [
        ["Find your booking", "Enter the booking/payment reference exactly as shown on your receipt and the phone number used when making the booking."],
        ["Check the details", "After the booking is found, check the shop, service or food order, appointment date and time, guest count, price and payment status."],
        ["Keep your receipt", "The receipt contains your booking reference and QR code. Show the QR code to the shop when you arrive."],
        ["Payment and alerts", "If payment is still due, use the shop's displayed payment instructions and include the correct reference. You can enable alerts when that option is available."],
        ["Change or cancel", "Use the available change or cancel controls before the stated cut-off, normally two hours before the appointment. Follow the confirmation prompts carefully."],
        ["Refund or store credit", "For a paid booking, choose the resolution offered when cancelling. The shop processes refunds directly within 3–5 working days or issues store credit. BOOK.NOW does not transfer or hold the payment."],
        ["Reviews", "After a completed visit, you may be able to rate the shop and leave a review. Keep comments respectful and relevant."]
      ]
    }
  };
  const guide = guides[page];
  const key = "booknow_tutorial_v1_" + page;
  let index = 0;
  let overlay, card, helpButton;

  const style = document.createElement("style");
  style.textContent = `
    #bn-tutorial-help{position:fixed;right:16px;bottom:18px;z-index:998;border:0;border-radius:999px;background:#0f172a;color:#fff;padding:12px 16px;font-family:inherit;font-weight:700;font-size:12px;line-height:1.2;box-shadow:0 8px 25px #0f172a35;cursor:pointer}
    #bn-tutorial-overlay{position:fixed;inset:0;z-index:9998;background:rgba(15,23,42,.58);display:none;align-items:center;justify-content:center;padding:18px}
    #bn-tutorial-card{width:min(100%,440px);max-height:min(82vh,650px);overflow:auto;background:#fff;color:#0f172a;border-radius:22px;padding:22px;box-shadow:0 25px 70px #0004;font-family:inherit}
    #bn-tutorial-card .bn-kicker{font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#2563eb;margin-bottom:8px}
    #bn-tutorial-card h2{font-size:21px;line-height:1.25;margin:0 0 9px}
    #bn-tutorial-card p{font-size:13px;line-height:1.65;color:#475569;margin:0 0 16px}
    #bn-tutorial-card .bn-progress{height:5px;background:#e2e8f0;border-radius:9px;overflow:hidden;margin:0 0 17px}
    #bn-tutorial-card .bn-progress span{display:block;height:100%;background:#2563eb;transition:width .2s}
    #bn-tutorial-card .bn-actions{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}
    #bn-tutorial-card button{border:0;border-radius:10px;padding:11px 14px;font-size:12px;font-weight:800;cursor:pointer}
    #bn-tutorial-card .bn-secondary{background:#f1f5f9;color:#0f172a}
    #bn-tutorial-card .bn-primary{background:#2563eb;color:#fff;margin-left:auto}
    #bn-tutorial-card .bn-skip{background:transparent;color:#64748b;padding-left:0}
    #bn-tutorial-card button:focus-visible,#bn-tutorial-help:focus-visible{outline:3px solid #60a5fa;outline-offset:3px}
    @media(prefers-reduced-motion:no-preference){#bn-tutorial-card{animation:bnTutorialIn .18s ease-out}@keyframes bnTutorialIn{from{opacity:.7;transform:translateY(8px)}to{opacity:1;transform:none}}}
  `;
  document.head.appendChild(style);

  function build() {
    helpButton = document.createElement("button");
    helpButton.id = "bn-tutorial-help";
    helpButton.type = "button";
    helpButton.textContent = page === "partner" ? "Help & tutorial" : "How BOOK.NOW works";
    helpButton.addEventListener("click", start);
    document.body.appendChild(helpButton);

    overlay = document.createElement("div");
    overlay.id = "bn-tutorial-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "bn-tutorial-heading");
    overlay.innerHTML = `
      <section id="bn-tutorial-card">
        <div class="bn-kicker" id="bn-tutorial-kicker"></div>
        <div class="bn-progress"><span id="bn-tutorial-progress"></span></div>
        <h2 id="bn-tutorial-heading"></h2>
        <p id="bn-tutorial-copy"></p>
        <div class="bn-actions">
          <button type="button" class="bn-skip" id="bn-tutorial-skip">Skip tutorial</button>
          <button type="button" class="bn-secondary" id="bn-tutorial-back">Back</button>
          <button type="button" class="bn-primary" id="bn-tutorial-next">Next</button>
        </div>
      </section>`;
    document.body.appendChild(overlay);
    card = overlay.querySelector("#bn-tutorial-card");
    overlay.addEventListener("click", e => { if (e.target === overlay) close(true); });
    overlay.querySelector("#bn-tutorial-skip").addEventListener("click", () => close(true));
    overlay.querySelector("#bn-tutorial-back").addEventListener("click", () => { if (index > 0) { index--; render(); } });
    overlay.querySelector("#bn-tutorial-next").addEventListener("click", () => {
      if (index < guide.steps.length - 1) { index++; render(); }
      else close(true);
    });
    document.addEventListener("keydown", e => {
      if (overlay.style.display !== "flex") return;
      if (e.key === "Escape") close(true);
      if (e.key === "ArrowRight" && index < guide.steps.length - 1) { index++; render(); }
      if (e.key === "ArrowLeft" && index > 0) { index--; render(); }
    });
  }
  function render() {
    const [heading, copy] = guide.steps[index];
    overlay.querySelector("#bn-tutorial-kicker").textContent = guide.title + " · Step " + (index + 1) + " of " + guide.steps.length;
    overlay.querySelector("#bn-tutorial-heading").textContent = heading;
    overlay.querySelector("#bn-tutorial-copy").textContent = copy;
    overlay.querySelector("#bn-tutorial-progress").style.width = ((index + 1) / guide.steps.length * 100) + "%";
    overlay.querySelector("#bn-tutorial-back").style.visibility = index === 0 ? "hidden" : "visible";
    overlay.querySelector("#bn-tutorial-next").textContent = index === guide.steps.length - 1 ? "Finish" : "Next";
  }
  function start() {
    index = 0;
    render();
    overlay.style.display = "flex";
    overlay.querySelector("#bn-tutorial-next").focus();
  }
  function close(markComplete) {
    overlay.style.display = "none";
    if (markComplete) {
      try { localStorage.setItem(key, "done"); } catch (_) {}
    }
    helpButton.focus();
  }
  function init() {
    build();
    let seen = false;
    try { seen = localStorage.getItem(key) === "done"; } catch (_) {}
    if (!seen) window.setTimeout(start, 900);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();