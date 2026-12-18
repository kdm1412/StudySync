import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import CourseCard from "@/components/CourseCard";
import CourseCardSkeleton from "@/components/CourseCardSkeleton";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "react-router-dom";

const Index = () => {
  const { data: courses, isLoading, isError, refetch } = useQuery({
    queryKey: ["courses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("*")
        .eq("is_published", true)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <section className="border-b bg-muted/40 page-enter">
        <div className="container mx-auto px-4 py-16 text-center md:py-24">
          <h1 className="mb-4 text-4xl font-extrabold tracking-tight text-foreground hero-word-enter md:text-5xl lg:text-6xl">
            Learn from a Senior{" "}
            <span className="text-primary hero-word-enter [animation-delay:140ms]">Who's Been There</span>
          </h1>
          <p className="mx-auto mb-8 max-w-2xl text-lg text-muted-foreground hero-word-enter [animation-delay:240ms]">
            Clear lessons and useful study materials from a senior who understands the subjects and the challenges you face. Learn at your own pace.
          </p>
          <p className="mx-auto mb-6 max-w-2xl text-sm text-muted-foreground">StudySync is an online learning platform offering instructor-led courses, video lessons, and supporting study materials. Browse course details publicly; sign in is only needed to enroll and access lessons.</p>
          <Button size="lg" className="gap-2 hero-word-enter [animation-delay:340ms]" asChild>
            <Link to="/courses">
              Browse Courses <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>

      <section id="courses" className="container mx-auto px-4 py-12 page-enter [animation-delay:120ms]">
        <div className="mb-8 flex items-center justify-between gap-4"><h2 className="text-2xl font-bold text-foreground">Courses</h2><Button variant="outline" asChild><Link to="/courses">More courses <ArrowRight className="ml-2 h-4 w-4" /></Link></Button></div>
        {isLoading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <CourseCardSkeleton key={i} />
            ))}
          </div>
        ) : isError ? (
          <div role="alert" className="rounded-lg border p-6 text-center">Courses could not be loaded. <Button variant="outline" className="ml-2" onClick={() => refetch()}>Try again</Button></div>
        ) : courses && courses.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {courses.slice(0, 4).map((course: any) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </div>
        ) : (
          <p className="py-12 text-center text-muted-foreground">No courses available yet.</p>
        )}
      </section>
      <SiteFooter />
    </div>
  );
};

export default Index;
