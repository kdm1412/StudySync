import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import { Link } from "react-router-dom";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="space-y-2"><h2 className="text-xl font-semibold text-foreground">{title}</h2><div className="space-y-3 leading-7 text-muted-foreground">{children}</div></section>;

export default function LegalPage({ kind }: { kind: "privacy" | "terms" }) {
  const privacy = kind === "privacy";
  return <div className="flex min-h-screen flex-col bg-background text-foreground"><Navbar />
    <main className="container mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:py-16">
      <p className="mb-3 text-sm text-muted-foreground">StudySync · Effective 18 December 2026</p>
      <h1 className="mb-8 text-3xl font-bold tracking-tight sm:text-4xl">{privacy ? "Privacy Policy" : "Terms of Service"}</h1>
      <div className="space-y-9 rounded-xl border bg-card p-5 sm:p-9">
        {privacy ? <>
          <Section title="About this policy"><p>StudySync provides online courses, video lessons, notes, and course enrollment. This policy explains the information used when you browse, create an account, learn, or purchase a course.</p></Section>
          <Section title="Information we use"><p>We use your account email and profile details to sign you in and manage your account. If you sign in with Google, Google supplies basic account details through Supabase Authentication. We store your course enrollments, lesson progress, and account status.</p><p>When you buy a course, Razorpay processes the payment. StudySync receives and stores payment identifiers, order information, and the resulting enrollment. We do not ask you to enter card details into StudySync.</p></Section>
          <Section title="How we use information"><p>We use this information to authenticate you, give you access to purchased courses, display your progress, confirm payments, prevent misuse, provide support, and operate the site.</p></Section>
          <Section title="Service providers and video"><p>Supabase hosts our authentication, database, and uploaded course materials. Razorpay handles checkout and payment processing. Lessons use embedded YouTube videos; when you play one, YouTube may receive information about your visit under its own privacy policy. Our site is hosted on Vercel, whose Web Analytics helps us understand page visits and site usage. Each provider processes information needed to deliver its service.</p><p>Administrative YouTube upload authorization is used to upload course videos to the StudySync channel; it is separate from a learner’s Google sign-in.</p></Section>
          <Section title="Storage and security"><p>Account sessions and limited site preferences may be stored in your browser. We use access controls for course records and notes. No online service can guarantee absolute security. We retain account, enrollment, and payment records for as long as needed to provide the service and meet applicable obligations.</p></Section>
          <Section title="Your choices"><p>You can request access to, correction of, or deletion of your account information through StudySync support. Some purchase records may need to be retained for payment, accounting, or legal reasons. You can also manage your Google account permissions in your Google Account settings.</p></Section>
          <Section title="Changes"><p>We may update this policy as the service changes. The effective date above shows when this version was issued. For questions about this policy, contact the StudySync team through the support contact provided with your course or purchase.</p></Section>
        </> : <>
          <Section title="Using StudySync"><p>By using StudySync, you agree to these terms. You must provide accurate account details, keep your sign-in secure, and use the site lawfully. One active login per account may be enforced; signing in on another device can end the earlier session.</p></Section>
          <Section title="Courses and access"><p>Course pages describe the available lessons and price. A successful payment grants access to the purchased course through your account, subject to these terms. Course materials are for your personal learning use. You may not redistribute, sell, or publicly post videos, notes, or account access.</p><p>We may update course lessons or materials. Availability can be affected by our service providers, including YouTube.</p></Section>
          <Section title="Payments"><p>Paid checkout is handled by Razorpay. The amount shown at checkout is the amount you authorize. If a payment succeeds but access does not appear, contact StudySync support with your payment ID so the transaction can be checked. Do not share card details or passwords with support.</p></Section>
          <Section title="Course access and support"><p>Course purchases are non-refundable except where a refund is required by applicable law. If you have trouble accessing a purchased course or using its lessons, first use the recovery and troubleshooting options provided on StudySync. If the problem remains unresolved, email the StudySync support team with your account email, course name, a description of the problem, and your payment ID if relevant. Do not send passwords or card details.</p></Section>
          <Section title="Acceptable use"><p>Do not share accounts, bypass access controls, interfere with playback or payments, scrape course content, or use the site in a way that harms other learners or the service. We may suspend access for misuse or fraud, subject to applicable law.</p></Section>
          <Section title="Third-party services"><p>StudySync uses Google sign-in, YouTube playback, Supabase infrastructure, and Razorpay checkout. Those services may have their own terms and policies. StudySync cannot guarantee uninterrupted availability of a third-party service.</p></Section>
          <Section title="Changes and contact"><p>We may revise these terms and show the new effective date here. For questions about a course, payment, or these terms, contact the StudySync team through the support contact provided with your course or purchase.</p><p>See our <Link className="underline hover:text-foreground" to="/privacy-policy">Privacy Policy</Link> for information about personal data.</p></Section>
        </>}
      </div>
    </main><SiteFooter />
  </div>;
}
