import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-upload-url, x-content-range", "Access-Control-Allow-Methods": "PUT, OPTIONS" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "PUT") return reply({ error: "Method not allowed" }, 405);
  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return reply({ error: "Unauthorized" }, 401);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authorization } } });
    const { data: { user } } = await db.auth.getUser(authorization.slice(7));
    if (!user) return reply({ error: "Unauthorized" }, 401);
    const { data: role } = await db.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin").maybeSingle();
    if (!role) return reply({ error: "Admin access required" }, 403);

    const rawUrl = req.headers.get("x-upload-url");
    const range = req.headers.get("x-content-range");
    if (!rawUrl || !range) return reply({ error: "Upload session and range are required" }, 400);
    const url = new URL(rawUrl);
    if (url.protocol !== "https:" || url.hostname !== "www.googleapis.com" || url.pathname !== "/upload/youtube/v3/videos" || url.searchParams.get("uploadType") !== "resumable" || !url.searchParams.has("upload_id")) return reply({ error: "Invalid YouTube upload session" }, 400);
    const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(range);
    if (!match) return reply({ error: "Invalid upload range" }, 400);
    const [, start, end, total] = match.map(Number);
    const bytes = await req.arrayBuffer();
    if (bytes.byteLength !== end - start + 1 || bytes.byteLength > 8 * 1024 * 1024 || end >= total) return reply({ error: "Invalid chunk length" }, 400);

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: Deno.env.get("YOUTUBE_CLIENT_ID")!, client_secret: Deno.env.get("YOUTUBE_CLIENT_SECRET")!, refresh_token: Deno.env.get("YOUTUBE_REFRESH_TOKEN")!, grant_type: "refresh_token" }) });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.access_token) return reply({ error: "Unable to refresh YouTube access token" }, 502);
    const result = await fetch(url, { method: "PUT", headers: { Authorization: `Bearer ${token.access_token}`, "Content-Type": "application/octet-stream", "Content-Range": range }, body: bytes });
    if (result.status === 308) return reply({ complete: false, nextByte: Number(result.headers.get("Range")?.match(/-(\d+)$/)?.[1] || -1) + 1 });
    const body = await result.json().catch(() => ({}));
    if (!result.ok || !body.id) return reply({ error: body.error?.message || "YouTube rejected this upload chunk", providerStatus: result.status }, 502);
    return reply({ complete: true, videoId: body.id });
  } catch (error) {
    console.error("YouTube upload chunk failed", error);
    return reply({ error: "Unable to send video chunk to YouTube" }, 500);
  }
});
