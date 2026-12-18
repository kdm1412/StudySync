import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { CheckCircle, BookOpen, ArrowLeft, Loader2, PlayCircle, Clock, Lock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatPrice } from "@/lib/course";
import { toast } from "sonner";

declare global {
  interface Window {
    Razorpay: any;
  }
}

const loadRazorpayScript = (): Promise<boolean> => {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

type PublicLesson = {
  id: string;
  title: string;
  module_title: string;
  duration_seconds: number;
  thumbnail_url: string | null;
};

const CourseDetail = () => {
  const { slug } = useParams<{ slug: string }>();
  const { user, role } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [paying, setPaying] = useState(false);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [paymentIdToRecover, setPaymentIdToRecover] = useState("");
  const [showRecovery, setShowRecovery] = useState(false);

  const { data: course, isLoading } = useQuery({
    queryKey: ["course", slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("*")
        .eq("slug", slug)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const { data: isEnrolled, isLoading: enrollmentLoading } = useQuery({
    queryKey: ["enrollment-check", course?.id, user?.id],
    enabled: !!course && !!user,
    queryFn: async () => {
      // Admins have access to all courses
      if (role === "admin") return true;
      
      const { data } = await supabase
        .from("enrollments")
        .select("id, status")
        .eq("user_id", user!.id)
        .eq("course_id", course!.id)
        .maybeSingle();
      return !!data && data.status !== "removed";
    },
    staleTime: 30 * 1000, // 30 seconds
  });

  const { data: publicLessons = [], isLoading: lessonsLoading, isError: lessonsError } = useQuery({
    queryKey: ["public-course-lessons", course?.id],
    enabled: !!course?.id,
    queryFn: async (): Promise<PublicLesson[]> => {
      const { data, error } = await (supabase as any).rpc("list_public_course_lessons", { p_course_id: course!.id });
      if (error) throw error;
      return data || [];
    },
  });

  const pendingPaymentKey = user && course ? `studysync-pending-payment:v2:${user.id}:${course.id}` : null;
  useEffect(() => {
    if (!pendingPaymentKey) return;
    // Test checkout records from before the reset must not block a fresh purchase.
    localStorage.removeItem(`studysync-pending-payment:${user!.id}:${course!.id}`);
    const storedPaymentId = localStorage.getItem(pendingPaymentKey) || "";
    setPaymentIdToRecover(storedPaymentId);
    setShowRecovery(!!storedPaymentId);
  }, [pendingPaymentKey]);

  const confirmPayment = async (paymentId: string, orderId?: string, signature?: string) => {
    if (!course) return;
    setPaying(true);
    setConfirmingPayment(true);
    setShowRecovery(false);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Sign in again, then confirm your payment.");
      const verifyRes = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/verify-payment`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({
          course_id: course.id,
          razorpay_payment_id: paymentId,
          ...(orderId && signature ? { razorpay_order_id: orderId, razorpay_signature: signature } : {}),
        }),
      });
      const result = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok || !result.success) throw new Error(result.error || "Payment confirmation is pending.");
      if (pendingPaymentKey) localStorage.removeItem(pendingPaymentKey);
      setPaymentIdToRecover("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["enrollment-check"] }),
        queryClient.invalidateQueries({ queryKey: ["my-enrollments"] }),
      ]);
      toast.success("Enrollment confirmed. Opening your course…");
      navigate(`/courses/${course.slug}/access`);
    } catch (error) {
      setShowRecovery(true);
      toast.error(`${error instanceof Error ? error.message : "Could not confirm payment."} Payment ID: ${paymentId}`);
    } finally {
      setConfirmingPayment(false);
      setPaying(false);
    }
  };

  const handleEnroll = async () => {
    if (!user || !course) return;

    if (paymentIdToRecover.trim()) {
      toast.error("Confirm your existing payment before starting another checkout.");
      return;
    }

    setPaying(true);
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded) {
        toast.error("Failed to load payment gateway. Please try again.");
        setPaying(false);
        return;
      }

      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;
      if (!token) throw new Error("Your session expired. Please sign in again.");
      
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-order`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'apikey': import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ course_id: course.id })
      });
      
      const data = await response.json().catch(() => ({}));
      
      if (!response.ok) {
        toast.error(data.error || "Failed to create order");
        setPaying(false);
        return;
      }

      const options = {
        key: data.key_id,
        amount: data.amount,
        currency: data.currency,
        name: "StudySync",
        description: data.course_title,
        order_id: data.order_id,
        handler: async (paymentResponse: any) => {
          toast.info("Payment received. Confirming your enrollment…");
          if (pendingPaymentKey) localStorage.setItem(pendingPaymentKey, paymentResponse.razorpay_payment_id);
          setPaymentIdToRecover(paymentResponse.razorpay_payment_id);
          await confirmPayment(paymentResponse.razorpay_payment_id, paymentResponse.razorpay_order_id, paymentResponse.razorpay_signature);
        },
        modal: {
          ondismiss: () => setPaying(false),
        },
        prefill: {
          email: user.email,
        },
        theme: {
          color: "#2563EB",
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", (event: any) => {
        toast.error(event?.error?.description || "Payment failed. You have not been enrolled.");
        setPaying(false);
      });
      rzp.open();
    } catch (err) {
      console.error("Payment initialization failed", err);
      toast.error(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setPaying(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="container mx-auto px-4 py-16 text-center">
          <h1 className="mb-4 text-2xl font-bold text-foreground">Course Not Found</h1>
          <p className="mb-6 text-muted-foreground">The course you're looking for doesn't exist.</p>
          <Link to="/"><Button>Back to Courses</Button></Link>
        </div>
      </div>
    );
  }

  const highlights: string[] = Array.isArray(course.highlights) ? course.highlights : [];
  
  // Parse curriculum from the new structure
  const curriculumData = course.curriculum as {
    modules?: Array<{
      module_number: number;
      title: string;
      duration: string;
      topics?: Array<{
        name: string;
        lessons?: Array<{ title: string; duration: string; url?: string }>;
      }>;
    }>;
  } | null;
  
  const modules = curriculumData?.modules || [];
  const canWatchLessons = role === "admin" || !!isEnrolled;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <section className="relative border-b bg-muted/40">
        <div className="container mx-auto px-4 py-12 md:py-16">
          <Link to="/" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Back to Courses
          </Link>
          <div className="grid gap-8 md:grid-cols-3">
            <div className="md:col-span-2">
              <span className="mb-3 inline-block rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                {course.category}
              </span>
              <h1 className="mb-4 text-3xl font-extrabold tracking-tight text-foreground md:text-4xl">
                {course.title}
              </h1>
              <div>
                <h2 className="mb-3 text-xl font-bold text-foreground">About This Course</h2>
                <p className="leading-relaxed text-muted-foreground">{course.description || course.short_description}</p>
              </div>
            </div>
            <div className="flex items-start justify-end">
              <Card className="w-full md:max-w-xs">
                <CardContent className="p-6">
                  <img src={course.thumbnail_url} alt={course.title} className="mb-4 aspect-video w-full rounded-md object-cover" />
                  <div className="mb-4 text-3xl font-extrabold text-foreground">
                    {role === "admin" ? "FREE" : formatPrice(course.price)}
                  </div>
                  {isEnrolled ? (
                    <Link to={`/courses/${course.slug}/access`}>
                      <Button className="w-full" size="lg"><BookOpen className="mr-2 h-4 w-4" /> Access Course</Button>
                    </Link>
                  ) : user ? (
                    role === "admin" ? (
                      <Link to={`/courses/${course.slug}/access`}>
                        <Button className="w-full" size="lg"><BookOpen className="mr-2 h-4 w-4" /> Access Course (Admin)</Button>
                      </Link>
                    ) : (
                      <div className="space-y-4">
                        <Button className="w-full" size="lg" onClick={handleEnroll} disabled={paying || confirmingPayment || !!paymentIdToRecover.trim()}>
                          {confirmingPayment ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Confirming payment...</> : paying ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing...</> : "Enroll Now"}
                        </Button>
                        {confirmingPayment ? (
                          <p className="text-center text-sm text-muted-foreground" role="status">Activating your course access…</p>
                        ) : showRecovery ? (
                          <div className="space-y-2 border-t pt-4">
                            <label htmlFor="recover-payment-id" className="text-sm font-medium">Confirm an existing payment</label>
                            <Input id="recover-payment-id" placeholder="Razorpay Payment ID (pay_...)" value={paymentIdToRecover} onChange={(event) => setPaymentIdToRecover(event.target.value.trim())} />
                            <Button variant="outline" className="w-full" disabled={paying || !paymentIdToRecover.trim()} onClick={() => void confirmPayment(paymentIdToRecover.trim())}>Confirm payment</Button>
                          </div>
                        ) : (
                          <button type="button" className="w-full text-center text-xs text-muted-foreground underline-offset-2 hover:underline focus-visible:underline" onClick={() => setShowRecovery(true)}>Already paid? Recover access</button>
                        )}
                      </div>
                    )
                  ) : (
                    <Link to="/auth/login">
                      <Button className="w-full" size="lg">Enroll Now</Button>
                    </Link>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      <section className="container mx-auto px-4 py-12" aria-labelledby="course-videos-heading">
        <div className="mb-5 flex items-baseline justify-between gap-3">
          <h2 id="course-videos-heading" className="text-xl font-bold text-foreground">Videos in this course</h2>
          {!lessonsLoading && !lessonsError && <span className="shrink-0 text-sm text-muted-foreground">{publicLessons.length} videos</span>}
        </div>
        {lessonsLoading ? (
          <p className="text-sm text-muted-foreground" role="status">Loading videos…</p>
        ) : lessonsError ? (
          <p className="text-sm text-muted-foreground">Could not load the video list right now.</p>
        ) : publicLessons.length === 0 ? (
          <p className="rounded-lg border bg-card p-5 text-sm text-muted-foreground">Videos are coming soon.</p>
        ) : (
          <div className="grid gap-x-5 gap-y-8 md:grid-cols-2">
            {publicLessons.map((lesson, index) => (
              <article key={lesson.id} className="group min-w-0">
                <div className="relative aspect-video overflow-hidden rounded-xl bg-muted">
                  <img src={lesson.thumbnail_url || course.thumbnail_url || "/placeholder.svg"} alt="" loading="lazy" className="h-full w-full object-cover" />
                  <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-xs font-medium text-white">
                    {lesson.duration_seconds > 0 ? `${Math.floor(lesson.duration_seconds / 60)}:${String(lesson.duration_seconds % 60).padStart(2, "0")}` : "Video"}
                  </span>
                  {canWatchLessons ? (
                    <Link to={`/courses/${course.slug}/learn/${lesson.id}`} className="absolute inset-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" aria-label={`Watch ${lesson.title}`} />
                  ) : (
                    <span className="absolute left-2 top-2 rounded-full bg-black/70 p-2 text-white" aria-label="Enroll to watch"><Lock className="h-4 w-4" /></span>
                  )}
                </div>
                <div className="mt-3 flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground" aria-hidden="true">
                    {canWatchLessons ? <PlayCircle className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-2 font-semibold leading-snug text-foreground">
                      {canWatchLessons ? <Link to={`/courses/${course.slug}/learn/${lesson.id}`} className="hover:underline focus-visible:underline">{lesson.title}</Link> : lesson.title}
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">{lesson.module_title || "Course content"} · Video {index + 1}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {(highlights.length > 0 || modules.length > 0) && <section className="container mx-auto px-4 py-12">
        <div className="grid gap-12 md:grid-cols-3">
          <div className="md:col-span-2 space-y-10">
            {highlights.length > 0 && (
              <div>
                <h2 className="mb-4 text-xl font-bold text-foreground">What You'll Learn</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {highlights.map((h, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <CheckCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-primary" />
                      <span className="text-sm text-muted-foreground">{h}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {modules.length > 0 && (
              <div>
                <h2 className="mb-4 text-xl font-bold text-foreground">Course Curriculum</h2>
                <div className="space-y-4">
                  {modules.map((module) => (
                    <Card key={module.module_number}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between mb-3">
                          <div>
                            <h3 className="font-semibold text-foreground">
                              Module {module.module_number}: {module.title}
                            </h3>
                            <p className="text-sm text-muted-foreground">{module.duration}</p>
                          </div>
                          {!isEnrolled && <Lock className="h-4 w-4 text-muted-foreground" />}
                        </div>
                        
                        {module.topics?.map((topic, topicIndex) => (
                          <div key={topicIndex} className="mb-3 last:mb-0">
                            <h4 className="text-sm font-medium text-muted-foreground mb-2">
                              {topic.name}
                            </h4>
                            <ul className="space-y-1">
                              {topic.lessons?.map((lesson, lessonIndex) => (
                                <li 
                                  key={lessonIndex} 
                                  className="flex items-center gap-2 text-sm text-muted-foreground"
                                >
                                  {isEnrolled ? (
                                    <BookOpen className="h-3.5 w-3.5 flex-shrink-0 text-primary" />
                                  ) : (
                                    <PlayCircle className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
                                  )}
                                  <span className="flex-1">{lesson.title}</span>
                                  <span className="text-xs text-muted-foreground/70">
                                    <Clock className="h-3 w-3 inline mr-1" />
                                    {lesson.duration}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  ))}
                </div>
                
                {!isEnrolled && (
                  <p className="mt-4 text-center text-sm text-muted-foreground">
                    <Lock className="h-3 w-3 inline mr-1" />
                    Enroll now to unlock all video links and course materials
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>}
      <SiteFooter />
    </div>
  );
};

export default CourseDetail;
