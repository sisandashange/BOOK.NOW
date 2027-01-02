import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, service, { auth: { persistSession: false } });
  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "init-upload" || action === "finish-upload") {
      const ref = String(body.payment_ref || "").trim().toUpperCase();
      const phone = String(body.phone || "").trim();
      if (!ref || phone.replace(/\D/g, "").length < 9) return json(400, { error: "Enter the booking reference and phone number used for the booking." });

      // Reuse the existing guest booking verification/throttle RPC.
      const { data: expiry, error: verifyError } = await admin.rpc("get_booking_payment_expiry", { p_ref: ref, p_phone: phone });
      if (verifyError || expiry == null) return json(403, { error: "Booking reference or phone number could not be verified." });

      const { data: booking, error: bookingError } = await admin.from("bookings")
        .select("id,store_id,payment_method,payment_status,payment_proof_status")
        .eq("payment_ref", ref).maybeSingle();
      if (bookingError || !booking) return json(404, { error: "Booking not found." });
      if (String(booking.payment_method || "").toUpperCase() !== "EFT") return json(400, { error: "Proof upload is only available for EFT bookings." });
      if (String(booking.payment_status || "").toUpperCase() === "PAID") return json(409, { error: "This booking is already marked as paid." });

      if (action === "init-upload") {
        const mime = String(body.mime_type || "");
        const size = Number(body.size || 0);
        const extByMime: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
        if (!extByMime[mime] || !Number.isFinite(size) || size <= 0 || size > 5242880) return json(400, { error: "Upload a JPG, PNG, WebP or PDF file no larger than 5 MB." });
        const path = booking.id + "/" + crypto.randomUUID() + "." + extByMime[mime];
        const { data, error } = await admin.storage.from("booking-payment-proofs").createSignedUploadUrl(path);
        if (error || !data) return json(500, { error: "Could not prepare a secure upload." });
        return json(200, { path, token: data.token });
      }

      const path = String(body.path || "");
      if (!path.startsWith(booking.id + "/") || path.includes("..")) return json(400, { error: "Invalid upload reference." });
      const { data: objects, error: listError } = await admin.storage.from("booking-payment-proofs").list(booking.id, { search: path.split("/").pop(), limit: 5 });
      if (listError || !objects?.some((o: { name: string }) => booking.id + "/" + o.name === path)) return json(400, { error: "The uploaded proof could not be found. Please try again." });
      const { error: saveError } = await admin.from("bookings").update({
        payment_proof_path: path,
        payment_proof_uploaded_at: new Date().toISOString(),
        payment_proof_status: "PENDING",
        payment_proof_rejection_note: null,
        payment_proof_reviewed_at: null,
        payment_proof_reviewed_by: null,
      }).eq("id", booking.id).eq("store_id", booking.store_id);
      if (saveError) return json(500, { error: "The proof uploaded but could not be attached to the booking. Contact the shop." });
      return json(200, { success: true });
    }

    const auth = req.headers.get("Authorization") || "";
    if (!auth.startsWith("Bearer ")) return json(401, { error: "Partner sign-in required." });
    const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    const user = userData?.user;
    if (userError || !user) return json(401, { error: "Partner sign-in required." });

    const bookingId = String(body.booking_id || "");
    if (!bookingId) return json(400, { error: "Booking is required." });
    const { data: booking, error: bookingError } = await admin.from("bookings")
      .select("id,store_id,payment_proof_path,payment_status")
      .eq("id", bookingId).maybeSingle();
    if (bookingError || !booking?.payment_proof_path) return json(404, { error: "No proof is attached to this booking." });
    const { data: store, error: storeError } = await admin.from("stores")
      .select("id").eq("id", booking.store_id).eq("profile_id", user.id).maybeSingle();
    if (storeError || !store) return json(403, { error: "Only the shop owner can access this proof." });

    if (action === "view") {
      const { data, error } = await admin.storage.from("booking-payment-proofs").createSignedUrl(booking.payment_proof_path, 60);
      if (error || !data?.signedUrl) return json(500, { error: "Could not open the proof." });
      return json(200, { url: data.signedUrl });
    }
    if (action === "approve") {
      if (String(booking.payment_status || "").toUpperCase() === "PAID") return json(409, { error: "This booking is already paid." });
      const { error } = await admin.from("bookings").update({
        payment_status: "PAID", payment_proof_status: "APPROVED",
        payment_proof_reviewed_at: new Date().toISOString(), payment_proof_reviewed_by: user.id,
        payment_proof_rejection_note: null
      }).eq("id", booking.id).eq("store_id", store.id);
      if (error) return json(500, { error: "Could not confirm payment." });
      return json(200, { success: true });
    }
    if (action === "reject") {
      const note = String(body.note || "").trim().slice(0, 300);
      if (!note) return json(400, { error: "Give the customer a reason so they can replace the proof." });
      const { error } = await admin.from("bookings").update({
        payment_proof_status: "REJECTED", payment_proof_rejection_note: note,
        payment_proof_reviewed_at: new Date().toISOString(), payment_proof_reviewed_by: user.id
      }).eq("id", booking.id).eq("store_id", store.id);
      if (error) return json(500, { error: "Could not reject the proof." });
      return json(200, { success: true });
    }
    return json(400, { error: "Unknown action." });
  } catch (error) {
    console.error("booking-payment-proof:", error);
    return json(500, { error: "Unexpected payment-proof error." });
  }
});
