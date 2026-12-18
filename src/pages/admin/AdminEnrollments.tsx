import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { formatRevenue } from "@/lib/course";
import { ArrowLeft, Search, Loader2, Download, Trash2 } from "lucide-react";
import { toast } from "sonner";

interface EnrollmentWithDetails {
  id: string;
  user_id: string;
  course_id: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  amount_paid: number | null;
  status: string;
  enrolled_at: string;
  removed_at: string | null;
  user_email: string | null;
  course_title: string | null;
}

const AdminEnrollments = () => {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");

  // Fetch enrollments
  const { data: enrollments, isLoading: isLoadingEnrollments, error } = useQuery({
    queryKey: ["admin-enrollments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select("*")
        .order("enrolled_at", { ascending: false });

      if (error) throw error;
      return data as EnrollmentWithDetails[];
    },
  });

  // Fetch profiles for all enrolled users
  const userIds = enrollments?.map(e => e.user_id) || [];
  const { data: profiles } = useQuery({
    queryKey: ["admin-enrollment-profiles", userIds],
    queryFn: async () => {
      if (userIds.length === 0) return [];
      const { data, error } = await supabase
        .from("profiles")
        .select("id, email, full_name")
        .in("id", userIds);
      if (error) throw error;
      return data || [];
    },
    enabled: userIds.length > 0,
  });

  // Fetch courses for all enrollments
  const courseIds = enrollments?.map(e => e.course_id) || [];
  const { data: courses } = useQuery({
    queryKey: ["admin-enrollment-courses", courseIds],
    queryFn: async () => {
      if (courseIds.length === 0) return [];
      const { data, error } = await supabase
        .from("courses")
        .select("id, title")
        .in("id", courseIds);
      if (error) throw error;
      return data || [];
    },
    enabled: courseIds.length > 0,
  });

  // Create lookup maps
  const profileMap = new Map(profiles?.map(p => [p.id, p]) || []);
  const courseMap = new Map(courses?.map(c => [c.id, c]) || []);

  // Enrich enrollments with profile and course data
  const enrichedEnrollments = enrollments?.map(e => ({
    ...e,
    user_email: profileMap.get(e.user_id)?.email || null,
    user_name: profileMap.get(e.user_id)?.full_name || null,
    course_title: courseMap.get(e.course_id)?.title || null,
  }));

  const isLoading = isLoadingEnrollments;

  const filteredEnrollments = enrichedEnrollments?.filter(e => 
    searchQuery.length < 3 || 
    e.user_email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    e.user_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    e.course_title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    e.razorpay_payment_id?.toLowerCase().includes(searchQuery.toLowerCase())
  );

    const removeAccess = useMutation({
    mutationFn: async (enrollmentId: string) => {
      const { error } = await supabase
        .from("enrollments")
        .update({ 
          status: "removed",
          removed_at: new Date().toISOString()
        })
        .eq("id", enrollmentId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-enrollments"] });
      queryClient.invalidateQueries({ queryKey: ["admin-enrollments-count"] });
      queryClient.invalidateQueries({ queryKey: ["admin-total-revenue"] });
      queryClient.invalidateQueries({ queryKey: ["admin-removed-access"] });
      toast.success("Access removed successfully");
    },
    onError: (err: any) => toast.error(err.message),
  });

  const exportCSV = () => {
    if (!enrollments?.length) return;
    
    const headers = ["User Email", "Course", "Amount", "Status", "Payment ID", "Enrolled At"];
    const rows = enrichedEnrollments?.map(e => [
      e.user_email || e.user_id || "—",
      e.course_title || e.course_id || "—",
      e.amount_paid ? formatRevenue(e.amount_paid) : "—",
      e.status,
      e.razorpay_payment_id || "—",
      new Date(e.enrolled_at).toLocaleString(),
    ]);
    
    const csv = [headers, ...rows].map(r => r.map(cell => `"${cell}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `enrollments-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
            <h1 className="text-3xl font-bold text-foreground">Enrollment Log</h1>
          </div>
          <div className="flex gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by user or course..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <Button variant="outline" onClick={exportCSV} disabled={!enrollments?.length}>
              <Download className="mr-2 h-4 w-4" />
              Export
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : error ? (
          <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-8 text-center">
            <p className="text-destructive font-medium">Failed to load enrollments</p>
            <p className="text-sm text-muted-foreground mt-2">{(error as Error).message}</p>
          </div>
        ) : (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Course</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Payment ID</TableHead>
                    <TableHead>Enrolled</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEnrollments?.map((enrollment) => (
                    <TableRow key={enrollment.id}>
                      <TableCell>
                        <div className="font-medium">{enrollment.user_name || "—"}</div>
                        <div className="text-xs text-muted-foreground">{enrollment.user_email || enrollment.user_id?.slice(0, 8)}</div>
                      </TableCell>
                      <TableCell>{enrollment.course_title || enrollment.course_id?.slice(0, 8) || "—"}</TableCell>
                      <TableCell>
                        {enrollment.amount_paid ? formatRevenue(enrollment.amount_paid) : "—"}
                      </TableCell>
                      <TableCell>
                        {enrollment.status === "active" ? (
                          <Badge variant="default">Active</Badge>
                        ) : (
                          <Badge variant="secondary">{enrollment.status}</Badge>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {enrollment.razorpay_payment_id || "—"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {new Date(enrollment.enrolled_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right">
                        {enrollment.status !== "removed" ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive"
                            disabled={removeAccess.isPending}
                            onClick={() => {
                              if (confirm(`Remove access to "${enrollment.course_title || 'course'}" for ${enrollment.user_name || enrollment.user_email || 'user'}?`)) {
                                removeAccess.mutate(enrollment.id);
                              }
                            }}
                          >
                            {removeAccess.isPending ? (
                              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="mr-1 h-4 w-4" />
                            )}
                            Remove Access
                          </Button>
                        ) : (
                          <span className="text-sm text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredEnrollments?.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                        {searchQuery.length >= 3 ? "No enrollments found." : "No enrollments yet."}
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

export default AdminEnrollments;
