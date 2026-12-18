import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL") ?? Deno.env.get("SB_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SB_ANON_KEY");
    const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
    const serviceKey = (secretKeys ? JSON.parse(secretKeys)?.default : null) ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const keyId = Deno.env.get("RAZORPAY_KEY_ID");
    const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
    const paymentMode = Deno.env.get("RAZORPAY_MODE") ?? "test";
    if (!url || !anonKey || !serviceKey || !keyId || !keySecret) {
      console.error("create-order: required server secrets are missing");
      return json({ error: "Payment service is not configured" }, 503);
    }
    if (!(["test", "live"].includes(paymentMode)) || !keyId.startsWith(`rzp_${paymentMode}_`)) {
      console.error("create-order: Razorpay key does not match configured mode");
      return json({ error: "Payment service mode is not configured correctly" }, 503);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const authClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    const body = await req.json().catch(() => null);
    const courseId = body?.course_id;
    if (typeof courseId !== "string" || !/^[0-9a-f-]{36}$/i.test(courseId)) {
      return json({ error: "A valid course_id is required" }, 400);
    }

    const [{ data: course, error: courseError }, { data: existing, error: enrollmentError }] = await Promise.all([
      authClient.from("courses").select("id,title,price,is_published").eq("id", courseId).maybeSingle(),
      authClient.from("enrollments").select("id,status").eq("user_id", user.id).eq("course_id", courseId).maybeSingle(),
    ]);
    if (courseError) {
      console.error("create-order: course lookup failed", courseError.message);
      return json({ error: "Could not load course details" }, 500);
    }
    if (!course) return json({ error: "Course not found" }, 404);
    if (course.is_published !== true) return json({ error: "Course is not published" }, 404);
    if (enrollmentError) {
      console.error("create-order: enrollment lookup failed", enrollmentError.message);
      return json({ error: "Could not check course access" }, 500);
    }
    if (existing && existing.status !== "removed") return json({ error: "Already enrolled" }, 409);

    // Confirm that the server can reach enrollments before collecting money.
    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false },
      // Modern sb_secret keys belong in apikey, never Authorization: Bearer.
      ...(serviceKey.startsWith("sb_secret_") ? { global: { fetch: (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        headers.delete("Authorization");
        return fetch(input, { ...init, headers });
      } } } : {}),
    });
    const { error: serverAccessError } = await admin.from("enrollments")
      .select("id").eq("user_id", user.id).eq("course_id", courseId).maybeSingle();
    if (serverAccessError) {
      console.error("create-order: payment enrollment access failed", serverAccessError.code, serverAccessError.message);
      return json({ error: "Checkout is temporarily unavailable. Please try again later." }, 503);
    }

    const amount = Number(course.price);
    if (!Number.isSafeInteger(amount) || amount <= 0) return json({ error: "Course price is invalid" }, 400);
    const receipt = `ss_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`,
      },
      body: JSON.stringify({ amount, currency: "INR", receipt, notes: { course_id: course.id, user_id: user.id } }),
    });
    const order = await rzpRes.json().catch(() => ({}));
    if (!rzpRes.ok) {
      console.error("create-order: Razorpay rejected order", rzpRes.status, order?.error?.code);
      return json({ error: "Razorpay could not create the payment order" }, 502);
    }
    return json({ order_id: order.id, amount: order.amount, currency: order.currency, key_id: keyId, course_title: course.title });
  } catch (error) {
    console.error("create-order failed", error instanceof Error ? error.message : "unknown error");
    return json({ error: "Could not start checkout" }, 500);
  }
});
