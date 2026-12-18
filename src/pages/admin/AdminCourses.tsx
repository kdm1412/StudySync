import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { formatPrice } from "@/lib/course";
import { saveLessonThumbnail } from "@/lib/lesson-thumbnail";
import { Plus, Pencil, Trash2, ArrowLeft, ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { ChevronDown, ExternalLink, Play, Video } from "lucide-react";

interface CourseForm {
  title: string;
  slug: string;
  description: string;
  short_description: string;
  thumbnail_url: string;
  price: number;
  drive_link: string;
  is_published: boolean;
  category: string;
}

const emptyCourse: CourseForm = {
  title: "",
  slug: "",
  description: "",
  short_description: "",
  thumbnail_url: "",
  price: 0,
  drive_link: "",
  is_published: true,
  category: "",
};

const AdminCourses = () => {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CourseForm>(emptyCourse);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = useState("");
  const [draggingThumbnail, setDraggingThumbnail] = useState(false);
  useEffect(() => {
    if (!thumbnailFile) { setThumbnailPreview(""); return; }
    const url = URL.createObjectURL(thumbnailFile);
    setThumbnailPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [thumbnailFile]);
  const chooseThumbnail = (file?: File) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { toast.error("Choose a JPG, PNG or WebP image"); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error("Thumbnail must be 5 MB or smaller"); return; }
    setThumbnailFile(file);
  };
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonEdit, setLessonEdit] = useState({ title: "", module_title: "", position: 0 });

  const { data: courses, isLoading } = useQuery({
    queryKey: ["admin-courses"],
    queryFn: async () => {
      const { data, error } = await supabase.from("courses").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const { data: courseLessons = [], isLoading: lessonsLoading } = useQuery({
    queryKey: ["admin-course-lessons"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("lessons").select("id, course_id, title, module_title, position, youtube_video_id, duration_seconds, is_published, thumbnail_url").order("position");
      if (error) throw error;
      return data || [];
    },
  });

  const updateLessonMutation = useMutation({
    mutationFn: async () => {
      if (!editingLessonId) return;
      const { error } = await (supabase as any).from("lessons").update(lessonEdit).eq("id", editingLessonId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-course-lessons"] });
      queryClient.invalidateQueries({ queryKey: ["admin-lessons"] });
      queryClient.invalidateQueries({ queryKey: ["public-course-lessons"] });
      setEditingLessonId(null);
      toast.success("Lesson updated");
    },
    onError: (error: any) => toast.error(error.message),
  });
  const removeLessonMutation = useMutation({
    mutationFn: async (id: string) => {
      const { data: lesson, error: lookupError } = await (supabase as any).from("lessons").select("thumbnail_path").eq("id", id).single();
      if (lookupError) throw lookupError;
      const { error } = await (supabase as any).from("lessons").delete().eq("id", id);
      if (error) throw error;
      if (lesson?.thumbnail_path) await supabase.storage.from("course-thumbnails").remove([lesson.thumbnail_path]);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-course-lessons"] });
      queryClient.invalidateQueries({ queryKey: ["admin-lessons"] });
      queryClient.invalidateQueries({ queryKey: ["public-course-lessons"] });
      toast.success("Lesson removed from course");
    },
    onError: (error: any) => toast.error(error.message),
  });

  const upsertMutation = useMutation({
    mutationFn: async (course: CourseForm & { id?: string }) => {
      const paise = Math.round(course.price * 100);
      if (!Number.isFinite(course.price) || course.price < 0 || Math.abs(course.price * 100 - paise) > 0.000001 || paise > 2147483647) {
        throw new Error("Enter a valid rupee amount with at most two decimal places");
      }
      let thumbnailUrl = course.thumbnail_url;
      if (thumbnailFile) {
        const extension = thumbnailFile.type === "image/png" ? "png" : thumbnailFile.type === "image/webp" ? "webp" : "jpg";
        const path = `${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("course-thumbnails").upload(path, thumbnailFile, { contentType: thumbnailFile.type, upsert: false });
        if (uploadError) throw new Error(`Thumbnail upload failed: ${uploadError.message}`);
        thumbnailUrl = supabase.storage.from("course-thumbnails").getPublicUrl(path).data.publicUrl;
      }
      const { id, ...courseFields } = course;
      const savedCourse = { ...courseFields, thumbnail_url: thumbnailUrl, price: paise };
      if (id) {
        const { error } = await supabase.from("courses").update(savedCourse).eq("id", id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("courses").insert(savedCourse);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-courses"] });
      queryClient.invalidateQueries({ queryKey: ["admin-courses-count"] });
      setDialogOpen(false);
      setEditingId(null);
      setForm(emptyCourse);
      setThumbnailFile(null);
      toast.success(editingId ? "Course updated" : "Course created");
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      // Check for existing enrollments first
      const { data: enrollments, error: checkError } = await supabase
        .from("enrollments")
        .select("id")
        .eq("course_id", id);
      
      if (checkError) throw checkError;
      
      if (enrollments && enrollments.length > 0) {
        throw new Error(`Cannot delete: ${enrollments.length} user(s) enrolled in this course`);
      }
      
      const { error } = await supabase.from("courses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-courses"] });
      queryClient.invalidateQueries({ queryKey: ["admin-courses-count"] });
      toast.success("Course deleted");
    },
    onError: (err: any) => toast.error(err.message),
  });

  const togglePublish = useMutation({
    mutationFn: async ({ id, is_published }: { id: string; is_published: boolean }) => {
      const { error } = await supabase.from("courses").update({ is_published }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-courses"] });
      toast.success("Course updated");
    },
  });

  const openEdit = (course: any) => {
    setEditingId(course.id);
    setForm({
      title: course.title,
      slug: course.slug,
      description: course.description || "",
      short_description: course.short_description || "",
      thumbnail_url: course.thumbnail_url || "",
      price: course.price / 100,
      drive_link: course.drive_link,
      is_published: course.is_published,
      category: course.category || "",
    });
    setDialogOpen(true);
    setThumbnailFile(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    upsertMutation.mutate(editingId ? { ...form, id: editingId } : form);
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-12">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" asChild>
              <Link to="/admin">
                <ArrowLeft className="h-5 w-5" />
              </Link>
            </Button>
            <h1 className="text-2xl font-bold text-foreground sm:text-3xl">Manage Courses</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild><Link to="/admin/lessons">Manage Lessons</Link></Button>
            <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) { setEditingId(null); setForm(emptyCourse); setThumbnailFile(null); } }}>
              <DialogTrigger asChild>
                <Button><Plus className="mr-2 h-4 w-4" /> Add Course</Button>
              </DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>{editingId ? "Edit Course" : "Add New Course"}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label>Title</Label>
                  <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
                </div>
                <div>
                  <Label>Slug</Label>
                  <Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} required placeholder="my-course-slug" />
                </div>
                <div>
                  <Label>Short Description</Label>
                  <Input value={form.short_description} onChange={(e) => setForm({ ...form, short_description: e.target.value })} maxLength={120} />
                </div>
                <div>
                  <Label>Description</Label>
                  <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={4} />
                </div>
                <div>
                  <Label>Category</Label>
                  <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
                </div>
                <div>
                  <Label>Price (₹)</Label>
                  <Input type="number" min="0" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) || 0 })} required />
                </div>
                <div>
                  <Label>Thumbnail URL</Label>
                  <Input placeholder="https://… or drop an image below" value={form.thumbnail_url} onChange={(e) => { setForm({ ...form, thumbnail_url: e.target.value }); setThumbnailFile(null); }} />
                  <label className={`mt-3 flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-5 text-center text-sm ${draggingThumbnail ? "border-primary bg-primary/10" : "border-border hover:border-primary"}`} onDragOver={(event) => { event.preventDefault(); setDraggingThumbnail(true); }} onDragLeave={() => setDraggingThumbnail(false)} onDrop={(event) => { event.preventDefault(); setDraggingThumbnail(false); chooseThumbnail(event.dataTransfer.files[0]); }}>
                    <ImagePlus className="h-6 w-6 text-muted-foreground" />
                    <span>{thumbnailFile ? thumbnailFile.name : "Drop a thumbnail here or click to choose an image"}</span>
                    <span className="text-xs text-muted-foreground">JPG, PNG or WebP · up to 5 MB</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => chooseThumbnail(event.target.files?.[0])} />
                  </label>
                  {(thumbnailPreview || form.thumbnail_url) && <img src={thumbnailPreview || form.thumbnail_url} alt="Course thumbnail preview" className="mt-3 aspect-video w-full rounded-md border object-cover" />}
                </div>
                <p className="text-xs text-muted-foreground">Add videos and their notes from Manage Lessons after saving the course.</p>
                <div className="flex items-center gap-2">
                  <Switch checked={form.is_published} onCheckedChange={(checked) => setForm({ ...form, is_published: checked })} />
                  <Label>Published</Label>
                </div>
                <Button type="submit" className="w-full" disabled={upsertMutation.isPending}>
                  {upsertMutation.isPending ? "Saving..." : editingId ? "Update Course" : "Create Course"}
                </Button>
              </form>
            </DialogContent>
            </Dialog>
          </div>
        </div>

        {isLoading ? (
          <p className="text-muted-foreground">Loading courses...</p>
        ) : (
          <Card>
            <CardContent className="p-0">
              <Table className="min-w-[600px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Title & Videos</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Price</TableHead>
                    <TableHead>Published</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {courses?.map((course: any) => (
                    <TableRow key={course.id}>
                      <TableCell className="font-medium">
                        <div>{course.title}</div>
                        <button type="button" className="mt-1 inline-flex items-center gap-1 text-xs font-normal text-primary hover:underline" aria-expanded={expandedCourseId === course.id} onClick={() => setExpandedCourseId(expandedCourseId === course.id ? null : course.id)}>
                          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expandedCourseId === course.id ? "rotate-180" : ""}`} />
                          {courseLessons.filter((lesson: any) => lesson.course_id === course.id).length} videos
                        </button>
                        {expandedCourseId === course.id && <div className="mt-3 space-y-2 rounded-md border p-3 font-normal" onClick={(event) => event.stopPropagation()}>
                          {lessonsLoading ? <p className="text-sm text-muted-foreground">Loading videos…</p> : courseLessons.filter((lesson: any) => lesson.course_id === course.id).length === 0 ? <p className="text-sm text-muted-foreground">No videos in this course yet.</p> : courseLessons.filter((lesson: any) => lesson.course_id === course.id).map((lesson: any) => <div key={lesson.id} className="flex flex-wrap items-center justify-between gap-3 border-b pb-2 last:border-0 last:pb-0">
                            {editingLessonId === lesson.id ? <div className="grid flex-1 gap-2 sm:grid-cols-3">
                              <Input aria-label="Video title" value={lessonEdit.title} onChange={(event) => setLessonEdit({ ...lessonEdit, title: event.target.value })} />
                              <Input aria-label="Module name" value={lessonEdit.module_title} onChange={(event) => setLessonEdit({ ...lessonEdit, module_title: event.target.value })} />
                              <Input aria-label="Video order" type="number" value={lessonEdit.position} onChange={(event) => setLessonEdit({ ...lessonEdit, position: Number(event.target.value) || 0 })} />
                              <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => updateLessonMutation.mutate()} disabled={updateLessonMutation.isPending}>Save</Button><Button size="sm" variant="outline" onClick={() => setEditingLessonId(null)}>Cancel</Button></div>
                            </div> : <>
                              <div className="flex min-w-0 items-center gap-2">{lesson.thumbnail_url ? <img src={lesson.thumbnail_url} alt="" className="aspect-video w-12 shrink-0 rounded object-cover" /> : <Video className="h-4 w-4 shrink-0 text-muted-foreground" />}<div className="min-w-0"><p className="truncate text-sm">{lesson.title}</p><p className="text-xs text-muted-foreground">{lesson.module_title} · #{lesson.position}{lesson.duration_seconds ? ` · ${Math.floor(lesson.duration_seconds / 60)} min` : ""}</p></div></div>
                              <div className="flex items-center gap-1"><Button size="icon" variant="ghost" aria-label="Play lesson in StudySync" asChild><Link to={`/courses/${course.slug}/learn/${lesson.id}`}><Play className="h-4 w-4" /></Link></Button><label className="cursor-pointer rounded-md p-2 text-muted-foreground hover:text-foreground" title={lesson.thumbnail_url ? "Replace video thumbnail" : "Add video thumbnail"}><ImagePlus className="h-4 w-4" /><input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={`${lesson.thumbnail_url ? "Replace" : "Add"} thumbnail for ${lesson.title}`} onChange={async event => { const file = event.target.files?.[0]; if (!file) return; try { await saveLessonThumbnail(course.id, lesson.id, file); await queryClient.invalidateQueries({ queryKey: ["admin-course-lessons"] }); await queryClient.invalidateQueries({ queryKey: ["public-course-lessons", course.id] }); toast.success("Video thumbnail saved"); } catch (error: any) { toast.error(error.message); } event.target.value = ""; }} /></label><Button size="icon" variant="ghost" aria-label="Edit video details" onClick={() => { setEditingLessonId(lesson.id); setLessonEdit({ title: lesson.title, module_title: lesson.module_title || "", position: lesson.position || 0 }); }}><Pencil className="h-4 w-4" /></Button><Button size="icon" variant="ghost" aria-label="Remove video from course" className="text-destructive" onClick={() => { if (confirm("Remove this lesson from the course? The YouTube video itself will remain on your channel.")) removeLessonMutation.mutate(lesson.id); }}><Trash2 className="h-4 w-4" /></Button><a className="p-2 text-muted-foreground hover:text-foreground" aria-label="Open video details" target="_blank" rel="noreferrer" href={`https://studio.youtube.com/video/${encodeURIComponent(lesson.youtube_video_id)}/edit`}><ExternalLink className="h-4 w-4" /></a></div>
                            </>}
                          </div>)}
                        </div>}
                      </TableCell>
                      <TableCell>{course.category || "—"}</TableCell>
                      <TableCell>{formatPrice(course.price)}</TableCell>
                      <TableCell>
                        <Switch
                          checked={course.is_published}
                          onCheckedChange={(checked) => togglePublish.mutate({ id: course.id, is_published: checked })}
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="ghost" size="icon" onClick={() => openEdit(course)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive"
                            onClick={() => {
                              if (confirm("Delete this course?")) deleteMutation.mutate(course.id);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {courses?.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                        No courses yet. Click "Add Course" to get started.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default AdminCourses;
