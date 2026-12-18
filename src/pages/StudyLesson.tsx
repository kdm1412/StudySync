import { useEffect, useState } from "react";
import LessonVideo from "@/components/LessonVideo";
import LessonNotes from "@/components/LessonNotes";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, CheckCircle, ChevronLeft, ChevronRight, PlayCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

const StudyLesson = () => {
  const { slug, lessonId } = useParams<{ slug: string; lessonId: string }>();
  const { user, role } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [watchedSeconds, setWatchedSeconds] = useState(0);

  useEffect(() => {
    const blockContextMenu = (event: MouseEvent) => event.preventDefault();
    document.addEventListener("contextmenu", blockContextMenu);
    return () => document.removeEventListener("contextmenu", blockContextMenu);
  }, []);

  const { data, isLoading } = useQuery({
    queryKey: ["study-lesson", slug, lessonId, user?.id, role],
    enabled: !!user && !!slug && !!lessonId,
    queryFn: async () => {
      const { data: course, error: courseError } = await supabase.from("courses").select("id, title, slug").eq("slug", slug!).single();
      if (courseError) throw courseError;
      if (role !== "admin") {
        const { data: enrollment } = await supabase.from("enrollments").select("id, status").eq("course_id", course.id).eq("user_id", user!.id).maybeSingle();
        if (!enrollment || enrollment.status === "removed") throw new Error("You are not enrolled in this course.");
      }
      const { data: lessons, error: lessonsError } = await (supabase as any).from("lessons").select("*").eq("course_id", course.id).eq("is_published", true).order("position");
      if (lessonsError) throw lessonsError;
      if (!lessons?.length) return { course, lessons: [], progressRows: [] };
      const { data: progressRows, error: progressError } = await (supabase as any).from("lesson_progress").select("lesson_id, watched_seconds, completed").eq("user_id", user!.id).in("lesson_id", (lessons || []).map((lesson: any) => lesson.id));
      if (progressError) throw progressError;
      return { course, lessons: lessons || [], progressRows: progressRows || [] };
    },
  });

  const currentIndex = data?.lessons.findIndex((lesson: any) => lesson.id === lessonId) ?? -1;
  const lesson: any = data?.lessons[currentIndex];
  const previous = currentIndex > 0 ? data?.lessons[currentIndex - 1] : null;
  const next = currentIndex >= 0 && currentIndex < (data?.lessons.length || 0) - 1 ? data?.lessons[currentIndex + 1] : null;
  const currentProgress = data?.progressRows.find((progress: any) => progress.lesson_id === lessonId);
  const completed = currentProgress?.completed ?? false;
  const completedLessonIds = new Set((data?.progressRows || []).filter((progress: any) => progress.completed).map((progress: any) => progress.lesson_id));

  useEffect(() => {
    setWatchedSeconds(currentProgress?.watched_seconds || 0);
  }, [currentProgress?.watched_seconds, lessonId]);

  const saveProgress = useMutation({
    mutationFn: async (isCompleted: boolean) => {
      const { error } = await (supabase as any).from("lesson_progress").upsert({ user_id: user!.id, lesson_id: lessonId!, watched_seconds: watchedSeconds, completed: isCompleted, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["study-lesson", slug, lessonId, user?.id] }),
  });


  if (isLoading) return <div className="flex min-h-screen items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;
  if (!data || !lesson) return <><Navbar /><div className="container mx-auto px-4 py-20 text-center"><h1 className="text-2xl font-bold">Lesson unavailable</h1><p className="mt-2 text-muted-foreground">{!data ? "You need an active enrollment to access this lesson." : "This lesson has not been published yet."}</p><Link to={`/courses/${slug}/access`}><Button className="mt-6">Back to course</Button></Link></div></>;

  return <div className="min-h-screen bg-background"><Navbar /><main className="container mx-auto grid gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_320px]">
    <section>
      <Link to={`/courses/${slug}/access`} className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to course</Link>
      <LessonVideo videoId={lesson.youtube_video_id} title={lesson.title} />
      <div className="mt-6 flex flex-col items-start justify-between gap-4 sm:flex-row"><div><p className="text-sm text-muted-foreground">{data.course.title}</p><h1 className="mt-1 break-words text-2xl font-bold sm:text-3xl">{lesson.title}</h1></div><Button variant={completed ? "secondary" : "default"} onClick={() => saveProgress.mutate(!completed)}><CheckCircle className="mr-2 h-4 w-4" />{completed ? "Completed" : "Mark complete"}</Button></div>
      {lesson.notes_path && <div className="mt-5"><LessonNotes path={lesson.notes_path} title={lesson.title} /></div>}
      <div className="mt-6 flex justify-between border-t pt-5"><Button variant="outline" disabled={!previous} onClick={() => previous && navigate(`/courses/${slug}/learn/${previous.id}`)}><ChevronLeft className="mr-2 h-4 w-4" />Previous</Button><Button disabled={!next} onClick={() => next && navigate(`/courses/${slug}/learn/${next.id}`)}>Next<ChevronRight className="ml-2 h-4 w-4" /></Button></div>
    </section>
    <aside className="h-fit rounded-xl border bg-card p-3"><h2 className="px-3 py-2 font-semibold">Course content</h2><div className="space-y-1">{data.lessons.map((item: any, index: number) => <Link key={item.id} to={`/courses/${slug}/learn/${item.id}`} className={`flex items-center gap-3 rounded-lg p-3 text-sm ${item.id === lessonId ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}><PlayCircle className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1 break-words">{index + 1}. {item.title}</span>{completedLessonIds.has(item.id) && <CheckCircle className="h-4 w-4 shrink-0" aria-label="Completed" />}</Link>)}</div></aside>
  </main></div>;
};

export default StudyLesson;
