import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, FileText, ImagePlus, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { saveLessonThumbnail } from "@/lib/lesson-thumbnail";
import { toast } from "sonner";
import { Progress } from "@/components/ui/progress";

type UploadStatus = { stage: string; progress: number; error?: string; done?: boolean };

const AdminLessons = () => {
  const queryClient = useQueryClient();
  const [courseId, setCourseId] = useState("");
  const [form, setForm] = useState({ module_title: "Module 1", title: "", youtube_video_id: "", duration_seconds: 0, position: 0 });
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = useState("");
  const [notesFile, setNotesFile] = useState<File | null>(null);
  useEffect(() => {
    if (!thumbnailFile) { setThumbnailPreview(""); return; }
    const url = URL.createObjectURL(thumbnailFile);
    setThumbnailPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [thumbnailFile]);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<UploadStatus | null>(null);
  const { data: courses = [] } = useQuery({ queryKey: ["admin-courses"], queryFn: async () => { const { data, error } = await supabase.from("courses").select("id, title").order("title"); if (error) throw error; return data || []; } });
  const { data: lessons = [] } = useQuery({ queryKey: ["admin-lessons", courseId], enabled: !!courseId, queryFn: async () => { const { data, error } = await (supabase as any).from("lessons").select("*").eq("course_id", courseId).order("position"); if (error) throw error; return data || []; } });
  const addLesson = useMutation({ mutationFn: async () => { const { error } = await (supabase as any).from("lessons").insert({ ...form, course_id: courseId }); if (error) throw error; }, onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["admin-lessons", courseId] }); setForm({ ...form, title: "", youtube_video_id: "", position: form.position + 1 }); toast.success("Lesson added"); }, onError: (error: any) => toast.error(error.message) });
  const deleteLesson = useMutation({ mutationFn: async (id: string) => { const { data: lesson, error: lookupError } = await (supabase as any).from("lessons").select("thumbnail_path").eq("id", id).single(); if (lookupError) throw lookupError; const { error } = await (supabase as any).from("lessons").delete().eq("id", id); if (error) throw error; if (lesson?.thumbnail_path) await supabase.storage.from("course-thumbnails").remove([lesson.thumbnail_path]); }, onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["admin-lessons", courseId] }); queryClient.invalidateQueries({ queryKey: ["public-course-lessons", courseId] }); } });
  const saveNotes = async (lessonId: string, file: File) => {
    if (file.type !== "application/pdf" || file.size > 20 * 1024 * 1024) throw new Error("Notes must be a PDF of 20 MB or less");
    const { data: existing, error: lookupError } = await (supabase as any).from("lessons").select("notes_path").eq("id", lessonId).single();
    if (lookupError) throw lookupError;
    const path = `${courseId}/${lessonId}/${crypto.randomUUID()}.pdf`;
    const { error: uploadError } = await supabase.storage.from("lesson-notes").upload(path, file, { contentType: "application/pdf", upsert: false, cacheControl: "60" });
    if (uploadError) throw uploadError;
    const { error: updateError } = await (supabase as any).from("lessons").update({ notes_path: path }).eq("id", lessonId);
    if (updateError) { await supabase.storage.from("lesson-notes").remove([path]); throw updateError; }
    if (existing?.notes_path) await supabase.storage.from("lesson-notes").remove([existing.notes_path]);
    await queryClient.invalidateQueries({ queryKey: ["admin-lessons", courseId] });
  };
  const uploadAndAddLesson = async () => {
    if (!videoFile || !courseId || !form.title) return;
    if (thumbnailFile && (!["image/jpeg", "image/png", "image/webp"].includes(thumbnailFile.type) || thumbnailFile.size > 5 * 1024 * 1024 || thumbnailFile.size === 0)) { toast.error("Choose a JPG, PNG, or WebP thumbnail of 5 MB or less"); return; }
    if (notesFile && (notesFile.type !== "application/pdf" || notesFile.size > 20 * 1024 * 1024)) { toast.error("Notes must be a PDF of 20 MB or less"); return; }
    setUploading(true);
    setUploadStatus({ stage: "Preparing upload…", progress: 0 });
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Your session has expired. Please sign in again.");
      setUploadStatus({ stage: "Connecting to YouTube…", progress: 2 });
      const init = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/youtube-upload-url`, { method: "POST", headers: { Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ title: form.title, durationSeconds: form.duration_seconds, fileSize: videoFile.size, mimeType: videoFile.type || "video/mp4" }) });
      const initBody = await init.json();
      if (!init.ok) throw new Error([initBody.error, initBody.details].filter(Boolean).join(": ") || "Could not initialize YouTube upload");
      setUploadStatus({ stage: "Uploading video to YouTube…", progress: 3 });
      let offset = 0;
      let uploadedVideoId = "";
      const chunkSize = 8 * 1024 * 1024;
      while (offset < videoFile.size && !uploadedVideoId) {
        const start = offset;
        const end = Math.min(start + chunkSize, videoFile.size) - 1;
        const chunk = videoFile.slice(start, end + 1);
        const result = await new Promise<{ complete: boolean; nextByte?: number; videoId?: string }>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("PUT", `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/youtube-upload-chunk`);
          xhr.setRequestHeader("Authorization", `Bearer ${session.access_token}`);
          xhr.setRequestHeader("apikey", import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
          xhr.setRequestHeader("Content-Type", "application/octet-stream");
          xhr.setRequestHeader("x-upload-url", initBody.uploadUrl);
          xhr.setRequestHeader("x-content-range", `bytes ${start}-${end}/${videoFile.size}`);
          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) setUploadStatus({ stage: "Uploading video to YouTube…", progress: Math.min(95, Math.round(((start + event.loaded) / videoFile.size) * 90) + 3) });
          };
          xhr.onerror = () => reject(new Error("Connection lost while uploading. Check YouTube Studio before retrying."));
          xhr.onload = () => {
            let body: any = {};
            try { body = JSON.parse(xhr.responseText || "{}"); } catch { /* use status below */ }
            if (xhr.status >= 200 && xhr.status < 300) resolve(body);
            else reject(new Error(body.error || `Upload failed (${xhr.status})`));
          };
          xhr.send(chunk);
        });
        if (result.complete && result.videoId) uploadedVideoId = result.videoId;
        else if (typeof result.nextByte === "number" && result.nextByte > start) offset = result.nextByte;
        else throw new Error("YouTube did not confirm the uploaded chunk");
      }
      if (!uploadedVideoId) throw new Error("YouTube did not return a video ID");
      setUploadStatus({ stage: "Video uploaded. Reading video details…", progress: 96 });
      const detailsUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/youtube-video-details`;
      let detailsBody: any = {};
      let detailsOk = false;
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const details = await fetch(detailsUrl, { method: "POST", headers: { Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ videoId: uploadedVideoId }) });
        detailsBody = await details.json();
        detailsOk = details.ok && Boolean(detailsBody.videoId);
        if (detailsOk || details.status !== 409) break;
        setUploadStatus({ stage: "YouTube is confirming the upload…", progress: 96 });
        await new Promise((resolve) => window.setTimeout(resolve, 2500));
      }
      if (!detailsOk) throw new Error(detailsBody.details || detailsBody.error || "YouTube could not confirm the completed upload");
      const durationSeconds = detailsBody.durationSeconds || form.duration_seconds;
      setUploadStatus({ stage: "Saving lesson…", progress: 98 });
      const { data: savedLesson, error } = await (supabase as any).from("lessons").insert({ ...form, duration_seconds: durationSeconds || 0, course_id: courseId, youtube_video_id: detailsBody.videoId }).select("id").single();
      if (error) throw error;
      if (thumbnailFile) {
        setUploadStatus({ stage: "Video saved. Uploading thumbnail…", progress: 99 });
        try { await saveLessonThumbnail(courseId, savedLesson.id, thumbnailFile); }
        catch (thumbnailError: any) { toast.error(`Video saved, but thumbnail failed: ${thumbnailError.message}. Add it from the lesson list below.`); }
      }
      if (notesFile) {
        setUploadStatus({ stage: "Video saved. Uploading lesson notes…", progress: 99 });
        try { await saveNotes(savedLesson.id, notesFile); }
        catch (notesError: any) { toast.error(`Video saved, but notes failed: ${notesError.message}. Attach them from the lesson list below.`); }
      }
      queryClient.invalidateQueries({ queryKey: ["admin-lessons", courseId] });
      queryClient.invalidateQueries({ queryKey: ["public-course-lessons", courseId] });
      setVideoFile(null); setThumbnailFile(null); setNotesFile(null); setForm({ ...form, title: "", youtube_video_id: "", position: form.position + 1 });
      setUploadStatus({ stage: "Upload complete", progress: 100, done: true });
      toast.success("Video uploaded and lesson added");
      window.setTimeout(() => setUploadStatus(null), 5000);
    } catch (error: any) {
      setUploadStatus({ stage: "Upload failed", progress: 0, error: error.message || "An unexpected upload error occurred" });
      toast.error(error.message);
    } finally { setUploading(false); }
  };

  return <div className="min-h-screen bg-background"><Navbar /><main className="container mx-auto px-4 py-12"><div className="mb-8 flex items-center gap-4"><Button variant="ghost" size="icon" asChild><Link to="/admin"><ArrowLeft className="h-5 w-5" /></Link></Button><div><h1 className="text-3xl font-bold">Manage Lessons</h1><p className="text-muted-foreground">Add YouTube lessons to StudySync courses.</p></div></div>
    <Card className="mb-8"><CardContent className="grid gap-4 p-6 md:grid-cols-2"><div className="md:col-span-2"><Label>Course</Label><Select value={courseId} onValueChange={setCourseId}><SelectTrigger><SelectValue placeholder="Select a course" /></SelectTrigger><SelectContent>{courses.map((course: any) => <SelectItem key={course.id} value={course.id}>{course.title}</SelectItem>)}</SelectContent></Select></div><div><Label>Module</Label><Input value={form.module_title} onChange={e => setForm({ ...form, module_title: e.target.value })} /></div><div><Label>Lesson title</Label><Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></div><div className="md:col-span-2"><Label>Video file</Label><Input type="file" accept="video/*" onChange={e => setVideoFile(e.target.files?.[0] || null)} /><p className="mt-1 text-xs text-muted-foreground">The video will be uploaded to YouTube as Unlisted.</p></div><div className="md:col-span-2"><Label htmlFor="lesson-thumbnail">Video thumbnail (optional)</Label><Input id="lesson-thumbnail" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setThumbnailFile(e.target.files?.[0] || null)} /><p className="mt-1 text-xs text-muted-foreground">JPG, PNG, or WebP, up to 5 MB. Shown in the course video list.</p>{thumbnailPreview && <img src={thumbnailPreview} alt="Selected video thumbnail preview" className="mt-3 aspect-video w-40 rounded-md border object-cover" />}</div><div className="md:col-span-2"><Label htmlFor="lesson-notes">Notes for this video (optional PDF)</Label><Input id="lesson-notes" type="file" accept="application/pdf,.pdf" onChange={e => setNotesFile(e.target.files?.[0] || null)} /><p className="mt-1 text-xs text-muted-foreground">Up to 20 MB. Learners read these on the lesson page.</p></div><div><Label>Duration (optional fallback)</Label><Input type="number" placeholder="YouTube detects this automatically" value={form.duration_seconds || ""} onChange={e => setForm({ ...form, duration_seconds: Number(e.target.value) || 0 })} /></div><div><Label>Position</Label><Input type="number" value={form.position} onChange={e => setForm({ ...form, position: Number(e.target.value) || 0 })} /></div><div className="flex items-end md:col-span-2"><Button className="w-full" disabled={!courseId || !form.title || !videoFile || uploading} onClick={uploadAndAddLesson}><Plus className="mr-2 h-4 w-4" />{uploading ? "Uploading to YouTube..." : "Upload video and add lesson"}</Button></div></CardContent></Card>
    {!courseId ? <p className="text-muted-foreground">Select a course to view its lessons.</p> : <div className="space-y-3">{lessons.map((lesson: any) => <Card key={lesson.id}><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="flex min-w-0 items-center gap-3"><img src={lesson.thumbnail_url || "/placeholder.svg"} alt="" className="aspect-video w-24 shrink-0 rounded-md bg-muted object-cover" /><div className="min-w-0"><p className="text-xs text-muted-foreground">{lesson.module_title} · Position {lesson.position}</p><p className="font-medium">{lesson.title}</p><p className="text-xs text-muted-foreground">{lesson.notes_path ? "Notes attached" : "No notes attached"}</p></div></div><div className="flex flex-wrap items-center gap-2"><label className="cursor-pointer rounded-md border px-3 py-2 text-sm"><ImagePlus className="mr-1 inline h-4 w-4" />{lesson.thumbnail_url ? "Replace thumbnail" : "Add thumbnail"}<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" aria-label={`${lesson.thumbnail_url ? "Replace" : "Add"} thumbnail for ${lesson.title}`} onChange={async e => { const file = e.target.files?.[0]; if (!file) return; try { await saveLessonThumbnail(courseId, lesson.id, file); await queryClient.invalidateQueries({ queryKey: ["admin-lessons", courseId] }); await queryClient.invalidateQueries({ queryKey: ["public-course-lessons", courseId] }); toast.success("Video thumbnail saved"); } catch (error: any) { toast.error(error.message); } e.target.value = ""; }} /></label><label className="cursor-pointer rounded-md border px-3 py-2 text-sm"><FileText className="mr-1 inline h-4 w-4" />{lesson.notes_path ? "Replace notes" : "Attach notes"}<input className="sr-only" type="file" accept="application/pdf,.pdf" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; try { await saveNotes(lesson.id, file); toast.success("Notes attached"); } catch (error: any) { toast.error(error.message); } e.target.value = ""; }} /></label><Button variant="ghost" size="icon" className="text-destructive" aria-label={`Delete ${lesson.title}`} onClick={() => deleteLesson.mutate(lesson.id)}><Trash2 className="h-4 w-4" /></Button></div></CardContent></Card>)}</div>}
  </main>{uploadStatus && <div role="status" aria-live="polite" className="fixed bottom-5 right-5 z-50 w-[min(24rem,calc(100vw-2.5rem))] rounded-lg border bg-background p-4 shadow-xl"><div className="mb-2 flex items-center justify-between gap-3"><p className="font-medium">{uploadStatus.stage}</p>{uploadStatus.progress > 0 && <span className="text-sm text-muted-foreground">{uploadStatus.progress}%</span>}</div>{uploadStatus.error ? <p className="break-words text-sm text-destructive">{uploadStatus.error}</p> : <Progress value={uploadStatus.progress} className="h-2" />}{uploadStatus.done && <p className="mt-2 text-sm text-muted-foreground">Your lesson is ready to watch.</p>}</div>}</div>;
};

export default AdminLessons;
