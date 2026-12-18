import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Chrome, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

const Login = () => {
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) navigate(role === "admin" ? "/admin" : "/dashboard", { replace: true });
  }, [user, role, loading, navigate]);

  const handlePasswordLogin = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) toast.error(error.message);
  };

  const handleOAuth = async () => {
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/auth/callback` } });
    if (error) toast.error(error.message);
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) { toast.error("Enter your account email first."); return; }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/reset-password`,
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else toast.success("If an account exists for that email, a password reset link has been sent.");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10">
      <Card className="w-full max-w-sm"><CardContent className="p-8">
        <div className="mb-6 text-center"><h1 className="mb-2 text-2xl font-bold text-foreground">Welcome Back</h1><p className="text-sm text-muted-foreground">Sign in to access your courses</p></div>
        <form className="space-y-4" onSubmit={handlePasswordLogin}>
          <div className="space-y-2"><Label htmlFor="login-email">Email</Label><Input id="login-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="login-password">Password</Label><Input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          <div className="text-right"><button type="button" disabled={busy} onClick={handleForgotPassword} className="text-sm text-primary hover:underline">Forgot password?</button></div>
          <Button className="w-full" size="lg" disabled={busy}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Sign in with email</Button>
        </form>
        <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />OR<span className="h-px flex-1 bg-border" /></div>
        <Button variant="outline" className="w-full gap-2" size="lg" onClick={handleOAuth}><Chrome className="h-5 w-5" />Continue with Google</Button>
        <p className="mt-5 text-center text-sm text-muted-foreground">New to StudySync? <Link to="/auth/signup" className="font-medium text-primary hover:underline">Create an account</Link></p>
        <div className="mt-6 text-center"><Link to="/" className="text-sm text-primary hover:underline">← Back to courses</Link></div>
      </CardContent></Card>
    </div>
  );
};

export default Login;
