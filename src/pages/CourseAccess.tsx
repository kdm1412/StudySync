import { useParams, Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ExternalLink, ShieldAlert, BookOpen, PlayCircle, Clock, FolderOpen, ArrowLeft } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";

interface Lesson {
  title: string;
  url: string;
  duration: string;
}

interface Topic {
  name: string;
  lessons: Lesson[];
}

interface Module {
  module_number: number;
  title: string;
  duration: string;
  source: string;
  topics: Topic[];
}

interface SupplementaryResource {
  name: string;
  url: string;
}

interface Curriculum {
  total_duration: string;
  total_videos: string;
  skill_level: string;
  modules: Module[];
  supplementary_resources?: {
    documentation?: SupplementaryResource[];
    practice_platforms?: SupplementaryResource[];
    youtube_channels?: SupplementaryResource[];
    coding_challenges?: SupplementaryResource[];
  };
}

const CourseAccess = () => {
  const queryClient = useQueryClient();
  const { slug } = useParams<{ slug: string }>();
  const { user, role } = useAuth();
  const [expandedModules, setExpandedModules] = useState<number[]>([1]);

  // First fetch the course to get its ID and curriculum
  const { data: course, isLoading: courseLoading } = useQuery({
    queryKey: ["course", slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("id, slug, title, thumbnail_url, curriculum, drive_link")
        .eq("slug", slug)
        .single();
      if (error) throw error;
      return data as unknown as {
        id: string;
        slug: string;
        title: string;
        thumbnail_url: string | null;
        curriculum: Curriculum | null;
        drive_link: string;
      };
    },
  });

  // Check enrollment
  const { data: isEnrolled, isLoading: enrollmentLoading } = useQuery({
    queryKey: ["enrollment-check", course?.id, user?.id, role],
    enabled: !!course && !!user,
    queryFn: async () => {
      // Admins have access to all courses
      if (role === "admin") return true;
      
      const { data } = await supabase
        .from("enrollments")
        .select("id, status")
        .eq("user_id", user!.id)
        .eq("course_id", course!.id)
        .maybeSingle();
      return !!data && data.status !== "removed";
    },
  });

  const { data: managedLessons = [] } = useQuery({
    queryKey: ["course-lessons", course?.id],
    enabled: !!course?.id && !!isEnrolled,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("lessons").select("id, title, module_title, position, duration_seconds, youtube_video_id").eq("course_id", course!.id).eq("is_published", true).order("position");
      if (error) return [];
      return data || [];
    },
  });
  const missingDurations = managedLessons.filter((lesson: any) => !lesson.duration_seconds && lesson.youtube_video_id);
  useQuery({
    queryKey: ["course-duration-refresh", course?.id],
    enabled: role === "admin" && missingDurations.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: false,
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Sign in to refresh video durations");
      let updated = false;
      for (const lesson of missingDurations) {
        const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/youtube-video-details`, {
          method: "POST",
          headers: { Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ videoId: lesson.youtube_video_id }),
        });
        if (!response.ok) continue;
        const details = await response.json();
        if (!Number.isFinite(details.durationSeconds) || details.durationSeconds <= 0) continue;
        const { error } = await (supabase as any).from("lessons").update({ duration_seconds: details.durationSeconds }).eq("id", lesson.id);
        if (!error) updated = true;
      }
      if (updated) await queryClient.invalidateQueries({ queryKey: ["course-lessons", course?.id] });
      return updated;
    },
  });

  const isLoading = courseLoading || enrollmentLoading;
  const curriculum = course?.curriculum;
  const totalLessonSeconds = managedLessons.reduce((total: number, lesson: any) => total + (lesson.duration_seconds || 0), 0);
  const totalLessonDuration = totalLessonSeconds ? `${Math.floor(totalLessonSeconds / 60)}:${String(totalLessonSeconds % 60).padStart(2, "0")}` : "Pending";
  const legacyModules = Array.isArray(curriculum?.modules) ? curriculum.modules : [];
  const resources = curriculum?.supplementary_resources;

  const toggleModule = (moduleNum: number) => {
    setExpandedModules((prev) =>
      prev.includes(moduleNum)
        ? prev.filter((n) => n !== moduleNum)
        : [...prev, moduleNum]
    );
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="container mx-auto px-4 py-16 text-center">
          <h1 className="mb-4 text-2xl font-bold text-foreground">Course Not Found</h1>
          <Link to="/"><Button>Back to Courses</Button></Link>
        </div>
      </div>
    );
  }

  if (!isEnrolled) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="container mx-auto px-4 py-16 text-center">
          <ShieldAlert className="mx-auto mb-4 h-16 w-16 text-destructive/60" />
          <h1 className="mb-2 text-2xl font-bold text-foreground">Access Denied</h1>
          <p className="mb-6 text-muted-foreground">You need to enroll in this course to access the content.</p>
          <div className="flex justify-center gap-3">
            <Link to={`/courses/${course.slug}`}><Button>View Course</Button></Link>
            <Link to="/"><Button variant="outline">Browse Courses</Button></Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-8">
        {/* Back Button */}
        <Link to="/dashboard" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-4 w-4" /> Back to My Courses
        </Link>

        {/* Course Header */}
        <div className="mb-8">
          <h1 className="mb-2 text-3xl font-bold text-foreground">{course.title}</h1>
          <p className="text-muted-foreground">Welcome back! Continue your learning journey.</p>
        </div>

        <div className="grid gap-8 lg:grid-cols-3">
          {/* Main Content - Curriculum */}
          <div className="lg:col-span-2 space-y-6">
            {managedLessons.length > 0 && (
              <Card>
                <CardContent className="p-4">
                  <h2 className="mb-3 text-lg font-semibold">StudySync lessons</h2>
                  <div className="space-y-2">
                    {managedLessons.map((managedLesson: any, index: number) => (
                      <Link key={managedLesson.id} to={`/courses/${course.slug}/learn/${managedLesson.id}`} className="flex items-center gap-3 rounded-md border p-3 hover:bg-muted">
                        <PlayCircle className="h-5 w-5 text-primary" />
                        <span className="flex-1">{index + 1}. {managedLesson.title}</span>
                        <span className="text-xs text-muted-foreground">{managedLesson.module_title}</span>
                      </Link>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
            {legacyModules.map((module) => (
              <Card key={module.module_number}>
                <CardContent className="p-0">
                  {/* Module Header */}
                  <button
                    onClick={() => toggleModule(module.module_number)}
                    className="w-full p-4 text-left hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-semibold text-foreground">
                          Module {module.module_number}: {module.title}
                        </h3>
                        <p className="text-sm text-muted-foreground">
                          {module.duration} • {module.source}
                        </p>
                      </div>
                      <span className="text-muted-foreground">
                        {expandedModules.includes(module.module_number) ? "−" : "+"}
                      </span>
                    </div>
                  </button>

                  {/* Module Content */}
                  {expandedModules.includes(module.module_number) && (
                    <div className="border-t">
                      {(Array.isArray(module.topics) ? module.topics : []).map((topic, topicIndex) => (
                        <div key={topicIndex} className="p-4 border-b last:border-b-0">
                          <h4 className="mb-3 text-sm font-medium text-muted-foreground uppercase tracking-wide">
                            {topic.name}
                          </h4>
                          <ul className="space-y-2">
                            {(Array.isArray(topic.lessons) ? topic.lessons : []).map((lesson, lessonIndex) => (
                              <li key={lessonIndex}>
                                <a
                                  href={lesson.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-3 p-2 rounded-md hover:bg-muted transition-colors group"
                                >
                                  <PlayCircle className="h-5 w-5 text-primary flex-shrink-0" />
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-foreground truncate group-hover:text-primary">
                                      {lesson.title}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <Clock className="h-3 w-3" />
                                    {lesson.duration}
                                  </div>
                                  <ExternalLink className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}

            {/* Supplementary Resources */}
            {resources && (
              <Card>
                <CardContent className="p-6">
                  <h3 className="mb-4 text-lg font-semibold text-foreground">Supplementary Resources</h3>
                  
                  {Array.isArray(resources.documentation) && (
                    <div className="mb-4">
                      <h4 className="mb-2 text-sm font-medium text-muted-foreground uppercase">Documentation</h4>
                      <div className="flex flex-wrap gap-2">
                        {resources.documentation.map((doc, i) => (
                          <a
                            key={i}
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1 text-sm bg-muted rounded-full hover:bg-muted/80 transition-colors"
                          >
                            {doc.name}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {Array.isArray(resources.practice_platforms) && (
                    <div className="mb-4">
                      <h4 className="mb-2 text-sm font-medium text-muted-foreground uppercase">Practice Platforms</h4>
                      <div className="flex flex-wrap gap-2">
                        {resources.practice_platforms.map((platform, i) => (
                          <a
                            key={i}
                            href={platform.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1 text-sm bg-primary/10 text-primary rounded-full hover:bg-primary/20 transition-colors"
                          >
                            {platform.name}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {Array.isArray(resources.youtube_channels) && (
                    <div>
                      <h4 className="mb-2 text-sm font-medium text-muted-foreground uppercase">YouTube Channels</h4>
                      <div className="flex flex-wrap gap-2">
                        {resources.youtube_channels.map((channel, i) => (
                          <a
                            key={i}
                            href={channel.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1 text-sm bg-muted rounded-full hover:bg-muted/80 transition-colors"
                          >
                            {channel.name}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            <Card>
              <CardContent className="p-6">
                <img
                  src={course.thumbnail_url || "/placeholder.svg"}
                  alt={course.title}
                  className="mb-4 aspect-video w-full rounded-md object-cover"
                />
                <h3 className="mb-2 font-semibold text-foreground">Lesson Notes</h3>
                <p className="mb-4 text-sm text-muted-foreground">
                  Open a lesson to read its notes alongside the video.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <h3 className="mb-4 font-semibold text-foreground">Course Stats</h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Total Duration</span>
                    <span className="font-medium">{curriculum?.total_duration || totalLessonDuration}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Total Videos</span>
                    <span className="font-medium">{curriculum?.total_videos || managedLessons.length}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Skill Level</span>
                    <span className="font-medium">{curriculum?.skill_level || "—"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Modules</span>
                    <span className="font-medium">{legacyModules.length || new Set(managedLessons.map((lesson: any) => lesson.module_title)).size}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CourseAccess;
