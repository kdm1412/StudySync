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

const Signup = () => {
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) navigate(role === "admin" ? "/admin" : "/dashboard", { replace: true });
  }, [user, role, loading, navigate]);

  const handleSignup = async (event: FormEvent) => {
    event.preventDefault();
    if (password.length < 8) { toast.error("Use a password with at least 8 characters."); return; }
    if (password !== confirmPassword) { toast.error("The passwords do not match."); return; }
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else if (data.session) toast.success("Account created. Welcome to StudySync!");
    else toast.success("Account created. Check your email to confirm, then sign in.");
  };

  const handleGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/auth/callback` } });
    if (error) toast.error(error.message);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10">
      <Card className="w-full max-w-sm"><CardContent className="p-8">
        <div className="mb-6 text-center"><h1 className="mb-2 text-2xl font-bold">Create your StudySync account</h1><p className="text-sm text-muted-foreground">Create an account with email or Google.</p></div>
        <form className="space-y-4" onSubmit={handleSignup}>
          <div className="space-y-2"><Label htmlFor="signup-email">Email</Label><Input id="signup-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="signup-password">Password</Label><Input id="signup-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} /><p className="text-xs text-muted-foreground">At least 8 characters.</p></div>
          <div className="space-y-2"><Label htmlFor="signup-confirm">Confirm password</Label><Input id="signup-confirm" type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></div>
          <Button className="w-full" size="lg" disabled={busy}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Create account</Button>
        </form>
        <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />OR<span className="h-px flex-1 bg-border" /></div>
        <Button variant="outline" className="w-full gap-2" size="lg" onClick={handleGoogle}><Chrome className="h-5 w-5" />Sign up with Google</Button>
        <p className="mt-5 text-center text-sm text-muted-foreground">Already have an account? <Link to="/auth/login" className="font-medium text-primary hover:underline">Sign in</Link></p>
        <div className="mt-6 text-center"><Link to="/" className="text-sm text-primary hover:underline">← Back to courses</Link></div>
      </CardContent></Card>
    </div>
  );
};

export default Signup;
