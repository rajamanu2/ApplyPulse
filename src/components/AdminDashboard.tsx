"use client";

import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import {
  ShieldCheck,
  Users,
  Briefcase,
  Zap,
  RefreshCw,
  LogOut,
  FileSpreadsheet,
  TrendingUp,
  Plus,
  Download,
  X,
  Building2,
  CheckCircle2,
  MapPin,
  MessageSquare,
  Award,
  Clock,
  BarChart3,
  Linkedin,
  Globe,
  Mail,
  Sparkles,
  AlertCircle,
  CreditCard,
  Crown,
  Activity,
  GraduationCap,
  Mic,
  Menu,
} from "lucide-react";
import type { SchedulerStatus, UserInfo } from "./StudentPortal";
import { MapaBrandFooter } from "./MapaBrandFooter";
import { AgentSwarmOverlay } from "./AgentSwarmOverlay";
import { ApplyPulseEmblem, SakugaActionButton } from "./SakugaNavEffects";

const ADMIN_SUBMITTED_STATUSES = new Set([
  "applied",
  "replied",
  "interview",
  "offer",
  "placed",
]);

function isAdminVerifiedSubmittedApp(app: {
  status: string;
  verified_submission?: boolean;
}): boolean {
  return Boolean(app.verified_submission) && ADMIN_SUBMITTED_STATUSES.has(app.status);
}

interface CenterStat {
  center: string;
  students: number;
  applications: number;
  replies: number;
  interviews: number;
  placed: number;
  avgDaysToPlace: number | null;
  avgAtsScore: number;
  atsReadyStudents: number;
}

interface JobCategoryStat {
  category: string;
  applications: number;
  replies: number;
  interviews: number;
  placed: number;
}

interface AdminApplication {
  id: number;
  student_id: number;
  student_name: string;
  student_center: string;
  college_branch: string;
  company: string;
  role_title: string;
  channel: string;
  match_score: number;
  status: string;
  verified_submission?: boolean;
  opened_at?: string;
  external_confirmed_at?: string;
  delivery_note: string;
  hr_replied: boolean;
  reply_summary: string;
  reply_received_at: string;
  interview_round: string;
  interview_date: string;
  interview_mode: string;
  meeting_link?: string;
  job_category: string;
  placed_ctc: string;
  placed_at: string;
  applied_at: string;
  resume_filename: string;
  has_resume: boolean;
}

interface AdminOverviewData {
  metrics: {
    totalStudents: number;
    passoutStudentsCount?: number;
    workingProfessionalsCount?: number;
    activeCenters: number;
    activeAutoApplyStudents: number;
    totalJobs: number;
    campusJobsCount: number;
    totalHrContacts: number;
    totalApps: number;
    submittedApps?: number;
    externalOpenedApps?: number;
    allCentersTotalApps?: number;
    allCentersSubmittedApps?: number;
    totalReplies: number;
    totalInterviews: number;
    totalPlacedStudents: number;
    replyRatePct: number;
    placementRatePct: number;
    avgDaysToReply: number | null;
    avgDaysToPlacement: number | null;
    avgAtsScore: number;
    atsReadyStudents: number;
    totalLiveInterviews?: number;
    avgInterviewScore?: number;
    activeStageLearnersCount?: number;
    totalStagesCleared?: number;
    level6ProCertifiedCount?: number;
  };
  subscriptionSummary?: AdminSubscriptionSummary;
  centerStats: CenterStat[];
  jobCategoryStats: JobCategoryStat[];
  repliedApplications: AdminApplication[];
  students: {
    id: number;
    full_name: string;
    email: string;
    phone: string;
    college_branch: string;
    graduation_year: string;
    center: string;
    linkedin_url?: string;
    linkedin_connected: boolean;
    naukri_connected: boolean;
    headline?: string;
    resume_filename: string;
    has_resume: boolean;
    skills: string[];
    target_roles?: string[];
    linkedin_profile?: {
      handle: string;
      publicUrl: string;
      fullName: string;
      headline: string;
      about: string;
      experience: { title: string; company: string; duration: string }[];
      certifications: { name: string; issuer: string }[];
    };
    auto_apply_enabled: boolean;
    daily_limit: number;
    smtp_verified: boolean;
    total_apps: number;
    submitted_apps: number;
    replies: number;
    interviews: number;
    offers: number;
    ats_score: number;
    ats_gaps: string[];
    candidate_track?: "student_passout" | "working_professional";
    years_of_experience?: string;
    current_company?: string;
    current_designation?: string;
    cgpa?: string;
    plan_id?: string;
    plan_expires_at?: string;
    interview_highest_level?: number;
    interview_stages_cleared?: number;
    interview_sessions_count?: number;
    interview_avg_score?: number | null;
    interview_pro_certified?: boolean;
  }[];
  recentApplications: AdminApplication[];
}

type AdminPlanTierId =
  | "student_full_access"
  | "free_trial"
  | "starter_899"
  | "pro_1500"
  | "ultimate_2500";

interface AdminSubscriptionSummary {
  mrrInr: number;
  collectedRevenueInr: number;
  totalInvoices: number;
  paidSubscribers: number;
  passoutStudentsFullAccess?: number;
  workingProfessionalsCount?: number;
  trialUsers: number;
  tierCounts: {
    student_full_access?: number;
    starter_899: number;
    pro_1500: number;
    ultimate_2500: number;
    free_trial: number;
  };
}

interface RealtimeHealthInfo {
  status: string;
  mode?: string;
  timestamp?: string;
  users?: number;
  totalJobs?: number;
  totalApplications?: number;
  activeSubscriptions?: number;
  realtime?: {
    activeSubscribers: number;
    totalEventsPublished: number;
    startedAt: string;
  };
  scheduler?: {
    running: boolean;
    realtimeInboxIntervalMin?: number;
    jobFeedIntervalMin?: number;
    autoApplyIntervalMin?: number;
    nextRunAt?: string;
    lastRealtimeScanAt?: string;
    totalRuns?: number;
  };
}

interface AdminAnalyticsData {
  ok: boolean;
  days: number;
  traffic: {
    viewsToday: number;
    views7d: number;
    views30d: number;
    viewsWindow: number;
    viewsAllTime: number;
    uniqueToday: number;
    unique7d: number;
    unique30d: number;
    uniqueWindow: number;
    uniqueAllTime: number;
    topPages: { path: string; views: number; unique_visitors: number }[];
    topSources: { source: string; views: number; unique_visitors: number }[];
  };
  signups: {
    totalStudents: number;
    joinedToday: number;
    joined7d: number;
    joined30d: number;
    joinedWindow: number;
    passoutStudentsCount: number;
    workingProfessionalsCount: number;
    recentStudents: {
      id: number;
      full_name: string;
      email: string;
      center: string;
      college_branch: string;
      created_at: string;
      plan_id: string;
      candidate_track: string;
    }[];
  };
  revenue: {
    mrrInr: number;
    arrInr: number;
    totalCollectedRevenueInr: number;
    revenueTodayInr: number;
    revenue7dInr: number;
    revenue30dInr: number;
    revenueWindowInr: number;
    txAllTime: number;
    txWindow: number;
    paidSubscribers: number;
    trialSubscribers: number;
    studentFullAccessCount: number;
    tierBreakdown?: {
      student_full_access: number;
      free_trial: number;
      starter_899: number;
      pro_1500: number;
      ultimate_2500: number;
    };
    recentTransactions: {
      id: number;
      invoiceNo: string;
      userId: number;
      studentName?: string;
      studentEmail?: string;
      planId: string;
      planName: string;
      amountInr: number;
      paymentMethod: string;
      promoCode: string;
      status: string;
      createdAt: string;
    }[];
  };
  growth?: {
    viewsGrowthPct: number;
    uniqueGrowthPct: number;
    signupsGrowthPct: number;
    revenueGrowthPct: number;
  };
  forecast?: {
    projectedViews30d: number;
    projectedSignups30d: number;
    projectedNewPaid30d: number;
    projectedRevenue30dInr: number;
    projectedMrrNextMonthInr: number;
    projectedArr12mInr: number;
    forecastSeries: {
      date: string;
      projectedViews: number;
      projectedSignups: number;
      projectedRevenueInr: number;
    }[];
  };
  subscribers?: {
    userId: number;
    fullName: string;
    email: string;
    center: string;
    candidateTrack: string;
    planId: string;
    planName: string;
    badge: string;
    priceInr: number;
    status: string;
    startedAt: string;
    expiresAt: string;
    jobApplyLimit: number;
    hrOutreachLimit: number;
    jobsAppliedInCycle: number;
    hrSentInCycle: number;
    paymentMethod: string;
  }[];
  funnel: {
    visitorToSignupPct: number;
    signupToPaidPct: number;
  };
  dailySeries: {
    date: string;
    views: number;
    uniqueVisitors: number;
    signups: number;
    revenueInr: number;
    txCount: number;
  }[];
}

function normalizeAdminSubApi(
  raw: Record<string, unknown> | null,
  fallback?: AdminSubscriptionSummary
): AdminSubscriptionSummary {
  const base: AdminSubscriptionSummary = fallback || {
    mrrInr: 0,
    collectedRevenueInr: 0,
    totalInvoices: 0,
    paidSubscribers: 0,
    trialUsers: 0,
    tierCounts: { starter_899: 0, pro_1500: 0, ultimate_2500: 0, free_trial: 0 },
  };
  if (!raw || typeof raw !== "object") return base;
  const obj = ((raw.metrics && typeof raw.metrics === "object"
    ? raw.metrics
    : raw.summary && typeof raw.summary === "object"
      ? raw.summary
      : raw) || {}) as Record<string, unknown>;
  const tierObj = ((obj.tierCounts ||
    obj.byTier ||
    obj.planCounts ||
    obj.tierBreakdown ||
    obj.tiers ||
    {}) as Record<string, unknown>);

  const student_full_access = Number(
    tierObj.student_full_access ??
      obj.passoutStudentsFullAccess ??
      base.tierCounts.student_full_access ??
      0
  );
  const starter_899 = Number(
    tierObj.starter_899 ?? obj.starterCount ?? base.tierCounts.starter_899 ?? 0
  );
  const pro_1500 = Number(tierObj.pro_1500 ?? obj.proCount ?? base.tierCounts.pro_1500 ?? 0);
  const ultimate_2500 = Number(
    tierObj.ultimate_2500 ?? obj.ultimateCount ?? base.tierCounts.ultimate_2500 ?? 0
  );
  const free_trial = Number(
    tierObj.free_trial ??
      obj.trialSubscribers ??
      obj.trialUsers ??
      obj.trialCount ??
      base.tierCounts.free_trial ??
      0
  );

  const computedMrr = starter_899 * 899 + pro_1500 * 1500 + ultimate_2500 * 2500;
  const mrrInr = Number(
    obj.mrrInr ?? obj.monthlyRecurringRevenueInr ?? obj.mrr ?? (computedMrr || base.mrrInr)
  );
  const paidSubscribers = Number(
    obj.paidSubscribers ??
      obj.activePaidSubscribers ??
      obj.paidCount ??
      starter_899 + pro_1500 + ultimate_2500
  );
  const collectedRevenueInr = Number(
    obj.totalCollectedRevenueInr ??
      obj.collectedRevenueInr ??
      obj.totalRevenueInr ??
      obj.revenueInr ??
      base.collectedRevenueInr
  );
  const totalInvoices = Number(
    obj.totalInvoices ?? obj.invoiceCount ?? obj.transactionsCount ?? base.totalInvoices
  );

  return {
    mrrInr,
    collectedRevenueInr,
    totalInvoices,
    paidSubscribers,
    passoutStudentsFullAccess: student_full_access,
    trialUsers: free_trial,
    tierCounts: { student_full_access, starter_899, pro_1500, ultimate_2500, free_trial },
  };
}

function getPlanPillMeta(planId?: string): {
  shortLabel: string;
  fullLabel: string;
  pillClass: string;
} {
  if (planId === "student_full_access") {
    return {
      shortLabel: "🎓 Full Access",
      fullLabel: "🎓 Student Mode · Full Access (₹0)",
      pillClass: "bg-emerald-600 text-white",
    };
  }
  if (planId === "ultimate_2500") {
    return {
      shortLabel: "₹2,500 Ultimate",
      fullLabel: "Ultimate Everything Unlimited (₹2,500/mo)",
      pillClass: "bg-indigo-600 text-white",
    };
  }
  if (planId === "pro_1500") {
    return {
      shortLabel: "₹1,500 Pro",
      fullLabel: "Pro Unlimited Jobs (₹1,500/mo)",
      pillClass: "bg-emerald-50 text-emerald-700 border border-emerald-200/80",
    };
  }
  if (planId === "starter_899") {
    return {
      shortLabel: "₹899 Starter",
      fullLabel: "Starter 500 Jobs (₹899/mo)",
      pillClass: "bg-sky-50 text-sky-800 border border-sky-200/80",
    };
  }
  return {
    shortLabel: "Trial",
    fullLabel: "Free Starter Trial (25 Jobs)",
    pillClass: "bg-[#f5f5f7] text-[#52525b] border border-black/10",
  };
}

function getAtsTierMeta(score: number): {
  label: "ATS Ready" | "Good" | "Needs Coaching";
  pillClass: string;
  barClass: string;
  textClass: string;
} {
  if (score >= 80) {
    return {
      label: "ATS Ready",
      pillClass: "bg-emerald-50 text-emerald-700 border border-emerald-200/80",
      barClass: "bg-emerald-500",
      textClass: "text-emerald-700",
    };
  }
  if (score >= 60) {
    return {
      label: "Good",
      pillClass: "bg-indigo-50 text-indigo-700 border border-indigo-200/80",
      barClass: "bg-indigo-500",
      textClass: "text-indigo-700",
    };
  }
  return {
    label: "Needs Coaching",
    pillClass: "bg-amber-50 text-amber-800 border border-amber-200/80",
    barClass: "bg-amber-500",
    textClass: "text-amber-700",
  };
}

const ADMIN_CHANNEL_LABELS: Record<string, string> = {
  hr_email: "Direct HR Email",
  smtp: "Direct HR Email",
  campus_drive: "Campus Drives",
  // India Tech & MNCs
  naukri_queue: "Naukri",
  naukri_campus: "Naukri Campus",
  instahyre: "Instahyre",
  hirist: "Hirist.tech",
  cutshort: "Cutshort",
  foundit: "Foundit / Monster",
  internshala: "Internshala",
  unstop: "Unstop",
  freshersworld: "Freshersworld",
  shine: "Shine.com",
  apna: "Apna",
  timesjobs: "TimesJobs",
  joinsuperset: "Superset",
  cuvette: "Cuvette",
  geektrust: "Geektrust",
  hasjob: "Hasjob",
  ncs_india: "NCS India Govt",
  tcs_careers: "TCS NextStep",
  infosys_careers: "Infosys Careers",
  wipro_careers: "Wipro Careers",
  accenture_india: "Accenture India",
  cognizant_careers: "Cognizant",
  capgemini_india: "Capgemini India",
  tech_mahindra: "Tech Mahindra",
  hcltech_careers: "HCLTech",
  zoho_careers: "Zoho Careers",
  freshworks_careers: "Freshworks",
  // Big Tech & AI Labs
  google_careers: "Google",
  microsoft_careers: "Microsoft",
  amazon_jobs: "Amazon.jobs",
  apple_careers: "Apple",
  meta_careers: "Meta",
  netflix_jobs: "Netflix",
  nvidia_careers: "NVIDIA",
  openai_careers: "OpenAI",
  anthropic_careers: "Anthropic",
  stripe_jobs: "Stripe",
  gitlab_jobs: "GitLab",
  datadog_jobs: "Datadog",
  oracle_cloud: "Oracle",
  ibm_careers: "IBM",
  sap_careers: "SAP",
  adobe_careers: "Adobe",
  // Global & Visa Tech
  linkedin_queue: "LinkedIn",
  indeed: "Indeed",
  glassdoor: "Glassdoor",
  dice: "Dice Tech",
  wellfound: "Wellfound",
  ycombinator: "YC Startups",
  builtin: "Built In",
  ziprecruiter: "ZipRecruiter",
  simplyhired: "SimplyHired",
  themuse: "The Muse",
  python_org: "Python.org",
  stackoverflow_jobs: "Stack Overflow",
  github_careers: "GitHub Careers",
  otta_welcome: "Welcome / Otta",
  levels_fyi: "Levels.fyi Jobs",
  crunchboard: "TechCrunch Jobs",
  ventureloop: "VentureLoop VC",
  aijobs_net: "AIJobs.net",
  analytics_vidhya: "Analytics Vidhya",
  relocate_me: "Relocate.me Visa",
  honeypot_io: "Honeypot EU",
  reed_uk: "Reed UK",
  seek_apac: "SEEK Australia",
  monster_us: "Monster US",
  careerbuilder: "CareerBuilder",
  jobbank_ca: "Job Bank Canada",
  workopolis_ca: "Workopolis Canada",
  roberthalf: "Robert Half Global",
  totaljobs_uk: "Totaljobs UK",
  cvlibrary_uk: "CV-Library UK",
  stepstone_de: "StepStone Germany",
  germantechjobs: "GermanTechJobs",
  swissdevjobs: "SwissDevJobs",
  eurotechjobs: "EuroTechJobs",
  landing_jobs: "Landing.jobs EU",
  bayt_mena: "Bayt.com",
  gulftalent: "GulfTalent",
  naukrigulf: "Naukrigulf",
  mycareersfuture_sg: "MyCareersFuture SG",
  jobstreet_apac: "JobStreet APAC",
  japandev: "Japan Dev",
  tokyodev: "TokyoDev",
  // Remote First
  remoteok: "RemoteOK",
  remotive: "Remotive",
  weworkremotely: "WeWorkRemotely",
  himalayas: "Himalayas",
  jobicy: "Jobicy",
  workingnomads: "Working Nomads",
  remote_io: "Remote.io",
  arbeitnow: "Arbeitnow",
  dailyremote: "DailyRemote",
  nodesk: "NoDesk",
  justremote: "JustRemote",
  pangian: "Pangian",
  dynamite_jobs: "Dynamite Jobs",
  remoterocketship: "Remote Rocketship",
  fourdayweek: "4 Day Week",
  // Freelance & Contract
  upwork: "Upwork",
  turing: "Turing",
  toptal: "Toptal",
  arc_dev: "Arc.dev",
  freelancer: "Freelancer",
  gun_io: "Gun.io",
  contra: "Contra",
  peopleperhour: "PeoplePerHour",
  // Direct ATS, Salesforce & Big 4
  greenhouse_live: "Greenhouse ATS",
  lever_live: "Lever ATS",
  ashby_live: "AshbyHQ ATS",
  smartrecruiters: "SmartRecruiters ATS",
  workday_jobs: "Workday Jobs",
  bamboohr_jobs: "BambooHR",
  zohorecruit: "Zoho Recruit",
  salesforce_ben: "Salesforce Ben Jobs",
  trailblazer_jobs: "Salesforce Trailblazer",
  mason_frank: "Mason Frank Salesforce",
  salesforce_careers: "Salesforce Official",
  deloitte_sf: "Deloitte USI",
  pwc_india: "PwC Acceleration",
  ey_gds: "EY GDS India",
  kpmg_india: "KPMG India",
  servicenow_jobs: "ServiceNow Careers",
};

function formatChannelLabel(raw: string): string {
  const key = (raw || "").trim().toLowerCase();
  if (!key) return "Portal";
  if (ADMIN_CHANNEL_LABELS[key]) return ADMIN_CHANNEL_LABELS[key];
  return key
    .replace(/_(queue|live)$/i, "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

interface AdminDashboardProps {
  user: UserInfo;
  scheduler: SchedulerStatus | null;
  onLogout: () => Promise<void>;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

function toSafeExternalUrl(raw?: string | null): string | null {
  const v = (raw || "").trim();
  if (!v) return null;
  if (/^https?:\/\//i.test(v)) return v;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(?:\/.*)?$/i.test(v)) return `https://${v}`;
  return null;
}

export function AdminDashboard({
  scheduler,
  onLogout,
  notify,
}: AdminDashboardProps) {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [secondaryFetchError, setSecondaryFetchError] = useState<string | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [updatingAppIds, setUpdatingAppIds] = useState<Record<number, boolean>>({});
  const swarmHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const oauthCopyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [selectedCenter, setSelectedCenter] = useState<string>("all");
  const [navOpen, setNavOpen] = useState(false);
  const [runningCohort, setRunningCohort] = useState(false);
  const [swarmActive, setSwarmActive] = useState(false);
  const [swarmSummary, setSwarmSummary] = useState("");
  const [swarmTargetCount, setSwarmTargetCount] = useState<number>(0);
  const [swarmCompletedCount, setSwarmCompletedCount] = useState<number | null>(null);
  const [swarmQueuedExternalCount, setSwarmQueuedExternalCount] = useState<number>(0);
  const [swarmError, setSwarmError] = useState<string | null>(null);
  const [syncingJobs, setSyncingJobs] = useState(false);
  const [uploadingExcel, setUploadingExcel] = useState(false);
  const [uploadingStudents, setUploadingStudents] = useState(false);
  const [liveSync, setLiveSync] = useState(true);
  const [studentSearch, setStudentSearch] = useState("");
  const [atsFilter, setAtsFilter] = useState<"all" | "ready" | "good" | "coaching">("all");
  const [personaFilter, setPersonaFilter] = useState<
    "all" | "student_passout" | "working_professional"
  >("all");
  const [drillModal, setDrillModal] = useState<{
    title: string;
    subtitle: string;
    mode: "students" | "apps";
    apps?: AdminApplication[];
    totalCount?: number;
  } | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [subSummaryApi, setSubSummaryApi] = useState<Record<string, unknown> | null>(null);
  const [analyticsData, setAnalyticsData] = useState<AdminAnalyticsData | null>(null);
  const [analyticsDays, setAnalyticsDays] = useState<7 | 30 | 90>(30);
  const [trendMetric, setTrendMetric] = useState<"views" | "signups" | "revenue">("views");
  const [subSearch, setSubSearch] = useState("");
  const [subTierFilter, setSubTierFilter] = useState<"all" | "paid" | "student_free" | "trial">("all");
  const [healthInfo, setHealthInfo] = useState<RealtimeHealthInfo | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [grantTarget, setGrantTarget] = useState<string>("center:ALL");
  const [grantPlanId, setGrantPlanId] = useState<AdminPlanTierId>("ultimate_2500");
  const [grantingPlan, setGrantingPlan] = useState(false);
  const [googleOAuthStatus, setGoogleOAuthStatus] = useState<{
    ok?: boolean;
    configured?: boolean;
    callbackUrl?: string;
    callbackUrlProd?: string;
    callbackUrlLocal?: string;
  } | null>(null);
  const [copiedOAuthUri, setCopiedOAuthUri] = useState(false);

  const [showPostJob, setShowPostJob] = useState(false);
  const [postingJob, setPostingJob] = useState(false);
  const [jobForm, setJobForm] = useState({
    title: "",
    company: "",
    location: "All RN Centers / Remote",
    salary: "6 - 9 LPA",
    tags: "Salesforce, JavaScript, SQL",
    description: "",
    hr_email: "",
  });

  const loadOverview = useCallback(
    async (center = selectedCenter): Promise<AdminOverviewData | null> => {
      setLoadingAnalytics(true);
      try {
        const qs = center !== "all" ? `?center=${encodeURIComponent(center)}` : "";
        const analyticsCenterParam =
          center !== "all" ? `&center=${encodeURIComponent(center)}` : "";
        const [overviewRes, subsRes, healthRes, analyticsRes] = await Promise.all([
          fetch(`/api/admin/overview${qs}`, { cache: "no-store" }),
          fetch(`/api/admin/subscriptions${qs}`, { cache: "no-store" }).catch(() => null),
          fetch("/api/health", { cache: "no-store" }).catch(() => null),
          fetch(`/api/admin/analytics?days=${analyticsDays}${analyticsCenterParam}`, {
            cache: "no-store",
          }).catch(() => null),
        ]);

        const failedFeeds: string[] = [];

        if (subsRes && subsRes.ok) {
          try {
            setSubSummaryApi((await subsRes.json()) as Record<string, unknown>);
          } catch {
            failedFeeds.push("subscriptions");
          }
        } else {
          failedFeeds.push("subscriptions");
        }

        if (analyticsRes && analyticsRes.ok) {
          try {
            setAnalyticsData((await analyticsRes.json()) as AdminAnalyticsData);
          } catch {
            failedFeeds.push("analytics");
          }
        } else {
          failedFeeds.push("analytics");
        }

        if (healthRes && healthRes.ok) {
          try {
            setHealthInfo((await healthRes.json()) as RealtimeHealthInfo);
          } catch {
            failedFeeds.push("health");
          }
        } else {
          failedFeeds.push("health");
        }

        setSecondaryFetchError(
          failedFeeds.length > 0
            ? `Some live telemetry feeds failed to refresh (${failedFeeds.join(", ")}).`
            : null
        );

        if (overviewRes.ok) {
          const nextData = (await overviewRes.json()) as AdminOverviewData;
          setData(nextData);
          setOverviewError(null);
          return nextData;
        }
        const errJson = await overviewRes.json().catch(() => ({}));
        setOverviewError(
          String(errJson.error || `Failed to load admin overview (HTTP ${overviewRes.status})`)
        );
        return null;
      } catch {
        setOverviewError("Network error while loading admin overview. Please retry.");
        return null;
      } finally {
        setLoadingOverview(false);
        setLoadingAnalytics(false);
      }
    },
    [selectedCenter, analyticsDays]
  );

  useEffect(() => {
    let active = true;
    fetch("/api/auth/google/status")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        if (active && d && d.ok) setGoogleOAuthStatus(d);
      })
      .catch(() => {
        if (active) {
          setGoogleOAuthStatus((prev) => prev ?? { ok: false, configured: false });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (swarmHideTimerRef.current) clearTimeout(swarmHideTimerRef.current);
      if (oauthCopyTimerRef.current) clearTimeout(oauthCopyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!drillModal && selectedStudentId === null && !showPostJob) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showPostJob) setShowPostJob(false);
      else if (selectedStudentId !== null) setSelectedStudentId(null);
      else if (drillModal) setDrillModal(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drillModal, selectedStudentId, showPostJob]);

  useEffect(() => {
    loadOverview(selectedCenter);
    if (!liveSync) return;
    const timer = setInterval(() => {
      loadOverview(selectedCenter);
    }, 10000);
    return () => clearInterval(timer);
  }, [loadOverview, selectedCenter, liveSync]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") return;
    let es: EventSource | null = null;
    let disposed = false;

    const closeEs = () => {
      if (es) {
        try {
          es.close();
        } catch {
          // ignore
        }
        es = null;
      }
      setSseConnected(false);
    };

    const handleRealtimePayload = (rawData: string) => {
      try {
        const parsed = JSON.parse(rawData) as { type?: string };
        if (parsed.type === "connected" || parsed.type === "heartbeat") {
          setSseConnected(true);
        }
        if (
          parsed.type === "subscription_updated" ||
          parsed.type === "persona_updated" ||
          parsed.type === "interview_stage_completed" ||
          parsed.type === "auto_apply_done" ||
          parsed.type === "gmail_reply_detected" ||
          parsed.type === "jobs_synced"
        ) {
          void loadOverview(selectedCenter);
        }
      } catch {
        // ignore comment/keepalive frames
      }
    };

    const openEs = () => {
      if (disposed || es || (typeof document !== "undefined" && document.hidden)) return;
      try {
        const stream = new EventSource("/api/realtime/stream");
        es = stream;
        stream.onopen = () => {
          if (!disposed) setSseConnected(true);
        };
        stream.onerror = () => {
          setSseConnected(false);
        };
        stream.onmessage = (evt) => handleRealtimePayload(evt.data);
        const namedEvents = [
          "connected",
          "heartbeat",
          "subscription_updated",
          "persona_updated",
          "interview_stage_completed",
          "auto_apply_done",
          "gmail_reply_detected",
          "jobs_synced",
        ];
        for (const evName of namedEvents) {
          stream.addEventListener(evName, (evt) => {
            handleRealtimePayload((evt as MessageEvent).data || JSON.stringify({ type: evName }));
          });
        }
      } catch {
        closeEs();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        closeEs();
      } else {
        openEs();
        void loadOverview(selectedCenter);
      }
    };

    openEs();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("beforeunload", closeEs);
    window.addEventListener("pagehide", closeEs);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("beforeunload", closeEs);
      window.removeEventListener("pagehide", closeEs);
      closeEs();
    };
  }, [loadOverview, selectedCenter]);

  async function handleGrantSubscription(
    overrideTarget?: string,
    overridePlan?: AdminPlanTierId
  ) {
    const target = overrideTarget || grantTarget;
    const planId = overridePlan || grantPlanId;
    setGrantingPlan(true);
    try {
      const planLabel = getPlanPillMeta(planId).fullLabel;
      if (target.startsWith("user:")) {
        const userId = Number(target.slice(5));
        const res = await fetch("/api/admin/subscriptions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, planId }),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok) {
          const stName = data?.students.find((s) => s.id === userId)?.full_name || `Student #${userId}`;
          notify(`Assigned ${planLabel} to ${stName}`, "success");
          await loadOverview();
        } else {
          notify(json.error || "Failed to assign student plan", "error");
        }
      } else {
        const centerKey = target.replace(/^center:/, "");
        if (centerKey === "ALL") {
          const res = await fetch("/api/admin/subscriptions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ center: "all", planId }),
          });
          const json = await res.json().catch(() => ({}));
          const updated = Number(
            json.updatedCount ?? json.updated ?? json.studentsUpdated ?? json.count ?? -1
          );
          if (!res.ok) {
            notify(json.error || "Failed to assign cohort plan across centres", "error");
          } else if (updated === 0) {
            const centers = ["Koyyuru", "Chintapalli", "Araku", "Pedabayalu", "Paderu"];
            const results = await Promise.all(
              centers.map((c) =>
                fetch("/api/admin/subscriptions", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ center: c, planId }),
                })
              )
            );
            const okCount = results.filter((r) => r.ok).length;
            if (okCount === 0) {
              notify("Failed to assign cohort plan across RN Training Centres", "error");
            } else {
              notify(`Granted ${planLabel} across ${okCount} RN Training Centre(s)!`, "success");
              await loadOverview();
            }
          } else {
            notify(`Granted ${planLabel} across all RN Training Centres (${updated} candidates)!`, "success");
            await loadOverview();
          }
        } else {
          const res = await fetch("/api/admin/subscriptions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ center: centerKey, planId }),
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok) {
            notify(`Granted ${planLabel} to ${centerKey} Training Centre cohort!`, "success");
            await loadOverview();
          } else {
            notify(json.error || "Failed to assign cohort plan", "error");
          }
        }
      }
    } catch {
      notify("Failed to assign subscription plan", "error");
    } finally {
      setGrantingPlan(false);
    }
  }

  async function handleBulkStudentUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingStudents(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/students/import", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(
          `Onboarded ${json.created} new student(s) from ${json.filename} (${json.skipped} skipped)`,
          "success"
        );
        await loadOverview();
      } else {
        notify(json.error || "Bulk student import failed", "error");
      }
    } catch {
      notify("Network error during bulk student import", "error");
    } finally {
      setUploadingStudents(false);
      e.target.value = "";
    }
  }

  async function handleRunCohortAutopilot() {
    setRunningCohort(true);
    const estStudents = Math.max(
      1,
      data?.metrics.activeAutoApplyStudents || data?.metrics.totalStudents || 1
    );
    const estPerStudent = (data?.metrics.totalJobs || 575) + (data?.metrics.totalHrContacts || 182);
    const estTarget = estStudents * estPerStudent;
    setSwarmTargetCount(estTarget);
    setSwarmCompletedCount(null);
    setSwarmQueuedExternalCount(0);
    setSwarmError(null);
    setSwarmSummary(
      "Deploying AI agent swarm across all 5 RN Training Centres & 100+ Job Websites, Big Tech & Direct ATS..."
    );
    setSwarmActive(true);
    const startedAt = Date.now();
    try {
      const res = await fetch("/api/scheduler/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "all", category: "all" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.ok === false || json.resumeMissing) {
        const errMsg = String(json.deliveryError || json.error || "Cohort run failed");
        setSwarmError(errMsg);
        setSwarmActive(false);
        notify(errMsg, "error");
        return;
      }
      const fresh = await loadOverview();
      const appliedNow = Number(json.emailsSent ?? json.hrEmailsSent ?? json.totalAppliedNow ?? 0);
      const extList = Array.isArray(json.externalQueue)
        ? json.externalQueue
        : Array.isArray(json.externalApplyQueue)
          ? json.externalApplyQueue
          : [];
      const extQueuedNow = extList.length > 0 ? extList.length : Number(json.queueItemsAdded ?? 0);
      const totalSubmittedAcrossCentres = Number(
        fresh?.metrics.allCentersSubmittedApps ?? fresh?.metrics.submittedApps ?? 0
      );
      const warnMsg =
        typeof json.deliveryError === "string" && json.deliveryError.trim()
          ? json.deliveryError.trim()
          : typeof json.error === "string" && json.error.trim()
            ? json.error.trim()
            : "";
      const toastMsg =
        appliedNow > 0
          ? `⚡ 1-Click Auto-Apply Complete: +${appliedNow.toLocaleString()} verified applications · ${totalSubmittedAcrossCentres.toLocaleString()} total applications submitted across all 5 RN Centres!`
          : warnMsg
            ? warnMsg
            : `Run Complete: 0 new verified submissions · ${totalSubmittedAcrossCentres.toLocaleString()} total applications submitted across all 5 RN Centres.`;
      if (warnMsg) {
        setSwarmError(warnMsg);
      }
      setSwarmCompletedCount(appliedNow);
      setSwarmQueuedExternalCount(extQueuedNow);
      setSwarmSummary(toastMsg);
      notify(toastMsg, warnMsg ? "error" : appliedNow > 0 ? "success" : "info");
      const elapsed = Date.now() - startedAt;
      if (swarmHideTimerRef.current) clearTimeout(swarmHideTimerRef.current);
      swarmHideTimerRef.current = setTimeout(() => {
        setSwarmActive(false);
      }, Math.max(1200, 4200 - elapsed));
    } catch {
      setSwarmError("Cohort run failed");
      setSwarmActive(false);
      notify("Cohort run failed", "error");
    } finally {
      setRunningCohort(false);
    }
  }

  async function handleSyncJobs() {
    setSyncingJobs(true);
    try {
      const res = await fetch("/api/jobs/sync", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(`Synced ${json.added} live open jobs across 100+ Job Websites, Big Tech & Direct ATS`, "success");
        await loadOverview();
      } else {
        notify(json.error || "Failed to sync jobs", "error");
      }
    } catch {
      notify("Network error while syncing jobs", "error");
    } finally {
      setSyncingJobs(false);
    }
  }

  async function handleExcelUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingExcel(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/hr-contacts/import", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(`Imported ${json.imported} shared HR contacts from ${json.filename}`, "success");
        await loadOverview();
      } else {
        notify(json.error || "Import failed", "error");
      }
    } catch {
      notify("Network error during HR Excel import", "error");
    } finally {
      setUploadingExcel(false);
      e.target.value = "";
    }
  }

  async function handlePostCampusJob(e: React.FormEvent) {
    e.preventDefault();
    setPostingJob(true);
    try {
      const res = await fetch("/api/jobs/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...jobForm,
          tags: jobForm.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(`Published Campus Drive: ${jobForm.title} at ${jobForm.company}`, "success");
        setShowPostJob(false);
        setJobForm({
          title: "",
          company: "",
          location: "All RN Centers / Remote",
          salary: "6 - 9 LPA",
          tags: "Salesforce, JavaScript, SQL",
          description: "",
          hr_email: "",
        });
        await loadOverview();
      } else {
        notify(json.error || "Failed to publish job", "error");
      }
    } catch {
      notify("Network error while publishing campus job", "error");
    } finally {
      setPostingJob(false);
    }
  }

  async function handleUpdateAppStatus(appId: number, status: string) {
    setUpdatingAppIds((prev) => ({ ...prev, [appId]: true }));
    try {
      const res = await fetch("/api/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: appId, status }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(`Updated status to ${status}`, "info");
        await loadOverview();
        return;
      }
      if (res.status === 400 && json.code === "CONFIRMATION_REQUIRED") {
        const confirmed =
          typeof window !== "undefined" &&
          window.confirm(
            "This application has not been confirmed submitted yet. Confirm external submission now?"
          );
        if (!confirmed) return;
        const retryRes = await fetch("/api/applications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: appId, status, confirmExternalSubmission: true }),
        });
        const retryJson = await retryRes.json().catch(() => ({}));
        if (retryRes.ok) {
          notify(`Confirmed & updated status to ${status}`, "success");
          await loadOverview();
        } else {
          notify(retryJson.error || "Failed to confirm application status", "error");
        }
        return;
      }
      notify(json.error || "Failed to update status", "error");
    } catch {
      notify("Failed to update status", "error");
    } finally {
      setUpdatingAppIds((prev) => {
        const next = { ...prev };
        delete next[appId];
        return next;
      });
    }
  }

  const maxCatApps = Math.max(1, ...(data?.jobCategoryStats.map((c) => c.applications) || [1]));
  const activeSubSummary: AdminSubscriptionSummary =
    selectedCenter === "all"
      ? normalizeAdminSubApi(subSummaryApi, data?.subscriptionSummary)
      : data?.subscriptionSummary || normalizeAdminSubApi(subSummaryApi);
  const paidConversionPct =
    data && data.metrics.totalStudents > 0
      ? Math.round((activeSubSummary.paidSubscribers / data.metrics.totalStudents) * 100)
      : 0;

  const filteredStudents = useMemo(() => {
    if (!data) return [];
    return data.students.filter((s) => {
      if (
        personaFilter === "student_passout" &&
        s.candidate_track === "working_professional"
      )
        return false;
      if (
        personaFilter === "working_professional" &&
        s.candidate_track !== "working_professional"
      )
        return false;
      if (atsFilter === "ready" && s.ats_score < 80) return false;
      if (atsFilter === "good" && (s.ats_score < 60 || s.ats_score >= 80))
        return false;
      if (atsFilter === "coaching" && s.ats_score >= 60) return false;
      if (!studentSearch.trim()) return true;
      const q = studentSearch.toLowerCase();
      const tierLabel = getAtsTierMeta(s.ats_score).label;
      return `${s.full_name} ${s.email} ${s.center} ${s.college_branch} ${s.skills.join(" ")} ${s.ats_gaps.join(" ")} ${tierLabel}`
        .toLowerCase()
        .includes(q);
    });
  }, [data, personaFilter, atsFilter, studentSearch]);

  return (
    <div id="top" className="min-h-screen max-w-[100vw] overflow-x-hidden bg-[#f5f5f7] flex flex-col">
      {/* Apple Frosted White Bootstrap 5 Admin Navbar + Sakuga VFX Accents */}
      <nav
        className="navbar navbar-expand-lg navbar-light navbar-editorial sticky-top py-2 w-100 max-w-full"
        aria-label="Admin navigation"
      >
        <div className="container-fluid px-3 px-sm-4 px-xl-5 w-full">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="navbar-brand sakuga-brand d-inline-flex align-items-center gap-2 fw-bold text-nowrap text-dark"
          >
            <ApplyPulseEmblem
              icon={<ShieldCheck className="w-4 h-4 sakuga-emblem-glyph" />}
            />
            <span className="tracking-tight" style={{ fontSize: "1.02rem" }}>
              RN Placements Admin
            </span>
          </a>

          <button
            className="navbar-toggler d-lg-none d-inline-flex align-items-center justify-content-center"
            type="button"
            aria-controls="applypulse-admin-nav"
            aria-expanded={navOpen}
            aria-label="Toggle navigation"
            onClick={() => setNavOpen((v) => !v)}
          >
            {navOpen ? (
              <X className="w-4 h-4 text-[#1d1d1f]" />
            ) : (
              <Menu className="w-4 h-4 text-[#1d1d1f]" />
            )}
          </button>

          <div
            id="applypulse-admin-nav"
            className={`collapse navbar-collapse ${navOpen ? "show" : ""}`}
          >
            <div className="ms-auto d-flex flex-wrap align-items-center gap-2 mt-2 mt-lg-0">
              <button
                type="button"
                onClick={() => setLiveSync((v) => !v)}
                className="btn btn-sm rounded-pill px-3 d-inline-flex align-items-center gap-1.5 fw-semibold text-nowrap border-0"
                style={{
                  background: liveSync ? "#ecfdf5" : "#f4f4f5",
                  color: liveSync ? "#047857" : "#52525b",
                  fontSize: "0.74rem",
                }}
              >
                <span
                  className={`rounded-circle d-inline-block ${liveSync ? "animate-pulse" : ""}`}
                  style={{ width: 7, height: 7, background: liveSync ? "#10b981" : "#a1a1aa" }}
                />
                {liveSync ? "Live Sync ON (10s)" : "Live Sync Paused"}
              </button>
              {sseConnected && (
                <span
                  className="badge rounded-pill d-none d-xl-inline-flex align-items-center gap-1.5 py-2 px-3 text-nowrap fw-semibold"
                  style={{ background: "#eef2ff", color: "#4338ca", fontSize: "0.72rem" }}
                >
                  <span
                    className="rounded-circle d-inline-block animate-pulse"
                    style={{ width: 6, height: 6, background: "#4f46e5" }}
                  />
                  Realtime SSE Live
                </span>
              )}
              {scheduler?.running && (
                <span
                  className="badge rounded-pill d-none d-xxl-inline-flex py-2 px-3 text-nowrap fw-semibold"
                  style={{ background: "#ecfdf5", color: "#047857", fontSize: "0.72rem" }}
                >
                  Auto ({scheduler.intervalMinutes}m)
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowPostJob(true);
                  setNavOpen(false);
                }}
                className="btn btn-sm btn-success rounded-pill px-3 d-inline-flex align-items-center gap-1.5 fw-semibold text-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Post Campus Drive
              </button>
              <label
                className={`btn btn-sm btn-outline-dark sakuga-btn-outline rounded-pill d-inline-flex align-items-center gap-1.5 mb-0 text-nowrap fw-semibold ${
                  uploadingExcel ? "opacity-60 pointer-events-none" : ""
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                {uploadingExcel ? "Importing..." : "Upload HR Excel"}
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  disabled={uploadingExcel}
                  className="d-none"
                  onChange={handleExcelUpload}
                />
              </label>
              <button
                type="button"
                onClick={handleSyncJobs}
                disabled={syncingJobs}
                className="btn btn-sm btn-outline-dark sakuga-btn-outline rounded-pill d-inline-flex align-items-center gap-1.5 text-nowrap fw-semibold"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingJobs ? "animate-spin" : ""}`} /> Sync 100+ Job Sites
              </button>
              <SakugaActionButton
                variant="dark"
                disabled={runningCohort}
                onClick={handleRunCohortAutopilot}
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {runningCohort ? "Auto-Applying All..." : "1-Click Auto-Apply All Students"}
                </span>
              </SakugaActionButton>
              <a
                href={
                  selectedCenter === "all"
                    ? "/api/admin/export"
                    : `/api/admin/export?center=${encodeURIComponent(selectedCenter)}`
                }
                className="btn btn-sm btn-outline-primary rounded-pill px-3 d-inline-flex align-items-center gap-1.5 text-nowrap fw-semibold"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </a>
              <button
                type="button"
                onClick={onLogout}
                className="btn btn-sm btn-outline-danger rounded-pill px-3 d-inline-flex align-items-center gap-1.5 text-nowrap fw-semibold"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="flex-1 w-full min-w-0 max-w-full overflow-x-hidden px-4 sm:px-6 lg:px-8 py-7 space-y-6">
        {secondaryFetchError && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-amber-900"
          >
            <span className="inline-flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              {secondaryFetchError}
            </span>
            <button
              type="button"
              onClick={() => void loadOverview(selectedCenter)}
              className="px-3 py-1 rounded-full bg-amber-900 text-white text-[11px] font-bold cursor-pointer"
            >
              Retry Feeds
            </button>
          </div>
        )}
        {!data && loadingOverview && (
          <div className="bento-card rounded-3xl p-10 flex flex-col items-center justify-center gap-3 text-center">
            <RefreshCw className="w-6 h-6 text-indigo-600 animate-spin" />
            <div className="text-sm font-bold text-[#1d1d1f]">
              Loading RN Placements Admin Dashboard...
            </div>
            <div className="text-xs text-[#6e6e73]">
              Syncing cohort analytics, ATS scores, and live application telemetry.
            </div>
          </div>
        )}
        {!data && !loadingOverview && overviewError && (
          <div className="bento-card rounded-3xl p-8 flex flex-col items-center justify-center gap-3 text-center border border-rose-200 bg-rose-50/40">
            <div className="text-sm font-extrabold text-rose-700">
              Unable to load Admin Overview
            </div>
            <div className="text-xs text-[#52525b] max-w-md">{overviewError}</div>
            <button
              type="button"
              onClick={() => {
                setLoadingOverview(true);
                setOverviewError(null);
                void loadOverview(selectedCenter);
              }}
              className="px-4 py-2 rounded-full bg-[#1d1d1f] text-white text-xs font-semibold cursor-pointer hover:bg-indigo-700"
            >
              Retry Loading Dashboard
            </button>
          </div>
        )}
        {data && (
          <>
            {/* Pastel Editorial Multi-Center Hero */}
            <div className="pastel-hero min-w-0 max-w-full overflow-hidden rounded-[28px] p-7 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                    RN All-Center Placement Analytics
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/90 border border-black/10 text-[11px] font-bold text-[#1d1d1f] shadow-2xs">
                    <Sparkles className="w-3 h-3 text-emerald-600" />
                    Avg Cohort ATS Score:{" "}
                    <span className={getAtsTierMeta(data.metrics.avgAtsScore).textClass}>
                      {data.metrics.avgAtsScore}%
                    </span>{" "}
                    ·{" "}
                    <span className="text-emerald-700">
                      {data.metrics.atsReadyStudents} ATS-Ready
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/90 border border-black/10 text-[11px] font-bold text-[#1d1d1f] shadow-2xs">
                    🎓 {data.metrics.passoutStudentsCount ?? 0} Passout · Full Access · 💼{" "}
                    {data.metrics.workingProfessionalsCount ?? 0} Working Pros
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/90 border border-black/10 text-[11px] font-bold text-indigo-700 shadow-2xs">
                    🎙️ {data.metrics.totalLiveInterviews ?? 0} Live Interviews · 🏆{" "}
                    {data.metrics.level6ProCertifiedCount ?? 0} Lv.6 PRO
                  </span>
                </div>
                <h1 className="text-3xl sm:text-4xl font-extrabold text-[#1d1d1f] tracking-tight mt-1">
                  {selectedCenter === "all"
                    ? "All RN Centers Overview"
                    : `${selectedCenter} Center Overview`}
                </h1>
                <p className="text-xs sm:text-sm text-[#52525b] mt-1">
                  Track student adoption, ATS profile readiness, HR replies, interview rounds, and
                  placement speed across 100+ Job Websites, Big Tech &amp; Direct ATS.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setSelectedCenter("all")}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                    selectedCenter === "all"
                      ? "bg-[#1d1d1f] text-white shadow-sm"
                      : "bg-white/85 text-[#1d1d1f] border border-black/10 hover:bg-white"
                  }`}
                >
                  All RN Centers ({data.centerStats.length})
                </button>
                {data.centerStats.map((c) => (
                  <button
                    key={c.center}
                    onClick={() => setSelectedCenter(c.center)}
                    className={`px-3.5 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                      selectedCenter === c.center
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "bg-white/85 text-[#1d1d1f] border border-black/10 hover:bg-white"
                    }`}
                  >
                    {c.center} ({c.students})
                  </button>
                ))}
              </div>
            </div>

            {/* Clickable Executive Bento KPI Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
              <button
                type="button"
                onClick={() =>
                  setDrillModal({
                    title: `Registered RN Students (${data.students.length})`,
                    subtitle: "Click any student to inspect their full profile, ATS gaps & resume.",
                    mode: "students",
                  })
                }
                className="text-left bento-card bento-card-hover rounded-3xl p-5 cursor-pointer"
              >
                <div className="flex items-center justify-between text-[#6e6e73] text-xs font-semibold">
                  <span>RN Students</span>
                  <Users className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="text-3xl font-extrabold text-[#1d1d1f] mt-2">
                  {data.metrics.totalStudents}
                </div>
                <div className="text-xs text-indigo-600 font-medium mt-1">
                  Click to view all students →
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setDrillModal({
                    title: `Cohort ATS Readiness (${data.metrics.avgAtsScore}% Avg · ${data.metrics.atsReadyStudents} ATS-Ready)`,
                    subtitle:
                      "Placement readiness diagnostics across Resume PDF, 8+ Skills, LinkedIn, Experience & Contact.",
                    mode: "students",
                  })
                }
                className="text-left bento-card bento-card-hover rounded-3xl p-5 cursor-pointer"
              >
                <div className="flex items-center justify-between text-emerald-700 text-xs font-semibold">
                  <span>Avg Cohort ATS Score</span>
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-3xl font-extrabold text-[#1d1d1f] mt-2">
                  {data.metrics.avgAtsScore}%
                </div>
                <div className="text-xs text-emerald-700 font-semibold mt-1">
                  {data.metrics.atsReadyStudents} ATS-Ready · Audit gaps →
                </div>
              </button>

              {(() => {
                const verifiedSubmittedTotal = data.metrics.submittedApps ?? 0;
                const externalOpenedTotal = data.metrics.externalOpenedApps ?? 0;
                const verifiedApps = data.recentApplications.filter(isAdminVerifiedSubmittedApp);
                return (
                  <button
                    type="button"
                    onClick={() =>
                      setDrillModal({
                        title: `Verified Applications Submitted (${verifiedSubmittedTotal.toLocaleString()})`,
                        subtitle:
                          externalOpenedTotal > 0
                            ? `${externalOpenedTotal} pending external confirmation · Showing verified applications across Campus Drives, HR Email & Portals.`
                            : "Live breakdown of verified applications across Campus Drives, HR Email & 100+ Job Websites, Big Tech & Direct ATS.",
                        mode: "apps",
                        apps: verifiedApps,
                        totalCount: verifiedSubmittedTotal,
                      })
                    }
                    className="text-left bento-card bento-card-hover rounded-3xl p-5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-[#6e6e73] text-xs font-semibold">
                      <span>Total Applied</span>
                      <TrendingUp className="w-4 h-4 text-[#1d1d1f]" />
                    </div>
                    <div className="text-3xl font-extrabold text-[#1d1d1f] mt-2">
                      {verifiedSubmittedTotal}
                    </div>
                    <div className="text-xs text-indigo-600 font-medium mt-1">
                      {externalOpenedTotal > 0
                        ? `${externalOpenedTotal} pending external confirm · Inspect →`
                        : "Click to inspect applications →"}
                    </div>
                  </button>
                );
              })()}

              <button
                type="button"
                onClick={() =>
                  setDrillModal({
                    title: `HR Replies (${data.repliedApplications.length})`,
                    subtitle:
                      data.repliedApplications.length > 0
                        ? "Students who received recruiter responses."
                        : "No HR replies recorded yet.",
                    mode: "apps",
                    apps: data.repliedApplications,
                  })
                }
                className="text-left bento-card bento-card-hover rounded-3xl p-5 cursor-pointer"
              >
                <div className="flex items-center justify-between text-indigo-700 text-xs font-semibold">
                  <span>HR Replies</span>
                  <MessageSquare className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="text-3xl font-extrabold text-indigo-600 mt-2">
                  {data.metrics.totalReplies}
                </div>
                <div className="text-xs text-[#6e6e73] mt-1">
                  {data.metrics.replyRatePct}% reply rate · Click to view →
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  const list = data.repliedApplications.filter(
                    (a) =>
                      ["interview", "offer", "placed"].includes(a.status) ||
                      Boolean(a.interview_round)
                  );
                  setDrillModal({
                    title: `Active Interviews (${list.length})`,
                    subtitle:
                      list.length > 0
                        ? "Candidates with scheduled interviews, rounds, or offers."
                        : "No active interviews recorded yet.",
                    mode: "apps",
                    apps: list,
                  });
                }}
                className="text-left bento-card bento-card-hover rounded-3xl p-5 cursor-pointer"
              >
                <div className="flex items-center justify-between text-violet-700 text-xs font-semibold">
                  <span>Interviews</span>
                  <Briefcase className="w-4 h-4 text-violet-600" />
                </div>
                <div className="text-3xl font-extrabold text-violet-700 mt-2">
                  {data.metrics.totalInterviews}
                </div>
                <div className="text-xs text-[#6e6e73] mt-1">Click to inspect rounds →</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  const list = data.repliedApplications.filter(
                    (a) => a.status === "placed" || a.status === "offer"
                  );
                  setDrillModal({
                    title: `Placed Students & Offers (${list.length})`,
                    subtitle:
                      list.length > 0
                        ? "Students who secured offers/placements via ApplyPulse."
                        : "No placed students or offers recorded yet.",
                    mode: "apps",
                    apps: list,
                  });
                }}
                className="text-left bento-card bento-card-hover rounded-3xl p-5 cursor-pointer"
              >
                <div className="flex items-center justify-between text-emerald-700 text-xs font-semibold">
                  <span>Students Placed</span>
                  <Award className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-3xl font-extrabold text-emerald-600 mt-2">
                  {data.metrics.totalPlacedStudents}
                </div>
                <div className="text-xs text-emerald-700 mt-1 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {data.metrics.placementRatePct}% placed · Click to view →
                </div>
              </button>
            </div>

            {/* Dual-Persona Cohort Breakdown & 6-Level Live AI Interview Readiness */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 min-w-0 max-w-full bento-card rounded-3xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#1d1d1f] flex items-center gap-2">
                      <GraduationCap className="w-4 h-4 text-emerald-600" />
                      Dual-Persona Cohort Breakdown
                    </h2>
                    <p className="text-xs text-[#6e6e73] mt-0.5">
                      About-to-Passout Students (100% Sponsored Full Access) vs. Working
                      Professionals (Lateral 3-Tier SaaS).
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                    Dual Track Active
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setPersonaFilter(
                        personaFilter === "student_passout" ? "all" : "student_passout"
                      )
                    }
                    className={`text-left min-w-0 rounded-2xl p-4 border transition cursor-pointer ${
                      personaFilter === "student_passout"
                        ? "bg-emerald-50 border-emerald-400"
                        : "bg-[#f5f5f7]/75 border-black/5 hover:bg-emerald-50/50"
                    }`}
                  >
                    <div className="text-xs font-bold text-emerald-800">
                      🎓 Passout Students · Full Access
                    </div>
                    <div className="text-2xl font-extrabold text-[#1d1d1f] mt-1">
                      {data.metrics.passoutStudentsCount ?? 0}
                    </div>
                    <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                      ₹0 Sponsored · Unlimited Jobs, HR &amp; Lv.1–6 AI
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setPersonaFilter(
                        personaFilter === "working_professional" ? "all" : "working_professional"
                      )
                    }
                    className={`text-left min-w-0 rounded-2xl p-4 border transition cursor-pointer ${
                      personaFilter === "working_professional"
                        ? "bg-indigo-50 border-indigo-400"
                        : "bg-[#f5f5f7]/75 border-black/5 hover:bg-indigo-50/50"
                    }`}
                  >
                    <div className="text-xs font-bold text-indigo-800">
                      💼 Working Pros (Lateral)
                    </div>
                    <div className="text-2xl font-extrabold text-[#1d1d1f] mt-1">
                      {data.metrics.workingProfessionalsCount ?? 0}
                    </div>
                    <div className="text-[11px] text-indigo-700 font-semibold mt-0.5">
                      3-Tier SaaS (₹899 · ₹1,500 · ₹2,500 / mo)
                    </div>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 min-w-0 max-w-full bento-card rounded-3xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#1d1d1f] flex items-center gap-2">
                      <Mic className="w-4 h-4 text-indigo-600" />
                      6-Level Live AI Interview Readiness
                    </h2>
                    <p className="text-xs text-[#6e6e73] mt-0.5">
                      100% self-contained deterministic 5-pillar rubric across Levels 1 → 5 + Level
                      6 PRO Bar-Raiser.
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                    Zero API Keys · Lv.1–6 Pro
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="min-w-0 rounded-2xl bg-[#f5f5f7]/75 border border-black/5 p-3.5">
                    <div className="text-[11px] font-semibold text-[#6e6e73]">
                      Live AI Interviews
                    </div>
                    <div className="text-2xl font-extrabold text-[#1d1d1f] mt-1">
                      {data.metrics.totalLiveInterviews ?? 0}
                    </div>
                    <div className="text-[11px] text-indigo-700 font-semibold mt-0.5">
                      {(data.metrics.avgInterviewScore ?? 0) > 0
                        ? `${data.metrics.avgInterviewScore}% Avg Score`
                        : "5-Pillar Rubric Ready"}
                    </div>
                  </div>

                  <div className="min-w-0 rounded-2xl bg-[#f5f5f7]/75 border border-black/5 p-3.5">
                    <div className="text-[11px] font-semibold text-[#6e6e73]">Lv.1–5 Active</div>
                    <div className="text-2xl font-extrabold text-indigo-700 mt-1">
                      {data.metrics.activeStageLearnersCount ?? 0}
                    </div>
                    <div className="text-[11px] text-[#52525b] font-medium mt-0.5">
                      {data.metrics.totalStagesCleared ?? 0} stages cleared
                    </div>
                  </div>

                  <div className="min-w-0 rounded-2xl bg-amber-50/70 border border-amber-200/80 p-3.5">
                    <div className="text-[11px] font-bold text-amber-900">
                      🏆 Lv.6 PRO Certified
                    </div>
                    <div className="text-2xl font-extrabold text-amber-800 mt-1">
                      {data.metrics.level6ProCertifiedCount ?? 0}
                    </div>
                    <div className="text-[11px] text-amber-800 font-semibold mt-0.5">
                      Bar-Raiser Gauntlet
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Website Traffic, Student Signups & Revenue Analytics Bento Section */}
            <div className="bento-card min-w-0 max-w-full overflow-hidden rounded-3xl p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-black/5 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-extrabold text-[#1d1d1f] flex items-center gap-2">
                      <Globe className="w-4 h-4 text-sky-600" />
                      Website Traffic, Student Signups &amp; Revenue Analytics
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[10px] font-bold uppercase tracking-wider">
                      Live Funnel · Last {analyticsDays} Days
                    </span>
                  </div>
                  <p className="text-xs text-[#6e6e73] mt-0.5">
                    Real-time pageviews, unique visitors, student registrations, paid subscriptions, and collected INR revenue.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 bg-[#f5f5f7] p-1 rounded-full border border-black/5 self-start md:self-auto">
                  {loadingAnalytics && (
                    <RefreshCw className="w-3.5 h-3.5 text-sky-600 animate-spin ml-1.5" aria-label="Refreshing analytics" />
                  )}
                  {([7, 30, 90] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      disabled={loadingAnalytics}
                      onClick={() => setAnalyticsDays(d)}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition disabled:opacity-60 cursor-pointer ${
                        analyticsDays === d
                          ? "bg-[#1d1d1f] text-white shadow-sm"
                          : "text-[#6e6e73] hover:text-[#1d1d1f]"
                      }`}
                    >
                      {d}D
                    </button>
                  ))}
                </div>
              </div>

              {/* 4 Growth & Revenue KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="min-w-0 rounded-2xl bg-[#f5f5f7]/75 border border-black/5 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#6e6e73]">
                    <span>Website Traffic ({analyticsDays}d)</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        (analyticsData?.growth?.viewsGrowthPct ?? 0) >= 0
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {(analyticsData?.growth?.viewsGrowthPct ?? 0) >= 0 ? "+" : ""}
                      {analyticsData?.growth?.viewsGrowthPct ?? 0}%
                    </span>
                  </div>
                  <div className="text-2xl font-extrabold text-[#1d1d1f] mt-1.5">
                    {(analyticsData?.traffic.viewsWindow ?? 0).toLocaleString("en-IN")}
                    <span className="text-xs font-semibold text-[#6e6e73]"> views</span>
                  </div>
                  <div className="text-[11px] text-sky-700 font-semibold mt-1">
                    {(analyticsData?.traffic.uniqueWindow ?? 0).toLocaleString("en-IN")} unique visitors ·{" "}
                    {analyticsData?.traffic.viewsToday ?? 0} today
                  </div>
                </div>

                <div className="min-w-0 rounded-2xl bg-[#f5f5f7]/75 border border-black/5 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#6e6e73]">
                    <span>Students Joined</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        (analyticsData?.growth?.signupsGrowthPct ?? 0) >= 0
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {(analyticsData?.growth?.signupsGrowthPct ?? 0) >= 0 ? "+" : ""}
                      {analyticsData?.growth?.signupsGrowthPct ?? 0}%
                    </span>
                  </div>
                  <div className="text-2xl font-extrabold text-emerald-700 mt-1.5">
                    {(analyticsData?.signups.totalStudents ?? data.metrics.totalStudents).toLocaleString("en-IN")}
                    <span className="text-xs font-semibold text-[#6e6e73]"> total</span>
                  </div>
                  <div className="text-[11px] text-[#52525b] font-medium mt-1">
                    +{analyticsData?.signups.joinedToday ?? 0} today · +{analyticsData?.signups.joined7d ?? 0} (7d) ·{" "}
                    {analyticsData?.funnel.visitorToSignupPct ?? 0}% visitor→signup
                  </div>
                </div>

                <div className="min-w-0 rounded-2xl bg-[#f5f5f7]/75 border border-black/5 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#6e6e73]">
                    <span>Subscribed Users</span>
                    <Crown className="w-4 h-4 text-indigo-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-indigo-700 mt-1.5">
                    {analyticsData?.revenue.paidSubscribers ?? activeSubSummary.paidSubscribers}
                    <span className="text-xs font-semibold text-[#6e6e73]"> paid</span>
                  </div>
                  <div className="text-[11px] text-[#52525b] font-medium mt-1">
                    {analyticsData?.revenue.studentFullAccessCount ?? activeSubSummary.tierCounts.student_full_access ?? 0} student free ·{" "}
                    {analyticsData?.revenue.trialSubscribers ?? activeSubSummary.trialUsers} trial ·{" "}
                    {analyticsData?.funnel.signupToPaidPct ?? paidConversionPct}% paid
                  </div>
                </div>

                <div className="min-w-0 rounded-2xl bg-[#f5f5f7]/75 border border-black/5 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#6e6e73]">
                    <span>Collected Revenue</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        (analyticsData?.growth?.revenueGrowthPct ?? 0) >= 0
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {(analyticsData?.growth?.revenueGrowthPct ?? 0) >= 0 ? "+" : ""}
                      {analyticsData?.growth?.revenueGrowthPct ?? 0}%
                    </span>
                  </div>
                  <div className="text-2xl font-extrabold text-[#1d1d1f] mt-1.5">
                    ₹{(analyticsData?.revenue.totalCollectedRevenueInr ?? activeSubSummary.collectedRevenueInr).toLocaleString("en-IN")}
                  </div>
                  <div className="text-[11px] text-amber-800 font-semibold mt-1">
                    ₹{(analyticsData?.revenue.revenueTodayInr ?? 0).toLocaleString("en-IN")} today · ₹
                    {(analyticsData?.revenue.revenue30dInr ?? 0).toLocaleString("en-IN")} (30d) · {analyticsData?.revenue.txAllTime ?? 0} txns
                  </div>
                </div>
              </div>

              {/* SVG Actual + 14-Day Forecast Area/Line Chart */}
              {analyticsData && analyticsData.dailySeries.length > 0 && (
                <div className="rounded-2xl bg-[#f5f5f7]/60 border border-black/5 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#1d1d1f] flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
                        {trendMetric === "views" ? "Website Views" : trendMetric === "signups" ? "Student Signups" : "Revenue (₹)"} — Actuals ({analyticsDays}D) + 14D Forecast
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#6e6e73]">
                        <span className="w-2.5 h-0.5 bg-indigo-600 inline-block rounded" /> Actual
                        <span className="w-2.5 h-0.5 border-t-2 border-dashed border-amber-500 inline-block ml-1.5" /> Forecast
                      </span>
                    </div>
                    <div className="flex items-center gap-1 bg-white p-0.5 rounded-full border border-black/10 self-start sm:self-auto">
                      {(
                        [
                          { id: "views", label: "Traffic" },
                          { id: "signups", label: "Signups" },
                          { id: "revenue", label: "Revenue (₹)" },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setTrendMetric(m.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                            trendMetric === m.id
                              ? "bg-indigo-600 text-white"
                              : "text-[#6e6e73] hover:text-[#1d1d1f]"
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {(() => {
                    const series = analyticsData.dailySeries;
                    const forecastPts = analyticsData.forecast?.forecastSeries ?? [];
                    const actualValues = series.map((pt) =>
                      trendMetric === "views"
                        ? pt.views
                        : trendMetric === "signups"
                          ? pt.signups
                          : pt.revenueInr
                    );
                    const forecastValues = forecastPts.map((pt) =>
                      trendMetric === "views"
                        ? pt.projectedViews
                        : trendMetric === "signups"
                          ? pt.projectedSignups
                          : pt.projectedRevenueInr
                    );
                    const allValues = [...actualValues, ...forecastValues];
                    const maxVal = Math.max(1, ...allValues);
                    const totalPts = Math.max(2, actualValues.length + forecastValues.length);
                    const svgW = 760;
                    const svgH = 160;
                    const padX = 10;
                    const padY = 14;
                    const plotW = svgW - padX * 2;
                    const plotH = svgH - padY * 2;

                    const getX = (idx: number) => padX + (idx / Math.max(1, totalPts - 1)) * plotW;
                    const getY = (val: number) => padY + plotH - (val / maxVal) * plotH;

                    const actualCoords = actualValues.map((v, i) => `${getX(i).toFixed(1)},${getY(v).toFixed(1)}`);
                    const actualLine = actualCoords.join(" ");
                    const lastActualIdx = actualValues.length - 1;
                    const actualArea = `${getX(0).toFixed(1)},${(padY + plotH).toFixed(1)} ${actualLine} ${getX(lastActualIdx).toFixed(1)},${(padY + plotH).toFixed(1)}`;

                    const forecastCoords = [
                      `${getX(lastActualIdx).toFixed(1)},${getY(actualValues[lastActualIdx] || 0).toFixed(1)}`,
                      ...forecastValues.map((v, i) =>
                        `${getX(actualValues.length + i).toFixed(1)},${getY(v).toFixed(1)}`
                      ),
                    ];
                    const forecastLine = forecastCoords.join(" ");
                    const strokeColor =
                      trendMetric === "views"
                        ? "#0284c7"
                        : trendMetric === "signups"
                          ? "#059669"
                          : "#4f46e5";
                    const prefix = trendMetric === "revenue" ? "₹" : "";

                    return (
                      <div className="space-y-1.5">
                        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-40 overflow-visible">
                          <defs>
                            <linearGradient id="analyticsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.24" />
                              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
                            </linearGradient>
                          </defs>
                          {[0.25, 0.5, 0.75, 1].map((ratio) => {
                            const gy = padY + plotH * (1 - ratio);
                            return (
                              <line
                                key={ratio}
                                x1={padX}
                                y1={gy}
                                x2={svgW - padX}
                                y2={gy}
                                stroke="rgba(0,0,0,0.06)"
                                strokeDasharray="3 3"
                              />
                            );
                          })}
                          <polygon points={actualArea} fill="url(#analyticsAreaGrad)" />
                          <polyline
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={actualLine}
                          />
                          {forecastValues.length > 0 && (
                            <polyline
                              fill="none"
                              stroke="#f59e0b"
                              strokeWidth="2"
                              strokeDasharray="5 4"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              points={forecastLine}
                            />
                          )}
                          {actualValues.map((v, i) => (
                            <circle
                              key={`${trendMetric}-${series[i]?.date ?? "pt"}-${i}`}
                              cx={getX(i)}
                              cy={getY(v)}
                              r="3"
                              fill={strokeColor}
                              className="opacity-70 hover:opacity-100"
                            >
                              <title>{`${series[i]?.date}: ${prefix}${v.toLocaleString("en-IN")}`}</title>
                            </circle>
                          ))}
                        </svg>
                        <div className="flex items-center justify-between text-[10px] font-medium text-[#6e6e73]">
                          <span>{series[0]?.date}</span>
                          <span>
                            Peak: {prefix}
                            {Math.max(0, ...allValues).toLocaleString("en-IN")} · Forecast Horizon (+14d)
                          </span>
                          <span>{forecastPts[forecastPts.length - 1]?.date || series[series.length - 1]?.date}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Growth Forecast (30D / 12M) & Subscriber Tier Donut Chart */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-[#f5f5f7]/60 border border-black/5 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-[#1d1d1f] flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5 text-amber-600" />
                      30-Day &amp; 12-Month Growth Forecast
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold">
                      Run-Rate Projection
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-white rounded-xl p-3 border border-black/5">
                      <div className="text-[10px] font-semibold text-[#6e6e73]">Projected 30d Traffic</div>
                      <div className="text-lg font-extrabold text-sky-700 mt-0.5">
                        {(analyticsData?.forecast?.projectedViews30d ?? 0).toLocaleString("en-IN")}
                      </div>
                      <div className="text-[10px] text-[#6e6e73]">views next 30 days</div>
                    </div>
                    <div className="bg-white rounded-xl p-3 border border-black/5">
                      <div className="text-[10px] font-semibold text-[#6e6e73]">Projected 30d Signups</div>
                      <div className="text-lg font-extrabold text-emerald-700 mt-0.5">
                        +{(analyticsData?.forecast?.projectedSignups30d ?? 0).toLocaleString("en-IN")}
                      </div>
                      <div className="text-[10px] text-[#6e6e73]">
                        ~{analyticsData?.forecast?.projectedNewPaid30d ?? 0} est. new paid
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-3 border border-black/5">
                      <div className="text-[10px] font-semibold text-[#6e6e73]">Projected Next-Month MRR</div>
                      <div className="text-lg font-extrabold text-indigo-700 mt-0.5">
                        ₹{(analyticsData?.forecast?.projectedMrrNextMonthInr ?? activeSubSummary.mrrInr).toLocaleString("en-IN")}
                      </div>
                      <div className="text-[10px] text-[#6e6e73]">
                        Current MRR: ₹{(analyticsData?.revenue.mrrInr ?? activeSubSummary.mrrInr).toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-3 border border-black/5">
                      <div className="text-[10px] font-semibold text-[#6e6e73]">Projected 12M ARR</div>
                      <div className="text-lg font-extrabold text-[#1d1d1f] mt-0.5">
                        ₹{(analyticsData?.forecast?.projectedArr12mInr ?? activeSubSummary.mrrInr * 12).toLocaleString("en-IN")}
                      </div>
                      <div className="text-[10px] text-[#6e6e73]">annualized run rate</div>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#f5f5f7]/60 border border-black/5 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-[#1d1d1f] flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-indigo-600" />
                      Subscriber Tier Distribution
                    </h3>
                    <span className="text-[10px] font-semibold text-[#6e6e73]">
                      {analyticsData?.signups.totalStudents ?? data.metrics.totalStudents} users
                    </span>
                  </div>
                  {(() => {
                    const tb = analyticsData?.revenue.tierBreakdown ?? activeSubSummary.tierCounts;
                    const slices = [
                      { label: "Ultimate ₹2,500", count: tb.ultimate_2500 || 0, color: "#4f46e5" },
                      { label: "Pro ₹1,500", count: tb.pro_1500 || 0, color: "#059669" },
                      { label: "Starter ₹899", count: tb.starter_899 || 0, color: "#0284c7" },
                      { label: "Student Free ₹0", count: tb.student_full_access || 0, color: "#10b981" },
                      { label: "Free Trial", count: tb.free_trial || 0, color: "#a1a1aa" },
                    ];
                    const total = Math.max(1, slices.reduce((acc, s) => acc + s.count, 0));
                    const radius = 36;
                    const circumference = 2 * Math.PI * radius;
                    let offset = 0;

                    return (
                      <div className="flex flex-col sm:flex-row items-center gap-4 bg-white rounded-xl p-3 border border-black/5">
                        <div className="relative w-24 h-24 shrink-0">
                          <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                            <circle cx="50" cy="50" r={radius} fill="none" stroke="#f4f4f5" strokeWidth="14" />
                            {slices.map((s) => {
                              const frac = s.count / total;
                              const dash = frac * circumference;
                              const currOffset = offset;
                              offset += dash;
                              if (s.count <= 0) return null;
                              return (
                                <circle
                                  key={s.label}
                                  cx="50"
                                  cy="50"
                                  r={radius}
                                  fill="none"
                                  stroke={s.color}
                                  strokeWidth="14"
                                  strokeDasharray={`${dash} ${circumference - dash}`}
                                  strokeDashoffset={-currOffset}
                                />
                              );
                            })}
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-sm font-extrabold text-[#1d1d1f]">{total}</span>
                            <span className="text-[9px] font-semibold text-[#6e6e73]">USERS</span>
                          </div>
                        </div>
                        <div className="flex-1 w-full space-y-1.5">
                          {slices.map((s) => (
                            <div key={s.label} className="flex items-center justify-between text-[11px]">
                              <span className="flex items-center gap-1.5 font-medium text-[#1d1d1f]">
                                <span
                                  className="w-2.5 h-2.5 rounded-full inline-block"
                                  style={{ backgroundColor: s.color }}
                                />
                                {s.label}
                              </span>
                              <span className="font-bold text-[#1d1d1f] tabular-nums">
                                {s.count}{" "}
                                <span className="text-[#6e6e73] font-normal">
                                  ({Math.round((s.count / total) * 100)}%)
                                </span>
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Top Pages & Traffic Sources */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-[#f5f5f7]/60 border border-black/5 p-4">
                  <h3 className="text-xs font-bold text-[#1d1d1f] mb-2.5 flex items-center justify-between">
                    <span>Top Landing Pages ({analyticsDays}d)</span>
                    <span className="text-[10px] font-semibold text-[#6e6e73]">Views / Unique</span>
                  </h3>
                  {analyticsData?.traffic.topPages.length ? (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {analyticsData.traffic.topPages.map((p) => (
                        <div
                          key={p.path}
                          className="flex items-center justify-between text-xs bg-white rounded-xl px-3 py-2 border border-black/5"
                        >
                          <span className="font-mono text-[11px] text-[#1d1d1f] truncate max-w-[65%]">
                            {p.path}
                          </span>
                          <span className="font-bold text-[#1d1d1f] tabular-nums">
                            {p.views}{" "}
                            <span className="text-[#6e6e73] font-medium">({p.unique_visitors})</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#6e6e73] py-4 text-center">
                      No pageviews recorded in this window yet. Visits to public pages will appear here automatically.
                    </p>
                  )}
                </div>

                <div className="rounded-2xl bg-[#f5f5f7]/60 border border-black/5 p-4">
                  <h3 className="text-xs font-bold text-[#1d1d1f] mb-2.5 flex items-center justify-between">
                    <span>Top Traffic Sources / Referrers ({analyticsDays}d)</span>
                    <span className="text-[10px] font-semibold text-[#6e6e73]">Views / Unique</span>
                  </h3>
                  {analyticsData?.traffic.topSources.length ? (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {analyticsData.traffic.topSources.map((s) => (
                        <div
                          key={s.source}
                          className="flex items-center justify-between text-xs bg-white rounded-xl px-3 py-2 border border-black/5"
                        >
                          <span className="font-semibold text-[#1d1d1f] truncate max-w-[65%]">
                            {s.source}
                          </span>
                          <span className="font-bold text-[#1d1d1f] tabular-nums">
                            {s.views}{" "}
                            <span className="text-[#6e6e73] font-medium">({s.unique_visitors})</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#6e6e73] py-4 text-center">
                      No traffic sources recorded yet. UTM parameters &amp; external referrers appear here.
                    </p>
                  )}
                </div>
              </div>

              {/* Recent Student Signups & Recent Paid Transactions */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-[#f5f5f7]/60 border border-black/5 p-4">
                  <h3 className="text-xs font-bold text-[#1d1d1f] mb-2.5 flex items-center justify-between">
                    <span>Recent Students Joined</span>
                    <span className="text-[10px] font-semibold text-emerald-700">
                      Latest {analyticsData?.signups.recentStudents.length ?? 0}
                    </span>
                  </h3>
                  {analyticsData?.signups.recentStudents.length ? (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {analyticsData.signups.recentStudents.map((st) => (
                        <div
                          key={st.id}
                          className="flex items-center justify-between gap-2 text-xs bg-white rounded-xl px-3 py-2 border border-black/5"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#1d1d1f] truncate">{st.full_name}</div>
                            <div className="text-[10px] text-[#6e6e73] truncate">
                              {st.email} · {st.center}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                              {st.plan_id.replace(/_/g, " ")}
                            </span>
                            <div className="text-[10px] text-[#6e6e73] mt-0.5">
                              {st.created_at ? st.created_at.slice(0, 10) : ""}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#6e6e73] py-4 text-center">No student signups yet.</p>
                  )}
                </div>

                <div className="rounded-2xl bg-[#f5f5f7]/60 border border-black/5 p-4">
                  <h3 className="text-xs font-bold text-[#1d1d1f] mb-2.5 flex items-center justify-between">
                    <span>Recent Paid Transactions &amp; Revenue</span>
                    <span className="text-[10px] font-semibold text-indigo-700">
                      {analyticsData?.revenue.txAllTime ?? 0} total paid
                    </span>
                  </h3>
                  {analyticsData?.revenue.recentTransactions.length ? (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {analyticsData.revenue.recentTransactions.map((tx) => (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between gap-2 text-xs bg-white rounded-xl px-3 py-2 border border-black/5"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#1d1d1f] truncate">
                              {tx.studentName || `User #${tx.userId}`} · {tx.planName}
                            </div>
                            <div className="text-[10px] text-[#6e6e73] truncate">
                              {tx.invoiceNo} · {tx.paymentMethod || "UPI"}
                              {tx.promoCode ? ` · ${tx.promoCode}` : ""}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-extrabold text-emerald-700">
                              ₹{Number(tx.amountInr || 0).toLocaleString("en-IN")}
                            </div>
                            <div className="text-[10px] text-[#6e6e73]">
                              {tx.createdAt ? tx.createdAt.slice(0, 10) : ""}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#6e6e73] py-4 text-center">
                      No paid transactions recorded yet.
                    </p>
                  )}
                </div>
              </div>

              {/* Subscribers Directory */}
              <div className="rounded-2xl bg-[#f5f5f7]/60 border border-black/5 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-[#1d1d1f] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-indigo-600" />
                    All Subscribers Directory ({analyticsData?.subscribers?.length ?? 0})
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={subSearch}
                      onChange={(e) => setSubSearch(e.target.value)}
                      placeholder="Search name, email, center..."
                      className="px-3 py-1 rounded-full bg-white border border-black/10 text-xs text-[#1d1d1f] placeholder:text-[#86868b] focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                    <div className="flex items-center gap-1 bg-white p-0.5 rounded-full border border-black/10">
                      {(
                        [
                          { id: "all", label: "All" },
                          { id: "paid", label: "Paid" },
                          { id: "student_free", label: "Student Free" },
                          { id: "trial", label: "Trial" },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSubTierFilter(f.id)}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition ${
                            subTierFilter === f.id
                              ? "bg-[#1d1d1f] text-white"
                              : "text-[#6e6e73] hover:text-[#1d1d1f]"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                {(() => {
                  const list = (analyticsData?.subscribers ?? []).filter((sub) => {
                    if (subTierFilter === "paid" && !(sub.priceInr > 0 && sub.status === "active")) {
                      return false;
                    }
                    if (subTierFilter === "student_free" && sub.planId !== "student_full_access") {
                      return false;
                    }
                    if (subTierFilter === "trial" && sub.planId !== "free_trial") {
                      return false;
                    }
                    if (subSearch.trim()) {
                      const q = subSearch.trim().toLowerCase();
                      return (
                        sub.fullName.toLowerCase().includes(q) ||
                        sub.email.toLowerCase().includes(q) ||
                        sub.center.toLowerCase().includes(q) ||
                        sub.planName.toLowerCase().includes(q)
                      );
                    }
                    return true;
                  });
                  if (list.length === 0) {
                    return (
                      <p className="text-xs text-[#6e6e73] py-4 text-center">
                        No subscribers match this filter.
                      </p>
                    );
                  }
                  return (
                    <div className="overflow-x-auto max-h-64 overflow-y-auto rounded-xl border border-black/5 bg-white">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#f5f5f7] text-[10px] uppercase tracking-wider text-[#6e6e73] sticky top-0">
                          <tr>
                            <th className="px-3 py-2">Subscriber</th>
                            <th className="px-3 py-2">Plan</th>
                            <th className="px-3 py-2">Price</th>
                            <th className="px-3 py-2">Usage (Jobs / HR)</th>
                            <th className="px-3 py-2">Method</th>
                            <th className="px-3 py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/5">
                          {list.slice(0, 50).map((sub) => (
                            <tr key={sub.userId} className="hover:bg-[#f5f5f7]/50">
                              <td className="px-3 py-2">
                                <div className="font-bold text-[#1d1d1f]">{sub.fullName}</div>
                                <div className="text-[10px] text-[#6e6e73]">
                                  {sub.email} · {sub.center}
                                </div>
                              </td>
                              <td className="px-3 py-2">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    sub.priceInr > 0
                                      ? "bg-indigo-50 text-indigo-700"
                                      : sub.planId === "student_full_access"
                                        ? "bg-emerald-50 text-emerald-700"
                                        : "bg-zinc-100 text-zinc-700"
                                  }`}
                                >
                                  {sub.planName}
                                </span>
                              </td>
                              <td className="px-3 py-2 font-bold text-[#1d1d1f]">
                                ₹{sub.priceInr.toLocaleString("en-IN")}
                              </td>
                              <td className="px-3 py-2 text-[11px] text-[#52525b] tabular-nums">
                                {sub.jobsAppliedInCycle}/{sub.jobApplyLimit >= 99999 ? "∞" : sub.jobApplyLimit} jobs ·{" "}
                                {sub.hrSentInCycle}/{sub.hrOutreachLimit >= 99999 ? "∞" : sub.hrOutreachLimit} HR
                              </td>
                              <td className="px-3 py-2 text-[11px] text-[#6e6e73]">
                                {sub.paymentMethod}
                              </td>
                              <td className="px-3 py-2">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    sub.status === "active"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-rose-50 text-rose-700"
                                  }`}
                                >
                                  {sub.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {list.length > 50 && (
                        <div className="px-3 py-2 border-t border-black/5 bg-[#f5f5f7]/70 text-[11px] font-semibold text-[#52525b]">
                          Showing 50 of {list.length} subscribers
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* SaaS Subscriptions, MRR Revenue (₹) & Real-Time Engine Scalability Bento Section */}
            <div className="bento-card min-w-0 max-w-full overflow-hidden rounded-3xl p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-black/5 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-extrabold text-[#1d1d1f] flex items-center gap-2">
                      <Crown className="w-4 h-4 text-indigo-600" />
                      SaaS Subscriptions, MRR Revenue (₹) &amp; Real-Time Engine Scalability
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold uppercase tracking-wider">
                      3-Tier Monetization · Real-Time WAL
                    </span>
                  </div>
                  <p className="text-xs text-[#6e6e73] mt-0.5">
                    Recurring SaaS revenue across Starter (₹899/mo · 500 Jobs), Pro (₹1,500/mo ·
                    Unlimited Jobs), and Ultimate (₹2,500/mo · Everything Unlimited + 5m Gmail Pool).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[11px] font-bold">
                    <Activity className="w-3.5 h-3.5" />
                    {healthInfo?.mode === "realtime-wal" ? "SQLite WAL Active" : "SQLite WAL Ready"}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f5f5f7] text-[#1d1d1f] border border-black/10 text-[11px] font-semibold">
                    SSE Streams: {healthInfo?.realtime?.activeSubscribers ?? (sseConnected ? 1 : 0)}
                  </span>
                </div>
              </div>

              {/* 4 SaaS & Real-Time Engine KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="min-w-0 rounded-2xl bg-[#f5f5f7]/75 border border-black/5 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#6e6e73]">
                    <span>Monthly Recurring Revenue</span>
                    <CreditCard className="w-4 h-4 text-indigo-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-[#1d1d1f] mt-1.5">
                    ₹{activeSubSummary.mrrInr.toLocaleString("en-IN")}
                    <span className="text-xs font-semibold text-[#6e6e73]"> / mo</span>
                  </div>
                  <div className="text-[11px] text-indigo-700 font-semibold mt-1">
                    ₹{(activeSubSummary.mrrInr * 12).toLocaleString("en-IN")} ARR · ₹
                    {activeSubSummary.collectedRevenueInr.toLocaleString("en-IN")} collected
                  </div>
                </div>

                <div className="min-w-0 rounded-2xl bg-[#f5f5f7]/75 border border-black/5 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#6e6e73]">
                    <span>Paid Subscribers</span>
                    <Crown className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-emerald-700 mt-1.5">
                    {activeSubSummary.paidSubscribers}
                    <span className="text-xs font-semibold text-[#6e6e73]">
                      {" "}
                      / {data.metrics.totalStudents}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#52525b] font-medium mt-1">
                    {paidConversionPct}% paid conversion · {activeSubSummary.trialUsers} on Trial
                  </div>
                </div>

                <div className="min-w-0 rounded-2xl bg-[#f5f5f7]/75 border border-black/5 p-4">
                  <div className="text-xs font-semibold text-[#6e6e73]">
                    3-Tier Plan Breakdown
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                      🎓 Student Full Access:{" "}
                      {activeSubSummary.tierCounts.student_full_access ??
                        data.metrics.passoutStudentsCount ??
                        0}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold">
                      ₹2,500 Everything Unlimited: {activeSubSummary.tierCounts.ultimate_2500}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[10px] font-bold">
                      ₹1,500 Pro Unlimited: {activeSubSummary.tierCounts.pro_1500}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200/80 text-[10px] font-bold">
                      ₹899 Starter: {activeSubSummary.tierCounts.starter_899}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white text-[#52525b] border border-black/10 text-[10px] font-semibold">
                      Trial: {activeSubSummary.tierCounts.free_trial}
                    </span>
                  </div>
                </div>

                <div className="min-w-0 rounded-2xl bg-[#f5f5f7]/75 border border-black/5 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#6e6e73]">
                    <span>Real-Time Worker Health</span>
                    <Activity className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[10px] font-bold">
                      SQLite WAL
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-[10px] font-bold">
                      {healthInfo?.scheduler?.realtimeInboxIntervalMin ?? 5}m Gmail Pool
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white text-[#1d1d1f] border border-black/10 text-[10px] font-bold">
                      {healthInfo?.realtime?.activeSubscribers ?? (sseConnected ? 1 : 0)} SSE Streams
                    </span>
                  </div>
                  <div className="text-[11px] text-[#52525b] mt-1.5">
                    {healthInfo?.realtime?.totalEventsPublished ?? 0} realtime events ·{" "}
                    {healthInfo?.scheduler?.jobFeedIntervalMin ?? 15}m job sync
                  </div>
                </div>
              </div>

              {/* Google OAuth & Gmail API Setup Status (Site Admins ONLY) */}
              <div className="rounded-2xl bg-[#f5f5f7]/90 border border-black/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0 max-w-full">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[#1d1d1f] flex items-center gap-1.5">
                      ⚙️ Google OAuth 2.0 &amp; Gmail REST API Status
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        googleOAuthStatus?.configured
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                          : "bg-amber-100 text-amber-900 border border-amber-300"
                      }`}
                    >
                      {googleOAuthStatus?.configured ? "● Active & Configured" : "○ Not Configured (Add Vercel Env Vars)"}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#52525b] mb-0 leading-relaxed">
                    Provides 1-click passwordless login and 443 HTTPS Gmail inbox sync for all students. Whitelist this Redirect URI in Google Cloud Console Credentials:
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {(() => {
                    const oauthUri =
                      googleOAuthStatus?.callbackUrlProd ||
                      googleOAuthStatus?.callbackUrl ||
                      "https://student-job-portal-kappa.vercel.app/api/auth/google/callback";
                    return (
                      <div className="flex items-center gap-1.5 p-1.5 bg-white rounded-xl border border-black/10 font-mono text-[10px] text-[#1d1d1f] select-all max-w-[280px] sm:max-w-[340px] truncate">
                        <span className="truncate flex-1">{oauthUri}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              if (
                                typeof navigator === "undefined" ||
                                !navigator.clipboard ||
                                typeof navigator.clipboard.writeText !== "function"
                              ) {
                                throw new Error("Clipboard unavailable");
                              }
                              await navigator.clipboard.writeText(oauthUri);
                              setCopiedOAuthUri(true);
                              if (oauthCopyTimerRef.current) {
                                clearTimeout(oauthCopyTimerRef.current);
                              }
                              oauthCopyTimerRef.current = setTimeout(
                                () => setCopiedOAuthUri(false),
                                2000
                              );
                              notify("Copied Google OAuth Redirect URI to clipboard!", "success");
                            } catch {
                              notify(
                                "Could not copy OAuth Redirect URI. Please copy it manually.",
                                "error"
                              );
                            }
                          }}
                          className="px-2 py-1 rounded bg-[#1d1d1f] hover:bg-[#323236] text-white font-sans text-[10px] font-bold cursor-pointer shrink-0"
                        >
                          {copiedOAuthUri ? "✓ Copied" : "Copy URI"}
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* 1-Click Cohort / Student Plan Assignment Bar */}
              <div className="rounded-2xl bg-[#f5f5f7]/90 border border-black/5 p-4 space-y-3 min-w-0 max-w-full">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#1d1d1f]">
                    ⚡ 1-Click Cohort or Individual Student Plan Assignment
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={grantingPlan}
                      onClick={() =>
                        handleGrantSubscription(
                          selectedCenter === "all" ? "center:ALL" : `center:${selectedCenter}`,
                          "starter_899"
                        )
                      }
                      className="px-2.5 py-1 rounded-full bg-white hover:bg-sky-50 text-sky-800 border border-sky-200 text-[11px] font-bold cursor-pointer"
                    >
                      Grant {selectedCenter === "all" ? "All Centres" : selectedCenter} → ₹899 Starter
                    </button>
                    <button
                      type="button"
                      disabled={grantingPlan}
                      onClick={() =>
                        handleGrantSubscription(
                          selectedCenter === "all" ? "center:ALL" : `center:${selectedCenter}`,
                          "pro_1500"
                        )
                      }
                      className="px-2.5 py-1 rounded-full bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold cursor-pointer"
                    >
                      Grant → ₹1,500 Pro Unlimited
                    </button>
                    <button
                      type="button"
                      disabled={grantingPlan}
                      onClick={() =>
                        handleGrantSubscription(
                          selectedCenter === "all" ? "center:ALL" : `center:${selectedCenter}`,
                          "ultimate_2500"
                        )
                      }
                      className="px-2.5 py-1 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Grant → ₹2,500 Everything Unlimited
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                  <div className="lg:col-span-5 min-w-0">
                    <label className="block text-[11px] font-semibold text-[#52525b] mb-1">
                      Target RN Training Centre Cohort or Student
                    </label>
                    <select
                      value={grantTarget}
                      onChange={(e) => setGrantTarget(e.target.value)}
                      className="w-full max-w-full min-w-0 truncate rounded-xl editorial-input px-3 py-2 text-xs font-semibold"
                    >
                      <option value="center:ALL">Cohort: All 5 RN Training Centres</option>
                      {data.centerStats.map((c) => (
                        <option key={c.center} value={`center:${c.center}`}>
                          Cohort: {c.center} Training Centre ({c.students} students)
                        </option>
                      ))}
                      {data.students.slice(0, 120).map((s) => (
                        <option key={s.id} value={`user:${s.id}`}>
                          Student: {s.full_name.slice(0, 32)} ({s.center}) —{" "}
                          {getPlanPillMeta(s.plan_id).shortLabel}
                        </option>
                      ))}
                      {data.students.length > 120 && (
                        <option disabled value="">
                          — Showing first 120 of {data.students.length} students (use Cohort grant for all) —
                        </option>
                      )}
                    </select>
                  </div>

                  <div className="lg:col-span-4 min-w-0">
                    <label className="block text-[11px] font-semibold text-[#52525b] mb-1">
                      Monthly Subscription Tier (30-Day Cycle)
                    </label>
                    <select
                      value={grantPlanId}
                      onChange={(e) => setGrantPlanId(e.target.value as AdminPlanTierId)}
                      className="w-full max-w-full min-w-0 truncate rounded-xl editorial-input px-3 py-2 text-xs font-semibold"
                    >
                      <option value="student_full_access">
                        🎓 Campus Student Full Access — ₹0 Sponsored (Unlimited)
                      </option>
                      <option value="ultimate_2500">
                        ₹2,500 / Month — Ultimate Everything Unlimited
                      </option>
                      <option value="pro_1500">
                        ₹1,500 / Month — Pro Unlimited Job Applications
                      </option>
                      <option value="starter_899">
                        ₹899 / Month — Starter 500 Job Applications
                      </option>
                      <option value="free_trial">₹0 — Free Starter Trial (25 Jobs)</option>
                    </select>
                  </div>

                  <div className="lg:col-span-3 min-w-0">
                    <button
                      type="button"
                      disabled={grantingPlan}
                      onClick={() => handleGrantSubscription()}
                      className="w-full px-4 py-2 rounded-full btn-editorial text-xs font-bold cursor-pointer"
                    >
                      {grantingPlan ? "Assigning Plan..." : "⚡ Assign Subscription Plan"}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Center-Wise Leaderboard + Job Category Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 min-w-0 bento-card rounded-3xl overflow-hidden">
                <div className="p-5 border-b border-black/5 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#1d1d1f] flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-indigo-600" />
                    Center-Wise RN Performance
                  </h2>
                  <span className="text-xs font-semibold text-[#52525b]">
                    Cohort ATS:{" "}
                    <strong className="text-[#1d1d1f]">{data.metrics.avgAtsScore}%</strong> ·{" "}
                    <strong className="text-emerald-700">
                      {data.metrics.atsReadyStudents} ATS-Ready
                    </strong>
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-black/5 bg-[#f5f5f7]/70 text-[11px] uppercase tracking-wider text-[#6e6e73]">
                        <th className="p-3.5">RN Center</th>
                        <th className="p-3.5">Students</th>
                        <th className="p-3.5">Avg ATS · Ready</th>
                        <th className="p-3.5">Applied</th>
                        <th className="p-3.5">HR Replies</th>
                        <th className="p-3.5">Interviews</th>
                        <th className="p-3.5">Placed</th>
                        <th className="p-3.5">Avg Days</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/5">
                      {data.centerStats.map((c) => {
                        const centerTier = getAtsTierMeta(c.avgAtsScore);
                        return (
                          <tr
                            key={c.center}
                            onClick={() =>
                              setSelectedCenter(selectedCenter === c.center ? "all" : c.center)
                            }
                            className={`cursor-pointer transition ${
                              selectedCenter === c.center
                                ? "bg-indigo-50/80"
                                : "hover:bg-[#f5f5f7]/60"
                            }`}
                            title={`Click to filter dashboard by ${c.center}`}
                          >
                            <td className="p-3.5 font-bold text-[#1d1d1f]">
                              {c.center}{" "}
                              {selectedCenter === c.center && (
                                <span className="text-[10px] text-indigo-600 ml-1">(Selected)</span>
                              )}
                            </td>
                            <td className="p-3.5 font-semibold text-[#52525b]">{c.students}</td>
                            <td className="p-3.5">
                              {c.students > 0 ? (
                                <div className="flex flex-col items-start gap-0.5">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${centerTier.pillClass}`}
                                  >
                                    {c.avgAtsScore}% · {c.atsReadyStudents} ATS-Ready
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[#6e6e73]">—</span>
                              )}
                            </td>
                            <td className="p-3.5 text-[#52525b]">{c.applications}</td>
                            <td className="p-3.5 font-bold text-indigo-600">{c.replies}</td>
                            <td className="p-3.5 font-bold text-violet-600">{c.interviews}</td>
                            <td className="p-3.5 font-bold text-emerald-600">{c.placed}</td>
                            <td className="p-3.5 text-[#6e6e73]">
                              {c.avgDaysToPlace !== null ? `${c.avgDaysToPlace}d` : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-5 min-w-0 bento-card rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#1d1d1f] flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-indigo-600" />
                    Job Types &amp; Interview Breakdown
                  </h2>
                  <span className="text-xs text-[#6e6e73]">By role category</span>
                </div>
                {data.jobCategoryStats.length === 0 ? (
                  <p className="text-xs text-[#6e6e73]">No applications yet.</p>
                ) : (
                  <div className="space-y-3.5">
                    {data.jobCategoryStats.map((cat) => {
                      const pct = Math.round((cat.applications / maxCatApps) * 100);
                      return (
                        <button
                          key={cat.category}
                          type="button"
                          onClick={() =>
                            setDrillModal({
                              title: `${cat.category} Applications (${cat.applications})`,
                              subtitle: "Verified student applications & interviews in this role category.",
                              mode: "apps",
                              apps: data.recentApplications.filter(
                                (a) =>
                                  a.job_category === cat.category &&
                                  isAdminVerifiedSubmittedApp(a)
                              ),
                              totalCount: cat.applications,
                            })
                          }
                          className="w-full text-left space-y-1.5 p-2 -mx-2 rounded-2xl hover:bg-[#f5f5f7] transition cursor-pointer"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-[#1d1d1f]">{cat.category} →</span>
                            <span className="text-[#6e6e73]">
                              <strong className="text-[#1d1d1f]">{cat.applications}</strong> apps ·{" "}
                              <strong className="text-indigo-600">{cat.replies}</strong> replies ·{" "}
                              <strong className="text-emerald-600">{cat.placed}</strong> placed
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-[#f5f5f7] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-emerald-500 transition-all duration-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* WHO GOT HR REPLIES & INTERVIEWS BOARD */}
            <div className="bento-card rounded-3xl overflow-hidden">
              <div className="p-5 border-b border-black/5 bg-indigo-50/40 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#1d1d1f] flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-indigo-600" />
                    Who Got HR Replies, Interviews &amp; Placements
                  </h2>
                  <p className="text-xs text-[#6e6e73] mt-0.5">
                    Live tracker of every student who received a recruiter response or placement
                    offer.
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-indigo-600 text-white text-xs font-bold">
                  {data.repliedApplications.length} Replies
                </span>
              </div>
              {data.repliedApplications.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#6e6e73]">
                  No HR replies logged yet. When students click <strong>Log HR Reply</strong> in
                  their Applications tab, they appear here immediately.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-black/5 bg-[#f5f5f7]/70 text-[11px] uppercase tracking-wider text-[#6e6e73]">
                        <th className="p-4">Student &amp; Center</th>
                        <th className="p-4">Company &amp; Role</th>
                        <th className="p-4">HR Reply Details</th>
                        <th className="p-4">Interview Stage</th>
                        <th className="p-4">Outcome / CTC</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/5">
                      {data.repliedApplications.map((r) => (
                        <tr key={r.id} className="hover:bg-[#f5f5f7]/60">
                          <td className="p-4">
                            <div className="font-bold text-[#1d1d1f]">{r.student_name}</div>
                            <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                              {r.student_center}
                            </span>
                          </td>
                          <td className="p-4">
                            <div className="font-semibold text-[#1d1d1f]">{r.company}</div>
                            <div className="text-[#6e6e73]">{r.role_title}</div>
                            <div className="text-[10px] text-indigo-600 font-semibold">
                              {r.job_category}
                            </div>
                          </td>
                          <td className="p-4 max-w-xs text-[#3f3f46]">
                            {r.reply_summary || "HR responded positively"}
                          </td>
                          <td className="p-4">
                            <div className="font-bold text-violet-700">
                              {r.interview_round || "HR Screening"}
                            </div>
                            {r.interview_date && (
                              <div className="text-[11px] text-[#6e6e73]">
                                {r.interview_date} {r.interview_mode ? `· ${r.interview_mode}` : ""}
                              </div>
                            )}
                            {(() => {
                              const safeMeetingLink = toSafeExternalUrl(r.meeting_link);
                              if (!safeMeetingLink) return null;
                              return (
                                <a
                                  href={safeMeetingLink}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline mt-0.5"
                                >
                                  Video Link ↗
                                </a>
                              );
                            })()}
                          </td>
                          <td className="p-4">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                                r.status === "placed" || r.status === "offer"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : r.status === "interview"
                                    ? "bg-violet-50 text-violet-700"
                                    : "bg-indigo-50 text-indigo-700"
                              }`}
                            >
                              {r.status}
                            </span>
                            {r.placed_ctc && (
                              <div className="text-xs font-extrabold text-emerald-700 mt-1">
                                {r.placed_ctc}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Registered Students Table (300+ Scale with Bulk Import & Live Search) */}
            <div className="bento-card rounded-3xl overflow-hidden">
              <div className="p-5 border-b border-black/5 flex flex-col gap-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-[#1d1d1f]">
                      Registered RN Students ({data.students.length})
                    </h2>
                    <p className="text-[11px] text-[#6e6e73] mt-0.5">
                      Cohort Avg ATS:{" "}
                      <strong className="text-[#1d1d1f]">{data.metrics.avgAtsScore}%</strong> ·{" "}
                      <strong className="text-emerald-700">
                        {data.metrics.atsReadyStudents} ATS-Ready
                      </strong>{" "}
                      — filter by readiness or search gaps across 350+ students.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Search name, center, skill, gap..."
                      className="rounded-full editorial-input px-3.5 py-1.5 text-xs w-56"
                    />
                    <a
                      href="/api/admin/students/import"
                      className="px-3 py-1.5 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-xs font-semibold text-[#1d1d1f] text-decoration-none"
                    >
                      Sample CSV
                    </a>
                    <label
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full btn-indigo text-xs font-semibold mb-0 ${
                        uploadingStudents ? "opacity-60 pointer-events-none" : "cursor-pointer"
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      {uploadingStudents ? "Onboarding..." : "Bulk Import Students (.xlsx/.csv)"}
                      <input
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        disabled={uploadingStudents}
                        className="hidden"
                        onChange={handleBulkStudentUpload}
                      />
                    </label>
                  </div>
                </div>

                {/* Quick ATS Readiness Tier Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAtsFilter("all")}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                      atsFilter === "all"
                        ? "bg-[#1d1d1f] text-white"
                        : "bg-[#f5f5f7] text-[#52525b] hover:bg-black/10"
                    }`}
                  >
                    All ({data.students.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAtsFilter("ready")}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                      atsFilter === "ready"
                        ? "bg-emerald-600 text-white"
                        : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    }`}
                  >
                    ATS Ready 80%+ ({data.students.filter((s) => s.ats_score >= 80).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAtsFilter("good")}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                      atsFilter === "good"
                        ? "bg-indigo-600 text-white"
                        : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                    }`}
                  >
                    Good 60–79% (
                    {data.students.filter((s) => s.ats_score >= 60 && s.ats_score < 80).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAtsFilter("coaching")}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                      atsFilter === "coaching"
                        ? "bg-amber-600 text-white"
                        : "bg-amber-50 text-amber-800 hover:bg-amber-100"
                    }`}
                  >
                    Needs Coaching &lt;60% ({data.students.filter((s) => s.ats_score < 60).length})
                  </button>
                  <span className="mx-1 text-[#a1a1aa]">|</span>
                  <button
                    type="button"
                    onClick={() =>
                      setPersonaFilter(
                        personaFilter === "student_passout" ? "all" : "student_passout"
                      )
                    }
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                      personaFilter === "student_passout"
                        ? "bg-emerald-700 text-white"
                        : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    }`}
                  >
                    🎓 Passout Students (
                    {data.students.filter((s) => s.candidate_track !== "working_professional").length}
                    )
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPersonaFilter(
                        personaFilter === "working_professional" ? "all" : "working_professional"
                      )
                    }
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                      personaFilter === "working_professional"
                        ? "bg-indigo-700 text-white"
                        : "bg-indigo-50 text-indigo-800 hover:bg-indigo-100"
                    }`}
                  >
                    💼 Working Pros (
                    {data.students.filter((s) => s.candidate_track === "working_professional").length}
                    )
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-black/5 bg-[#f5f5f7]/70 text-[11px] uppercase tracking-wider text-[#6e6e73]">
                      <th className="p-4">Student &amp; Center</th>
                      <th className="p-4">ATS Readiness &amp; Gaps</th>
                      <th className="p-4">Resume</th>
                      <th className="p-4">Email Sender</th>
                      <th className="p-4">Skills</th>
                      <th className="p-4">Funnel (Apps / Replies / Placed)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5">
                    {filteredStudents
                      .slice(0, 100)
                      .map((s) => {
                        const tier = getAtsTierMeta(s.ats_score);
                        return (
                          <tr
                            key={s.id}
                            onClick={() => setSelectedStudentId(s.id)}
                            className="hover:bg-indigo-50/40 cursor-pointer transition"
                            title="Click to inspect student 360° profile, ATS diagnostics & applications"
                          >
                            <td className="p-4">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-[#1d1d1f] underline decoration-black/20">
                                  {s.full_name}
                                </span>
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    s.candidate_track === "working_professional"
                                      ? "bg-indigo-50 text-indigo-700 border border-indigo-200/80"
                                      : "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                                  }`}
                                >
                                  {s.candidate_track === "working_professional"
                                    ? "💼 Working Pro"
                                    : "🎓 Passout"}
                                </span>
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${getPlanPillMeta(s.plan_id).pillClass}`}
                                >
                                  {getPlanPillMeta(s.plan_id).shortLabel}
                                </span>
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    s.interview_pro_certified
                                      ? "bg-amber-100 text-amber-900 border border-amber-300"
                                      : "bg-[#f5f5f7] text-[#52525b] border border-black/10"
                                  }`}
                                >
                                  {s.interview_pro_certified
                                    ? "🏆 Lv.6 PRO"
                                    : `🎙️ Lv.${s.interview_highest_level ?? 1}/6`}
                                </span>
                              </div>
                              <div className="text-[#6e6e73]">
                                <span className="font-semibold text-indigo-600">{s.center}</span> ·{" "}
                                {s.college_branch} ({s.graduation_year})
                              </div>
                            </td>
                            <td className="p-4">
                              <div className="flex flex-col items-start gap-1.5 max-w-[230px]">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${tier.pillClass}`}
                                >
                                  {s.ats_score}% · {tier.label}
                                </span>
                                {s.ats_gaps.length === 0 ? (
                                  <span className="text-[10px] font-semibold text-emerald-700">
                                    All profile checks complete ✓
                                  </span>
                                ) : (
                                  <div className="flex flex-wrap gap-1">
                                    {s.ats_gaps.map((gap, gapIdx) => (
                                      <span
                                        key={`${s.id}-gap-${gap}-${gapIdx}`}
                                        className="px-2 py-0.5 rounded-full bg-[#f5f5f7] border border-black/10 text-[#52525b] text-[10px] font-semibold"
                                      >
                                        + {gap}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="p-4">
                              {s.has_resume ? (
                                <a
                                  href={`/api/student/resume/${s.id}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold hover:bg-indigo-100 text-decoration-none"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  {s.resume_filename || "Download"}
                                </a>
                              ) : (
                                <span className="text-[#6e6e73]">Not uploaded</span>
                              )}
                            </td>
                            <td className="p-4">
                              {s.smtp_verified ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                                </span>
                              ) : (
                                <span className="text-[#6e6e73]">Not linked</span>
                              )}
                            </td>
                            <td className="p-4">
                              <div className="flex flex-wrap gap-1 max-w-xs">
                                {s.skills.slice(0, 4).map((sk, skIdx) => (
                                  <span
                                    key={`${s.id}-sk-${sk}-${skIdx}`}
                                    className="px-2.5 py-0.5 rounded-full bg-[#f5f5f7] text-[#1d1d1f] text-[10px] font-semibold"
                                  >
                                    {sk}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="p-4 text-[#52525b]">
                              <span className="font-bold text-[#1d1d1f]">{s.submitted_apps}</span> apps ·{" "}
                              <span className="font-bold text-indigo-600">{s.replies}</span> replies ·{" "}
                              <span className="font-bold text-emerald-600">{s.offers}</span> placed
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              {filteredStudents.length > 100 && (
                <div className="px-5 py-3 border-t border-black/5 bg-[#f5f5f7]/60 text-[11px] font-semibold text-[#52525b] flex items-center justify-between">
                  <span>Showing first 100 of {filteredStudents.length} matching students</span>
                  <span>Use search or center/ATS filters to narrow results</span>
                </div>
              )}
            </div>

            {/* Recent Applications */}
            <div className="bento-card rounded-3xl overflow-hidden">
              <div className="p-5 border-b border-black/5 flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#1d1d1f]">
                  All Recent Applications (Quick Status Control)
                </h2>
                <span className="text-xs text-[#6e6e73]">
                  {data.recentApplications.length} shown
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-black/5 bg-[#f5f5f7]/70 text-[11px] uppercase tracking-wider text-[#6e6e73]">
                      <th className="p-4">Student &amp; Center</th>
                      <th className="p-4">Company &amp; Role</th>
                      <th className="p-4">Category</th>
                      <th className="p-4">Resume</th>
                      <th className="p-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5">
                    {data.recentApplications.map((a) => (
                      <tr key={a.id} className="hover:bg-[#f5f5f7]/60">
                        <td className="p-4">
                          <div className="font-bold text-[#1d1d1f]">{a.student_name}</div>
                          <div className="text-[11px] text-indigo-600 font-semibold">
                            {a.student_center}
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="font-semibold text-[#1d1d1f]">{a.company}</div>
                          <div className="text-[#6e6e73]">{a.role_title}</div>
                        </td>
                        <td className="p-4 text-[#52525b]">
                          <div>{a.job_category}</div>
                          <div className="text-[10px] font-semibold text-indigo-600 mt-0.5">
                            {formatChannelLabel(a.channel)}
                          </div>
                        </td>
                        <td className="p-4">
                          {a.has_resume ? (
                            <a
                              href={`/api/student/resume/${a.student_id}`}
                              className="inline-flex items-center gap-1 text-indigo-600 font-semibold hover:underline"
                            >
                              <Download className="w-3.5 h-3.5" /> Resume
                            </a>
                          ) : (
                            <span className="text-[#6e6e73]">—</span>
                          )}
                        </td>
                        <td className="p-4">
                          <select
                            value={a.status}
                            disabled={Boolean(updatingAppIds[a.id])}
                            onChange={(e) => handleUpdateAppStatus(a.id, e.target.value)}
                            className="max-w-full min-w-0 rounded-xl editorial-input px-2.5 py-1 text-xs disabled:opacity-60"
                          >
                            <option value="queued">Queued</option>
                            <option value="external_opened">External Opened (Pending)</option>
                            <option value="applied">Applied</option>
                            <option value="replied">HR Replied</option>
                            <option value="interview">Interview</option>
                            <option value="offer">Offer</option>
                            <option value="placed">Placed</option>
                            <option value="rejected">Rejected</option>
                            <option value="failed">Failed</option>
                            <option value="skipped">Skipped</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </main>
      <footer className="mt-8">
        <MapaBrandFooter />
      </footer>

      {/* MODAL: Interactive KPI / Category Drill-Down */}
      {drillModal && data && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={drillModal.title}
          onClick={() => setDrillModal(null)}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bento-card rounded-[28px] max-w-3xl w-full p-6 space-y-4 max-h-[85vh] flex flex-col"
          >
            <div className="flex items-start justify-between border-b border-black/5 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-[#1d1d1f]">{drillModal.title}</h3>
                <p className="text-xs text-[#6e6e73] mt-0.5">{drillModal.subtitle}</p>
              </div>
              <button
                onClick={() => setDrillModal(null)}
                className="p-1.5 rounded-full hover:bg-[#f5f5f7] text-[#6e6e73] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              {drillModal.mode === "apps" &&
                drillModal.totalCount !== undefined &&
                drillModal.totalCount > (drillModal.apps || []).length && (
                  <div className="mb-3 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
                    Showing latest {(drillModal.apps || []).length} of {drillModal.totalCount} matching applications (use Export CSV for full dataset).
                  </div>
                )}
              {drillModal.mode === "students" ? (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-black/5 text-[11px] uppercase text-[#6e6e73]">
                      <th className="p-3">Student</th>
                      <th className="p-3">Centre</th>
                      <th className="p-3">ATS Readiness &amp; Gaps</th>
                      <th className="p-3">Apps / Replies / Placed</th>
                      <th className="p-3">Resume</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5">
                    {data.students.map((s) => {
                      const tier = getAtsTierMeta(s.ats_score);
                      return (
                        <tr
                          key={s.id}
                          onClick={() => {
                            setDrillModal(null);
                            setSelectedStudentId(s.id);
                          }}
                          className="hover:bg-[#f5f5f7] cursor-pointer"
                        >
                          <td className="p-3 font-bold text-[#1d1d1f]">{s.full_name}</td>
                          <td className="p-3 text-indigo-600 font-semibold">{s.center}</td>
                          <td className="p-3">
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${tier.pillClass}`}
                              >
                                {s.ats_score}% · {tier.label}
                              </span>
                              {s.ats_gaps.slice(0, 3).map((g, gIdx) => (
                                <span
                                  key={`${s.id}-drill-gap-${g}-${gIdx}`}
                                  className="px-1.5 py-0.5 rounded-full bg-[#f5f5f7] border border-black/10 text-[10px] font-semibold text-[#52525b]"
                                >
                                  + {g}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="p-3">
                            {s.submitted_apps} / {s.replies} / {s.offers}
                          </td>
                          <td className="p-3">
                            {s.has_resume ? (
                              <a
                                href={`/api/student/resume/${s.id}`}
                                onClick={(e) => e.stopPropagation()}
                                className="text-indigo-600 font-semibold hover:underline"
                              >
                                Download
                              </a>
                            ) : (
                              "—"
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-black/5 text-[11px] uppercase text-[#6e6e73]">
                      <th className="p-3">Student &amp; Centre</th>
                      <th className="p-3">Company &amp; Role</th>
                      <th className="p-3">Channel</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5">
                    {(drillModal.apps || []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-6 text-center text-[#6e6e73]">
                          No matching verified applications yet.
                        </td>
                      </tr>
                    ) : (
                      (drillModal.apps || []).map((a) => (
                      <tr key={a.id} className="hover:bg-[#f5f5f7]/60">
                        <td className="p-3">
                          <div className="font-bold text-[#1d1d1f]">{a.student_name}</div>
                          <div className="text-[11px] text-indigo-600">{a.student_center}</div>
                        </td>
                        <td className="p-3">
                          <div className="font-semibold text-[#1d1d1f]">{a.company}</div>
                          <div className="text-[#6e6e73]">{a.role_title}</div>
                        </td>
                        <td className="p-3 font-semibold text-[#52525b]">
                          {formatChannelLabel(a.channel)}
                        </td>
                        <td className="p-3">
                          <select
                            value={a.status}
                            disabled={Boolean(updatingAppIds[a.id])}
                            onChange={(e) => handleUpdateAppStatus(a.id, e.target.value)}
                            className="max-w-full min-w-0 rounded-xl editorial-input px-2.5 py-1 text-xs disabled:opacity-60"
                          >
                            <option value="queued">Queued</option>
                            <option value="external_opened">External Opened (Pending)</option>
                            <option value="applied">Applied</option>
                            <option value="replied">HR Replied</option>
                            <option value="interview">Interview</option>
                            <option value="offer">Offer</option>
                            <option value="placed">Placed</option>
                            <option value="rejected">Rejected</option>
                            <option value="failed">Failed</option>
                            <option value="skipped">Skipped</option>
                          </select>
                        </td>
                      </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Student 360° Detail View */}
      {selectedStudentId !== null && data && (() => {
        const st = data.students.find((x) => x.id === selectedStudentId);
        if (!st) return null;
        const stApps = data.recentApplications.filter((a) => a.student_id === st.id);
        const stTier = getAtsTierMeta(st.ats_score);
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Student profile: ${st.full_name}`}
            onClick={() => setSelectedStudentId(null)}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bento-card rounded-[28px] max-w-2xl w-full p-6 space-y-4 max-h-[85vh] flex flex-col"
            >
              <div className="flex items-start justify-between border-b border-black/5 pb-3.5 gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                      {st.center} Training Centre
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full ${stTier.pillClass}`}
                    >
                      <Sparkles className="w-3 h-3" />
                      ATS {st.ats_score}% · {stTier.label}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                        st.auto_apply_enabled
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-[#f5f5f7] text-[#6e6e73]"
                      }`}
                    >
                      <Zap className="w-3 h-3" />
                      {st.auto_apply_enabled
                        ? `Auto-Apply ON (${st.daily_limit}/day)`
                        : "Auto-Apply Paused"}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                        st.smtp_verified
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {st.smtp_verified ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <Mail className="w-3 h-3" />
                      )}
                      {st.smtp_verified ? "Email Sender Verified" : "Email Sender Unverified"}
                    </span>
                  </div>

                  <h3 className="text-xl font-extrabold text-[#1d1d1f]">
                    {st.full_name}
                    {st.linkedin_profile?.fullName &&
                    st.linkedin_profile.fullName.toLowerCase() !== st.full_name.toLowerCase()
                      ? ` (${st.linkedin_profile.fullName})`
                      : ""}
                  </h3>
                  {(st.linkedin_profile?.headline || st.headline) && (
                    <div className="text-xs font-semibold text-[#0a66c2]">
                      {st.linkedin_profile?.headline || st.headline}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6e6e73]">
                    <span>{st.email}</span>
                    {st.phone && (
                      <>
                        <span>·</span>
                        <span className="font-semibold text-[#1d1d1f]">{st.phone}</span>
                      </>
                    )}
                    <span>·</span>
                    <span>
                      {st.college_branch} ({st.graduation_year})
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {(() => {
                      const safeLinkedin = toSafeExternalUrl(st.linkedin_url);
                      if (safeLinkedin) {
                        return (
                          <a
                            href={safeLinkedin}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#0a66c2] text-white text-decoration-none"
                          >
                            <Linkedin className="w-3 h-3" />
                            {st.linkedin_profile?.handle
                              ? `/in/${st.linkedin_profile.handle}`
                              : "Open LinkedIn"}
                          </a>
                        );
                      }
                      return (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#f5f5f7] text-[#6e6e73]">
                          <Linkedin className="w-3 h-3" /> LinkedIn Not Linked
                        </span>
                      );
                    })()}
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        st.naukri_connected
                          ? "bg-indigo-50 text-indigo-700 border border-indigo-200/70"
                          : "bg-[#f5f5f7] text-[#6e6e73]"
                      }`}
                    >
                      <Globe className="w-3 h-3" />
                      {st.naukri_connected ? "Naukri Connected" : "Naukri Not Linked"}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedStudentId(null)}
                  className="p-1.5 rounded-full hover:bg-[#f5f5f7] text-[#6e6e73] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-indigo-50/50 border border-indigo-200/70 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-[#1d1d1f]">
                    {st.candidate_track === "working_professional"
                      ? "💼 Working Pro Plan:"
                      : "🎓 Passout Student Track:"}
                  </span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${getPlanPillMeta(st.plan_id).pillClass}`}
                  >
                    {getPlanPillMeta(st.plan_id).fullLabel}
                  </span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      st.interview_pro_certified
                        ? "bg-amber-100 text-amber-900 border border-amber-300"
                        : "bg-white text-indigo-700 border border-indigo-200"
                    }`}
                  >
                    {st.interview_pro_certified
                      ? "🏆 Level 6 PRO Interview Certified"
                      : `🎙️ Live AI Interview Lv.${st.interview_highest_level ?? 1}/6${st.interview_avg_score ? ` (${st.interview_avg_score}% Avg)` : ""}`}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    disabled={grantingPlan}
                    onClick={() => handleGrantSubscription(`user:${st.id}`, "student_full_access")}
                    className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                  >
                    🎓 Full Access
                  </button>
                  <button
                    type="button"
                    disabled={grantingPlan}
                    onClick={() => handleGrantSubscription(`user:${st.id}`, "starter_899")}
                    className="px-2.5 py-1 rounded-full bg-white text-sky-800 border border-sky-200 text-[10px] font-bold cursor-pointer"
                  >
                    ₹899 Starter
                  </button>
                  <button
                    type="button"
                    disabled={grantingPlan}
                    onClick={() => handleGrantSubscription(`user:${st.id}`, "pro_1500")}
                    className="px-2.5 py-1 rounded-full bg-white text-emerald-700 border border-emerald-200 text-[10px] font-bold cursor-pointer"
                  >
                    ₹1,500 Pro
                  </button>
                  <button
                    type="button"
                    disabled={grantingPlan}
                    onClick={() => handleGrantSubscription(`user:${st.id}`, "ultimate_2500")}
                    className="px-2.5 py-1 rounded-full bg-indigo-600 text-white text-[10px] font-bold cursor-pointer"
                  >
                    ₹2,500 Ultimate
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {st.skills.map((sk, skIdx) => (
                    <span
                      key={`${st.id}-modal-sk-${sk}-${skIdx}`}
                      className="px-2.5 py-1 rounded-full bg-[#f5f5f7] text-[#1d1d1f] text-xs font-semibold"
                    >
                      {sk}
                    </span>
                  ))}
                </div>
                {st.has_resume && (
                  <a
                    href={`/api/student/resume/${st.id}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-editorial text-xs font-semibold text-decoration-none"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Resume ({st.resume_filename})
                  </a>
                )}
              </div>

              <div className="overflow-y-auto flex-1 border-t border-black/5 pt-3 space-y-4">
                <div className="rounded-2xl bg-[#f5f5f7]/80 border border-black/5 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#52525b] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                      ATS Readiness &amp; Gap Diagnostics
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${stTier.pillClass}`}
                    >
                      {st.ats_score}% · {stTier.label}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white overflow-hidden border border-black/5">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${stTier.barClass}`}
                      style={{ width: `${st.ats_score}%` }}
                    />
                  </div>
                  {st.ats_gaps.length === 0 ? (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Zero ATS gaps — Resume PDF, 8+ Skills, LinkedIn, Experience &amp; Contact all verified.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-[#52525b] flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                        Recommended Coaching Actions ({st.ats_gaps.length}):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {st.ats_gaps.map((gap, gapIdx) => (
                          <span
                            key={`${st.id}-modal-gap-${gap}-${gapIdx}`}
                            className="px-2.5 py-0.5 rounded-full bg-white border border-amber-200/90 text-amber-900 text-[11px] font-bold"
                          >
                            + {gap}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {st.linkedin_profile && (
                  <div className="rounded-2xl bg-sky-50/60 border border-sky-200/70 p-3.5 space-y-2">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#0a66c2]">
                      Synced LinkedIn Profile Summary
                    </div>
                    {st.linkedin_profile.about && (
                      <p className="text-xs text-[#3f3f46] line-clamp-3 leading-relaxed">
                        {st.linkedin_profile.about}
                      </p>
                    )}
                    {st.linkedin_profile.experience.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {st.linkedin_profile.experience.slice(0, 3).map((ex, i) => (
                          <span
                            key={`${st.id}-exp-${ex.company}-${ex.title}-${i}`}
                            className="px-2.5 py-0.5 rounded-full bg-white text-[11px] font-semibold text-[#1d1d1f] border border-black/5"
                          >
                            {ex.title} @ {ex.company} ({ex.duration})
                          </span>
                        ))}
                      </div>
                    )}
                    {st.linkedin_profile.certifications.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {st.linkedin_profile.certifications.slice(0, 4).map((ct, i) => (
                          <span
                            key={`${st.id}-cert-${ct.name}-${i}`}
                            className="px-2.5 py-0.5 rounded-full bg-amber-100/80 text-[10px] font-bold text-amber-900"
                          >
                            ★ {ct.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <div className="text-xs font-bold uppercase text-[#6e6e73] mb-2">
                    Tracked Applications ({stApps.length})
                  </div>
                {stApps.length === 0 ? (
                  <p className="text-xs text-[#6e6e73]">No applications submitted yet.</p>
                ) : (
                  <div className="space-y-2">
                    {stApps.map((a) => (
                      <div
                        key={a.id}
                        className="rounded-2xl bg-[#f5f5f7] p-3 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-bold text-[#1d1d1f]">{a.company}</div>
                          <div className="text-[#6e6e73]">
                            {a.role_title} · {formatChannelLabel(a.channel)}
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full font-bold uppercase text-[10px] ${
                            a.status === "external_opened"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-white text-indigo-700"
                          }`}
                        >
                          {a.status === "external_opened" ? "Opened · Pending Confirm" : a.status}
                        </span>
                      </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: Post Campus Drive Job */}
      {showPostJob && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Post Campus Drive Opening"
          onClick={() => setShowPostJob(false)}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handlePostCampusJob}
            onClick={(e) => e.stopPropagation()}
            className="bento-card rounded-[28px] max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-extrabold text-[#1d1d1f]">
                  Post Campus Drive Opening
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPostJob(false)}
                className="p-1.5 rounded-full hover:bg-[#f5f5f7] text-[#6e6e73] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                  Job Title
                </label>
                <input
                  required
                  type="text"
                  value={jobForm.title}
                  onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
                  placeholder="Salesforce Admin Trainee"
                  className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">Company</label>
                <input
                  required
                  type="text"
                  value={jobForm.company}
                  onChange={(e) => setJobForm({ ...jobForm, company: e.target.value })}
                  placeholder="Deloitte / Infosys"
                  className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">Location</label>
                <input
                  type="text"
                  value={jobForm.location}
                  onChange={(e) => setJobForm({ ...jobForm, location: e.target.value })}
                  className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                  CTC / Salary
                </label>
                <input
                  type="text"
                  value={jobForm.salary}
                  onChange={(e) => setJobForm({ ...jobForm, salary: e.target.value })}
                  className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                Required Skills (comma-separated)
              </label>
              <input
                type="text"
                value={jobForm.tags}
                onChange={(e) => setJobForm({ ...jobForm, tags: e.target.value })}
                className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                HR Contact Email (Optional)
              </label>
              <input
                type="email"
                value={jobForm.hr_email}
                onChange={(e) => setJobForm({ ...jobForm, hr_email: e.target.value })}
                placeholder="recruiter@company.com"
                className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                Role Description
              </label>
              <textarea
                rows={4}
                value={jobForm.description}
                onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
                placeholder="Eligibility, responsibilities, interview rounds..."
                className="w-full rounded-xl editorial-input p-3 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPostJob(false)}
                className="px-4 py-2 rounded-full bg-[#f5f5f7] text-xs font-semibold text-[#1d1d1f] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={postingJob}
                className="px-5 py-2 rounded-full btn-editorial text-xs font-semibold cursor-pointer"
              >
                {postingJob ? "Publishing..." : "Publish to All RN Students"}
              </button>
            </div>
          </form>
        </div>
      )}
      <AgentSwarmOverlay
        active={swarmActive}
        summaryText={swarmSummary}
        totalTargetCount={swarmTargetCount}
        completedCount={swarmCompletedCount}
        queuedExternalCount={swarmQueuedExternalCount}
        errorMessage={swarmError}
        onClose={() => setSwarmActive(false)}
        targets={(data?.recentApplications || []).slice(0, 20).map((a) => ({
          company: a.company,
          role: a.role_title,
        }))}
      />
    </div>
  );
}
