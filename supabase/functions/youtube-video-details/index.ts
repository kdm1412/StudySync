import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const durationToSeconds = (value: string) => {
  const match = value.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  return Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0);
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return respond({ error: "Unauthorized" }, 401);
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (!user) return respond({ error: "Unauthorized" }, 401);
    const { data: role } = await supabase.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin").maybeSingle();
    if (!role) return respond({ error: "Admin access required" }, 403);
    const { videoId, uploadUrl, fileSize } = await req.json();
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: Deno.env.get("YOUTUBE_CLIENT_ID")!, client_secret: Deno.env.get("YOUTUBE_CLIENT_SECRET")!, refresh_token: Deno.env.get("YOUTUBE_REFRESH_TOKEN")!, grant_type: "refresh_token" }) });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.access_token) return respond({ error: "Unable to refresh YouTube access token" }, 502);
    let resolvedVideoId = videoId;
    if (!resolvedVideoId && typeof uploadUrl === "string") {
      const session = new URL(uploadUrl);
      if (session.hostname !== "www.googleapis.com" || !session.pathname.startsWith("/upload/youtube/v3/videos")) return respond({ error: "Invalid YouTube upload session URL" }, 400);
      const statusResponse = await fetch(session, { method: "PUT", headers: { Authorization: `Bearer ${token.access_token}`, "Content-Length": "0", "Content-Range": `bytes */${Number.isFinite(fileSize) && fileSize > 0 ? fileSize : "*"}` } });
      if (statusResponse.status !== 200) return respond({ error: "YouTube has not confirmed the completed upload", details: await statusResponse.text(), providerStatus: statusResponse.status }, 409);
      const uploaded = await statusResponse.json();
      resolvedVideoId = uploaded.id;
    }
    if (!resolvedVideoId) return respond({ error: "videoId or uploadUrl is required" }, 400);
    const videoResponse = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=contentDetails,status&id=${encodeURIComponent(resolvedVideoId)}`, { headers: { Authorization: `Bearer ${token.access_token}` } });
    const result = await videoResponse.json();
    if (!videoResponse.ok || !result.items?.[0]) {
      if (videoResponse.status === 200 || videoResponse.status === 404) return respond({ error: "YouTube is still processing this video", videoId: resolvedVideoId }, 409);
      return respond({ error: "Unable to read YouTube video details", details: result.error?.message || "YouTube API request failed" }, 502);
    }
    const video = result.items[0];
    const uploadStatus = video.status?.uploadStatus;
    if (uploadStatus === "rejected" || uploadStatus === "failed" || uploadStatus === "deleted") {
      const reason = video.status?.rejectionReason || video.status?.failureReason;
      const message = reason === "length"
        ? "YouTube removed this video because it exceeded the channel's upload length limit. Verify the uploading YouTube channel, then upload the video again."
        : `YouTube ${uploadStatus} this video${reason ? ` (${reason})` : ""}. Check the video in YouTube Studio before adding it to a lesson.`;
      return respond({ error: message, videoId: resolvedVideoId }, 422);
    }
    return respond({ videoId: resolvedVideoId, durationSeconds: durationToSeconds(video.contentDetails?.duration || "") });
  } catch (error) {
    console.error(error);
    return respond({ error: "Unable to read YouTube video details" }, 500);
  }
});
