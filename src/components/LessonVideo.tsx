import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Play } from "lucide-react";

interface Player {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  setVolume(volume: number): void;
  setPlaybackRate(rate: number): void;
  getAvailablePlaybackRates(): number[];
  getIframe(): HTMLIFrameElement;
  destroy(): void;
}
interface YouTubeApi {
  Player: new (element: HTMLElement, options: Record<string, unknown>) => Player;
}
let apiPromise: Promise<YouTubeApi> | undefined;
function loadApi() {
  const youtubeWindow = window as typeof window & { YT?: YouTubeApi; onYouTubeIframeAPIReady?: () => void };
  if (youtubeWindow.YT?.Player) return Promise.resolve(youtubeWindow.YT);
  if (!apiPromise) apiPromise = new Promise<YouTubeApi>((resolve, reject) => {
    const previous = youtubeWindow.onYouTubeIframeAPIReady;
    const timer = window.setTimeout(() => { apiPromise = undefined; reject(new Error("Video player could not load. Refresh to retry.")); }, 20000);
    youtubeWindow.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timer);
      if (youtubeWindow.YT) resolve(youtubeWindow.YT);
      previous?.();
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.onerror = () => { window.clearTimeout(timer); apiPromise = undefined; script.remove(); reject(new Error("Video player could not load. Refresh to retry.")); };
      document.head.appendChild(script);
    }
  });
  return apiPromise;
}

const timeLabel = (seconds: number) => `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, "0")}`;

export default function LessonVideo({ videoId, title }: { videoId: string; title: string }) {
  const host = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const player = useRef<Player>();
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(100);
  const [rate, setRate] = useState(1);
  const [rates, setRates] = useState<number[]>([1]);
  const [error, setError] = useState("");
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [skipFeedback, setSkipFeedback] = useState<{ direction: "back" | "forward"; key: number } | null>(null);
  const skipFeedbackTimer = useRef<ReturnType<typeof setTimeout>>();
  const mouseHideTimer = useRef<ReturnType<typeof setTimeout>>();
  const tapTimer = useRef<ReturnType<typeof setTimeout>>();
  const lastTap = useRef<{ at: number; side: "left" | "right" }>();
  const seeking = useRef(false);
  const pendingSeek = useRef<{ target: number; until: number }>();
  useEffect(() => {
    clearTimeout(mouseHideTimer.current);
    setControlsVisible(!fullscreen || !playing);
  }, [playing, fullscreen]);
  useEffect(() => () => { clearTimeout(mouseHideTimer.current); clearTimeout(skipFeedbackTimer.current); }, []);
  const handleMouseMovement = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!fullscreen || !playing || event.pointerType !== "mouse") return;
    setControlsVisible(true);
    clearTimeout(mouseHideTimer.current);
    mouseHideTimer.current = setTimeout(() => { if (!seeking.current) setControlsVisible(false); }, 2500);
  };
  useEffect(() => {
    const syncFullscreen = () => setFullscreen(document.fullscreenElement === container.current);
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);
  const skip = (seconds: number) => {
    const current = pendingSeek.current && Date.now() < pendingSeek.current.until ? pendingSeek.current.target : player.current?.getCurrentTime() || 0;
    const target = Math.max(0, Math.min(duration || Infinity, current + seconds));
    pendingSeek.current = { target, until: Date.now() + 2500 };
    player.current?.seekTo(target, true);
    setTime(target);
    setSkipFeedback({ direction: seconds < 0 ? "back" : "forward", key: Date.now() });
    clearTimeout(skipFeedbackTimer.current);
    skipFeedbackTimer.current = setTimeout(() => setSkipFeedback(null), 800);
  };
  const togglePlayback = () => playing ? player.current?.pauseVideo() : player.current?.playVideo();
  const handleVideoTap = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!ready) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const side = event.clientX < rect.left + rect.width / 2 ? "left" : "right";
    const now = Date.now();
    if (lastTap.current?.side === side && now - lastTap.current.at < 320) {
      clearTimeout(tapTimer.current);
      lastTap.current = undefined;
      skip(side === "left" ? -10 : 10);
    } else {
      lastTap.current = { at: now, side };
      clearTimeout(tapTimer.current);
      tapTimer.current = setTimeout(() => { togglePlayback(); setControlsVisible(playing); lastTap.current = undefined; }, 320);
    }
  };
  const handleFullscreenKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!fullscreen || !ready || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, select, button, textarea, [contenteditable='true']")) return;
    if (event.code === "Space" || event.key.toLowerCase() === "k") togglePlayback();
    else if (event.key === "ArrowLeft" || event.key.toLowerCase() === "j") skip(-10);
    else if (event.key === "ArrowRight" || event.key.toLowerCase() === "l") skip(10);
    else if (event.key.toLowerCase() === "f") void document.exitFullscreen();
    else return;
    event.preventDefault();
    if (event.code === "Space" || event.key.toLowerCase() === "k") setControlsVisible(playing);
  };
  useEffect(() => {
    let disposed = false;
    let instance: Player | undefined;
    let interval: ReturnType<typeof setInterval> | undefined;
    setReady(false); setPlaying(false); setTime(0); setDuration(0); setError("");
    loadApi().then((api) => {
      if (disposed || !host.current) return;
      const mount = document.createElement("div");
      host.current.replaceChildren(mount);
      instance = new api.Player(mount, {
        width: "100%", height: "100%", videoId, host: "https://www.youtube-nocookie.com",
        playerVars: { controls: 0, rel: 0, playsinline: 1, iv_load_policy: 3, origin: window.location.origin },
        events: {
          onReady: ({ target }: { target: Player }) => {
            if (disposed) return;
            player.current = target;
            target.getIframe().title = title;
            target.getIframe().tabIndex = -1;
            setReady(true);
            setRates(target.getAvailablePlaybackRates());
            setVolume(100); setRate(1); target.setVolume(100);
            interval = setInterval(() => {
              const actual = target.getCurrentTime() || 0;
              if (pendingSeek.current && (Math.abs(actual - pendingSeek.current.target) < 1.5 || Date.now() >= pendingSeek.current.until)) pendingSeek.current = undefined;
              if (!seeking.current && !pendingSeek.current) setTime(actual);
              setDuration(target.getDuration() || 0);
            }, 500);
          },
          onStateChange: ({ data }: { data: number }) => {
            if (disposed) return;
            if (data === 1) setPlaying(true);
            if (data === 2 || data === 0) setPlaying(false);
          },
          onPlaybackRateChange: ({ data }: { data: number }) => { if (!disposed) setRate(data); },
          onError: () => { if (!disposed) setError("This video cannot be played. Check its availability and embedding settings in YouTube Studio."); },
        },
      });
    }).catch((cause: Error) => { if (!disposed) setError(cause.message); });
    return () => { disposed = true; clearInterval(interval); clearTimeout(tapTimer.current); player.current = undefined; instance?.destroy(); };
  }, [videoId, title]);

  return <div ref={container} tabIndex={fullscreen ? 0 : undefined} onKeyDown={handleFullscreenKey} className={`overflow-hidden rounded-xl border bg-black shadow-lg ${fullscreen ? "h-[100dvh] w-screen border-0 rounded-none" : ""}`}>
    <div className={`relative ${fullscreen ? "h-full" : ""}`} onPointerMove={handleMouseMovement}>
    <div className={`relative ${fullscreen ? "h-full" : "aspect-video"}`}>
    <div ref={host} className="h-full w-full bg-black [&>iframe]:pointer-events-none" />
    {skipFeedback && <div key={skipFeedback.key} aria-live="polite" className={`pointer-events-none absolute inset-y-0 z-[6] flex w-1/2 items-center justify-center ${skipFeedback.direction === "back" ? "left-0" : "right-0"}`}>
      <div className="relative flex h-24 w-24 flex-col items-center justify-center rounded-full bg-black/45 text-white shadow-lg animate-in zoom-in-75 fade-in duration-200">
        <span className="absolute inset-0 animate-ping rounded-full border border-white/35" />
        <span className="text-3xl leading-none">{skipFeedback.direction === "back" ? "↶" : "↷"}</span>
        <span className="text-sm font-semibold">10 seconds</span>
      </div>
    </div>}
    <div aria-label="Video gesture area: tap to pause or play, double tap left or right to skip ten seconds" className="absolute inset-0 z-[5] cursor-pointer touch-manipulation" onPointerUp={handleVideoTap} />
    {!fullscreen && !playing && ready && <button type="button" aria-label="Play video" onClick={() => player.current?.playVideo()} className="absolute left-1/2 top-1/2 z-10 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center bg-transparent text-white drop-shadow-lg"><Play className="h-7 w-7 translate-x-0.5 fill-current" /></button>}
    </div>
    <div className={`${fullscreen ? `absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-4 pb-4 pt-12 text-white transition-transform duration-300 ${controlsVisible ? "translate-y-0" : "pointer-events-none translate-y-full"}` : "bg-background p-3 text-foreground"} space-y-3`}>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!ready && !error && <p role="status" className="text-sm text-muted-foreground">Loading video…</p>}
      <div className="flex items-center gap-3"><span className="text-xs tabular-nums">{timeLabel(time)}</span><input aria-label="Seek video" className="h-8 min-w-0 flex-1 accent-primary" type="range" min={0} max={duration || 1} step={1} value={Math.min(time, duration || 1)} disabled={!ready || !duration} onPointerDown={() => { seeking.current = true; }} onPointerUp={() => { seeking.current = false; }} onBlur={() => { seeking.current = false; }} onChange={(event) => { const seconds = Number(event.target.value); pendingSeek.current = { target: seconds, until: Date.now() + 2500 }; player.current?.seekTo(seconds, true); setTime(seconds); }} /><span className="text-xs tabular-nums">{timeLabel(duration)}</span></div>
      <div className="flex flex-wrap items-center gap-2 sm:gap-3 [&>button]:min-h-11 sm:[&>button]:min-h-0">
        <Button size="sm" disabled={!ready} onClick={() => playing ? player.current?.pauseVideo() : player.current?.playVideo()}>{playing ? "Pause" : "Play"}</Button>
        <Button size="sm" variant="outline" disabled={!ready} onClick={() => skip(-10)} aria-label="Back 10 seconds">−10s</Button>
        <Button size="sm" variant="outline" disabled={!ready} onClick={() => skip(10)} aria-label="Forward 10 seconds">+10s</Button>
        <label className="flex items-center gap-2 text-sm">Volume<input aria-label="Volume" className="w-24" type="range" min={0} max={100} value={volume} disabled={!ready} onChange={(event) => { const value = Number(event.target.value); setVolume(value); player.current?.setVolume(value); }} /></label>
        <label className="flex items-center gap-2 text-sm">Speed<select className="rounded border bg-background p-1" value={rate} disabled={!ready} onChange={(event) => player.current?.setPlaybackRate(Number(event.target.value))}>{rates.map(value => <option key={value} value={value}>{value}×</option>)}</select></label>
        <span className={`text-sm ${fullscreen ? "text-white/70" : "text-muted-foreground"}`} title="YouTube selects the stream quality automatically">Quality: Auto</span>
        <Button size="sm" variant="outline" disabled={!ready} onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void container.current?.requestFullscreen().then(() => container.current?.focus()).catch(() => setError("Fullscreen is unavailable in this browser.")); }}>{fullscreen ? "Exit fullscreen" : "Fullscreen"}</Button>
      </div>
    </div>
    </div>
  </div>;
}
