import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return response({ error: "Unauthorized" }, 401);
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (!user) return response({ error: "Unauthorized" }, 401);
    const { data: role } = await supabase.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin").maybeSingle();
    if (!role) return response({ error: "Admin access required" }, 403);

    const { title, description, durationSeconds = 0, fileSize, mimeType = "video/mp4" } = await req.json();
    if (typeof title !== "string" || !title.trim() || !Number.isFinite(fileSize) || fileSize <= 0) {
      return response({ error: "title and a positive fileSize are required" }, 400);
    }
    const clientId = Deno.env.get("YOUTUBE_CLIENT_ID");
    const clientSecret = Deno.env.get("YOUTUBE_CLIENT_SECRET");
    const refreshToken = Deno.env.get("YOUTUBE_REFRESH_TOKEN");
    if (!clientId || !clientSecret || !refreshToken) return response({ error: "YouTube OAuth secrets are not configured" }, 500);

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }) });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.access_token) {
      console.error("YouTube token refresh failed", tokenResponse.status, token);
      return response({ error: "Unable to refresh YouTube access token", details: token.error_description || token.error || "Google rejected the refresh token" }, 502);
    }
    const tokenInfoResponse = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token.access_token)}`);
    const tokenInfo = await tokenInfoResponse.json();
    if (!tokenInfoResponse.ok) return response({ error: "Unable to verify YouTube permissions" }, 502);
    const grantedScopes = new Set(String(tokenInfo.scope || "").split(/\s+/));
    const youtubeScope = "https://www.googleapis.com/auth/youtube";
    const uploadAllowed = grantedScopes.has(youtubeScope) || grantedScopes.has("https://www.googleapis.com/auth/youtube.upload") || grantedScopes.has("https://www.googleapis.com/auth/youtube.force-ssl");
    const readAllowed = grantedScopes.has(youtubeScope) || grantedScopes.has("https://www.googleapis.com/auth/youtube.readonly") || grantedScopes.has("https://www.googleapis.com/auth/youtube.force-ssl");
    if (!uploadAllowed || !readAllowed) return response({ error: "YouTube authorization is missing permissions. Reauthorize the channel account with both youtube.upload and youtube.readonly, then replace YOUTUBE_REFRESH_TOKEN in Supabase." }, 409);

    const safeMimeType = typeof mimeType === "string" && mimeType.startsWith("video/") ? mimeType : "video/mp4";
    const uploadResponse = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", { method: "POST", headers: { Authorization: `Bearer ${token.access_token}`, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": safeMimeType, "X-Upload-Content-Length": String(fileSize) }, body: JSON.stringify({ snippet: { title: title.trim(), description: description || "StudySync course lesson" }, status: { privacyStatus: "unlisted", selfDeclaredMadeForKids: false } }) });
    const uploadUrl = uploadResponse.headers.get("Location");
    if (!uploadResponse.ok || !uploadUrl) {
      const details = await uploadResponse.text();
      console.error("YouTube upload initialization failed", uploadResponse.status, details);
      let providerReason: string | undefined;
      try {
        const providerError = JSON.parse(details);
        providerReason = providerError.error?.errors?.[0]?.reason;
      } catch { /* Preserve the provider response for other errors. */ }
      if (providerReason === "uploadLimitExceeded") {
        return response({ error: "This YouTube channel has reached its daily video upload limit. Try again in 24 hours. Uploads through YouTube Studio, mobile, and StudySync all count toward this limit." }, 429);
      }
      return response({ error: "Unable to initialize YouTube upload", details: details || "YouTube did not return an upload URL", providerStatus: uploadResponse.status }, 502);
    }
    return response({ uploadUrl, durationSeconds });
  } catch (error) {
    console.error(error);
    return response({ error: "YouTube upload initialization failed" }, 500);
  }
});
