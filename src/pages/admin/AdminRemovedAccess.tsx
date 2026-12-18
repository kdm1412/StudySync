import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { formatRevenue } from "@/lib/course";
import { ArrowLeft, Search, Loader2, Download, Ban } from "lucide-react";

interface RemovedAccessItem {
  id: string;
  user_id: string;
  course_id: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  amount_paid: number | null;
  status: string;
  enrolled_at: string;
  removed_at: string;
  user_email: string | null;
  user_name: string | null;
  course_title: string | null;
}

const AdminRemovedAccess = () => {
  const [searchQuery, setSearchQuery] = useState("");

  // Fetch removed enrollments
  const { data: enrollments, isLoading, error } = useQuery({
    queryKey: ["admin-removed-access"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select("*")
        .eq("status", "removed")
        .order("removed_at", { ascending: false });

      if (error) throw error;
      return data as RemovedAccessItem[];
    },
  });

  // Fetch profiles for all users
  const userIds = enrollments?.map(e => e.user_id) || [];
  const { data: profiles } = useQuery({
    queryKey: ["admin-removed-access-profiles", userIds],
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
    queryKey: ["admin-removed-access-courses", courseIds],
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
  const enrichedItems = enrollments?.map(e => ({
    ...e,
    user_email: profileMap.get(e.user_id)?.email || null,
    user_name: profileMap.get(e.user_id)?.full_name || null,
    course_title: courseMap.get(e.course_id)?.title || null,
  }));

  const filteredItems = enrichedItems?.filter(e => 
    searchQuery.length < 3 || 
    e.user_email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    e.user_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    e.course_title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    e.razorpay_payment_id?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const exportCSV = () => {
    if (!enrichedItems?.length) return;
    
    const headers = ["User Email", "User Name", "Course", "Amount", "Payment ID", "Enrolled At", "Removed At"];
    const rows = enrichedItems.map(e => [
      e.user_email || e.user_id || "—",
      e.user_name || "—",
      e.course_title || e.course_id || "—",
      e.amount_paid ? formatRevenue(e.amount_paid) : "—",
      e.razorpay_payment_id || "—",
      new Date(e.enrolled_at).toLocaleString(),
      new Date(e.removed_at).toLocaleString(),
    ]);
    
    const csv = [headers, ...rows].map(r => r.map(cell => `"${cell}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `removed-access-${new Date().toISOString().split("T")[0]}.csv`;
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
            <div>
              <h1 className="text-3xl font-bold text-foreground">Removed Access</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Users whose course access has been revoked. Revenue is retained.
              </p>
            </div>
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
            <Button variant="outline" onClick={exportCSV} disabled={!enrichedItems?.length}>
              <Download className="mr-2 h-4 w-4" />
              Export
            </Button>
          </div>
        </div>

        <Card className="mb-6">
          <CardContent className="flex items-center gap-4 p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30">
              <Ban className="h-6 w-6 text-red-600 dark:text-red-400" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total Removed Access</p>
              <p className="text-3xl font-bold">{enrichedItems?.length || 0}</p>
            </div>
            <div className="ml-auto text-right">
              <p className="text-sm text-muted-foreground">Revenue Retained</p>
              <p className="text-xl font-semibold">
                {formatRevenue(enrichedItems?.reduce((sum, e) => sum + (e.amount_paid || 0), 0) || 0)}
              </p>
            </div>
          </CardContent>
        </Card>

        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : error ? (
          <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-8 text-center">
            <p className="text-destructive font-medium">Failed to load removed access data</p>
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
                    <TableHead>Payment ID</TableHead>
                    <TableHead>Enrolled</TableHead>
                    <TableHead>Removed</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredItems?.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="font-medium">{item.user_name || "—"}</div>
                        <div className="text-xs text-muted-foreground">{item.user_email || item.user_id?.slice(0, 8)}</div>
                      </TableCell>
                      <TableCell>{item.course_title || item.course_id?.slice(0, 8) || "—"}</TableCell>
                      <TableCell>
                        {item.amount_paid ? formatRevenue(item.amount_paid) : "—"}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {item.razorpay_payment_id || "—"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {new Date(item.enrolled_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {new Date(item.removed_at).toLocaleDateString()}
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredItems?.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                        {searchQuery.length >= 3 ? "No results found." : "No removed access records yet."}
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

export default AdminRemovedAccess;
