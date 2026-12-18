import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

async function validSignature(orderId: string, paymentId: string, signature: string, secret: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(`${orderId}|${paymentId}`));
  const expected = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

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
      console.error("verify-payment: required server secrets are missing");
      return json({ error: "Payment service is not configured" }, 503);
    }
    if (!(["test", "live"].includes(paymentMode)) || !keyId.startsWith(`rzp_${paymentMode}_`)) {
      console.error("verify-payment: Razorpay key does not match configured mode");
      return json({ error: "Payment service mode is not configured correctly" }, 503);
    }
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const authClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    const body = await req.json().catch(() => null);
    const orderId = body?.razorpay_order_id;
    const paymentId = body?.razorpay_payment_id;
    const signature = body?.razorpay_signature;
    const courseId = body?.course_id;
    if (![paymentId, courseId].every((value) => typeof value === "string" && value.length > 0) ||
      (orderId && typeof orderId !== "string") || (signature && typeof signature !== "string") ||
      (!!signature !== !!orderId)) {
      return json({ error: "A payment ID and course are required; order ID and signature must be supplied together" }, 400);
    }
    if (signature && !await validSignature(orderId, paymentId, signature, keySecret)) {
      return json({ error: "Payment signature is invalid" }, 400);
    }

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false },
      // Modern sb_secret keys belong in apikey, never Authorization: Bearer.
      ...(serviceKey.startsWith("sb_secret_") ? { global: { fetch: (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        headers.delete("Authorization");
        return fetch(input, { ...init, headers });
      } } } : {}),
    });
    const { data: course, error: courseError } = await authClient
      .from("courses").select("id,price,is_published").eq("id", courseId).maybeSingle();
    if (courseError) {
      console.error("verify-payment: course lookup failed", courseError.message);
      return json({ error: "Could not load course details" }, 500);
    }
    if (!course || !course.is_published) return json({ error: "Course is unavailable" }, 404);

    const paymentRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}` },
    });
    if (!paymentRes.ok) {
      console.error("verify-payment: Razorpay payment lookup failed", paymentRes.status);
      return json({ error: "Could not confirm the payment with Razorpay" }, 502);
    }
    const payment = await paymentRes.json();
    const verifiedOrderId = payment.order_id;
    if (!verifiedOrderId || (orderId && orderId !== verifiedOrderId)) return json({ error: "Payment order does not match" }, 400);
    const orderRes = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(verifiedOrderId)}`, {
      headers: { Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}` },
    });
    if (!orderRes.ok) {
      console.error("verify-payment: Razorpay order lookup failed", orderRes.status);
      return json({ error: "Could not confirm the order with Razorpay" }, 502);
    }
    const order = await orderRes.json();
    if (order.id !== verifiedOrderId || order.status !== "paid" || payment.status !== "captured") {
      return json({ error: "Payment is not captured for this order" }, 400);
    }
    const amount = Number(course.price);
    const notes = order.notes ?? {};
    if (order.amount !== amount || payment.amount !== amount || order.currency !== "INR" || payment.currency !== "INR" ||
      notes.course_id !== course.id || notes.user_id !== user.id) {
      return json({ error: "Payment details do not match this course and account" }, 400);
    }

    const { data: existing, error: existingError } = await authClient.from("enrollments")
      .select("id,status,razorpay_order_id,razorpay_payment_id")
      .eq("user_id", user.id).eq("course_id", course.id).maybeSingle();
    if (existingError) {
      console.error("verify-payment: enrollment lookup failed", existingError.code, existingError.message);
      return json({ error: "Could not check existing enrollment", code: existingError.code }, 500);
    }
    if (existing?.status !== "removed" && existing) {
      if (existing.razorpay_payment_id === paymentId || existing.razorpay_order_id === verifiedOrderId) return json({ success: true });
      return json({ error: "Already enrolled" }, 409);
    }

    const { error: enrollmentError } = await admin.from("enrollments").upsert({
      user_id: user.id,
      course_id: course.id,
      razorpay_order_id: verifiedOrderId,
      razorpay_payment_id: paymentId,
      amount_paid: amount,
      status: "active",
    }, { onConflict: "user_id,course_id" });
    if (enrollmentError) {
      console.error("verify-payment: enrollment write failed", enrollmentError.code, enrollmentError.message);
      return json({ error: "Payment verified, but course access could not be activated. Contact support with payment ID.", code: enrollmentError.code }, 500);
    }
    return json({ success: true });
  } catch (error) {
    console.error("verify-payment failed", error instanceof Error ? error.message : "unknown error");
    return json({ error: "Could not verify payment" }, 500);
  }
});
