export function getSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "") ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    "https://applypulse.in";

  return raw.replace(/\/+$/, "");
}

export interface SeoFaqItem {
  question: string;
  answer: string;
}

export const HOMEPAGE_FAQS: SeoFaqItem[] = [
  {
    question: "How does ApplyPulse auto apply for jobs?",
    answer:
      "Upload your resume or sync your LinkedIn profile once. ApplyPulse matches your skills across 125+ global and Indian job boards (LinkedIn, Naukri, Indeed, Workday, Greenhouse, Lever, Instahyre, and more), optimizes your ATS score, auto-applies to high-match roles, sends tailored direct HR emails, and tracks recruiter replies in Gmail automatically.",
  },
  {
    question: "Is ApplyPulse free for college students and freshers?",
    answer:
      "Yes. About-to-passout students and campus candidates get 100% Full Access at ₹0, including job auto-apply, 5-pillar ATS resume scoring, Harvard ATS PDF generation, direct HR outreach, and 6-level AI mock interviews.",
  },
  {
    question: "How is ApplyPulse different from FastApply, Simplify, or LazyApply?",
    answer:
      "Tools like FastApply and LazyApply focus mainly on browser form-filling and charge $29–$50/month (₹2,500–₹4,250/mo) with weak India support. ApplyPulse is a unified Career OS combining 125+ India + Global portals, a 5-pillar ATS Resume Studio, direct verified HR cold emailing, real-time Gmail interview reply tracking, AI mock interviews, and a zero-install universal ATS autofill bookmarklet starting at ₹0 for students and ₹899/mo for working professionals.",
  },
  {
    question: "Will auto-applying get my LinkedIn or Naukri account banned?",
    answer:
      "ApplyPulse is engineered for safe, high-relevance applications rather than blind spam. It filters jobs by ATS match score, paces outreach safely, and uses a zero-install client-side Universal ATS Bookmarklet for external portals like Workday, Greenhouse, Lever, LinkedIn, and Naukri so you stay in full control.",
  },
  {
    question: "Which job portals and ATS platforms does ApplyPulse support?",
    answer:
      "ApplyPulse aggregates and supports 125+ job sources including LinkedIn, Naukri, Indeed, Instahyre, Hirist, Cutshort, Unstop, Workday, Greenhouse, Lever, Ashby, SmartRecruiters, RemoteOK, Remotive, Wellfound, and direct career pages of Big Tech and Indian IT MNCs.",
  },
  {
    question: "Can I check my resume ATS score without signing up?",
    answer:
      "Yes. You can use the ApplyPulse Free ATS Resume Checker at /free-ats-resume-checker with zero login required to get an instant 100-point ATS score, missing keyword radar, formatting audit, and XYZ bullet upgrade suggestions.",
  },
];

export interface PlatformSeoPage {
  slug: string;
  name: string;
  shortTitle: string;
  metaTitle: string;
  metaDescription: string;
  headline: string;
  subheadline: string;
  regionBadge: string;
  painPoints: string[];
  howItWorks: { step: string; title: string; detail: string }[];
  keyBenefits: string[];
  faqs: SeoFaqItem[];
}

export const PLATFORM_SEO_PAGES: PlatformSeoPage[] = [
  {
    slug: "linkedin",
    name: "LinkedIn",
    shortTitle: "Auto Apply on LinkedIn",
    metaTitle: "Auto Apply for LinkedIn Jobs with AI (Safe & Free for Students)",
    metaDescription:
      "Automate LinkedIn job applications with AI resume tailoring, ATS keyword matching, direct HR outreach, and Gmail interview tracking. Try ApplyPulse free.",
    headline: "Auto Apply for LinkedIn Jobs Without Getting Flagged",
    subheadline:
      "Skip repetitive Easy Apply forms and external Workday redirects. ApplyPulse matches high-fit LinkedIn roles, tailors your ATS keywords, and tracks recruiter replies automatically.",
    regionBadge: "Global & India",
    painPoints: [
      "Spending 3+ hours daily clicking through Easy Apply and re-entering work history on external links.",
      "Sending the same generic PDF to 100 LinkedIn jobs and getting ghosted by ATS filters.",
      "Missing recruiter replies buried inside a cluttered inbox.",
    ],
    howItWorks: [
      {
        step: "01",
        title: "Sync Your Resume & LinkedIn Profile",
        detail: "Import your resume or LinkedIn headline, skills, and experience once to build your master candidate graph.",
      },
      {
        step: "02",
        title: "AI Matches & Tailors for ATS",
        detail: "ApplyPulse scores your resume against target roles, highlights missing critical keywords, and exports a clean Harvard ATS PDF.",
      },
      {
        step: "03",
        title: "Auto-Apply + Direct HR Follow-Up",
        detail: "Submit high-match applications, autofill external ATS redirects with our 1-click bookmarklet, and monitor recruiter replies in real time.",
      },
    ],
    keyBenefits: [
      "Works for both LinkedIn Easy Apply and external Greenhouse/Workday/Lever redirects",
      "Zero risky browser-bot spam — prioritizes high-match jobs first",
      "Built-in direct HR cold email engine to bypass crowded Easy Apply queues",
      "100% Free (₹0) for graduating students; ₹899/mo for working professionals",
    ],
    faqs: [
      {
        question: "Can ApplyPulse auto apply to LinkedIn Easy Apply and external company sites?",
        answer:
          "Yes. ApplyPulse discovers and matches roles across 125+ feeds, lets you batch-apply to high-match openings, and includes a zero-install Universal ATS Autofill Bookmarklet for LinkedIn, Workday, Greenhouse, and Lever forms.",
      },
      {
        question: "Is LinkedIn auto-apply safe for my account?",
        answer:
          "Yes. Unlike aggressive Chrome bots that blast 500 unaligned applications per hour, ApplyPulse emphasizes match-scored applications, controlled pacing, and client-side autofill so you remain in full control.",
      },
    ],
  },
  {
    slug: "naukri",
    name: "Naukri",
    shortTitle: "Auto Apply on Naukri",
    metaTitle: "Auto Apply for Naukri Jobs — AI Job Applier for India",
    metaDescription:
      "Auto apply for Naukri, Instahyre, Hirist, and Indian MNC jobs with AI. Built for Indian freshers and working professionals with ₹0 student access.",
    headline: "Auto Apply for Naukri & Indian Tech Jobs on Autopilot",
    subheadline:
      "Most US auto-apply tools ignore India completely. ApplyPulse is built natively for Naukri, Instahyre, Hirist, Cutshort, Superset, and Indian IT MNCs.",
    regionBadge: "India Native",
    painPoints: [
      "US tools like FastApply, Sonara, and Simplify barely support Naukri or Indian campus portals.",
      "Freshers and lateral engineers apply late after 1,000+ applicants have already flooded a Naukri listing.",
      "Recruiters filter by exact CTC, notice period, and ATS keywords.",
    ],
    howItWorks: [
      {
        step: "01",
        title: "Set Notice Period, CTC & Target Skills",
        detail: "Configure Immediate/15/30/60-day notice period, target locations (Bengaluru, Hyderabad, Pune, NCR, Remote), and core tech stack.",
      },
      {
        step: "02",
        title: "Optimize Resume for Indian ATS Parsers",
        detail: "Run the 5-pillar ATS Analyzer to fix missing skills and generate a recruiter-approved single-column Harvard PDF.",
      },
      {
        step: "03",
        title: "Auto-Apply + Email Verified Indian HRs",
        detail: "Batch apply across Indian job portals and send direct resume emails to 180+ verified HR contacts.",
      },
    ],
    keyBenefits: [
      "Native India coverage: Naukri, Instahyre, Hirist, Cutshort, Unstop, Superset, TCS, Infosys, Zoho, Freshworks",
      "Transparent INR pricing (₹0 Students, ₹899–₹2,500/mo Pros) with instant UPI checkout",
      "Notice period & LPA compensation calibration built into AI Interview Copilot",
      "Real-time Gmail scanner detects recruiter interview calls and HackerRank tests automatically",
    ],
    faqs: [
      {
        question: "Why is ApplyPulse better than FastApply or Simplify for Naukri jobs?",
        answer:
          "FastApply and Simplify are priced in USD ($29–$50/mo) and built primarily for US job boards. ApplyPulse supports Indian portals, direct Indian HR email outreach, UPI payments, and ₹0 full access for Indian graduating students.",
      },
      {
        question: "Does ApplyPulse help freshers with 0 experience on Naukri?",
        answer:
          "Yes. Passout students get free full access to campus drives, fresher job feeds, ATS resume optimization, and 6-level AI mock interviews.",
      },
    ],
  },
  {
    slug: "workday",
    name: "Workday",
    shortTitle: "Auto Apply on Workday",
    metaTitle: "Workday Auto Fill & Auto Apply Tool — Skip Repetitive Forms",
    metaDescription:
      "Stop re-typing your resume into every Workday portal. Autofill Workday job applications in 1 click, optimize your ATS score, and track recruiter replies with ApplyPulse.",
    headline: "1-Click Workday Autofill & AI Job Application Copilot",
    subheadline:
      "Workday forces you to create a new account and re-type every job, date, and skill for every company. ApplyPulse fills Workday fields cleanly and keeps your resume ATS-ready.",
    regionBadge: "Enterprise ATS",
    painPoints: [
      "Workday parses multi-column resumes poorly, scrambling your dates and job titles.",
      "Every Fortune 500 company uses a separate Workday tenant requiring repetitive manual data entry.",
      "No visibility into which Workday applications actually led to recruiter replies.",
    ],
    howItWorks: [
      {
        step: "01",
        title: "Generate a Workday-Safe Harvard PDF",
        detail: "ApplyPulse strips tables, columns, and graphics into a single-column PDF that Workday parses with near-100% accuracy.",
      },
      {
        step: "02",
        title: "Drag & Drop the Universal ATS Bookmarklet",
        detail: "Use our zero-install bookmarklet right in your browser to populate Workday contact, education, and work history fields in one click.",
      },
      {
        step: "03",
        title: "Track Every Application & Interview",
        detail: "Log submissions automatically and let ApplyPulse's Gmail IMAP scanner detect Workday interview invites and assessments.",
      },
    ],
    keyBenefits: [
      "Workday-safe single-column ATS resume formatting built in",
      "Zero-install JavaScript bookmarklet — works on Chrome, Edge, Brave, and Arc",
      "5-pillar keyword gap radar tailored to enterprise job descriptions",
      "Automatic Gmail tracking for recruiter emails and interview links",
    ],
    faqs: [
      {
        question: "Why do resumes fail on Workday ATS?",
        answer:
          "Workday struggles with two-column templates, icons, text boxes, and missing exact skill keywords. ApplyPulse's ATS Studio audits your resume format and exports a clean single-column PDF.",
      },
    ],
  },
  {
    slug: "indeed",
    name: "Indeed",
    shortTitle: "Auto Apply on Indeed",
    metaTitle: "Auto Apply for Indeed Jobs with AI — Faster Job Applications",
    metaDescription:
      "Automate Indeed job discovery and applications with AI resume matching, ATS optimization, and real-time recruiter reply tracking. Free for students.",
    headline: "Auto Apply for Indeed Jobs & 125+ Global Boards",
    subheadline:
      "Turn hours of scrolling Indeed into a structured, high-conversion daily application pipeline powered by AI matching and ATS keyword scoring.",
    regionBadge: "Global & Remote",
    painPoints: [
      "High competition on Indeed means early applicants get 3x more recruiter views.",
      "Applying manually across Indeed, LinkedIn, and company sites causes burnout fast.",
      "Hard to know if your resume actually matches the Indeed job description.",
    ],
    howItWorks: [
      {
        step: "01",
        title: "Upload Resume & Set Role Filters",
        detail: "Choose your target titles, remote/hybrid preference, and experience track.",
      },
      {
        step: "02",
        title: "Rank Jobs by ATS Match Score",
        detail: "ApplyPulse scores openings against your skills so you apply to high-probability roles first.",
      },
      {
        step: "03",
        title: "Batch Apply & Track Replies",
        detail: "Automate submissions, send direct HR follow-ups, and draft AI interview replies from one dashboard.",
      },
    ],
    keyBenefits: [
      "Combines Indeed-style high-volume discovery with 125+ remote & direct ATS boards",
      "Instant ATS keyword gap checker before you apply",
      "Built-in AI cover letter and recruiter email generator",
      "Tracks every application status in a single live CRM",
    ],
    faqs: [
      {
        question: "Does ApplyPulse only work on Indeed?",
        answer:
          "No — ApplyPulse connects 125+ job portals including LinkedIn, Naukri, Indeed, Workday, Greenhouse, Lever, RemoteOK, and Remotive in one unified dashboard.",
      },
    ],
  },
  {
    slug: "greenhouse",
    name: "Greenhouse",
    shortTitle: "Auto Apply on Greenhouse",
    metaTitle: "Greenhouse Auto Apply & 1-Click Autofill Tool | ApplyPulse",
    metaDescription:
      "Autofill Greenhouse job applications at top startups and tech companies. Match keywords, tailor resumes, and track interviews with ApplyPulse.",
    headline: "1-Click Autofill & AI Tailoring for Greenhouse Jobs",
    subheadline:
      "Top AI startups and high-growth tech companies run on Greenhouse. ApplyPulse helps you tailor your resume, autofill Greenhouse forms, and stand out to hiring managers.",
    regionBadge: "Startups & Big Tech",
    painPoints: [
      "High-growth startups on Greenhouse receive thousands of applications per role.",
      "Repeatedly filling custom demographic, portfolio, and screening questions drains time.",
      "Generic resumes get filtered out before a human recruiter ever sees them.",
    ],
    howItWorks: [
      {
        step: "01",
        title: "Paste Any Greenhouse JD into ATS Studio",
        detail: "Instantly see your match score, missing technical keywords, and XYZ bullet rewrites.",
      },
      {
        step: "02",
        title: "Autofill Greenhouse Fields in 1 Click",
        detail: "Trigger the ApplyPulse Universal Bookmarklet on any boards.greenhouse.io page to fill core fields immediately.",
      },
      {
        step: "03",
        title: "Follow Up Directly with Verified HRs",
        detail: "Stand out from 1,000+ Greenhouse applicants by sending a concise, resume-attached cold email.",
      },
    ],
    keyBenefits: [
      "Direct Greenhouse ATS form autofill support",
      "Google XYZ bullet-point rewriter built for tech & startup recruiters",
      "Direct HR outreach to get noticed beyond the ATS queue",
      "6-Level AI Mock Interview prep calibrated to startup technical rounds",
    ],
    faqs: [
      {
        question: "Does ApplyPulse work on boards.greenhouse.io and job-boards.greenhouse.io?",
        answer:
          "Yes. Our Universal ATS Autofill Bookmarklet detects standard Greenhouse inputs and populates your profile cleanly right in your browser.",
      },
    ],
  },
  {
    slug: "lever",
    name: "Lever",
    shortTitle: "Auto Apply on Lever",
    metaTitle: "Lever Auto Apply & Autofill Tool for Tech Jobs | ApplyPulse",
    metaDescription:
      "Speed through jobs.lever.co applications with 1-click autofill, ATS resume scoring, and Gmail interview tracking. Built for students and engineers.",
    headline: "Auto Apply & 1-Click Autofill for Lever ATS Portals",
    subheadline:
      "Apply to fast-moving tech companies hosted on Lever in seconds — with ATS-optimized resumes, direct recruiter outreach, and automated interview tracking.",
    regionBadge: "Tech & SaaS",
    painPoints: [
      "Manually typing GitHub, LinkedIn, portfolio, and work details on every Lever form.",
      "Low response rates when resumes lack quantified impact metrics.",
      "Losing track of which Lever applications you already submitted.",
    ],
    howItWorks: [
      {
        step: "01",
        title: "Build Your Master Profile Once",
        detail: "Store your links, skills, resume PDF, and work authorization in ApplyPulse.",
      },
      {
        step: "02",
        title: "1-Click Autofill on jobs.lever.co",
        detail: "Fill Lever application forms in seconds using the Universal ATS Bookmarklet.",
      },
      {
        step: "03",
        title: "Auto-Detect Interview Invites",
        detail: "ApplyPulse scans Gmail for Lever recruiter replies and generates 1-click `.ics` calendar invites.",
      },
    ],
    keyBenefits: [
      "Fast autofill across jobs.lever.co career pages",
      "Quantified impact & action-verb ATS scoring before submission",
      "Centralized application tracker with live status updates",
      "AI interview reply drafter and mock interview arena included",
    ],
    faqs: [
      {
        question: "Can I use ApplyPulse on Lever without installing a Chrome extension?",
        answer:
          "Yes. ApplyPulse uses a zero-install Universal ATS Bookmarklet that works immediately in Chrome, Edge, Brave, Safari, and Firefox.",
      },
    ],
  },
];

export interface CompetitorSeoPage {
  slug: string;
  competitorName: string;
  competitorPrice: string;
  metaTitle: string;
  metaDescription: string;
  headline: string;
  subheadline: string;
  verdict: string;
  comparisonRows: {
    feature: string;
    applyPulse: string;
    competitor: string;
  }[];
  whySwitch: string[];
}

export const COMPETITOR_SEO_PAGES: CompetitorSeoPage[] = [
  {
    slug: "fastapply",
    competitorName: "FastApply",
    competitorPrice: "$29–$79+/mo (USD tiers + paid AI add-ons)",
    metaTitle: "ApplyPulse vs FastApply (2026) — Best Auto Apply Job Alternative",
    metaDescription:
      "Comparing ApplyPulse vs FastApply: pricing, India + Global portal coverage, ATS resume studio, direct HR cold emailing, and Gmail interview tracking.",
    headline: "ApplyPulse vs FastApply: Complete 2026 Comparison",
    subheadline:
      "FastApply automates job forms in USD tiers with paid AI add-ons. ApplyPulse gives you a full Career OS — 125+ India & Global portals, ATS Studio, direct HR outreach, Gmail reply sync, and AI mock interviews — starting at ₹0 for students.",
    verdict:
      "Choose ApplyPulse if you want more than a form filler: full ATS resume optimization, direct verified HR cold emailing, real-time Gmail interview tracking, AI mock interviews, and transparent INR pricing (₹0 students / ₹899+ pros).",
    comparisonRows: [
      { feature: "Pricing", applyPulse: "₹0 Students · ₹899–₹2,500/mo Pros", competitor: "Paid USD plans + resume add-ons" },
      { feature: "Job Portal Coverage", applyPulse: "125+ India, Global, Big Tech & Direct ATS", competitor: "US-focused boards + major ATS" },
      { feature: "India Portals (Naukri, Instahyre, Hirist)", applyPulse: "Native first-class support", competitor: "Limited / US-centric" },
      { feature: "5-Pillar ATS Analyzer + Harvard PDF", applyPulse: "Included free (no add-on fee)", competitor: "Paid add-on" },
      { feature: "Direct Verified HR Cold Emailing", applyPulse: "Included (180+ verified HRs + .xlsx import)", competitor: "Not included" },
      { feature: "Real-Time Gmail HR Reply & Interview Sync", applyPulse: "Included + AI Reply Drafter + .ics", competitor: "Basic tracker only" },
      { feature: "6-Level Live AI Mock Interviews", applyPulse: "Included (Lv.1 → Lv.6 PRO)", competitor: "Not included" },
      { feature: "External ATS Autofill", applyPulse: "Zero-install Universal Bookmarklet", competitor: "Chrome extension required" },
    ],
    whySwitch: [
      "Save 65–80% per month compared to USD-priced auto-apply subscriptions and add-ons.",
      "Combine auto-apply volume with direct HR cold emails so recruiters actually open your resume.",
      "Prepare for the interviews you land with built-in AI Mock Interviews and CTC negotiation playbooks.",
    ],
  },
  {
    slug: "simplify",
    competitorName: "Simplify Copilot",
    competitorPrice: "Free basic autofill / $39.99/mo (~₹3,400/mo) Simplify+",
    metaTitle: "ApplyPulse vs Simplify Copilot (2026) — Pricing & Feature Comparison",
    metaDescription:
      "Compare ApplyPulse vs Simplify Copilot+: pricing in INR vs USD, unlimited auto-apply, India job portals, direct HR outreach, and Gmail interview tracking.",
    headline: "ApplyPulse vs Simplify Copilot: Which Auto-Apply Tool Wins?",
    subheadline:
      "Simplify Copilot is great for manual US form autofill, but charges $39.99/mo for Simplify+ with capped autopilot submissions. ApplyPulse unifies unlimited auto-apply, India + Global jobs, HR cold email outreach, and AI mock interviews.",
    verdict:
      "Simplify is strong for manual US browser autofill. ApplyPulse wins for high-velocity global & Indian job seekers who want unlimited batch applications, direct HR emailing, Gmail reply detection, and ₹0 student pricing.",
    comparisonRows: [
      { feature: "Monthly Pricing", applyPulse: "₹0 Students · ₹899–₹2,500/mo", competitor: "Free basic · $39.99/mo (~₹3,400) Plus" },
      { feature: "Auto-Apply Monthly Volume", applyPulse: "500/mo to Unlimited across 125+ sites", competitor: "Capped weekly Autopilot queue" },
      { feature: "India Job Boards & Campus Drives", applyPulse: "Naukri, Instahyre, Hirist, Superset, MNCs", competitor: "US-centric job catalog" },
      { feature: "Direct HR Cold Emailing", applyPulse: "Yes (SMTP + verified HR directory)", competitor: "No" },
      { feature: "Gmail Interview Sync + .ics Calendar", applyPulse: "Yes (Real-time IMAP + AI drafts)", competitor: "No" },
      { feature: "AI Mock Interview Arena", applyPulse: "Yes (6-Level adaptive interviews)", competitor: "No" },
    ],
    whySwitch: [
      "Get unlimited auto-apply + ATS studio at less than half the cost of Simplify+.",
      "Reach hiring managers directly via verified HR email outreach instead of waiting in ATS black holes.",
      "Full native support for Indian MNCs, startups, and global visa-sponsored roles.",
    ],
  },
  {
    slug: "lazyapply",
    competitorName: "LazyApply",
    competitorPrice: "$99–$999/yr (Annual lock-in)",
    metaTitle: "ApplyPulse vs LazyApply (2026) — Safer, Smarter Auto Apply Alternative",
    metaDescription:
      "Looking for a LazyApply alternative without annual lock-in or spam risk? Compare ApplyPulse vs LazyApply on ATS tailoring, pricing, and interview conversion.",
    headline: "ApplyPulse vs LazyApply: Smart AI Matching vs Blind Bulk Bots",
    subheadline:
      "LazyApply locks users into upfront annual plans and blasts generic resumes. ApplyPulse matches by ATS score, lets you pay monthly (or ₹0 for students), and adds HR outreach + interview prep.",
    verdict:
      "Avoid annual lock-ins and blind spray-and-pray bots. ApplyPulse delivers higher interview conversion with 5-pillar ATS resume optimization, direct HR emails, and monthly INR/global flexibility.",
    comparisonRows: [
      { feature: "Billing Flexibility", applyPulse: "₹0 Students · Monthly plans (no lock-in)", competitor: "$99–$999 annual upfront" },
      { feature: "ATS Resume Tailoring", applyPulse: "5-pillar score + XYZ rewrites + Harvard PDF", competitor: "Generic resume blast" },
      { feature: "Portal Coverage", applyPulse: "125+ India + Global + Direct ATS", competitor: "~6 US-heavy boards" },
      { feature: "Gmail HR Reply & Interview Tracking", applyPulse: "Automated IMAP sync + AI reply drafts", competitor: "Not included" },
      { feature: "AI Mock Interviews", applyPulse: "Included (6 levels)", competitor: "Not included" },
    ],
    whySwitch: [
      "No risky $99–$999 upfront annual commitment.",
      "Higher callback rates because every application is backed by ATS keyword scoring.",
      "Built-in Gmail reply scanner ensures you never miss an interview invite.",
    ],
  },
  {
    slug: "loopcv",
    competitorName: "LoopCV",
    competitorPrice: "$19.99–$89.99/mo (₹1,700–₹7,600/mo)",
    metaTitle: "ApplyPulse vs LoopCV (2026) — Better Auto Apply & ATS Platform",
    metaDescription:
      "Compare ApplyPulse vs LoopCV on auto-apply caps, ATS resume scoring, India + Global portals, direct HR emailing, and pricing.",
    headline: "ApplyPulse vs LoopCV: Full Career OS vs Basic Job Loops",
    subheadline:
      "LoopCV runs capped automated loops at $19.99–$89.99/mo. ApplyPulse gives you unlimited auto-apply, a full ATS Resume Studio, Gmail interview sync, and 6-level AI mock interviews at a fraction of the price.",
    verdict:
      "ApplyPulse gives you 3x more portals, deeper ATS resume optimization, real-time Gmail interview automation, and student-friendly ₹0 pricing compared to LoopCV.",
    comparisonRows: [
      { feature: "Monthly Cost", applyPulse: "₹0 Students · ₹899–₹2,500/mo", competitor: "$19.99–$89.99/mo" },
      { feature: "Portal Network", applyPulse: "125+ India, Global & Direct ATS", competitor: "~20–30 EU/US boards" },
      { feature: "ATS Studio & Harvard PDF", applyPulse: "5-pillar score + 1-click PDF", competitor: "Basic CV feedback" },
      { feature: "Gmail Interview Detection + .ics", applyPulse: "Included + AI Reply Drafter", competitor: "Basic email open stats" },
      { feature: "AI Mock Interview Prep", applyPulse: "6-Level Live AI Arena", competitor: "Not included" },
    ],
    whySwitch: [
      "Unlock 125+ job sources instead of 20–30 limited boards.",
      "Turn applications into offers with integrated ATS scoring, HR outreach, and AI mock interviews.",
      "Pay in INR via UPI or card with zero FX markup.",
    ],
  },
];

export function buildOrganizationJsonLd(siteUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "ApplyPulse",
    url: siteUrl,
    logo: `${siteUrl}/icon.svg`,
    email: "people.info@mapasoftec.com",
    parentOrganization: {
      "@type": "Organization",
      name: "MAPA Softec",
      url: "https://mapasoftec.com",
    },
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: "people.info@mapasoftec.com",
    },
    description:
      "AI-powered job auto-apply platform from MAPA Softec (mapasoftec.com), featuring a 5-pillar ATS resume checker, direct HR outreach engine, and placement operating system across 125+ global and Indian job portals.",
  };
}

export function buildSoftwareApplicationJsonLd(siteUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "ApplyPulse — AI Auto Apply for Jobs & Career OS",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: siteUrl,
    description:
      "Auto apply for jobs across 125+ portals (LinkedIn, Naukri, Indeed, Workday, Greenhouse, Lever) with AI ATS resume scoring, Harvard PDF builder, direct HR cold emailing, Gmail interview tracking, and 6-level AI mock interviews.",
    offers: [
      {
        "@type": "Offer",
        name: "Passout Students Full Access",
        price: "0",
        priceCurrency: "INR",
        availability: "https://schema.org/InStock",
      },
      {
        "@type": "Offer",
        name: "Starter 500",
        price: "899",
        priceCurrency: "INR",
        availability: "https://schema.org/InStock",
      },
      {
        "@type": "Offer",
        name: "Pro Unlimited Jobs",
        price: "1500",
        priceCurrency: "INR",
        availability: "https://schema.org/InStock",
      },
      {
        "@type": "Offer",
        name: "Ultimate Pro Max",
        price: "2500",
        priceCurrency: "INR",
        availability: "https://schema.org/InStock",
      },
    ],
    featureList: [
      "Auto Apply for Jobs across 125+ Global & Indian Portals",
      "Free 5-Pillar ATS Resume Checker & Harvard PDF Builder",
      "Direct Verified HR Cold Email Outreach",
      "Real-Time Gmail IMAP Interview & Reply Scanner",
      "Zero-Install Universal External ATS Autofill Bookmarklet",
      "6-Level Live AI Mock Interview Arena",
    ],
  };
}

export function buildFaqJsonLd(faqs: SeoFaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}
