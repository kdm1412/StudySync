import { useEffect, useState } from "react";
import { FileText, Minus, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export default function LessonNotes({ path, title }: { path: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (!open || url || error) return;
    let disposed = false;
    let objectUrl = "";
    supabase.storage.from("lesson-notes").download(path).then(({ data, error: downloadError }) => {
      if (disposed) return;
      if (downloadError || !data) { setError("Notes could not be opened. Please try again later."); return; }
      objectUrl = URL.createObjectURL(data);
      setUrl(objectUrl);
    });
    return () => { disposed = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [open, path, url, error]);

  return <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) setScale(1); }}>
    <DialogTrigger asChild><Button variant="outline"><FileText className="mr-2 h-4 w-4" />Open notes</Button></DialogTrigger>
    <DialogContent className="flex h-[94dvh] max-h-[94dvh] w-[calc(100%-1rem)] max-w-5xl flex-col gap-3 overflow-hidden p-3 sm:h-[90dvh] sm:w-[calc(100%-2rem)] sm:p-5">
      <DialogHeader className="shrink-0 pr-10"><DialogTitle>Lesson notes</DialogTitle><DialogDescription>{title}</DialogDescription></DialogHeader>
      <div className="flex min-h-0 flex-1 flex-col overflow-auto rounded-md border bg-muted/40" onContextMenu={event => event.preventDefault()}>
        {error ? <p role="alert" className="m-auto p-6 text-sm text-destructive">{error}</p> : url ?
          <div className="m-auto min-h-full w-full overflow-auto p-2 sm:p-4"><div className="mx-auto origin-top transition-transform" style={{ transform: `scale(${scale})`, width: `${100 / scale}%` }}>
            <iframe title={`${title} notes`} src={`${url}#toolbar=0&navpanes=0&view=FitH`} className="h-[calc(94dvh-9rem)] min-h-[55dvh] w-full border-0 bg-white sm:h-[calc(90dvh-10rem)]" onContextMenu={event => event.preventDefault()} />
          </div></div> : <p role="status" className="m-auto p-6 text-sm text-muted-foreground">Opening notes…</p>}
      </div>
      {url && <div className="flex shrink-0 items-center justify-center gap-3"><Button variant="outline" size="icon" aria-label="Zoom out" disabled={scale <= 0.75} onClick={() => setScale(value => Math.max(0.75, +(value - 0.25).toFixed(2)))}><Minus /></Button><span className="min-w-14 text-center text-sm tabular-nums">{Math.round(scale * 100)}%</span><Button variant="outline" size="icon" aria-label="Zoom in" disabled={scale >= 2} onClick={() => setScale(value => Math.min(2, +(value + 0.25).toFixed(2)))}><Plus /></Button><Button variant="ghost" size="sm" onClick={() => setScale(1)}>Fit</Button></div>}
    </DialogContent>
  </Dialog>;
}
