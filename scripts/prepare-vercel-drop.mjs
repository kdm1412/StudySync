import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

writeFileSync(
  new URL("../dist/vercel.json", import.meta.url),
  JSON.stringify({
    rewrites: [
      { source: "/privacy-policy", destination: "/privacy-policy.html" },
      { source: "/terms-of-service", destination: "/terms-of-service.html" },
      { source: "/(.*)", destination: "/index.html" },
    ],
  }, null, 2) + "\n",
);

const verification = "tLrMPSCWJ0i-bJjwhWGIq5l1rKlzqyFuAbJ4kCnOBPU";
let homePage = readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
homePage = homePage.replace("</head>", `    <meta name="google-site-verification" content="${verification}" />\n  </head>`);
homePage = homePage.replace('<div id="root"></div>', `
    <main style="max-width:900px;margin:4rem auto;padding:0 1.5rem;font:16px/1.6 system-ui,sans-serif;color:#171717">
      <header><a href="/" style="font-weight:700;color:inherit;text-decoration:none">StudySync</a></header>
      <h1>Learn from a Senior Who’s Been There</h1>
      <p>StudySync is an online learning platform offering self-paced courses, video lessons, and supporting study materials taught by an experienced senior instructor. Browse public course information and find lessons for your studies.</p>
      <p><a href="/courses">Browse courses</a> · <a href="/privacy-policy">Privacy Policy</a> · <a href="/terms-of-service">Terms of Service</a></p>
    </main>
    <div id="root"></div>`);
writeFileSync(new URL("../dist/index.html", import.meta.url), homePage);

const legalPage = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | StudySync</title><meta name="description" content="${title} for StudySync, an online learning platform offering courses, video lessons, and study materials."><meta name="google-site-verification" content="${verification}"><link rel="canonical" href="https://studysync-nbs.vercel.app/${title === "Privacy Policy" ? "privacy-policy" : "terms-of-service"}"></head><body style="max-width:900px;margin:3rem auto;padding:0 1.5rem;font:16px/1.65 system-ui,sans-serif;color:#171717"><header><a href="/" style="font-weight:700;color:inherit">StudySync</a></header><main><h1>${title}</h1><p>Effective date: 18 December 2026</p>${body}</main><footer><a href="/">StudySync home</a> · <a href="/privacy-policy">Privacy Policy</a> · <a href="/terms-of-service">Terms of Service</a></footer></body></html>`;
const privacyHtml = legalPage("Privacy Policy", `
<h2>About StudySync</h2><p>StudySync is an online learning platform for public course listings, video lessons, lesson notes, learning progress, and paid course enrollment. Visitors may browse the homepage and course descriptions without signing in. An account is needed to enroll and access protected lessons.</p>
<h2>Information we collect</h2><p>Account data includes your email address, account identifier, and profile details. If you choose Google sign-in, Google provides the basic profile information you authorize. We store enrollments, lesson completion and progress, account status, and active-session records used to manage access.</p><p>When you purchase a course, Razorpay processes checkout. StudySync receives and stores order and payment identifiers, course, amount, status, and enrollment outcome. StudySync does not receive or store your full card number, CVV, or banking password. If you contact support, we use the contact details and information you provide to respond.</p><p>Our hosting and analytics providers may process IP address, browser and device details, referrer, visited pages, and diagnostic requests to deliver, protect, and understand site usage. Vercel Web Analytics measures visits and page usage.</p>
<h2>How we use information</h2><p>We use information to authenticate accounts, manage sessions, provide course and lesson access, record learning progress, confirm payments, grant or restore enrollment, prevent fraud and misuse, troubleshoot the service, answer support requests, and meet legal or accounting duties.</p>
<h2>Google sign-in and YouTube</h2><p>Google sign-in authenticates learners and shares only the profile details presented during authorization. StudySync does not use a learner’s Google credentials to access their YouTube account. Lessons are embedded from YouTube; loading or playing a video may send YouTube device, network, and viewing information. If you are signed in to Google, YouTube may associate activity with your account under Google’s policies. Separately, StudySync administrators may authorize Google OAuth with YouTube upload permission to publish course videos. This administrative permission is not required for learner sign-in.</p>
<h2>Service providers and sharing</h2><p>Supabase provides authentication, database, and course-file storage; Vercel hosts the website and provides analytics; Razorpay processes payments; Google provides sign-in; and YouTube provides video playback. These providers process information needed to provide their services under their own policies. StudySync does not sell personal information. Limited information may be disclosed to comply with law, protect users or the service, or resolve payment disputes.</p>
<h2>Retention and security</h2><p>Account and learning data are retained while needed to provide the service. Transaction records may be kept for accounting, fraud prevention, dispute resolution, and legal obligations. Support messages are kept as needed to address requests. We use access controls and reasonable safeguards; no online service can guarantee absolute security.</p>
<h2>Your choices and privacy requests</h2><p>You can manage Google permissions in your Google Account settings. You may ask StudySync to provide, correct, or delete account information by contacting the support contact provided with your course or purchase. Some payment records may need to be retained by law or to resolve disputes. Do not send passwords, full card numbers, or CVV codes in support messages.</p>
<h2>Children, updates, and contact</h2><p>Minors should use StudySync with a parent or guardian’s involvement where required by applicable law. We may update this policy as the service or legal requirements change and will revise the effective date above. For privacy questions or requests, contact StudySync through the support contact provided with your course or purchase.</p>`);
const termsHtml = legalPage("Terms of Service", `<h2>Using StudySync</h2><p>StudySync offers online courses, video lessons, notes, and course enrollment. You must provide accurate account details and use the service lawfully.</p><h2>Courses, payments, and support</h2><p>Course details and prices are shown on the site. Payments are handled by Razorpay. Course purchases are non-refundable except where a refund is required by law. If a payment succeeds but course access is missing, contact support with your payment ID so the issue can be investigated and remedies provided.</p><h2>Acceptable use</h2><p>Course materials are for personal learning. Do not redistribute lessons or notes, share account access, bypass protections, or interfere with the service.</p><h2>Third parties and contact</h2><p>Google, YouTube, Supabase, Vercel, and Razorpay provide parts of the service under their own terms. For questions, contact StudySync through the support contact provided with your course or purchase. See the <a href="/privacy-policy">Privacy Policy</a>.</p>`);
writeFileSync(new URL("../dist/privacy-policy.html", import.meta.url), privacyHtml);
writeFileSync(new URL("../dist/terms-of-service.html", import.meta.url), termsHtml);

const projectFile = new URL("../.vercel/project.json", import.meta.url);
if (existsSync(projectFile)) {
  const { projectId, orgId, projectName } = JSON.parse(readFileSync(projectFile, "utf8"));
  mkdirSync(new URL("../dist/.vercel/", import.meta.url), { recursive: true });
  writeFileSync(
    new URL("../dist/.vercel/project.json", import.meta.url),
    JSON.stringify({ projectId, orgId, projectName }, null, 2) + "\n",
  );
}

console.log("Vercel Drop folder ready: dist");
