import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { formatRevenue } from "@/lib/course";
import { ArrowLeft, Search, Loader2, Download, IndianRupee, Ban } from "lucide-react";

interface RevenueItem {
  id: string;
  user_id: string;
  course_id: string;
  razorpay_payment_id: string | null;
  amount_paid: number | null;
  enrolled_at: string;
  removed_at: string | null;
  user_email: string | null;
  course_title: string | null;
}

const AdminRevenue = () => {
  const [searchQuery, setSearchQuery] = useState("");

  // Fetch enrollments with active status (payments)
  const { data: enrollments, isLoading: isLoadingEnrollments, error } = useQuery({
    queryKey: ["admin-revenue"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select("*")
        .order("enrolled_at", { ascending: false });

      if (error) throw error;
      return data as unknown as RevenueItem[];
    },
  });

  // Fetch profiles for all enrolled users
  const userIds = enrollments?.map(e => e.user_id) || [];
  const { data: profiles } = useQuery({
    queryKey: ["admin-revenue-profiles", userIds],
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
    queryKey: ["admin-revenue-courses", courseIds],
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
  const revenueItems = enrollments?.map(e => ({
    ...e,
    user_email: profileMap.get(e.user_id)?.email || null,
    user_name: profileMap.get(e.user_id)?.full_name || null,
    course_title: courseMap.get(e.course_id)?.title || null,
  }));

  const isLoading = isLoadingEnrollments;

  const totalRevenue = revenueItems?.reduce((sum, item) => sum + (item.amount_paid || 0), 0) || 0;

  const filteredItems = revenueItems?.filter(item => 
    searchQuery.length < 3 || 
    item.user_email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.user_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.course_title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.razorpay_payment_id?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const exportCSV = () => {
    if (!revenueItems?.length) return;
    
    const headers = ["User Email", "Course", "Amount", "Payment ID", "Access", "Date"];
    const rows = revenueItems.map(item => [
      item.user_email || "—",
      item.course_title || "—",
      item.amount_paid ? formatRevenue(item.amount_paid) : "—",
      item.razorpay_payment_id || "—",
      item.removed_at ? "REMOVED" : "Active",
      new Date(item.enrolled_at).toLocaleString(),
    ]);
    
    const csv = [headers, ...rows].map(r => r.map(cell => `"${cell}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `revenue-${new Date().toISOString().split("T")[0]}.csv`;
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
            <h1 className="text-3xl font-bold text-foreground">Revenue</h1>
          </div>
          <div className="flex gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <Button variant="outline" onClick={exportCSV} disabled={!revenueItems?.length}>
              <Download className="mr-2 h-4 w-4" />
              Export
            </Button>
          </div>
        </div>

        <Card className="mb-6">
          <CardContent className="flex items-center gap-4 p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
              <IndianRupee className="h-6 w-6 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total Revenue</p>
              <p className="text-3xl font-bold">{formatRevenue(totalRevenue)}</p>
            </div>
            <div className="ml-auto text-right">
              <p className="text-sm text-muted-foreground">Transactions</p>
              <p className="text-xl font-semibold">{revenueItems?.length || 0}</p>
            </div>
          </CardContent>
        </Card>

        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : error ? (
          <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-8 text-center">
            <p className="text-destructive font-medium">Failed to load revenue data</p>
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
                    <TableHead>Access</TableHead>
                    <TableHead>Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredItems?.map((item) => (
                    <TableRow key={item.id} className={item.removed_at ? "bg-red-50 dark:bg-red-950/20" : ""}>
                      <TableCell>
                        <div className="font-medium">{item.user_name || "—"}</div>
                        <div className="text-xs text-muted-foreground">{item.user_email || item.user_id?.slice(0, 8)}</div>
                      </TableCell>
                      <TableCell>{item.course_title || item.course_id?.slice(0, 8) || "—"}</TableCell>
                      <TableCell className="font-semibold">
                        {item.amount_paid ? formatRevenue(item.amount_paid) : "—"}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {item.razorpay_payment_id || "—"}
                      </TableCell>
                      <TableCell>
                        {item.removed_at ? (
                          <div className="flex items-center gap-1 text-red-600 dark:text-red-400">
                            <Ban className="h-4 w-4" />
                            <span className="text-xs font-medium">Removed</span>
                          </div>
                        ) : (
                          <span className="text-xs text-green-600 dark:text-green-400">Active</span>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {new Date(item.enrolled_at).toLocaleDateString()}
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredItems?.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                        {searchQuery.length >= 3 ? "No transactions found matching your search." : "No revenue transactions yet."}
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

export default AdminRevenue;
