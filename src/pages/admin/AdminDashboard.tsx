import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { Card, CardContent } from "@/components/ui/card";
import { BookOpen, Users, BarChart3, IndianRupee, Ban } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatPrice, formatRevenue } from "@/lib/course";

const AdminDashboard = () => {
  const { data: coursesCount } = useQuery({
    queryKey: ["admin-courses-count"],
    queryFn: async () => {
      const { count } = await supabase.from("courses").select("*", { count: "exact", head: true });
      return count ?? 0;
    },
  });

  const { data: publishedCoursesCount } = useQuery({
    queryKey: ["admin-published-courses-count"],
    queryFn: async () => {
      const { count } = await supabase
        .from("courses")
        .select("*", { count: "exact", head: true })
        .eq("is_published", true);
      return count ?? 0;
    },
  });

  const { data: usersCount } = useQuery({
    queryKey: ["admin-users-count"],
    queryFn: async () => {
      const { count } = await supabase.from("profiles").select("*", { count: "exact", head: true });
      return count ?? 0;
    },
  });

  const { data: enrollmentsCount } = useQuery({
    queryKey: ["admin-enrollments-count"],
    queryFn: async () => {
      const { count } = await supabase
        .from("enrollments")
        .select("*", { count: "exact", head: true })
        .eq("status", "active");
      return count ?? 0;
    },
  });

  const { data: removedAccessCount } = useQuery({
    queryKey: ["admin-removed-access-count"],
    queryFn: async () => {
      const { count } = await supabase
        .from("enrollments")
        .select("*", { count: "exact", head: true })
        .eq("status", "removed");
      return count ?? 0;
    },
  });

  const { data: totalRevenue } = useQuery({
    queryKey: ["admin-total-revenue"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select("amount_paid");
      
      if (error) throw error;
      
      const total = data?.reduce((sum, e) => sum + (e.amount_paid || 0), 0) || 0;
      return total;
    },
  });

  const stats = [
    { 
      label: "Total Courses", 
      value: coursesCount ?? 0, 
      icon: BookOpen, 
      href: "/admin/courses", 
      color: "text-primary" 
    },
    { 
      label: "Published Courses", 
      value: publishedCoursesCount ?? 0, 
      icon: BookOpen, 
      href: "/admin/courses", 
      color: "text-green-500" 
    },
    {
      label: "Manage Lessons",
      value: "YouTube",
      icon: BookOpen,
      href: "/admin/lessons",
      color: "text-orange-500"
    },
    { 
      label: "Total Users", 
      value: usersCount ?? 0, 
      icon: Users, 
      href: "/admin/users", 
      color: "text-blue-500" 
    },
    { 
      label: "Active Enrollments", 
      value: enrollmentsCount ?? 0, 
      icon: BarChart3, 
      href: "/admin/enrollments", 
      color: "text-purple-500" 
    },
    { 
      label: "Removed Access", 
      value: removedAccessCount ?? 0, 
      icon: Ban, 
      href: "/admin/removed-access", 
      color: "text-red-500" 
    },
    { 
      label: "Total Revenue", 
      value: formatRevenue(totalRevenue ?? 0), 
      icon: IndianRupee, 
      href: "/admin/revenue", 
      color: "text-green-600" 
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-12">
        <h1 className="mb-8 text-3xl font-bold text-foreground">Admin Dashboard</h1>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {stats.map((stat) => (
            <Link key={stat.label} to={stat.href}>
              <Card className="transition-shadow hover:shadow-md">
                <CardContent className="flex items-center gap-4 p-6">
                  <stat.icon className={`h-10 w-10 ${stat.color}`} />
                  <div>
                    <p className="text-sm text-muted-foreground">{stat.label}</p>
                    <p className="text-2xl font-bold text-foreground">{stat.value}</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
