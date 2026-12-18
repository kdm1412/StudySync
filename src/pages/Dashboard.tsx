import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import CourseCardSkeleton from "@/components/CourseCardSkeleton";
import CourseCard from "@/components/CourseCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { BookOpen } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const Dashboard = () => {
  const { user, role } = useAuth();
  const { data: publishedCourses = [], isError: catalogError } = useQuery({
    queryKey: ["courses"],
    queryFn: async () => {
      const { data, error } = await supabase.from("courses").select("*").eq("is_published", true).order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const { data: enrolledCourses = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["my-enrollments", user?.id, role],
    enabled: !!user,
    queryFn: async () => {
      if (role === "admin") {
        const { data, error } = await supabase.from("courses").select("*").order("created_at", { ascending: false });
        if (error) throw error;
        return data || [];
      }
      const { data: enrollments, error: enrollmentError } = await supabase
        .from("enrollments")
        .select("course_id")
        .eq("user_id", user!.id)
        .neq("status", "removed");
      if (enrollmentError) throw enrollmentError;

      if (!enrollments || enrollments.length === 0) return [];

      const courseIds = enrollments.map((e: any) => e.course_id);
      const { data: courses, error: coursesError } = await supabase
        .from("courses")
        .select("*")
        .in("id", courseIds);
      if (coursesError) throw coursesError;

      return courses || [];
    },
  });

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-12">
        <h1 className="mb-8 text-3xl font-bold text-foreground">My Courses</h1>

        {isLoading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <CourseCardSkeleton key={i} />
            ))}
          </div>
        ) : isError ? (
          <div role="alert" className="rounded-lg border p-6 text-center">My Courses could not be loaded. <Button variant="outline" className="ml-2" onClick={() => refetch()}>Try again</Button></div>
        ) : enrolledCourses.length === 0 ? (
          <div className="py-20 text-center">
            <BookOpen className="mx-auto mb-4 h-16 w-16 text-muted-foreground/40" />
            <h2 className="mb-2 text-xl font-semibold text-foreground">No courses yet</h2>
            <p className="mb-6 text-muted-foreground">
              You haven't enrolled in any courses. Start learning today!
            </p>
            <Link to="/">
              <Button>Browse Courses</Button>
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {enrolledCourses.map((course: any) => (
              <Card key={course.id} className="overflow-hidden">
                <img
                  src={course.thumbnail_url || "/placeholder.svg"}
                  alt={course.title}
                  className="aspect-video w-full object-cover"
                />
                <CardContent className="p-4">
                  <h3 className="mb-2 font-semibold text-foreground line-clamp-2">{course.title}</h3>
                  <Link to={`/courses/${course.slug}/access`}>
                    <Button className="w-full" size="sm">
                      <BookOpen className="mr-2 h-4 w-4" /> Access Course
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
        {role !== "admin" && <section className="mt-12 border-t pt-8">
          <h2 className="mb-5 text-2xl font-bold">Explore Courses</h2>
          {catalogError ? <p role="alert" className="text-muted-foreground">Published courses could not be loaded. <Link className="underline" to="/">Browse the catalog</Link></p> :
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{publishedCourses.map((course: any) => <CourseCard key={course.id} course={course} />)}</div>}
        </section>}
      </div>
    </div>
  );
};

export default Dashboard;
