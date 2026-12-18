import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const ResetPassword = () => {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive) setReady(!!data.session);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) setReady(true);
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  const savePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (password.length < 8) { toast.error("Use a password with at least 8 characters."); return; }
    if (password !== confirmPassword) { toast.error("The passwords do not match."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Password set. You can now sign in with email and password.");
      await supabase.auth.signOut({ scope: "local" });
      localStorage.removeItem("studysync-active-auth");
      localStorage.removeItem("studysync-session-id");
      navigate("/auth/login", { replace: true });
    }
  };

  return <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10"><Card className="w-full max-w-sm"><CardContent className="p-8">
    <div className="mb-6 text-center"><h1 className="mb-2 text-2xl font-bold">Set your password</h1><p className="text-sm text-muted-foreground">Choose a password for email sign-in to your StudySync account.</p></div>
    {ready ? <form className="space-y-4" onSubmit={savePassword}>
      <div className="space-y-2"><Label htmlFor="new-password">New password</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="confirm-new-password">Confirm password</Label><Input id="confirm-new-password" type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></div>
      <Button className="w-full" disabled={busy}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save password</Button>
    </form> : <div className="rounded-md border p-4 text-sm text-muted-foreground">This password link is missing, expired, or already used. Request a new one from the sign-in page.</div>}
    <p className="mt-5 text-center text-sm"><Link to="/auth/login" className="text-primary hover:underline">Back to sign in</Link></p>
  </CardContent></Card></div>;
};

export default ResetPassword;
