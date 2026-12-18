import Navbar from "@/components/Navbar";
import CourseCard from "@/components/CourseCard";
import CourseCardSkeleton from "@/components/CourseCardSkeleton";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export default function CourseCatalog() {
  const { data: courses, isLoading, isError, refetch } = useQuery({
    queryKey: ["courses"],
    queryFn: async () => {
      const { data, error } = await supabase.from("courses").select("*").eq("is_published", true).order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });
  return <div className="min-h-screen bg-background"><Navbar /><main className="container mx-auto px-4 py-10 sm:py-14 page-enter">
    <h1 className="mb-2 text-3xl font-bold hero-word-enter sm:text-4xl">Explore Courses</h1>
    <p className="mb-8 text-muted-foreground hero-word-enter [animation-delay:120ms]">Browse all published courses and find your next lesson.</p>
    {isLoading ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <CourseCardSkeleton key={i} />)}</div>
      : isError ? <div role="alert" className="rounded-lg border p-6 text-center">Courses could not be loaded. <Button variant="outline" className="ml-2" onClick={() => refetch()}>Try again</Button></div>
      : courses?.length ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{courses.map((course: any) => <CourseCard key={course.id} course={course} />)}</div>
      : <p className="py-12 text-center text-muted-foreground">No courses available yet.</p>}
  </main></div>;
}
