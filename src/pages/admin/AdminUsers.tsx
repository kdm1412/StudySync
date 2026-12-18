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
import { ShieldCheck, ShieldOff, Shield, Search, Loader2, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";

interface UserWithRole {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  is_blocked: boolean;
  created_at: string;
  role: 'admin' | 'user';
  enrollments_count: number;
}
const AdminUsers = () => {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");

  const { data: users, isLoading } = useQuery({
    queryKey: ["admin-users", searchQuery],
    queryFn: async () => {
      // Fetch profiles
      let query = supabase
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false });
      
      if (searchQuery.length >= 3) {
        query = query.ilike('email', `%${searchQuery}%`);
      }
      
      const { data: profiles, error } = await query;
      if (error) throw error;

      // Fetch user roles
      const { data: roles } = await supabase
        .from("user_roles")
        .select("user_id, role");
      
      const roleMap = new Map(roles?.map(r => [r.user_id, r.role]) || []);

      // Fetch enrollments count per user
      const { data: enrollments } = await supabase.from("enrollments").select("user_id");
      const enrollmentCounts: Record<string, number> = {};
      enrollments?.forEach((e: any) => {
        enrollmentCounts[e.user_id] = (enrollmentCounts[e.user_id] || 0) + 1;
      });

      return (profiles || []).map((p: any) => ({
        ...p,
        role: (roleMap.get(p.id) as 'admin' | 'user') || 'user',
        enrollments_count: enrollmentCounts[p.id] || 0,
      })) as UserWithRole[];
    },
  });

  const toggleBlock = useMutation({
    mutationFn: async ({ id, is_blocked }: { id: string; is_blocked: boolean }) => {
      const { error } = await supabase.from("profiles").update({ is_blocked }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success(vars.is_blocked ? "User blocked" : "User unblocked");
    },
    onError: (err: any) => toast.error(err.message),
  });

  const toggleRole = useMutation({
    mutationFn: async ({ userId, action }: { userId: string; action: 'grant' | 'revoke' }) => {
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;
      
      if (!token) throw new Error('Not authenticated');

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-grant-role`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            target_user_id: userId,
            action: action,
          }),
        }
      );

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to update role');
      }
      return data;
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["user-role"] });
      toast.success(vars.action === 'grant' ? "Admin access granted" : "Admin access revoked");
    },
    onError: (err: any) => toast.error(err.message),
  });

  const filteredUsers = users?.filter(u => 
    searchQuery.length < 3 || 
    u.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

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
            <h1 className="text-3xl font-bold text-foreground">Manage Users</h1>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Email</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Enrollments</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Joined</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUsers?.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell className="font-medium">{user.email || "—"}</TableCell>
                      <TableCell>{user.full_name || "—"}</TableCell>
                      <TableCell>
                        {user.role === 'admin' ? (
                          <Badge variant="default" className="gap-1">
                            <Shield className="h-3 w-3" />
                            Admin
                          </Badge>
                        ) : (
                          <Badge variant="secondary">User</Badge>
                        )}
                      </TableCell>
                      <TableCell>{user.enrollments_count}</TableCell>
                      <TableCell>
                        {user.is_blocked ? (
                          <Badge variant="destructive">Blocked</Badge>
                        ) : (
                          <Badge variant="outline">Active</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {new Date(user.created_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          {user.role === 'admin' ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={toggleRole.isPending || user.id === currentUser?.id}
                              onClick={() => toggleRole.mutate({ userId: user.id, action: 'revoke' })}
                              title={user.id === currentUser?.id ? "Cannot revoke your own admin access" : "Revoke admin access"}
                            >
                              {toggleRole.isPending ? (
                                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                              ) : (
                                <ShieldOff className="mr-1 h-4 w-4" />
                              )}
                              Revoke Admin
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={toggleRole.isPending}
                              onClick={() => toggleRole.mutate({ userId: user.id, action: 'grant' })}
                            >
                              {toggleRole.isPending ? (
                                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                              ) : (
                                <ShieldCheck className="mr-1 h-4 w-4" />
                              )}
                              Grant Admin
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={toggleBlock.isPending}
                            onClick={() => toggleBlock.mutate({ id: user.id, is_blocked: !user.is_blocked })}
                          >
                            {user.is_blocked ? "Unblock" : "Block"}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredUsers?.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                        {searchQuery.length >= 3 ? "No users found matching your search." : "No users yet."}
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

export default AdminUsers;
