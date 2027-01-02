import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const allowedOrigins = new Set(["https://getbooknow.co.za","https://www.getbooknow.co.za"]);
function cors(origin: string | null) {
  const allowed = origin && allowedOrigins.has(origin) ? origin : "https://getbooknow.co.za";
  return { "Access-Control-Allow-Origin": allowed, "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
}
function reply(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });
}
function readKey(mapName: string, legacyName: string): string | null {
  const raw = Deno.env.get(mapName);
  if (raw) { try { const parsed = JSON.parse(raw); if (typeof parsed?.default === "string" && parsed.default) return parsed.default; } catch { return raw; } }
  return Deno.env.get(legacyName) || null;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405, origin);
  if (origin && !allowedOrigins.has(origin)) return reply({ error: "Origin not allowed." }, 403, origin);
  try {
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.replace(/^Bearer\\s+/i, "");
    if (!token || token === authorization) return reply({ error: "Sign in is required." }, 401, origin);
    const url = Deno.env.get("SUPABASE_URL");
    const publishableKey = readKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
    const secretKey = readKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !publishableKey || !secretKey) return reply({ error: "Staff schedule saving is not configured." }, 500, origin);

    const caller = createClient(url, publishableKey, { auth: { autoRefreshToken: false, persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    const admin = createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: authData, error: authError } = await caller.auth.getUser(token);
    if (authError || !authData.user) return reply({ error: "Your session is invalid. Please sign in again." }, 401, origin);

    const body = await req.json();
    const storeId = String(body?.store_id || "");
    const staffId = String(body?.staff_id || "");
    const schedule = body?.schedule;
    if (!storeId || !staffId || !Array.isArray(schedule) || schedule.length !== 7) return reply({ error: "A complete seven-day schedule is required." }, 400, origin);

    const { data: store, error: storeError } = await caller.from("stores").select("id").eq("id", storeId).eq("profile_id", authData.user.id).maybeSingle();
    if (storeError || !store) return reply({ error: "You do not own this business." }, 403, origin);
    const { data: staff, error: staffError } = await caller.from("staff_members").select("id").eq("id", staffId).eq("store_id", storeId).maybeSingle();
    if (staffError || !staff) return reply({ error: "This staff member does not belong to your shop." }, 404, origin);

    const days = new Set<number>();
    for (const row of schedule) {
      const day = Number(row?.day_of_week);
      const working = row?.is_working === true;
      if (!Number.isInteger(day) || day < 0 || day > 6 || days.has(day)) return reply({ error: "The weekly schedule contains an invalid or repeated day." }, 400, origin);
      days.add(day);
      if (working) {
        const start = String(row?.start_time || ""), end = String(row?.end_time || "");
        if (!/^([01]\\d|2[0-3]):[0-5]\\d$/.test(start) || !/^([01]\\d|2[0-3]):[0-5]\\d$/.test(end) || start >= end) return reply({ error: "Each working day needs valid start and finish times." }, 400, origin);
      }
    }
    const rows = schedule.map((row: Record<string, unknown>) => ({
      staff_id: staffId,
      day_of_week: Number(row.day_of_week),
      is_working: row.is_working === true,
      start_time: row.is_working === true ? String(row.start_time) : null,
      end_time: row.is_working === true ? String(row.end_time) : null
    }));
    const { error: saveError } = await admin.from("staff_working_hours").upsert(rows, { onConflict: "staff_id,day_of_week" });
    if (saveError) {
      console.error("staff schedule upsert failed", saveError);
      return reply({ error: "Could not save the weekly schedule. Please try again." }, 500, origin);
    }
    return reply({ success: true }, 200, origin);
  } catch (error) {
    console.error("save-staff-working-hours error", error);
    return reply({ error: "Weekly working hours could not be saved." }, 500, origin);
  }
});
