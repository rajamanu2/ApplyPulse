"use client";

import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import {
  LayoutDashboard,
  Briefcase,
  Mail,
  ClipboardCheck,
  Settings,
  Zap,
  RefreshCw,
  LogOut,
  Upload,
  CheckCircle2,
  ExternalLink,
  Copy,
  Send,
  Search,
  Linkedin,
  Globe,
  Plus,
  X,
  FileSpreadsheet,
  FileText,
  ArrowRight,
  Clock,
  Paperclip,
  Download,
  AlertCircle,
  Building2,
  Check,
  MessageSquare,
  Calendar,
  MapPin,
  User,
  Sparkles,
  Inbox,
  Video,
  Award,
  CreditCard,
  Crown,
  Mic,
  GraduationCap,
  Trophy,
  Eye,
  EyeOff,
  Menu,
} from "lucide-react";
import { MatchRing } from "./MatchRing";
import {
  ApplyPulseEmblem,
  SakugaActionButton,
  SakugaSparkIcon,
} from "./SakugaNavEffects";
import { AgentSwarmOverlay } from "./AgentSwarmOverlay";
import { GmailSetupGuideModal } from "./GmailSetupGuideModal";
import { AtsStudioTab } from "./AtsStudioTab";
import { LiveInterviewArena } from "./LiveInterviewArena";
import { SubscriptionTab } from "./SubscriptionTab";
import { FullCalendarDatePicker } from "./FullCalendarDatePicker";
import { HackathonsTab, type HackathonItem } from "./HackathonsTab";
import { INTERVIEW_MODES, INTERVIEW_ROUNDS, RN_CENTERS } from "@/lib/rn-centers";
import {
  JOB_PLATFORMS,
  JOB_PLATFORM_CATEGORIES,
  getPlatformLabel,
  type JobPlatformCategory,
} from "@/lib/job-platforms";
import { MapaBrandFooter } from "./MapaBrandFooter";

export interface UserInfo {
  id: number;
  email: string;
  full_name: string;
  role: "student" | "admin";
  linkedin_url: string;
  linkedin_connected: boolean;
  naukri_url: string;
  naukri_connected: boolean;
  phone: string;
  college_branch: string;
  graduation_year: string;
  center: string;
}

export interface LinkedInProfileView {
  synced: boolean;
  handle: string;
  publicUrl: string;
  fullName: string;
  headline: string;
  totalExperience?: string;
  location: string;
  about: string;
  avatarUrl: string;
  openToWork: boolean;
  openToRoles: string[];
  connectionsBadge: string;
  experience: {
    title: string;
    company: string;
    duration: string;
    location: string;
    highlights: string[];
  }[];
  education: {
    degree: string;
    school: string;
    year: string;
  }[];
  certifications: {
    name: string;
    issuer: string;
    credentialId?: string;
    date?: string;
  }[];
  topSkills: string[];
  trailheadOrPortfolioUrl: string;
  syncMethod: string;
  syncedAt: string;
}

export interface StudentProfile {
  user_id: number;
  full_name: string;
  email: string;
  phone: string;
  college_branch: string;
  graduation_year: string;
  linkedin_url: string;
  linkedin_connected: boolean;
  naukri_url: string;
  naukri_connected: boolean;
  headline: string;
  resume_filename: string;
  resume_path: string;
  skills: string[];
  target_roles: string[];
  preferred_locations: string[];
  experience_level: string;
  min_salary: string;
  auto_apply_enabled: boolean;
  daily_limit: number;
  min_match_score: number;
  onboarding_completed: boolean;
  smtp_host: string;
  smtp_port: number;
  smtp_user: string;
  smtp_verified: boolean;
  has_smtp_pass: boolean;
  email_subject_template: string;
  email_body_template: string;
  resume_text?: string;
  candidate_track?: "student_passout" | "working_professional";
  cgpa?: string;
  active_backlogs?: number;
  academic_projects?: string[];
  internship_summary?: string;
  years_of_experience?: string;
  current_company?: string;
  current_designation?: string;
  current_ctc?: string;
  notice_period?: string;
  linkedin_profile?: LinkedInProfileView;
  linkedin_synced_at?: string;
  google_gmail_connected?: boolean | number;
  google_email?: string;
}

type CoverLetterTone = "executive" | "technical" | "concise";

export interface SchedulerStatus {
  running: boolean;
  intervalMinutes: number;
  nextRunAt: string;
}

interface JobItem {
  id: number;
  source: string;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  salary: string;
  description: string;
  tags: string[];
  apply_url: string;
  hr_email?: string;
  match_score: number;
  matched_skills: string[];
  application_status: string | null;
}

interface HrContact {
  id: number;
  company: string;
  company_type: string;
  location: string;
  primary_email: string;
  careers_url: string;
  notes: string;
  source_file: string;
  match_score: number;
  matched_skills: string[];
  suggested_role: string;
  application_status: string | null;
}

interface ApplicationItem {
  id: number;
  company: string;
  role_title: string;
  channel: string;
  match_score: number;
  matched_skills: string[];
  cover_letter: string;
  email_subject: string;
  status: string;
  verified_submission?: boolean;
  email_message_id?: string;
  external_confirmed_at?: string;
  opened_at?: string;
  apply_url: string;
  recipient_email: string;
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
  applied_at: string;
}

interface InboxMessageItem {
  id: number;
  application_id: number | null;
  message_id: string;
  from_name: string;
  from_email: string;
  subject: string;
  snippet: string;
  body_text: string;
  category: "offer" | "interview" | "assessment" | "hr_reply" | "application_update";
  company: string;
  role_title: string;
  meeting_link: string;
  detected_date: string;
  source_type: string;
  is_unread: boolean;
  received_at: string;
  application_status?: string;
  interview_round?: string;
  interview_date?: string;
  interview_mode?: string;
}

interface StudentPortalProps {
  user: UserInfo;
  profile: StudentProfile;
  globalSmtpConfigured: boolean;
  scheduler: SchedulerStatus | null;
  onRefreshSession: () => Promise<void>;
  onLogout: () => Promise<void>;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

type TabKey =
  | "overview"
  | "profile"
  | "ats"
  | "interview"
  | "jobs"
  | "hackathons"
  | "hr"
  | "applications"
  | "inbox"
  | "billing"
  | "settings";

function formatEmailBodyParagraphs(rawText: string): string[] {
  const normalized = (rawText || "")
    .replace(/\r\n/g, "\n")
    .replace(/[\u00a0\t]+/g, " ")
    .trim();
  if (!normalized) return ["No additional text content."];

  const blocks = normalized
    .split(/\n\s*\n+/)
    .map((b) =>
      b
        .split("\n")
        .map((line) => line.replace(/ {2,}/g, " ").trim())
        .filter(Boolean)
    )
    .filter((lines) => lines.length > 0);

  const paragraphs: string[] = [];
  for (const lines of blocks) {
    let current = "";
    for (const rawLine of lines) {
      const line = rawLine.replace(/\s+([.,!?;:])(?=\s|$)/g, "$1");
      const isBullet = /^([•\-*]|\d+[.)])\s+/.test(line);
      const isGreetingOrClosing =
        /^(dear|hi|hello|greetings|regards|best|warm regards|sincerely|thanks|thank you)\b/i.test(line);

      if (!current) {
        current = line;
      } else if (isBullet || isGreetingOrClosing || /[,:!?]$/.test(current)) {
        paragraphs.push(current);
        current = line;
      } else {
        current = `${current} ${line}`;
      }
    }
    if (current) paragraphs.push(current);
  }

  return paragraphs.length > 0 ? paragraphs : ["No additional text content."];
}

function GoogleIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

const VERIFIED_SUBMITTED_STATUSES = new Set([
  "applied",
  "replied",
  "interview",
  "offer",
  "placed",
]);

function isVerifiedSubmittedApp(app: {
  status: string;
  verified_submission?: boolean | number;
}): boolean {
  return (
    VERIFIED_SUBMITTED_STATUSES.has(app.status) &&
    (app.verified_submission === true || app.verified_submission === 1)
  );
}

export function StudentPortal({
  user,
  profile,
  globalSmtpConfigured,
  scheduler,
  onRefreshSession,
  onLogout,
  notify,
}: StudentPortalProps) {
  const [activeTab, setActiveTabRaw] = useState<TabKey>("overview");
  const activeTabRef = useRef<TabKey>("overview");
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);
  const formStateDirtyRef = useRef(false);
  const personaDirtyRef = useRef(false);
  const setActiveTab = useCallback((nextTab: TabKey) => {
    if (
      activeTabRef.current === "settings" &&
      nextTab !== "settings" &&
      (formStateDirtyRef.current || personaDirtyRef.current)
    ) {
      if (typeof window !== "undefined") {
        const proceed = window.confirm(
          "You have unsaved changes in Settings. Leave without saving?"
        );
        if (!proceed) return;
      }
      formStateDirtyRef.current = false;
      personaDirtyRef.current = false;
    }
    setActiveTabRaw(nextTab);
  }, []);
  const copyToClipboard = useCallback(
    async (text: string, successMsg: string, level: "success" | "info" = "success") => {
      try {
        await navigator.clipboard.writeText(text);
        notify(successMsg, level);
      } catch {
        notify("Clipboard permission denied — please copy manually.", "error");
      }
    },
    [notify]
  );
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState<1 | 2 | 3>(1);
  const [showOnboarding, setShowOnboarding] = useState(!profile.onboarding_completed);

  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [hackathons, setHackathons] = useState<HackathonItem[]>([]);
  const [contacts, setContacts] = useState<HrContact[]>([]);
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [inboxMessages, setInboxMessages] = useState<InboxMessageItem[]>([]);
  const [selectedInboxId, setSelectedInboxId] = useState<number | null>(null);
  const [inboxFilter, setInboxFilter] = useState<"all" | "interview" | "hr_reply" | "offer" | "application_update">("all");
  const [inboxSearch, setInboxSearch] = useState("");
  const [gmailSyncError, setGmailSyncError] = useState<string | null>(null);
  const [gmailSyncHint, setGmailSyncHint] = useState<string | null>(null);
  const [googleOAuthStatus, setGoogleOAuthStatus] = useState<{
    ok?: boolean;
    configured?: boolean;
    callbackUrl?: string;
  } | null>(null);
  const [showGmailGuideModal, setShowGmailGuideModal] = useState(false);
  const [showAppPass, setShowAppPass] = useState(false);
  const [gmailLiveConnected, setGmailLiveConnected] = useState<boolean>(
    Boolean((profile.smtp_verified && profile.has_smtp_pass) || profile.google_gmail_connected)
  );
  const [showGmailConnectCard, setShowGmailConnectCard] = useState<boolean>(
    !((profile.smtp_verified && profile.has_smtp_pass) || profile.google_gmail_connected)
  );
  const [gmailConnectEmail, setGmailConnectEmail] = useState<string>(
    profile.smtp_user || profile.google_email || user.email || ""
  );
  const [gmailConnectAppPass, setGmailConnectAppPass] = useState<string>("");
  const [connectingLiveGmail, setConnectingLiveGmail] = useState<boolean>(false);
  const [gmailConnectTab, setGmailConnectTab] = useState<"auto" | "paste">("auto");
  const [pasteSubjectHint, setPasteSubjectHint] = useState("");
  const [pasteRawEmailText, setPasteRawEmailText] = useState("");
  const [extractingPastedEmail, setExtractingPastedEmail] = useState(false);
  const [inlineNaukriUrl, setInlineNaukriUrl] = useState(profile.naukri_url || "");
  const [editingNaukri, setEditingNaukri] = useState(false);
  const [savingNaukri, setSavingNaukri] = useState(false);
  const [showLogEmailModal, setShowLogEmailModal] = useState(false);
  const [savingLogEmail, setSavingLogEmail] = useState(false);
  const [logEmailForm, setLogEmailForm] = useState({
    company: "",
    role_title: "",
    from_email: "",
    subject: "",
    category: "interview" as InboxMessageItem["category"],
    interview_round: "HR Screening",
    interview_date: "",
    meeting_link: "",
    body_text: "",
  });
  const [jobSearch, setJobSearch] = useState("");
  const [jobSource, setJobSource] = useState("all");
  const [jobCategoryTab, setJobCategoryTab] = useState<JobPlatformCategory>("all");
  const [jobSortBy, setJobSortBy] = useState<"best_match" | "latest">("best_match");
  const [onlySkillMatchedJobs, setOnlySkillMatchedJobs] = useState(false);
  const [platformSearch, setPlatformSearch] = useState("");
  const [showAllPlatformPills, setShowAllPlatformPills] = useState(false);
  const [showAllSearchSites, setShowAllSearchSites] = useState(false);
  const [appFilter, setAppFilter] = useState<
    "all" | "submitted" | "external_opened" | "replied" | "interviews" | "offers" | "queued"
  >("all");
  const [hrSearch, setHrSearch] = useState("");
  const [activeJobId, setActiveJobId] = useState<number | null>(null);
  const [atsOverview, setAtsOverview] = useState<{
    overallScore: number;
    grade: string;
    missingCount: number;
    passProbabilityPct?: number;
    missingCriticalKeywords?: string[];
  } | null>(null);
  const [atsTargetJobId, setAtsTargetJobId] = useState<number | null>(null);

  const [runningAutopilot, setRunningAutopilot] = useState(false);
  const [swarmActive, setSwarmActive] = useState(false);
  const [swarmSummary, setSwarmSummary] = useState("");
  const [swarmTargetCount, setSwarmTargetCount] = useState<number>(0);
  const [swarmCompletedCount, setSwarmCompletedCount] = useState<number | undefined>(undefined);
  const [swarmQueuedExternalCount, setSwarmQueuedExternalCount] = useState<number>(0);
  const [swarmError, setSwarmError] = useState<string | null>(null);
  const [autopilotError, setAutopilotError] = useState<string | null>(null);
  const [extensionReady, setExtensionReady] = useState(false);
  const [externalApplyQueue, setExternalApplyQueue] = useState<
    Array<{
      applicationId: number;
      jobId: number;
      company: string;
      roleTitle: string;
      applyUrl: string;
      atsPlatform: string;
      matchScore: number;
      coverLetter: string;
      matchedSkills: string[];
    }>
  >([]);
  const [appCounts, setAppCounts] = useState<{
    total: number;
    submitted: number;
    externalOpened?: number;
    replied: number;
    interviews: number;
    offers: number;
    queued: number;
  } | null>(null);
  const [subscriptionInfo, setSubscriptionInfo] = useState<{
    planId: string;
    planName: string;
    priceInr: number;
    jobApplyLimit: number;
    hrOutreachLimit: number;
    jobsAppliedInCycle: number;
    jobsRemaining: number;
    hrSentInCycle: number;
    hrRemaining: number;
    daysRemaining: number;
  } | null>(null);
  const [quotaUpgradeBanner, setQuotaUpgradeBanner] = useState<{
    message: string;
    suggestedUpgrade?: string;
  } | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [lastLiveSyncAt, setLastLiveSyncAt] = useState<string | null>(null);
  const gmailAutoSyncInFlightRef = useRef(false);
  const lastGmailAutoSyncAtRef = useRef(0);
  const lastKnownInboxCountRef = useRef(0);
  const [draftingAiReply, setDraftingAiReply] = useState(false);
  const [sendingAiReply, setSendingAiReply] = useState(false);
  const [downloadingIcs, setDownloadingIcs] = useState(false);
  const [aiReplyTone, setAiReplyTone] = useState<"accept" | "availability" | "negotiate">("accept");
  const [aiReplyDraft, setAiReplyDraft] = useState<{
    forMessageId: number;
    subject: string;
    body: string;
    toneLabel?: string;
    quickTips?: string[];
  } | null>(null);
  const [resumeTextExcerpt, setResumeTextExcerpt] = useState<string>(profile.resume_text || "");
  const [jobCoverStyle, setJobCoverStyle] = useState<CoverLetterTone>("executive");
  const [hrCoverStyle, setHrCoverStyle] = useState<CoverLetterTone>("executive");
  const [previewCoverStyle, setPreviewCoverStyle] = useState<CoverLetterTone>("executive");
  const [regeneratingPreview, setRegeneratingPreview] = useState(false);
  const [upgradingAllCovers, setUpgradingAllCovers] = useState(false);
  const [syncingJobs, setSyncingJobs] = useState(false);
  const [loadDataError, setLoadDataError] = useState<string | null>(null);
  const [hrVisibleCount, setHrVisibleCount] = useState(40);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [uploadingExcel, setUploadingExcel] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [smtpPassSavedOverride, setSmtpPassSavedOverride] = useState(false);
  const [editingSavedSmtpPass, setEditingSavedSmtpPass] = useState(false);
  const SAVED_SMTP_PASS_SENTINEL = "••••••••••••••••";
  const [syncingReplies, setSyncingReplies] = useState(false);
  const [syncingLinkedIn, setSyncingLinkedIn] = useState(false);
  const [showLinkedInSyncModal, setShowLinkedInSyncModal] = useState(false);
  const [linkedInUrlInput, setLinkedInUrlInput] = useState(
    profile.linkedin_profile?.publicUrl || profile.linkedin_url || user.linkedin_url || ""
  );
  const [linkedInPastedText, setLinkedInPastedText] = useState("");
  const [syncedLiProfile, setSyncedLiProfile] = useState<LinkedInProfileView | null>(null);

  const [selectedContact, setSelectedContact] = useState<HrContact | null>(null);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [hrModalError, setHrModalError] = useState<string | null>(null);
  const [confirmingExternalApp, setConfirmingExternalApp] = useState<{
    id: number;
    jobId?: number;
    company: string;
    role_title: string;
    apply_url?: string;
  } | null>(null);
  const [confirmingExternalBusy, setConfirmingExternalBusy] = useState(false);
  const [cockpitItem, setCockpitItem] = useState<{
    applicationId: number;
    jobId: number;
    company: string;
    roleTitle: string;
    applyUrl: string;
    atsPlatform?: string;
    coverLetter?: string;
  } | null>(null);
  const [cockpitLoading, setCockpitLoading] = useState(false);
  const [cockpitData, setCockpitData] = useState<{
    atsPlatform: string;
    resumeFilename: string;
    resumeDownloadUrl: string;
    coreFields: Array<{ key: string; label: string; value: string }>;
    questions: Array<{ id: string; label: string; required: boolean; answer: string }>;
    coverLetter: string;
  } | null>(null);
  const [copiedCockpitKey, setCopiedCockpitKey] = useState<string | null>(null);
  const [cockpitConfirmBusy, setCockpitConfirmBusy] = useState(false);
  const [previewApp, setPreviewApp] = useState<ApplicationItem | null>(null);

  const [trackApp, setTrackApp] = useState<ApplicationItem | null>(null);
  const [trackForm, setTrackForm] = useState({
    status: "replied",
    hr_replied: true,
    reply_summary: "",
    interview_round: "HR Screening",
    interview_date: "",
    interview_mode: "Google Meet",
    meeting_link: "",
    placed_ctc: "",
  });
  const [savingTrack, setSavingTrack] = useState(false);

  const [formState, setFormState] = useState({
    headline: profile.headline,
    phone: profile.phone,
    center: user.center || "",
    linkedin_url: profile.linkedin_url,
    linkedin_connected: profile.linkedin_connected,
    naukri_url: profile.naukri_url,
    naukri_connected: profile.naukri_connected,
    skills: profile.skills,
    target_roles: profile.target_roles,
    preferred_locations: profile.preferred_locations,
    experience_level: profile.experience_level,
    min_salary: profile.min_salary,
    auto_apply_enabled: profile.auto_apply_enabled,
    daily_limit: profile.daily_limit,
    min_match_score: profile.min_match_score,
    smtp_host: profile.smtp_host || "smtp.gmail.com",
    smtp_port: profile.smtp_port || 587,
    smtp_user: profile.smtp_user || user.email,
    smtp_pass: "",
    email_subject_template: profile.email_subject_template,
    email_body_template: profile.email_body_template,
  });

  const [targetRolesDraft, setTargetRolesDraft] = useState(() =>
    profile.target_roles.join(", ")
  );
  const [preferredLocationsDraft, setPreferredLocationsDraft] = useState(() =>
    profile.preferred_locations.join(", ")
  );
  const [newSkill, setNewSkill] = useState("");
  const [newRole, setNewRole] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [switchingTrack, setSwitchingTrack] = useState(false);

  const parseCommaList = (raw: string) =>
    Array.from(
      new Set(
        raw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );

  const updateFormField = <K extends keyof typeof formState>(
    key: K,
    value: (typeof formState)[K]
  ) => {
    formStateDirtyRef.current = true;
    setFormState((prev) => ({ ...prev, [key]: value }));
  };

  const inferInitialTrack = (): "student_passout" | "working_professional" => {
    if (
      profile.candidate_track === "working_professional" ||
      profile.candidate_track === "student_passout"
    ) {
      return profile.candidate_track;
    }
    return /years|senior|lead|staff|principal|manager/i.test(profile.experience_level || "")
      ? "working_professional"
      : "student_passout";
  };

  const [personaForm, setPersonaForm] = useState<{
    candidate_track: "student_passout" | "working_professional";
    graduation_year: string;
    college_branch: string;
    cgpa: string;
    active_backlogs: number;
    academic_projects_text: string;
    internship_summary: string;
    years_of_experience: string;
    current_company: string;
    current_designation: string;
    current_ctc: string;
    min_salary: string;
    notice_period: string;
  }>(() => ({
    candidate_track: inferInitialTrack(),
    graduation_year: profile.graduation_year || user.graduation_year || "2026",
    college_branch: profile.college_branch || user.college_branch || "Computer Science & Engineering",
    cgpa: profile.cgpa || "",
    active_backlogs: typeof profile.active_backlogs === "number" ? profile.active_backlogs : 0,
    academic_projects_text: Array.isArray(profile.academic_projects)
      ? profile.academic_projects.join("\n")
      : "",
    internship_summary: profile.internship_summary || "",
    years_of_experience:
      inferInitialTrack() === "working_professional"
        ? profile.years_of_experience ||
          profile.linkedin_profile?.totalExperience ||
          (/years/i.test(profile.experience_level || "") ? profile.experience_level : "")
        : profile.years_of_experience || "",
    current_company:
      profile.current_company || profile.linkedin_profile?.experience?.[0]?.company || "",
    current_designation:
      profile.current_designation || profile.linkedin_profile?.experience?.[0]?.title || "",
    current_ctc: profile.current_ctc || "",
    min_salary: profile.min_salary || "",
    notice_period: profile.notice_period || "30 Days",
  }));

  const updatePersonaField = <K extends keyof typeof personaForm>(
    key: K,
    value: (typeof personaForm)[K]
  ) => {
    personaDirtyRef.current = true;
    setPersonaForm((prev) => ({ ...prev, [key]: value }));
  };
  const [showAutoFillPreview, setShowAutoFillPreview] = useState(false);
  const [previewFormFields, setPreviewFormFields] = useState({
    name: "",
    email: "",
    phone: "",
    linkedin: "",
    city: "",
    skills: "",
    cover_letter: "",
  });
  const [autoFillBanner, setAutoFillBanner] = useState<string | null>(null);

  const hasUploadedResume = Boolean(
    profile.resume_filename && profile.resume_filename.trim()
  );

  const hasSavedSmtpPass = Boolean(profile.has_smtp_pass || smtpPassSavedOverride);

  const emailReady = Boolean(
    (profile.smtp_verified && profile.smtp_user && hasSavedSmtpPass) ||
      profile.google_gmail_connected ||
      gmailLiveConnected
  );

  useEffect(() => {
    setGmailLiveConnected(
      Boolean((profile.smtp_verified && profile.has_smtp_pass) || profile.google_gmail_connected)
    );
  }, [profile.smtp_verified, profile.has_smtp_pass, profile.google_gmail_connected]);

  useEffect(() => {
    if (profile.onboarding_completed) {
      setShowOnboarding(false);
    }
  }, [profile.onboarding_completed]);

  useEffect(() => {
    if ((profile.smtp_verified && profile.has_smtp_pass) || profile.google_gmail_connected) {
      setShowGmailConnectCard(false);
    }
  }, [profile.smtp_verified, profile.has_smtp_pass, profile.google_gmail_connected]);

  useEffect(() => {
    if (profile.smtp_user) {
      setGmailConnectEmail((prev) =>
        !prev || prev === user.email ? profile.smtp_user : prev
      );
    }
  }, [profile.smtp_user, user.email]);

  useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [activeTab]);

  useEffect(() => {
    if (formStateDirtyRef.current) return;
    setFormState((prev) => ({
      ...prev,
      headline: profile.headline,
      phone: profile.phone,
      center: user.center || "",
      linkedin_url: profile.linkedin_url,
      linkedin_connected: profile.linkedin_connected,
      naukri_url: profile.naukri_url,
      naukri_connected: profile.naukri_connected,
      skills: profile.skills,
      target_roles: profile.target_roles,
      preferred_locations: profile.preferred_locations,
      experience_level: profile.experience_level,
      min_salary: profile.min_salary,
      auto_apply_enabled: profile.auto_apply_enabled,
      daily_limit: profile.daily_limit,
      min_match_score: profile.min_match_score,
      smtp_host: profile.smtp_host || "smtp.gmail.com",
      smtp_port: profile.smtp_port || 587,
      smtp_user:
        profile.smtp_user ||
        prev.smtp_user ||
        (user.email && !user.email.endsWith("@apc.edu") ? user.email : ""),
      email_subject_template: profile.email_subject_template,
      email_body_template: profile.email_body_template,
    }));
    setTargetRolesDraft(profile.target_roles.join(", "));
    setPreferredLocationsDraft(profile.preferred_locations.join(", "));
  }, [profile, user.email, user.center]);

  // Profiles are 100% backend-DB authoritative; purge any legacy browser vault keys.
  useEffect(() => {
    if (typeof window === "undefined" || !user?.email) return;
    try {
      const cleanEmail = user.email.trim().toLowerCase();
      localStorage.removeItem("apc_vault_v2_" + cleanEmail);
      localStorage.removeItem("apc_vault_v1_" + cleanEmail);
    } catch {
      // Safari Private Mode safety
    }
  }, [user?.email]);

  const loadData = useCallback(async (forceSyncForms = false) => {
    const applyAtsPayload = (atsData: Record<string, unknown> | null | undefined) => {
      if (!atsData || typeof atsData.overallScore !== "number") return;
      const missingArr: string[] = Array.isArray(atsData.missingCriticalKeywords)
        ? (atsData.missingCriticalKeywords as string[])
        : [];
      setAtsOverview({
        overallScore: atsData.overallScore,
        grade:
          typeof atsData.grade === "string" && atsData.grade
            ? atsData.grade
            : atsData.overallScore >= 85
              ? "A Strong"
              : "B Good",
        missingCount: missingArr.length,
        passProbabilityPct:
          typeof atsData.passProbabilityPct === "number"
            ? atsData.passProbabilityPct
            : undefined,
        missingCriticalKeywords: missingArr,
      });
    };

    const applySubscriptionPayload = (subData: Record<string, unknown> | null | undefined) => {
      const sub = subData?.subscription as Record<string, any> | undefined;
      if (!sub) return;
      const planId = String(sub.planId || sub.plan_id || sub.plan?.id || "free_trial");
      const priceInr = Number(
        sub.plan?.priceInr ??
          sub.priceInr ??
          sub.price_inr ??
          (planId === "student_full_access"
            ? 0
            : planId === "ultimate_2500"
              ? 2500
              : planId === "pro_1500"
                ? 1500
                : planId === "starter_899"
                  ? 899
                  : 0)
      );
      const planName = String(
        sub.plan?.name ||
          sub.planName ||
          (planId === "student_full_access"
            ? "Campus Student Full Access"
            : planId === "ultimate_2500"
              ? "Ultimate Everything Unlimited"
              : planId === "pro_1500"
                ? "Pro Unlimited Jobs"
                : planId === "starter_899"
                  ? "Starter 500"
                  : "Free Starter Trial")
      );
      const jobApplyLimit = Number(
        sub.plan?.jobApplyLimit ??
          sub.jobApplyLimit ??
          sub.job_apply_limit ??
          (planId === "student_full_access" ||
          planId === "ultimate_2500" ||
          planId === "pro_1500"
            ? -1
            : planId === "starter_899"
              ? 500
              : 25)
      );
      const hrOutreachLimit = Number(
        sub.plan?.hrOutreachLimit ??
          sub.hrOutreachLimit ??
          sub.hr_outreach_limit ??
          (planId === "student_full_access" || planId === "ultimate_2500"
            ? -1
            : planId === "pro_1500"
              ? 100
              : planId === "starter_899"
                ? 25
                : 5)
      );
      const jobsAppliedInCycle = Number(
        sub.usage?.jobsAppliedInCycle ?? sub.jobsAppliedInCycle ?? 0
      );
      const jobsRemaining = Number(
        sub.usage?.jobsRemaining ??
          sub.jobsRemaining ??
          (jobApplyLimit === -1 ? -1 : Math.max(0, jobApplyLimit - jobsAppliedInCycle))
      );
      const hrSentInCycle = Number(sub.usage?.hrSentInCycle ?? sub.hrSentInCycle ?? 0);
      const hrRemaining = Number(
        sub.usage?.hrRemaining ??
          sub.hrRemaining ??
          (hrOutreachLimit === -1 ? -1 : Math.max(0, hrOutreachLimit - hrSentInCycle))
      );
      const daysRemaining = Number(sub.daysRemaining ?? 30);
      setSubscriptionInfo({
        planId,
        planName,
        priceInr,
        jobApplyLimit,
        hrOutreachLimit,
        jobsAppliedInCycle,
        jobsRemaining,
        hrSentInCycle,
        hrRemaining,
        daysRemaining,
      });
    };

    const applyProfilePayload = (profData: Record<string, any> | null | undefined) => {
      if (!profData) return;
      const rawResume = String(
        profData?.resume_text ?? profData?.profile?.resume_text ?? ""
      ).trim();
      if (rawResume) {
        setResumeTextExcerpt(rawResume.slice(0, 6000));
      }
      if (!forceSyncForms && personaDirtyRef.current) {
        return;
      }
      if (forceSyncForms) {
        personaDirtyRef.current = false;
      }
      const pObj = profData?.profile || profData;
      const apiTrack = profData?.candidate_track ?? pObj?.candidate_track;
      const resolvedTrack =
        apiTrack === "student_passout" || apiTrack === "working_professional"
          ? apiTrack
          : undefined;
      const resolvedGradYear = profData?.graduation_year ?? pObj?.graduation_year;
      const resolvedBranch = profData?.college_branch ?? pObj?.college_branch;
      const resolvedYears = profData?.years_of_experience ?? pObj?.years_of_experience;
      const resolvedMinSalary = profData?.min_salary ?? pObj?.min_salary;
      setPersonaForm((prev) => ({
        ...prev,
        candidate_track: resolvedTrack ?? prev.candidate_track,
        graduation_year:
          resolvedGradYear !== undefined && String(resolvedGradYear).trim() !== ""
            ? String(resolvedGradYear)
            : prev.graduation_year || "2026",
        college_branch:
          resolvedBranch !== undefined ? String(resolvedBranch || "") : prev.college_branch,
        cgpa:
          (profData?.cgpa ?? pObj?.cgpa) !== undefined
            ? String(profData?.cgpa ?? pObj?.cgpa ?? "")
            : prev.cgpa,
        active_backlogs:
          typeof (profData?.active_backlogs ?? pObj?.active_backlogs) === "number"
            ? Number(profData?.active_backlogs ?? pObj?.active_backlogs)
            : prev.active_backlogs,
        academic_projects_text: Array.isArray(
          profData?.academic_projects ?? pObj?.academic_projects
        )
          ? (profData?.academic_projects ?? pObj?.academic_projects).join("\n")
          : prev.academic_projects_text,
        internship_summary:
          (profData?.internship_summary ?? pObj?.internship_summary) !== undefined
            ? String(profData?.internship_summary ?? pObj?.internship_summary ?? "")
            : prev.internship_summary,
        years_of_experience:
          resolvedYears !== undefined ? String(resolvedYears ?? "") : prev.years_of_experience,
        current_company:
          (profData?.current_company ?? pObj?.current_company) !== undefined
            ? String(profData?.current_company ?? pObj?.current_company ?? "")
            : prev.current_company,
        current_designation:
          (profData?.current_designation ?? pObj?.current_designation) !== undefined
            ? String(profData?.current_designation ?? pObj?.current_designation ?? "")
            : prev.current_designation,
        current_ctc:
          (profData?.current_ctc ?? pObj?.current_ctc) !== undefined
            ? String(profData?.current_ctc ?? pObj?.current_ctc ?? "")
            : prev.current_ctc,
        min_salary:
          resolvedMinSalary !== undefined ? String(resolvedMinSalary ?? "") : prev.min_salary,
        notice_period:
          (profData?.notice_period ?? pObj?.notice_period) !== undefined
            ? String(profData?.notice_period ?? pObj?.notice_period ?? "") || "30 Days"
            : prev.notice_period || "30 Days",
      }));
    };

    setLoadDataError(null);

    // 1. Primary Fast-Path: Single Warm-Container Request (/api/student/bootstrap)
    const bootRes = await fetch("/api/student/bootstrap", { cache: "no-store" }).catch(() => null);
    if (bootRes && bootRes.ok) {
      try {
        const boot = await bootRes.json();
        if (boot && boot.ok) {

          const list: JobItem[] = Array.isArray(boot.jobs) ? boot.jobs : [];
          setJobs(list);
          setActiveJobId((prev) => prev ?? (list[0]?.id ?? null));
          if (Array.isArray(boot.contacts)) setContacts(boot.contacts);
          if (Array.isArray(boot.hackathons)) setHackathons(boot.hackathons);
          if (Array.isArray(boot.applications)) setApplications(boot.applications);
          if (boot.appCounts && typeof boot.appCounts.submitted === "number") {
            setAppCounts(boot.appCounts);
          }
          if (Array.isArray(boot.inboxMessages)) {
            const msgs: InboxMessageItem[] = boot.inboxMessages;
            lastKnownInboxCountRef.current = msgs.length;
            setInboxMessages(msgs);
            setSelectedInboxId((prev) => prev ?? (msgs[0]?.id ?? null));
          }
          if (boot.atsOverview) applyAtsPayload(boot.atsOverview);
          if (boot.subscriptionPayload) applySubscriptionPayload(boot.subscriptionPayload);
          if (boot.profilePayload) applyProfilePayload(boot.profilePayload);
          setLastLiveSyncAt(new Date().toISOString());
          return;
        }
      } catch {
        // Fall through to sequential individual endpoints if bootstrap JSON parsing fails
      }
    }

    // 2. Sequential Fallback (avoids multi-Lambda split-brain fan-out if bootstrap fails)
    const jRes = await fetch("/api/jobs", { cache: "no-store" }).catch(() => null);
    if (jRes && jRes.ok) {
      const list: JobItem[] = (await jRes.json()).jobs || [];
      setJobs(list);
      setActiveJobId((prev) => prev ?? (list[0]?.id ?? null));
    }
    const hRes = await fetch("/api/hr-contacts", { cache: "no-store" }).catch(() => null);
    if (hRes && hRes.ok) setContacts((await hRes.json()).contacts || []);
    const hackRes = await fetch("/api/hackathons", { cache: "no-store" }).catch(() => null);
    if (hackRes && hackRes.ok) {
      try {
        const hData = await hackRes.json();
        if (Array.isArray(hData.hackathons)) setHackathons(hData.hackathons);
      } catch {
        // ignore
      }
    }
    const aRes = await fetch("/api/applications", { cache: "no-store" }).catch(() => null);
    if (aRes && aRes.ok) {
      const appData = await aRes.json();
      setApplications(appData.applications || []);
      if (appData.counts && typeof appData.counts.submitted === "number") {
        setAppCounts(appData.counts);
      }
    }
    const iRes = await fetch("/api/student/inbox", { cache: "no-store" }).catch(() => null);
    if (iRes && iRes.ok) {
      const inboxData = await iRes.json();
      const msgs: InboxMessageItem[] = inboxData.messages || [];
      setInboxMessages(msgs);
      setSelectedInboxId((prev) => prev ?? (msgs[0]?.id ?? null));
    }
    const atsRes = await fetch("/api/student/ats-analyze", { cache: "no-store" }).catch(() => null);
    if (atsRes && atsRes.ok) {
      try {
        applyAtsPayload(await atsRes.json());
      } catch {
        // Ignore transient ATS parse errors
      }
    }
    const subRes = await fetch("/api/subscription", { cache: "no-store" }).catch(() => null);
    if (subRes && subRes.ok) {
      try {
        applySubscriptionPayload(await subRes.json());
      } catch {
        // Ignore transient subscription parse errors
      }
    }
    const profRes = await fetch("/api/student/profile", { cache: "no-store" }).catch(() => null);
    if (profRes && profRes.ok) {
      try {
        applyProfilePayload(await profRes.json());
      } catch {
        // Ignore transient profile parse errors
      }
    }
    if ((!jRes || !jRes.ok) && (!aRes || !aRes.ok)) {
      setLoadDataError("Unable to load portal data. Please check your connection and retry.");
    }
    setLastLiveSyncAt(new Date().toISOString());
  }, []);

  // Live Real-Time Server-Sent Events (SSE) Connection (/api/realtime/stream)
  // Reconnects cleanly with exponential backoff on Vercel serverless stream recycle
  // Releases HTTP/1.1 sockets immediately on background tabs (document.hidden) & page refresh (beforeunload/pagehide)
  useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") return;
    let unmounted = false;
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempt = 0;
    let listeners: Array<{ name: string; fn: (ev: MessageEvent) => void }> = [];

    const namedEvents = [
      "hello",
      "connected",
      "heartbeat",
      "gmail_reply",
      "gmail_reply_detected",
      "application_created",
      "application_updated",
      "subscription_updated",
      "jobs_synced",
      "auto_apply_done",
      "persona_updated",
      "interview_stage_completed",
    ];

    const clearReconnectTimer = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const handleEventPayload = (rawData: string, fallbackType?: string) => {
      if (unmounted) return;
      reconnectAttempt = 0;
      setSseConnected(true);
      setLastLiveSyncAt(new Date().toISOString());
      try {
        const parsed = rawData ? JSON.parse(rawData) : {};
        const evType = String(parsed?.type || fallbackType || "");
        if (evType === "hello" || evType === "connected" || evType === "heartbeat") {
          setSseConnected(true);
        } else if (evType === "gmail_reply" || evType === "gmail_reply_detected") {
          const comp = parsed?.data?.company ? ` from ${parsed.data.company}` : "";
          notify(`📩 New HR Reply detected in Gmail${comp}!`, "success");
          void loadData(false);
        } else if (evType === "application_created" || evType === "application_updated") {
          void loadData(false);
        } else if (evType === "subscription_updated") {
          const newPlan = parsed?.data?.planName || parsed?.data?.planId || "";
          notify(
            newPlan ? `⚡ Plan upgraded live (${newPlan})!` : "⚡ Plan upgraded live!",
            "success"
          );
          setQuotaUpgradeBanner(null);
          void loadData(false);
        } else if (evType === "jobs_synced") {
          notify("🌐 Live job feeds synced in real time!", "info");
          void loadData(false);
        } else if (evType === "auto_apply_done") {
          void loadData(false);
        } else if (evType === "persona_updated") {
          setQuotaUpgradeBanner(null);
          void loadData(false);
        } else if (evType === "interview_stage_completed") {
          const lvl = parsed?.data?.levelNumber || parsed?.data?.level;
          const sc = parsed?.data?.score;
          notify(
            lvl
              ? `🎙️ Live AI Interview Level ${lvl} completed${typeof sc === "number" ? ` (${sc}/100)` : ""}!`
              : "🎙️ Live AI Interview stage completed!",
            "success"
          );
          void loadData(false);
        }
      } catch {
        // Ignore non-JSON SSE heartbeat frames
      }
    };

    const closeEs = () => {
      clearReconnectTimer();
      if (es) {
        for (const { name, fn } of listeners) {
          es.removeEventListener(name, fn as EventListener);
        }
        listeners = [];
        es.onopen = null;
        es.onerror = null;
        es.onmessage = null;
        es.close();
        es = null;
      }
      if (!unmounted) {
        setSseConnected(false);
      }
    };

    const scheduleReconnect = () => {
      if (unmounted) return;
      if (typeof document !== "undefined" && document.hidden) return;
      clearReconnectTimer();
      const delayMs = Math.min(20000, Math.round(1500 * Math.pow(2, reconnectAttempt)));
      reconnectAttempt = Math.min(reconnectAttempt + 1, 5);
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!unmounted) connectEs();
      }, delayMs);
    };

    const connectEs = () => {
      if (unmounted || es) return;
      if (typeof document !== "undefined" && document.hidden) return;
      const instance = new EventSource("/api/realtime/stream");
      es = instance;

      instance.onopen = () => {
        if (!unmounted && es === instance) {
          reconnectAttempt = 0;
          setSseConnected(true);
          setLastLiveSyncAt(new Date().toISOString());
        }
      };
      instance.onerror = () => {
        if (!unmounted && es === instance) {
          closeEs();
          scheduleReconnect();
        }
      };
      instance.onmessage = (ev) => handleEventPayload(ev.data);

      listeners = namedEvents.map((name) => {
        const fn = (ev: MessageEvent) => handleEventPayload(ev.data, name);
        instance.addEventListener(name, fn as EventListener);
        return { name, fn };
      });
    };

    const handleVisibilityChange = () => {
      if (typeof document !== "undefined" && document.hidden) {
        closeEs();
      } else if (!unmounted) {
        reconnectAttempt = 0;
        connectEs();
        void loadData(false);
      }
    };

    connectEs();

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }
    window.addEventListener("beforeunload", closeEs);
    window.addEventListener("pagehide", closeEs);

    return () => {
      unmounted = true;
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
      window.removeEventListener("beforeunload", closeEs);
      window.removeEventListener("pagehide", closeEs);
      closeEs();
    };
  }, [loadData, notify]);

  useEffect(() => {
    loadData(false);
    const timer = setInterval(() => {
      if (typeof document === "undefined" || !document.hidden) {
        loadData(false);
      }
    }, 25000);
    return () => clearInterval(timer);
  }, [loadData]);

  // Smart Non-Overlapping Live Gmail Auto-Sync Loop (works on Vercel serverless where Node setInterval sleeps)
  const canLiveSyncGmail = Boolean(
    gmailLiveConnected ||
      (profile.smtp_verified && profile.smtp_user && profile.has_smtp_pass) ||
      profile.google_gmail_connected
  );

  const runSilentLiveGmailSync = useCallback(async () => {
    if (!canLiveSyncGmail || gmailAutoSyncInFlightRef.current) return;
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    gmailAutoSyncInFlightRef.current = true;
    lastGmailAutoSyncAtRef.current = Date.now();
    try {
      const res = await fetch("/api/student/sync-replies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forceFull: false, silent: true }),
      }).catch(() => null);
      if (!res || !res.ok) return;
      const data = await res.json().catch(() => null);
      if (!data) return;

      setLastLiveSyncAt(new Date().toISOString());
      if (data.imapConnected === true || data.mode === "live_gmail_imap") {
        setGmailLiveConnected(true);
      }

      const prevCount = lastKnownInboxCountRef.current;
      const nextMessages: InboxMessageItem[] | null = Array.isArray(data.messages)
        ? data.messages
        : null;
      const nextCount = nextMessages ? nextMessages.length : prevCount;
      if (nextMessages) {
        lastKnownInboxCountRef.current = nextMessages.length;
        setInboxMessages(nextMessages);
        if (nextMessages[0]) {
          setSelectedInboxId((prev) => prev ?? nextMessages[0].id);
        }
      }

      const newReplies = Number(data.newReplies ?? data.synced ?? 0);
      const matchedApps = Number(data.matchedApps ?? data.matchedApplications ?? 0);
      const countDelta = Math.max(0, nextCount - prevCount);
      if (newReplies > 0 || matchedApps > 0 || countDelta > 0) {
        const displayCount = Math.max(newReplies, matchedApps, countDelta);
        void loadData(false);
        notify(
          `📩 Live Gmail Sync: ${displayCount} new HR ${displayCount === 1 ? "reply" : "replies"} synced!`,
          "success"
        );
      }
    } catch {
      // Silently ignore transient network/serverless errors without spamming toasts
    } finally {
      gmailAutoSyncInFlightRef.current = false;
    }
  }, [canLiveSyncGmail, loadData, notify]);

  useEffect(() => {
    if (!canLiveSyncGmail || typeof window === "undefined") return;
    const initialTimer = setTimeout(() => {
      void runSilentLiveGmailSync();
    }, 3000);
    const intervalTimer = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void runSilentLiveGmailSync();
      }
    }, 45000);
    const handleGmailVisibility = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible" &&
        Date.now() - lastGmailAutoSyncAtRef.current > 20000
      ) {
        void runSilentLiveGmailSync();
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleGmailVisibility);
    }
    return () => {
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleGmailVisibility);
      }
    };
  }, [canLiveSyncGmail, runSilentLiveGmailSync]);

  // Auto-receive 1-Click LinkedIn Tab Sync, Open Gmail Tab Sync (?gmail_sync=), or Google OAuth callback
  useEffect(() => {
    if (typeof window === "undefined") return;

    fetch("/api/auth/google/status")
      .then((r) => r.json())
      .then((d) => {
        if (d && d.ok) {
          setGoogleOAuthStatus(d);
        }
      })
      .catch(() => {});

    const params = new URLSearchParams(window.location.search);

    const gmailOAuthParam = params.get("gmail_oauth");
    const tabParam = params.get("tab");
    if (gmailOAuthParam === "connected" || (tabParam === "inbox" && gmailOAuthParam === "connected")) {
      window.history.replaceState({}, "", window.location.pathname);
      setActiveTab("inbox");
      setShowGmailConnectCard(false);
      setGmailLiveConnected(true);
      void onRefreshSession();
      void loadData();
      notify("Google Gmail connected! Live 1-Click OAuth sync active.", "success");
      return;
    }

    const googleErr = params.get("google_error");
    if (googleErr) {
      window.history.replaceState({}, "", window.location.pathname);
      if (googleErr === "not_configured") {
        notify("Google OAuth is not configured on this deployment yet. Use IMAP App Password or configure Google Cloud credentials.", "info");
      } else if (googleErr === "access_denied") {
        notify("Google permission was not granted. Please try again.", "error");
      } else {
        notify(`Google connection error: ${googleErr.replace(/_/g, " ")}`, "error");
      }
    }

    const rawGmailSync = params.get("gmail_sync");
    if (rawGmailSync) {
      window.history.replaceState({}, "", window.location.pathname);
      try {
        const bin = atob(rawGmailSync);
        const decoded = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
        const importedEmails = Array.isArray(decoded)
          ? decoded
          : Array.isArray(decoded?.emails)
            ? decoded.emails
            : Array.isArray(decoded?.importedEmails)
              ? decoded.importedEmails
              : [];
        if (importedEmails.length > 0) {
          fetch("/api/student/sync-replies", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ importedEmails }),
          })
            .then(async (r) => {
              const data = await r.json().catch(() => ({}));
              if (!r.ok) {
                notify(data?.error || "Could not sync Gmail replies from browser tab.", "error");
                return;
              }
              if (Array.isArray(data?.messages)) {
                setInboxMessages(data.messages);
                if (data.messages[0]) {
                  setSelectedInboxId(data.messages[0].id);
                }
              }
              setActiveTab("inbox");
              await loadData();
              const matchedArr: string[] = Array.isArray(data?.matchedCompanies)
                ? data.matchedCompanies
                : [];
              const matchedSuffix =
                matchedArr.length > 0 ? ` (${matchedArr.slice(0, 5).join(", ")})` : "";
              notify(
                `📩 Synced HR & Recruiter emails from your open Gmail tab!${matchedSuffix}`,
                "success"
              );
            })
            .catch(() => {
              notify("Network error while syncing Gmail replies from browser tab.", "error");
            });
        }
      } catch {
        // ignore malformed gmail_sync param
      }
      return;
    }

    const rawSync = params.get("linkedin_sync");
    if (!rawSync) return;
    window.history.replaceState({}, "", window.location.pathname);
    try {
      const bin = atob(rawSync);
      const decoded = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
      fetch("/api/student/linkedin-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          linkedinUrl: decoded.publicUrl || undefined,
          pastedText: decoded.rawText || undefined,
          livePayload: decoded.livePayload || undefined,
        }),
      })
        .then(async (r) => {
          const data = await r.json().catch(() => ({}));
          if (r.ok) {
            if (data.linkedinProfile) {
              setSyncedLiProfile(data.linkedinProfile);
              if (data.linkedinProfile.publicUrl) {
                setLinkedInUrlInput(data.linkedinProfile.publicUrl);
              }
            }
            formStateDirtyRef.current = false;
            personaDirtyRef.current = false;
            notify("Synced full LinkedIn Experience, Certifications & Profile from your browser tab!", "success");
            setActiveTab("profile");
            await onRefreshSession();
            await loadData(true);
          } else {
            notify(data?.error || "Could not sync LinkedIn profile from browser tab.", "error");
          }
        })
        .catch(() => {
          notify("Network error while syncing LinkedIn profile from browser tab.", "error");
        });
    } catch {
      // ignore malformed param
    }
  }, [loadData, notify, onRefreshSession]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onExtMessage = async (event: MessageEvent) => {
      if (event.source !== window || !event.data || event.data.source !== "applypulse-extension") {
        return;
      }
      if (event.data.type === "APPLYPULSE_EXTENSION_READY") {
        setExtensionReady(true);
        return;
      }
      if (event.data.type === "APPLYPULSE_LINKEDIN_SYNC_DATA" && event.data.payload) {
        const payload = event.data.payload as {
          publicUrl?: string;
          rawText?: string;
          livePayload?: Record<string, unknown>;
        };
        try {
          setSyncingLinkedIn(true);
          const syncRes = await fetch("/api/student/linkedin-sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              linkedinUrl: payload.publicUrl || undefined,
              pastedText: payload.rawText || undefined,
              livePayload: payload.livePayload || undefined,
            }),
          });
          const data = await syncRes.json().catch(() => ({}));
          if (syncRes.ok && data.linkedinProfile) {
            const li: LinkedInProfileView = data.linkedinProfile;
            setSyncedLiProfile(li);
            if (li.publicUrl) setLinkedInUrlInput(li.publicUrl);
            formStateDirtyRef.current = false;
            personaDirtyRef.current = false;
            setActiveTab("profile");
            notify(
              `Synced LinkedIn Profile via Extension: ${li.fullName} · ${li.experience.length} roles · ${li.topSkills.length} skills!`,
              "success"
            );
            await onRefreshSession();
            await loadData(true);
          } else {
            notify(data?.error || "Could not sync LinkedIn profile from extension.", "error");
          }
        } catch {
          notify("Network error while syncing LinkedIn profile from extension.", "error");
        } finally {
          setSyncingLinkedIn(false);
        }
        return;
      }
      if (event.data.type === "APPLYPULSE_EXT_CONFIRMED") {
        const meta = event.data.jobMeta || {};
        try {
          const confirmRes = await fetch("/api/applications", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: Number(meta.applicationId || 0) > 0 ? Number(meta.applicationId) : undefined,
              jobId: Number(meta.jobId || 0) > 0 ? Number(meta.jobId) : undefined,
              company: meta.company || undefined,
              roleTitle: meta.roleTitle || undefined,
              applyUrl: meta.applyUrl || undefined,
              status: "applied",
              confirmExternalSubmission: true,
            }),
          });
          if (confirmRes.ok) {
            setExternalApplyQueue((prev) =>
              prev.filter(
                (q) =>
                  q.jobId !== Number(meta.jobId || 0) &&
                  q.applicationId !== Number(meta.applicationId || 0)
              )
            );
            setCockpitItem((prev) =>
              prev &&
              (prev.jobId === Number(meta.jobId || 0) ||
                prev.applicationId === Number(meta.applicationId || 0))
                ? null
                : prev
            );
            notify(
              `✓ Confirmed submission for ${meta.company || "external job"} via ApplyPulse Swarm Extension!`,
              "success"
            );
            await loadData();
          }
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener("message", onExtMessage);
    window.postMessage(
      { source: "applypulse-webapp", type: "APPLYPULSE_PING_EXTENSION" },
      window.location.origin
    );
    return () => window.removeEventListener("message", onExtMessage);
  }, [loadData, notify, onRefreshSession]);

  async function handleSyncGmailReplies(forceFullOrEvent: boolean | React.MouseEvent = false) {
    const isGmailConnected = !!(gmailLiveConnected || profile.smtp_verified || profile.google_gmail_connected);
    if (!isGmailConnected) {
      if (activeTab !== "inbox") {
        setActiveTab("inbox");
      }
      setShowGmailConnectCard(true);
      notify("Enter your Gmail + 16-letter Google App Password below to connect live Gmail sync!", "info");
      return;
    }
    const forceFull = typeof forceFullOrEvent === "boolean" ? forceFullOrEvent : false;
    setSyncingReplies(true);
    setGmailSyncError(null);
    try {
      const res = await fetch("/api/student/sync-replies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forceFull }),
      });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.messages)) {
        setInboxMessages(data.messages);
        if (data.messages[0]) setSelectedInboxId((prev) => prev ?? data.messages[0].id);
      }
      if (res.ok || data.ok) {
        if (data.imapConnected === true || data.mode === "live_gmail_imap") {
          setGmailLiveConnected(true);
          setGmailSyncHint(null);
        } else if (data.mode === "pipeline_smart_sync") {
          setGmailSyncHint(
            data.imapNotice ||
              "Smart Pipeline Sync matched HR replies across your applied jobs. Connect your 16-character Google App Password anytime for live imap.gmail.com scanning."
          );
        }
        const matchedArr: string[] = Array.isArray(data.matchedCompanies)
          ? data.matchedCompanies
          : [];
        const matchedPreview =
          matchedArr.length > 0
            ? ` (${matchedArr.slice(0, 6).join(", ")}${matchedArr.length > 6 ? "..." : ""})`
            : "";
        await loadData();
        notify(
          Number(data.newReplies) > 0
            ? `📩 Synced HR Replies! ${data.newReplies} new update(s) matched to your applied jobs${matchedPreview}`
            : `📩 Gmail HR Inbox synced! Scanned ${data.scanned ?? 0} threads (${data.totalSaved ?? data.messages?.length ?? 0} HR & interview messages${matchedPreview}).`,
          Number(data.newReplies) > 0 ? "success" : "info"
        );
      } else {
        setGmailSyncError(data.error || "Could not scan Gmail replies");
        notify(data.error || "Could not scan Gmail replies", "error");
      }
    } catch {
      const msg = "Network error while scanning Gmail replies.";
      setGmailSyncError(msg);
      notify(msg, "error");
    } finally {
      setSyncingReplies(false);
    }
  }

  async function handleConnectLiveGmail(e: React.FormEvent) {
    e.preventDefault();
    const cleanAddr = gmailConnectEmail.trim();
    const cleanPass = gmailConnectAppPass.replace(/[\s-]+/g, "").trim();
    if (!cleanAddr || !cleanAddr.includes("@")) {
      notify("Please enter your Gmail address (e.g. yourname@gmail.com).", "error");
      return;
    }
    if (cleanPass.length < 8) {
      notify("Please enter your 16-character Google App Password.", "error");
      return;
    }
    setConnectingLiveGmail(true);
    setGmailSyncError(null);
    try {
      const res = await fetch("/api/student/gmail-connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gmailAddress: cleanAddr,
          appPassword: cleanPass,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setGmailLiveConnected(true);
        setSmtpPassSavedOverride(true);
        setGmailConnectAppPass("");
        setGmailSyncError(null);
        setGmailSyncHint(null);
        setShowGmailConnectCard(false);
        formStateDirtyRef.current = false;
        setFormState((prev) => ({ ...prev, smtp_user: cleanAddr, smtp_pass: "" }));
        if (Array.isArray(data.messages)) {
          setInboxMessages(data.messages);
          if (data.messages[0]) setSelectedInboxId(data.messages[0].id);
        }
        await Promise.all([onRefreshSession(), loadData(true)]);
        const syncedCount = data.syncResult?.newReplies ?? 0;
        notify(
          syncedCount > 0
            ? `✅ Verified Live Gmail (${cleanAddr}) & synced ${syncedCount} new HR reply update(s)!`
            : `✅ Verified Live Gmail IMAP (${cleanAddr})! Real-time [Gmail]/All Mail sync is active.`,
          "success"
        );
      } else {
        const errMsg =
          data.error ||
          "Google rejected the App Password. Ensure 2-Step Verification is ON and paste your 16-char Google App Password.";
        setGmailSyncError(errMsg);
        if (data.hint) setGmailSyncHint(data.hint);
        notify(errMsg, "error");
      }
    } catch {
      const errMsg = "Network error while connecting live Gmail.";
      setGmailSyncError(errMsg);
      notify(errMsg, "error");
    } finally {
      setConnectingLiveGmail(false);
    }
  }

  async function handleExtractPastedEmail(e: React.FormEvent) {
    e.preventDefault();
    const text = pasteRawEmailText.trim();
    if (!text) {
      notify("Please paste the email text from Gmail first.", "error");
      return;
    }
    setExtractingPastedEmail(true);
    try {
      const res = await fetch("/api/student/sync-replies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawEmailText: text,
          subjectHint: pasteSubjectHint.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && (data.ok || Array.isArray(data.messages))) {
        if (Array.isArray(data.messages)) {
          setInboxMessages(data.messages);
          if (data.messages[0]) setSelectedInboxId(data.messages[0].id);
        }
        await Promise.all([onRefreshSession(), loadData()]);
        setPasteRawEmailText("");
        setPasteSubjectHint("");
        const matched =
          Array.isArray(data.matchedCompanies) && data.matchedCompanies.length > 0
            ? ` (${data.matchedCompanies.slice(0, 3).join(", ")})`
            : "";
        notify(`📩 Successfully extracted & added HR email to your inbox!${matched}`, "success");
      } else {
        notify(data.error || "Could not extract email details. Please try again.", "error");
      }
    } catch {
      notify("Network error while adding email to inbox.", "error");
    } finally {
      setExtractingPastedEmail(false);
    }
  }

  async function handleSaveLoggedEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!logEmailForm.company.trim() || (!logEmailForm.subject.trim() && !logEmailForm.body_text.trim())) {
      notify("Please enter the Company name and HR email subject or message.", "error");
      return;
    }
    setSavingLogEmail(true);
    try {
      const res = await fetch("/api/student/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "log_email",
          ...logEmailForm,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(`Saved HR message from ${logEmailForm.company} & updated Interview/Reply Tracker!`, "success");
        setShowLogEmailModal(false);
        setLogEmailForm({
          company: "",
          role_title: "",
          from_email: "",
          subject: "",
          category: "interview",
          interview_round: "HR Screening",
          interview_date: "",
          meeting_link: "",
          body_text: "",
        });
        await loadData();
        if (Array.isArray(data.messages) && data.messages[0]) {
          setSelectedInboxId(data.messages[0].id);
        }
      } else {
        notify(data.error || "Could not save HR email", "error");
      }
    } catch {
      notify("Network error saving HR email. Please try again.", "error");
    } finally {
      setSavingLogEmail(false);
    }
  }

  async function saveProfilePatch(
    patch: Record<string, unknown>,
    silent = false,
    syncForms = false
  ) {
    setSavingProfile(true);
    try {
      const res = await fetch("/api/student/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        if (typeof patch.smtp_pass === "string" && patch.smtp_pass.trim().length > 0) {
          setSmtpPassSavedOverride(true);
        }
        if (!silent) notify("Settings saved!", "success");
        if (syncForms) {
          formStateDirtyRef.current = false;
          personaDirtyRef.current = false;
        }
        try {
          await Promise.all([onRefreshSession(), loadData(syncForms)]);
        } catch {
          // Profile already saved; avoid surfacing a false save error on refresh failure
        }
        return true;
      }
      const rawText = await res.text().catch(() => "");
      let parsedError = "";
      if (rawText) {
        try {
          const errData = JSON.parse(rawText) as { error?: string; message?: string };
          parsedError = errData.error || errData.message || "";
        } catch {
          const trimmed = rawText.trim();
          if (trimmed && !trimmed.startsWith("<")) {
            parsedError = trimmed.slice(0, 180);
          }
        }
      }
      notify(
        parsedError ||
          `Failed to save settings (HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ""})`,
        "error"
      );
      return false;
    } catch (err) {
      const detail = err instanceof Error && err.message ? err.message : "";
      notify(
        detail && detail !== "Failed to fetch"
          ? `Network error while saving settings: ${detail}`
          : "Network error while saving settings",
        "error"
      );
      return false;
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSwitchCandidateTrack(
    nextTrack: "student_passout" | "working_professional"
  ) {
    if (switchingTrack) return;
    const prevTrack = personaForm.candidate_track;
    setSwitchingTrack(true);
    const resolvedYears =
      personaForm.years_of_experience.trim() ||
      profile.years_of_experience?.trim() ||
      profile.linkedin_profile?.totalExperience?.trim() ||
      "";
    setPersonaForm((prev) => ({
      ...prev,
      candidate_track: nextTrack,
      years_of_experience:
        nextTrack === "working_professional" && !prev.years_of_experience.trim() && resolvedYears
          ? resolvedYears
          : prev.years_of_experience,
    }));
    if (nextTrack === "student_passout") {
      setQuotaUpgradeBanner(null);
    }
    try {
      const nextExpLevel =
        nextTrack === "student_passout"
          ? "Graduating Student / Fresher"
          : resolvedYears
            ? personaForm.current_designation.trim()
              ? `${resolvedYears} (${personaForm.current_designation.trim()})`
              : resolvedYears
            : profile.experience_level && !/fresher|student/i.test(profile.experience_level)
              ? profile.experience_level
              : "Experienced Professional";
      const ok = await saveProfilePatch(
        {
          candidate_track: nextTrack,
          experience_level: nextExpLevel,
          ...(nextTrack === "working_professional" && resolvedYears
            ? { years_of_experience: resolvedYears }
            : {}),
        },
        true,
        true
      );
      if (ok) {
        notify(
          nextTrack === "student_passout"
            ? "🎓 Switched to Graduating / Passout Student Mode — 100% Free Full Access Unlocked!"
            : "💼 Switched to Working Professional Mode — Lateral Experience & SaaS Quota Active!",
          "success"
        );
      } else {
        setPersonaForm((prev) => ({
          ...prev,
          candidate_track: prevTrack,
        }));
      }
    } finally {
      setSwitchingTrack(false);
    }
  }

  async function handleSavePersonaDetails(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const projectsArr = personaForm.academic_projects_text
      .split(/\n|,/)
      .map((item) => item.trim())
      .filter(Boolean);
    const trimmedYears = personaForm.years_of_experience.trim();
    const trimmedDesignation = personaForm.current_designation.trim();
    const nextExpLevel =
      personaForm.candidate_track === "student_passout"
        ? "Graduating Student / Fresher"
        : trimmedYears
          ? trimmedDesignation
            ? `${trimmedYears} (${trimmedDesignation})`
            : trimmedYears
          : profile.linkedin_profile?.totalExperience?.trim() || "Experienced Professional";
    const ok = await saveProfilePatch(
      {
        candidate_track: personaForm.candidate_track,
        graduation_year: personaForm.graduation_year.trim(),
        college_branch: personaForm.college_branch.trim(),
        cgpa: personaForm.cgpa.trim(),
        active_backlogs: Math.max(0, Number(personaForm.active_backlogs) || 0),
        academic_projects: projectsArr,
        internship_summary: personaForm.internship_summary.trim(),
        years_of_experience: trimmedYears,
        current_company: personaForm.current_company.trim(),
        current_designation: trimmedDesignation,
        current_ctc: personaForm.current_ctc.trim(),
        min_salary: personaForm.min_salary.trim(),
        notice_period: personaForm.notice_period.trim(),
        experience_level: nextExpLevel,
      },
      true,
      true
    );
    if (ok) {
      notify(
        personaForm.candidate_track === "student_passout"
          ? "🎓 Saved Passout Student profile, CGPA, projects & Campus Full Access!"
          : "💼 Saved Working Professional experience, CTC & notice period!",
        "success"
      );
    }
  }

  async function handleSyncLinkedIn(customText?: string, customUrl?: string) {
    setSyncingLinkedIn(true);
    try {
      const resolvedUrl =
        (customUrl ?? linkedInUrlInput).trim() ||
        profile.linkedin_url ||
        user.linkedin_url ||
        undefined;
      const res = await fetch("/api/student/linkedin-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          linkedinUrl: resolvedUrl,
          pastedText: customText?.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.linkedinProfile) {
        const li: LinkedInProfileView = data.linkedinProfile;
        setSyncedLiProfile(li);
        if (li.publicUrl) setLinkedInUrlInput(li.publicUrl);
        notify(
          `Synced LinkedIn Profile: ${li.fullName} · ${li.topSkills.length} skills${
            li.experience.length > 0 ? ` · ${li.experience.length} roles` : ""
          }${li.certifications.length > 0 ? ` · ${li.certifications.length} certs` : ""}!`,
          "success"
        );
        setShowLinkedInSyncModal(false);
        setLinkedInPastedText("");
        formStateDirtyRef.current = false;
        personaDirtyRef.current = false;
        await onRefreshSession();
        await loadData(true);
      } else {
        notify(data.error || "Could not sync LinkedIn profile", "error");
      }
    } catch {
      notify("Network error syncing LinkedIn profile", "error");
    } finally {
      setSyncingLinkedIn(false);
    }
  }

  async function handleLinkedInPdfImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (/\.txt$/i.test(file.name) || file.type === "text/plain") {
      try {
        const txt = await file.text();
        await handleSyncLinkedIn(txt, linkedInUrlInput);
      } finally {
        e.target.value = "";
      }
      return;
    }
    setSyncingLinkedIn(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const resolvedUrl =
        linkedInUrlInput.trim() || profile.linkedin_url || user.linkedin_url || "";
      if (resolvedUrl) {
        fd.append("linkedinUrl", resolvedUrl);
      }
      const res = await fetch("/api/student/linkedin-sync", {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.linkedinProfile) {
        const li: LinkedInProfileView = data.linkedinProfile;
        setSyncedLiProfile(li);
        if (li.publicUrl) setLinkedInUrlInput(li.publicUrl);
        notify(
          `Imported LinkedIn PDF (${file.name}): ${li.experience.length} roles, ${li.certifications.length} certifications & ${li.topSkills.length} skills!`,
          "success"
        );
        setShowLinkedInSyncModal(false);
        formStateDirtyRef.current = false;
        personaDirtyRef.current = false;
        await onRefreshSession();
        await loadData(true);
      } else {
        notify(data.error || "LinkedIn PDF import failed", "error");
      }
    } catch {
      notify("Network error importing LinkedIn PDF", "error");
    } finally {
      setSyncingLinkedIn(false);
      e.target.value = "";
    }
  }

  async function handleResumeUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingResume(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/student/resume", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setActiveJobId(null);
        setAtsTargetJobId(null);
        formStateDirtyRef.current = false;
        personaDirtyRef.current = false;
        if (Array.isArray(data.detectedSkills)) {
          setFormState((prev) => ({
            ...prev,
            skills: data.detectedSkills,
            ...(Array.isArray(data.suggestedRoles) && data.suggestedRoles.length > 0
              ? { target_roles: data.suggestedRoles }
              : {}),
          }));
          if (Array.isArray(data.suggestedRoles) && data.suggestedRoles.length > 0) {
            setTargetRolesDraft(data.suggestedRoles.join(", "));
          }
        }
        await onRefreshSession();
        await loadData(true);
        notify(
          `Saved ${data.filename} & matched jobs, ATS score, and cover letters to ${data.detectedSkills?.length || 0} extracted skill(s)!`,
          "success"
        );
      } else {
        notify(data.error || "Resume upload failed", "error");
      }
    } catch {
      notify("Network error uploading resume", "error");
    } finally {
      setUploadingResume(false);
      e.target.value = "";
    }
  }

  async function handleTestSmtp() {
    setTestingSmtp(true);
    try {
      const normalizedPort =
        Number.isFinite(Number(formState.smtp_port)) && Number(formState.smtp_port) > 0
          ? Math.trunc(Number(formState.smtp_port))
          : 587;
      const rawPass = (formState.smtp_pass || "").trim();
      const cleanPass =
        rawPass === SAVED_SMTP_PASS_SENTINEL
          ? ""
          : rawPass.replace(/[\s-]+/g, "").trim();
      const savedOk = await saveProfilePatch(
        {
          smtp_host: (formState.smtp_host || "").trim() || "smtp.gmail.com",
          smtp_port: normalizedPort,
          smtp_user: (formState.smtp_user || "").trim(),
          ...(cleanPass ? { smtp_pass: cleanPass } : {}),
        },
        true,
        true
      );
      if (!savedOk) return;
      if (cleanPass) {
        setSmtpPassSavedOverride(true);
      }
      const res = await fetch("/api/student/smtp-test", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(`Test email sent! ${data.info}`, "success");
        setSmtpPassSavedOverride(true);
        setEditingSavedSmtpPass(false);
        setFormState((s) => ({ ...s, smtp_pass: "" }));
        await Promise.all([onRefreshSession(), loadData(true)]);
      } else {
        notify(data.error || "SMTP test failed", "error");
      }
    } catch {
      notify("Network error testing SMTP connection", "error");
    } finally {
      setTestingSmtp(false);
    }
  }

  async function handleRunAutopilot(source = "all", category = "all") {
    setAutopilotError(null);
    setSwarmError(null);
    setSwarmQueuedExternalCount(0);

    if (!hasUploadedResume) {
      const msg =
        "Please upload your resume (PDF/DOCX) in Settings before running Auto-Apply.";
      setAutopilotError(msg);
      notify(msg, "error");
      return;
    }

    if (!emailReady) {
      const msg =
        "Please connect your Gmail App Password or Google OAuth before running Auto-Apply.";
      setAutopilotError(msg);
      setShowGmailConnectCard(true);
      notify(msg, "error");
      return;
    }

    const unappliedJobsWithEmail = jobs.filter(
      (j) =>
        (!j.application_status || j.application_status === "queued") &&
        Boolean(j.hr_email && /@/.test(j.hr_email))
    ).length;
    const unappliedHrNow = contacts.filter(
      (c) => !c.application_status || c.application_status === "queued"
    ).length;
    const realEmailBatchTarget = Math.min(25, Math.max(unappliedHrNow + unappliedJobsWithEmail, 1));
    const currentTotalUnapplied = unappliedJobsWithEmail + unappliedHrNow;
    const targetTotal = realEmailBatchTarget;

    setRunningAutopilot(true);
    setSwarmTargetCount(targetTotal);
    setSwarmCompletedCount(undefined);
    setSwarmSummary(
      currentTotalUnapplied === 0
        ? `Syncing fresh live roles & checking for new HR email contacts...`
        : `Dispatching up to ${targetTotal} real HR outreach emails with your resume (${profile.resume_filename || "PDF"}) attached...`
    );
    setSwarmActive(true);
    const startedAt = Date.now();
    try {
      const res = await fetch("/api/scheduler/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source,
          category,
          syncFirst: currentTotalUnapplied === 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false || data.resumeMissing) {
        setSwarmActive(false);
        if (data.requiresGmailConnect) {
          setActiveTab("inbox");
          setShowGmailConnectCard(true);
          const msg =
            data.summary ||
            data.error ||
            "Enter your Gmail + 16-letter Google App Password below to connect live Gmail sync!";
          setAutopilotError(msg);
          notify(msg, "info");
          return;
        }
        if (res.status === 402 || data.quotaReached) {
          setQuotaUpgradeBanner({
            message:
              data.quotaMessage ||
              data.error ||
              "Monthly plan limit reached! Upgrade to ₹1,500 Unlimited Jobs or ₹2,500 Everything Unlimited.",
            suggestedUpgrade: data.suggestedUpgrade,
          });
        }
        const errMsg = String(
          data.deliveryError || data.error || data.summary || "Workflow run failed"
        );
        setAutopilotError(errMsg);
        setSwarmError(errMsg);
        notify(errMsg, "error");
        await loadData();
        return;
      }

      if (data.requiresGmailConnect) {
        setSwarmActive(false);
        setActiveTab("inbox");
        setShowGmailConnectCard(true);
        notify(
          data.summary ||
            "Enter your Gmail + 16-letter Google App Password below to connect live Gmail sync!",
          "info"
        );
        return;
      }
      if (data.quotaReached || data.hrQuotaReached) {
        setQuotaUpgradeBanner({
          message:
            data.quotaMessage ||
            data.summary ||
            "Monthly plan application cap reached! Upgrade to ₹1,500 Unlimited Jobs or ₹2,500 Everything Unlimited.",
          suggestedUpgrade: data.suggestedUpgrade,
        });
      } else {
        setQuotaUpgradeBanner(null);
      }

      const emailsSentNow = Number(data.emailsSent ?? data.hrEmailsSent ?? 0);
      const extQueue: typeof externalApplyQueue = Array.isArray(data.externalQueue)
        ? data.externalQueue
        : Array.isArray(data.externalApplyQueue)
          ? data.externalApplyQueue
          : [];
      setSwarmQueuedExternalCount(extQueue.length);
      if (extQueue.length > 0) {
        setExternalApplyQueue(extQueue);
      }

      const deliveryWarn =
        typeof data.deliveryError === "string" && data.deliveryError.trim()
          ? data.deliveryError.trim()
          : typeof data.error === "string" && data.error.trim()
            ? data.error.trim()
            : "";

      if (deliveryWarn) {
        setAutopilotError(deliveryWarn);
        setSwarmError(deliveryWarn);
      }

      if (emailsSentNow === 0) {
        setSwarmCompletedCount(0);
        if (deliveryWarn) {
          setSwarmActive(false);
          notify(deliveryWarn, "error");
          await loadData();
          return;
        }
        if (extQueue.length > 0) {
          const queueMsg = `0 HR emails sent · ${extQueue.length} external site(s) queued below. Open each site and click "Confirm Submitted" after applying.`;
          setSwarmSummary(queueMsg);
          await loadData();
          const elapsed = Date.now() - startedAt;
          setTimeout(() => {
            setSwarmActive(false);
            notify(queueMsg, "info");
          }, Math.max(1200, 3200 - elapsed));
          return;
        }
        setSwarmActive(false);
        notify(
          data.quotaMessage ||
            data.summary ||
            "0 emails sent & 0 new external jobs queued — check your Gmail settings or plan quota.",
          "info"
        );
        await loadData();
        return;
      }

      setSwarmCompletedCount(emailsSentNow);
      setSwarmSummary(
        data.summary ||
          `Dispatched ${emailsSentNow} verified HR email(s) with ${profile.resume_filename} attached.`
      );
      await loadData();
      const elapsed = Date.now() - startedAt;
      const remainingVisualMs = Math.max(1200, 5200 - elapsed);
      setTimeout(() => {
        setSwarmActive(false);
        notify(
          deliveryWarn ||
            data.summary ||
            `Sent ${emailsSentNow} verified HR email(s) with your resume attached.`,
          deliveryWarn ? "error" : "success"
        );
      }, remainingVisualMs);
    } catch {
      setSwarmActive(false);
      setAutopilotError("Auto-apply request failed");
      setSwarmError("Auto-apply request failed");
      notify("Auto-apply request failed", "error");
    } finally {
      setRunningAutopilot(false);
    }
  }

  async function launchExternalSiteApply(item: {
    applicationId: number;
    jobId: number;
    company: string;
    roleTitle: string;
    applyUrl: string;
    atsPlatform: string;
    coverLetter: string;
  }) {
    if (typeof window !== "undefined") {
      if (item.coverLetter && navigator.clipboard) {
        void navigator.clipboard.writeText(item.coverLetter).catch(() => null);
      }
      window.open(normalizeExternalUrl(item.applyUrl), "_blank", "noopener,noreferrer");
    }
    try {
      let res: Response | null = null;
      if (item.applicationId > 0) {
        res = await fetch("/api/applications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.applicationId, status: "external_opened" }),
        });
      } else if (item.jobId > 0) {
        res = await fetch("/api/applications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobId: item.jobId, status: "external_opened" }),
        });
      }
      if (res && !res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (res.status !== 409) {
          notify(errData.error || "Could not record external site open", "error");
          return;
        }
      }
      setExternalApplyQueue((prev) =>
        prev.filter((q) => q.jobId !== item.jobId && q.applicationId !== item.applicationId)
      );
      notify(
        `Opened ${item.company} (${item.atsPlatform}) & copied cover letter. Click "Confirm Submitted" once you finish applying on their website.`,
        "info"
      );
      await loadData();
    } catch {
      notify("Network error recording external site open", "error");
    }
  }

  async function getResumeForExtension(): Promise<{
    base64: string;
    filename: string;
    contentType: string;
  } | null> {
    if (!profile.resume_filename) return null;
    try {
      const res = await fetch(`/api/student/resume/${user.id}`, { cache: "no-store" });
      if (!res.ok) return null;
      const blob = await res.blob();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
        reader.onerror = () => reject(new Error("Read failed"));
        reader.readAsDataURL(blob);
      });
      if (!base64) return null;
      return {
        base64,
        filename: profile.resume_filename,
        contentType: blob.type || "application/pdf",
      };
    } catch {
      return null;
    }
  }

  function buildExtensionProfilePayload() {
    const li = profile.linkedin_profile;
    return {
      fullName: li?.fullName || profile.full_name || user.full_name || "",
      email: profile.email || user.email || "",
      phone: profile.phone || user.phone || "",
      location:
        (profile.preferred_locations && profile.preferred_locations[0]) ||
        li?.location ||
        user.center ||
        "",
      linkedin: li?.publicUrl || profile.linkedin_url || user.linkedin_url || "",
      github: "",
      portfolio: li?.trailheadOrPortfolioUrl || "",
      college:
        (li?.education && li.education[0]?.degree) ||
        profile.college_branch ||
        user.college_branch ||
        "",
      graduationYear: profile.graduation_year || user.graduation_year || "",
      experience:
        personaForm.years_of_experience ||
        profile.years_of_experience ||
        li?.totalExperience ||
        profile.experience_level ||
        "",
      noticePeriod: personaForm.notice_period || profile.notice_period || "Immediate / 30 Days",
      headline: profile.headline || li?.headline || "",
      skills: (profile.skills || []).join(", "),
      coverLetter: "",
    };
  }

  async function launchBatchExternalSites(count = 3) {
    const batch = externalApplyQueue.slice(0, count);
    if (batch.length === 0) return;

    if (extensionReady && typeof window !== "undefined") {
      const resume = await getResumeForExtension();
      const extProfile = buildExtensionProfilePayload();

      // Record external_opened on server before launching Swarm tabs
      for (const item of batch) {
        try {
          if (item.applicationId > 0) {
            await fetch("/api/applications", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: item.applicationId, status: "external_opened" }),
            });
          } else if (item.jobId > 0) {
            await fetch("/api/applications", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ jobId: item.jobId, status: "external_opened" }),
            });
          }
        } catch {
          // continue
        }
      }

      window.postMessage(
        {
          source: "applypulse-webapp",
          type: "APPLYPULSE_SWARM_LAUNCH",
          requestId: Date.now(),
          profile: extProfile,
          resume,
          jobs: batch,
        },
        window.location.origin
      );

      setExternalApplyQueue((prev) =>
        prev.filter((q) => !batch.some((b) => b.jobId === q.jobId))
      );
      notify(
        `⚡ Swarm Extension launched ${batch.length} external site(s) — auto-filling forms & attaching ${
          resume ? resume.filename : "resume"
        }! Click "✓ Confirm Submitted" in each tab after submitting.`,
        "success"
      );
      await loadData();
      return;
    }

    for (const item of batch) {
      await launchExternalSiteApply(item);
    }
  }

  async function openExternalApplyCockpit(item: {
    applicationId: number;
    jobId: number;
    company: string;
    roleTitle: string;
    applyUrl: string;
    atsPlatform?: string;
    coverLetter?: string;
  }) {
    setCockpitItem(item);
    setCockpitLoading(true);
    setCockpitData(null);

    // Record external_opened without inflating verified submitted counts
    try {
      if (item.applicationId > 0) {
        const openRes = await fetch("/api/applications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: item.applicationId,
            jobId: item.jobId,
            company: item.company,
            roleTitle: item.roleTitle,
            applyUrl: item.applyUrl,
            status: "external_opened",
          }),
        });
        if (openRes.ok) {
          const openData = await openRes.json().catch(() => ({}));
          if (openData.id) {
            setCockpitItem((prev) => (prev ? { ...prev, applicationId: Number(openData.id) } : prev));
          }
        }
      } else if (item.jobId > 0) {
        const openRes = await fetch("/api/applications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jobId: item.jobId,
            company: item.company,
            roleTitle: item.roleTitle,
            applyUrl: item.applyUrl,
            status: "external_opened",
          }),
        });
        if (openRes.ok) {
          const openData = await openRes.json().catch(() => ({}));
          if (openData.id) {
            setCockpitItem((prev) => (prev ? { ...prev, applicationId: Number(openData.id) } : prev));
          }
        }
      }
    } catch {
      // non-fatal
    }

    try {
      const res = await fetch("/api/student/external-prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: item.jobId,
          applicationId: item.applicationId,
          applyUrl: item.applyUrl,
          company: item.company,
          roleTitle: item.roleTitle,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        if (typeof data.applyUrl === "string" && data.applyUrl.trim()) {
          const resolvedUrl = data.applyUrl.trim();
          setCockpitItem((prev) =>
            prev
              ? {
                  ...prev,
                  applyUrl: resolvedUrl,
                  atsPlatform: data.atsPlatform || prev.atsPlatform,
                }
              : prev
          );
        }
        setCockpitData({
          atsPlatform: data.atsPlatform || item.atsPlatform || "External Career Site",
          resumeFilename: data.resumeFilename || profile.resume_filename || "",
          resumeDownloadUrl: data.resumeDownloadUrl || `/api/student/resume/${user.id}`,
          coreFields: Array.isArray(data.coreFields) ? data.coreFields : [],
          questions: Array.isArray(data.questions) ? data.questions : [],
          coverLetter: data.coverLetter || item.coverLetter || "",
        });
      } else {
        notify(
          data?.error || "Could not load full application details — showing fallback profile fields.",
          "error"
        );
        throw new Error(data?.error || "external-prepare failed");
      }
    } catch {
      // fallback minimal cockpit
      setCockpitData({
        atsPlatform: item.atsPlatform || "External Career Site",
        resumeFilename: profile.resume_filename || "",
        resumeDownloadUrl: `/api/student/resume/${user.id}`,
        coreFields: [
          { key: "fullName", label: "Full Name", value: profile.full_name || user.full_name || "" },
          { key: "email", label: "Email Address", value: profile.email || user.email || "" },
          { key: "phone", label: "Phone Number", value: profile.phone || user.phone || "" },
          { key: "linkedin", label: "LinkedIn Profile", value: profile.linkedin_url || user.linkedin_url || "" },
        ].filter((f) => Boolean(f.value)),
        questions: [],
        coverLetter: item.coverLetter || "",
      });
    } finally {
      setCockpitLoading(false);
    }
    void loadData(false);
  }

  function openDockedExternalWindow(url: string) {
    if (typeof window === "undefined" || !url) return;
    if (extensionReady && cockpitItem) {
      void (async () => {
        const resume = await getResumeForExtension();
        const extProfile = buildExtensionProfilePayload();
        window.postMessage(
          {
            source: "applypulse-webapp",
            type: "APPLYPULSE_SWARM_LAUNCH",
            requestId: Date.now(),
            skipTabCreate: true,
            profile: extProfile,
            resume,
            jobs: [
              {
                ...cockpitItem,
                coverLetter: cockpitData?.coverLetter || cockpitItem.coverLetter || "",
              },
            ],
          },
          window.location.origin
        );
      })();
    }
    const w = Math.max(520, Math.floor((window.screen?.availWidth || 1280) * 0.5));
    const h = Math.max(640, window.screen?.availHeight || 820);
    const left = Math.max(0, (window.screen?.availWidth || 1280) - w);
    window.open(
      normalizeExternalUrl(url),
      "applypulse_external_form",
      `popup=yes,width=${w},height=${h},left=${left},top=0,resizable=yes,scrollbars=yes`
    );
  }

  function copyCockpitValue(key: string, value: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard && value) {
      void navigator.clipboard.writeText(value).catch(() => null);
      setCopiedCockpitKey(key);
      setTimeout(() => setCopiedCockpitKey((prev) => (prev === key ? null : prev)), 1800);
    }
  }

  async function confirmCockpitSubmitted() {
    if (!cockpitItem) return;
    setCockpitConfirmBusy(true);
    try {
      const res = await fetch("/api/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: cockpitItem.applicationId > 0 ? cockpitItem.applicationId : undefined,
          jobId: cockpitItem.jobId > 0 ? cockpitItem.jobId : undefined,
          company: cockpitItem.company,
          roleTitle: cockpitItem.roleTitle,
          applyUrl: cockpitItem.applyUrl,
          status: "applied",
          confirmExternalSubmission: true,
        }),
      });
      if (res.ok) {
        notify(`✓ Confirmed submission for ${cockpitItem.company}!`, "success");
        setExternalApplyQueue((prev) =>
          prev.filter(
            (q) => q.jobId !== cockpitItem.jobId && q.applicationId !== cockpitItem.applicationId
          )
        );
        setCockpitItem(null);
        setCockpitData(null);
        await loadData();
      } else {
        const err = await res.json().catch(() => ({}));
        notify(err.error || "Could not confirm submission", "error");
      }
    } catch {
      notify("Network error confirming submission. Please try again.", "error");
    } finally {
      setCockpitConfirmBusy(false);
    }
  }

  async function handleConfirmExternalSubmitted() {
    if (!confirmingExternalApp) return;
    setConfirmingExternalBusy(true);
    try {
      const res = await fetch("/api/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: confirmingExternalApp.id > 0 ? confirmingExternalApp.id : undefined,
          jobId: confirmingExternalApp.jobId || undefined,
          company: confirmingExternalApp.company,
          roleTitle: confirmingExternalApp.role_title,
          applyUrl: confirmingExternalApp.apply_url,
          status: "applied",
          confirmExternalSubmission: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(
          `Confirmed submission for ${confirmingExternalApp.company} (${confirmingExternalApp.role_title})!`,
          "success"
        );
        setConfirmingExternalApp(null);
        await loadData();
      } else {
        notify(data.error || "Could not confirm external submission", "error");
      }
    } catch {
      notify("Network error confirming external submission", "error");
    } finally {
      setConfirmingExternalBusy(false);
    }
  }

  async function handleReturnExternalToQueue(appId: number, company: string) {
    try {
      const res = await fetch("/api/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: appId, status: "queued" }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(`Returned ${company} to 1-Click Queue without counting as submitted.`, "info");
        await loadData();
      } else {
        notify(data.error || "Could not return application to queue", "error");
      }
    } catch {
      notify("Network error updating application", "error");
    }
  }

  async function handleSyncJobs() {
    setSyncingJobs(true);
    try {
      const res = await fetch("/api/jobs/sync", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const activeSources = Object.entries(data.sources || {})
          .filter(([, count]) => Number(count) > 0)
          .slice(0, 8)
          .map(([k, v]) => `${getPlatformLabel(k)}: ${v}`)
          .join(", ");
        notify(
          data.added > 0
            ? `Synced ${data.added} live job(s) across ${JOB_PLATFORMS.length}+ websites (${activeSources})`
            : `All ${JOB_PLATFORMS.length} job websites are already up to date!`,
          "success"
        );
        await loadData();
      } else {
        notify(data.error || "Failed to sync jobs", "error");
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
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(`Imported ${data.imported} HR contact(s) from ${data.filename}`, "success");
        await loadData();
      } else {
        notify(data.error || "Excel import failed", "error");
      }
    } catch {
      notify("Network error importing HR contacts", "error");
    } finally {
      setUploadingExcel(false);
      e.target.value = "";
    }
  }

  function hasStrictWordToken(haystack: string, needle: string): boolean {
    const trimmed = (needle || "").trim();
    if (!trimmed) return false;
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?:^|[^a-zA-Z0-9])${escaped}(?=$|[^a-zA-Z0-9])`, "i");
    return re.test(haystack);
  }

  const synthesizeCoverLetterForTarget = useCallback(
    (
      target: {
        company: string;
        roleTitle: string;
        jobDescription?: string;
        jobTags?: string[];
        companyType?: string;
        hrNotes?: string;
      },
      style: CoverLetterTone = "executive"
    ) => {
    const li = profile.linkedin_profile;
    const resolvedName = (li?.fullName || profile.full_name || user.full_name || "Candidate").trim();
    const cleanLiUrl = li?.publicUrl || profile.linkedin_url || user.linkedin_url || "";
    const cleanNaukriUrl = profile.naukri_url || user.naukri_url || "";
    const cleanPortfolioUrl = li?.trailheadOrPortfolioUrl || "";
    const cleanPhone = profile.phone || user.phone || "";
    const cleanEmail = profile.email || user.email || "";

    // Verify resume_text belongs to this student before extracting bullets/skills from it
    const rawResume = (resumeTextExcerpt || profile.resume_text || "").trim();
    const identityTokens = [
      ...resolvedName.toLowerCase().split(/\s+/),
      ...(profile.full_name || "").toLowerCase().split(/\s+/),
      cleanEmail.split("@")[0]?.toLowerCase() || "",
    ].filter((t) => t.length >= 3 && !["student", "user", "test", "demo"].includes(t));
    const resumeMatchesIdentity =
      rawResume.length > 30 &&
      (identityTokens.length === 0 ||
        identityTokens.some((tok) => rawResume.toLowerCase().includes(tok)));
    const safeResume = resumeMatchesIdentity ? rawResume : "";

    const liExpText = (li?.experience || [])
      .map((e) => `${e.title} ${e.company} ${(e.highlights || []).join(" ")}`)
      .join("\n");
    const candidateEvidenceCorpus = [
      profile.headline,
      li?.headline || "",
      li?.about || "",
      liExpText,
      safeResume,
    ].join("\n");

    const DOMAIN_CATALOG: Record<
      "salesforce" | "fullstack" | "backend_cloud" | "data_ai" | "qa_devops",
      { canonical: string; aliases: string[] }[]
    > = {
      salesforce: [
        { canonical: "Salesforce", aliases: ["Salesforce", "SFDC", "Salesforce CRM"] },
        { canonical: "Apex", aliases: ["Apex", "Batch Apex", "Triggers & Batch Apex"] },
        {
          canonical: "Lightning Web Components (LWC)",
          aliases: ["LWC", "Lightning Web Components", "Aura"],
        },
        {
          canonical: "Salesforce Flows",
          aliases: ["Salesforce Flows", "Record-Triggered Flows", "Flows"],
        },
        { canonical: "SOQL & SOSL", aliases: ["SOQL", "SOSL", "SOQL & SOSL"] },
        {
          canonical: "Field Service Lightning (FSL)",
          aliases: ["Field Service Lightning", "FSL"],
        },
        { canonical: "Sales Cloud", aliases: ["Sales Cloud"] },
        { canonical: "Service Cloud", aliases: ["Service Cloud"] },
        { canonical: "Experience Cloud", aliases: ["Experience Cloud", "Community Cloud"] },
        { canonical: "REST & SOAP APIs", aliases: ["REST API", "SOAP API", "REST & SOAP"] },
        { canonical: "Copado / CI-CD", aliases: ["Copado", "Gearset", "SFDX"] },
      ],
      fullstack: [
        { canonical: "React.js", aliases: ["React", "React.js", "ReactJS"] },
        { canonical: "Next.js", aliases: ["Next.js", "NextJS"] },
        { canonical: "TypeScript", aliases: ["TypeScript"] },
        { canonical: "JavaScript (ES6+)", aliases: ["JavaScript", "ES6"] },
        { canonical: "Node.js", aliases: ["Node.js", "NodeJS"] },
        { canonical: "Express.js", aliases: ["Express", "Express.js"] },
        { canonical: "HTML5 & CSS3", aliases: ["HTML5", "CSS3", "HTML", "CSS"] },
        { canonical: "Tailwind CSS", aliases: ["Tailwind", "Tailwind CSS"] },
        { canonical: "GraphQL", aliases: ["GraphQL"] },
      ],
      backend_cloud: [
        { canonical: "Java", aliases: ["Java"] },
        { canonical: "Spring Boot", aliases: ["Spring Boot", "Spring"] },
        { canonical: "Python", aliases: ["Python"] },
        { canonical: "FastAPI", aliases: ["FastAPI"] },
        { canonical: "Django", aliases: ["Django"] },
        { canonical: "AWS", aliases: ["AWS", "Amazon Web Services"] },
        { canonical: "Docker", aliases: ["Docker"] },
        { canonical: "Kubernetes", aliases: ["Kubernetes", "K8s"] },
        { canonical: "Microservices", aliases: ["Microservices"] },
        { canonical: "Git & GitHub", aliases: ["Git", "GitHub"] },
        { canonical: "CI/CD Pipelines", aliases: ["CI/CD", "GitHub Actions", "Jenkins"] },
      ],
      data_ai: [
        { canonical: "SQL", aliases: ["SQL"] },
        { canonical: "PostgreSQL", aliases: ["PostgreSQL", "Postgres"] },
        { canonical: "MySQL", aliases: ["MySQL"] },
        { canonical: "MongoDB", aliases: ["MongoDB"] },
        { canonical: "Power BI", aliases: ["Power BI", "Tableau"] },
        { canonical: "Pandas", aliases: ["Pandas", "NumPy"] },
        { canonical: "Machine Learning", aliases: ["Machine Learning", "PyTorch", "TensorFlow"] },
      ],
      qa_devops: [
        { canonical: "Selenium", aliases: ["Selenium"] },
        { canonical: "Playwright", aliases: ["Playwright", "Cypress"] },
      ],
    };

    const inventoryMap = new Map<string, { label: string; domain?: string }>();
    const addSkill = (raw: string, domain?: string) => {
      const cleaned = (raw || "").trim();
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (!inventoryMap.has(key)) {
        inventoryMap.set(key, { label: cleaned, domain });
      }
    };

    for (const sk of [...(profile.skills || []), ...(li?.topSkills || [])]) {
      let inferredDomain: string | undefined;
      for (const [dom, items] of Object.entries(DOMAIN_CATALOG)) {
        if (
          items.some(
            (it) =>
              it.canonical.toLowerCase() === sk.trim().toLowerCase() ||
              it.aliases.some((a) => a.toLowerCase() === sk.trim().toLowerCase())
          )
        ) {
          inferredDomain = dom;
          break;
        }
      }
      addSkill(sk, inferredDomain);
    }

    for (const [dom, items] of Object.entries(DOMAIN_CATALOG)) {
      for (const item of items) {
        if (item.aliases.some((al) => hasStrictWordToken(candidateEvidenceCorpus, al))) {
          addSkill(item.canonical, dom);
        }
      }
    }

    const targetCorpus = [
      target.roleTitle,
      target.company,
      target.jobDescription || "",
      (target.jobTags || []).join(" "),
      target.companyType || "",
      target.hrNotes || "",
    ].join(" ");

    let targetDomain: string | null = null;
    let bestDomainHits = 0;
    for (const [dom, items] of Object.entries(DOMAIN_CATALOG)) {
      const hits = items.filter((it) =>
        it.aliases.some((al) => hasStrictWordToken(targetCorpus, al))
      ).length;
      if (hits > bestDomainHits) {
        bestDomainHits = hits;
        targetDomain = dom;
      }
    }
    if (!targetDomain) {
      if (/\bsalesforce|sfdc|apex|lwc|crm\b/i.test(targetCorpus)) targetDomain = "salesforce";
      else if (/\breact|frontend|full.?stack|next\.?js|ui\b/i.test(targetCorpus))
        targetDomain = "fullstack";
      else if (/\bdata|sql|analyst|ml|ai|bi\b/i.test(targetCorpus)) targetDomain = "data_ai";
      else if (/\bqa|sdet|test|automation\b/i.test(targetCorpus)) targetDomain = "qa_devops";
      else if (/\bbackend|java|python|cloud|devops|software\b/i.test(targetCorpus))
        targetDomain = "backend_cloud";
    }

    const jdMatchedTech: string[] = [];
    const domainRelevantTech: string[] = [];
    const fallbackTech: string[] = [];

    for (const { label, domain } of inventoryMap.values()) {
      const baseToken = label.replace(/\s*\([^)]*\)/g, "").trim();
      const matchesTarget =
        hasStrictWordToken(targetCorpus, label) ||
        (baseToken.length >= 2 && hasStrictWordToken(targetCorpus, baseToken)) ||
        (target.jobTags || []).some((t) => hasStrictWordToken(t, baseToken));
      if (matchesTarget) {
        jdMatchedTech.push(label);
      } else if (targetDomain && domain === targetDomain) {
        domainRelevantTech.push(label);
      } else {
        fallbackTech.push(label);
      }
    }

    const relevantTech: string[] = [];
    const pushUnique = (arr: string[]) => {
      for (const item of arr) {
        const norm = item.replace(/\s*\([^)]*\)/g, "").toLowerCase();
        if (
          relevantTech.length < 8 &&
          !relevantTech.some((existing) => existing.replace(/\s*\([^)]*\)/g, "").toLowerCase() === norm)
        ) {
          relevantTech.push(item);
        }
      }
    };
    pushUnique(jdMatchedTech);
    pushUnique(domainRelevantTech);
    if (relevantTech.length < 5) {
      pushUnique(fallbackTech);
    }
    if (relevantTech.length === 0) {
      relevantTech.push("Software Engineering", "Problem Solving", "REST APIs", "SQL");
    }

    // Seniority resolution (prefer user-entered/parsed years_of_experience or LinkedIn totalExperience over stale Fresher)
    const expMatch = `${personaForm.years_of_experience || ""} ${profile.years_of_experience || ""} ${li?.totalExperience || ""} ${profile.experience_level || ""} ${
      li?.headline || profile.headline || ""
    }`.match(/(\d+\+?\s*(?:years?|yrs?))/i);
    const senioritySummary =
      personaForm.years_of_experience?.trim() ||
      profile.years_of_experience?.trim() ||
      li?.totalExperience?.trim() ||
      (expMatch ? `${expMatch[1]} of professional experience` : "") ||
      (li?.experience && li.experience.length > 0
        ? `${li.experience.length}+ professional engineering roles`
        : profile.experience_level || "Entry-Level Software Engineering");
    const shortSeniority = senioritySummary
      .replace(/\s*of professional experience/i, "")
      .replace(/\s*Experience$/i, " Exp")
      .trim();

    const cleanHeadline = (
      li?.headline ||
      profile.headline ||
      `${target.roleTitle || "Software Engineer"}`
    )
      .split("|")[0]
      .trim();

    // LinkedIn companies & best experience/resume achievement bullets
    const expRoles = li?.experience || [];
    const linkedinCompanies = Array.from(
      new Set(expRoles.map((e) => e.company).filter(Boolean))
    );
    const rawHighlights: string[] = [];
    for (const exp of expRoles) {
      for (const hl of exp.highlights || []) {
        const trimmed = hl.trim().replace(/^[•\-*]\s*/, "");
        if (trimmed.length >= 25) rawHighlights.push(trimmed);
      }
    }
    if (safeResume) {
      const resumeLines = safeResume
        .split(/\r?\n/)
        .map((l) => l.trim().replace(/^[•\-*▪◦]\s*/, ""))
        .filter(
          (l) =>
            l.length >= 45 &&
            l.length <= 190 &&
            !/\|/.test(l) &&
            (/\b(architected|built|developed|automated|integrated|reduced|improved|deployed|engineered|designed|implemented|optimized|delivered|led|configured|migrated)\b/i.test(
              l
            ) ||
              /\b(\d+%|\d+\+|apis?|lwc|apex|react|microservices|production)\b/i.test(l))
        );
      for (const rl of resumeLines) {
        if (
          !rawHighlights.some(
            (existing) => existing.slice(0, 32).toLowerCase() === rl.slice(0, 32).toLowerCase()
          )
        ) {
          rawHighlights.push(rl);
        }
      }
    }

    const scoredHighlights = rawHighlights
      .filter((hl) => !/\|/.test(hl))
      .map((hl) => {
        const score = relevantTech.filter((t) =>
          hasStrictWordToken(hl, t.replace(/\s*\([^)]*\)/g, ""))
        ).length;
        return { hl, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, style === "concise" ? 2 : 3)
      .map((x) => x.hl);

    const certs = (li?.certifications || []).map((c) => c.name).filter(Boolean);
    const eduSummary =
      li?.education && li.education.length > 0
        ? `${li.education[0].degree} (${li.education[0].school}${
            li.education[0].year ? `, ${li.education[0].year}` : ""
          })`
        : user.college_branch
          ? `${user.college_branch}${user.graduation_year ? ` (${user.graduation_year})` : ""}`
          : "";

    const roleName = target.roleTitle || "Software Engineer";
    const companyName = target.company || "Hiring Team";
    const subject = `Application for ${roleName} at ${companyName} — ${resolvedName} (${shortSeniority} | ${relevantTech
      .slice(0, 3)
      .join(", ")})`;

    // Signature block
    const sigLines = [
      resolvedName,
      cleanPhone ? `Phone: ${cleanPhone}` : "",
      cleanEmail ? `Email: ${cleanEmail}` : "",
      cleanLiUrl ? `LinkedIn: ${cleanLiUrl}` : "",
      cleanPortfolioUrl ? `Trailhead / Portfolio: ${cleanPortfolioUrl}` : "",
      cleanNaukriUrl ? `Naukri: ${cleanNaukriUrl}` : "",
    ].filter(Boolean);

    // Check if user intentionally customized email_body_template away from the default 3-line boilerplate
    const rawTpl = (profile.email_body_template || "").trim();
    const isBoilerplateTpl =
      !rawTpl ||
      /I am \{\{student_name\}\}(?:,\s*a \{\{experience_level\}\} candidate|\s+applying for)/i.test(
        rawTpl
      );

    const cleanJd = (target.jobDescription || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const jdSentences = cleanJd
      .split(/(?<=[.!?])\s+|\s*•\s*|\s*-\s+(?=[A-Z])/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 28 && s.length <= 180);
    const jdActionSentence = jdSentences.find(
      (s) =>
        /\b(build|building|design|designing|develop|developing|scale|scaling|own|owning|lead|leading|architect|maintain|integrate|integrating|deliver|delivering|collaborate|ship|shipping|automate|automating|optimize|optimizing|manage|managing)\b/i.test(
          s
        ) && !/^(about us|who we are|equal opportunity|benefits|salary|location|apply now)/i.test(s)
    );
    const jdTrimmedPhrase = jdActionSentence
      ? jdActionSentence
          .replace(
            /^(we are looking for (?:a|an) [^,]+ to |looking for someone to |you will |responsibilities include |the ideal candidate will )/i,
            ""
          )
          .replace(/[.!?]+$/, "")
          .trim()
      : "";
    const jdStackList = (jdMatchedTech.length > 0 ? jdMatchedTech : target.jobTags || []).slice(0, 4);
    const jdHookClause =
      jdTrimmedPhrase.length >= 20 && jdTrimmedPhrase.length <= 140
        ? `—especially the focus on ${jdTrimmedPhrase.charAt(0).toLowerCase() + jdTrimmedPhrase.slice(1)}`
        : jdStackList.length > 0
          ? `—especially around ${jdStackList.join(", ")}`
          : `—especially the ${roleName} work your team is focused on`;
    const jdAskPhrase =
      jdTrimmedPhrase.length >= 20 && jdTrimmedPhrase.length <= 140
        ? jdTrimmedPhrase.charAt(0).toLowerCase() + jdTrimmedPhrase.slice(1)
        : jdStackList.length > 0
          ? `work across ${jdStackList.join(", ")} and ship reliable production features`
          : `step in and contribute to your ${roleName} roadmap`;

    const companyPossessive = /s$/i.test(companyName.trim())
      ? `${companyName.trim()}'`
      : `${companyName.trim()}'s`;
    const latestRoleDisplay =
      expRoles.length > 0
        ? expRoles[0].title.toLowerCase().includes(expRoles[0].company.toLowerCase())
          ? expRoles[0].title
          : `${expRoles[0].title} at ${expRoles[0].company}`
        : "";
    const naturalRoleLine = latestRoleDisplay
      ? `Most recently as ${latestRoleDisplay}`
      : eduSummary
        ? `Coming from a ${eduSummary} background`
        : `As a ${cleanHeadline}`;

    let body = "";
    if (!isBoilerplateTpl) {
      body = rawTpl
        .replaceAll("{{student_name}}", resolvedName)
        .replaceAll("{{company}}", companyName)
        .replaceAll("{{role}}", roleName)
        .replaceAll("{{skills}}", relevantTech.slice(0, 6).join(", "))
        .replaceAll("{{relevant_tech}}", relevantTech.join(" · "))
        .replaceAll("{{experience_level}}", senioritySummary)
        .replaceAll("{{linkedin_companies}}", linkedinCompanies.join(", "))
        .replaceAll(
          "{{experience_highlights}}",
          scoredHighlights.map((h) => `• ${h}`).join("\n")
        )
        .replaceAll("{{certifications}}", certs.join(", "))
        .replaceAll("{{education}}", eduSummary)
        .replaceAll("{{linkedin_url}}", cleanLiUrl || "Available on request")
        .replaceAll("{{naukri_url}}", cleanNaukriUrl || "Available on request")
        .replaceAll("{{phone}}", cleanPhone || "Available on request");
    } else if (style === "concise") {
      const bulletsBlock =
        scoredHighlights.length > 0
          ? `\n\n${scoredHighlights.map((b) => `• ${b}`).join("\n")}`
          : "";
      const certLine =
        certs.length > 0 ? ` I also hold ${certs.slice(0, 2).join(" and ")}.` : "";
      body = `Hi ${companyName} Hiring Team,\n\nI came across your ${roleName} opening${jdHookClause}, and I'd love to be considered. ${naturalRoleLine} (${senioritySummary}), I've been working hands-on with ${relevantTech
        .slice(0, 5)
        .join(", ")}—which maps directly to what your JD is asking for.${bulletsBlock}\n\nI've attached my resume below.${certLine} Would you be open to a quick 15-minute chat this week to see if I'd be a good fit for ${companyName}?\n\nThanks so much,\n${sigLines.join("\n")}`;
    } else if (style === "technical") {
      const tenureIntro =
        expRoles.length > 0
          ? `${naturalRoleLine}, here's how my day-to-day work lines up with what you need for ${roleName}:`
          : `Grounded in ${eduSummary || "computer science & engineering"} and hands-on project builds, here's what I've shipped that aligns with your JD:`;
      const bullets =
        scoredHighlights.length > 0
          ? `\n${scoredHighlights.map((b) => `• ${b}`).join("\n")}`
          : "";
      const stackMatrix = `Core stack matching your JD: ${relevantTech.slice(0, 6).join(", ")}.${
        certs.length > 0 ? `\nCertifications: ${certs.slice(0, 4).join(", ")}` : ""
      }${eduSummary ? `\nEducation: ${eduSummary}` : ""}`;
      body = `Hi ${companyName} Engineering & Hiring Team,\n\nReading through your ${roleName} job description, it looks like you're looking for someone who can ${jdAskPhrase}. With ${senioritySummary} as a ${cleanHeadline}, that's exactly the kind of work I enjoy doing.\n\n${tenureIntro}${bullets}\n\n${stackMatrix}\n\nMy resume is attached—if my background looks relevant to ${companyPossessive} roadmap, I'd be glad to walk through my work on a quick call.\n\nBest,\n${sigLines.join("\n")}`;
    } else {
      const careerPara =
        expRoles.length > 0
          ? `${naturalRoleLine}, I've spent my time solving problems very similar to what's outlined in your ${roleName} JD:${
              scoredHighlights.length > 0
                ? `\n${scoredHighlights.map((b) => `• ${b}`).join("\n")}`
                : ""
            }`
          : `Through my ${eduSummary || "engineering studies"} and hands-on builds, I've focused on the exact skills your ${roleName} JD highlights:${
              scoredHighlights.length > 0
                ? `\n${scoredHighlights.map((b) => `• ${b}`).join("\n")}`
                : ""
            }`;
      const credsParts = [
        `Skills matching this role: ${relevantTech.slice(0, 7).join(", ")}.`,
        certs.length > 0 ? `Certifications: ${certs.slice(0, 4).join(", ")}.` : "",
        eduSummary && expRoles.length > 0 ? `Education: ${eduSummary}.` : "",
      ].filter(Boolean);
      body = `Hi ${companyName} Hiring Team,\n\nI'm reaching out regarding the ${roleName} role at ${companyName}${jdHookClause}. With ${senioritySummary} as a ${cleanHeadline} working across ${relevantTech
        .slice(0, 5)
        .join(", ")}, I'd love to bring that hands-on experience to your team.\n\n${careerPara}\n\n${credsParts.join(
        "\n"
      )}\n\nI've attached my resume for a closer look. Would love to connect for a quick chat about how I can help ${companyPossessive} team hit the ground running.\n\nWarm regards,\n${sigLines.join("\n")}`;
    }

    return {
      subject,
      body,
      relevantTech,
      jdMatchedTech,
      linkedinCompanies,
      hasResumeEvidence: Boolean(safeResume),
      hasLinkedInEvidence: expRoles.length > 0 || certs.length > 0,
    };
  }, [profile, user, resumeTextExcerpt]);

  function openHrModal(contact: HrContact, toneOverride?: CoverLetterTone) {
    const chosenTone = toneOverride ?? hrCoverStyle;
    setHrCoverStyle(chosenTone);
    setHrModalError(null);
    const generated = synthesizeCoverLetterForTarget(
      {
        company: contact.company,
        roleTitle:
          contact.suggested_role ||
          profile.target_roles[0] ||
          profile.linkedin_profile?.openToRoles?.[0] ||
          "Software Engineer",
        companyType: contact.company_type,
        hrNotes: contact.notes,
        jobTags: contact.matched_skills,
      },
      chosenTone
    );
    setEmailSubject(generated.subject);
    setEmailBody(generated.body);
    setSelectedContact(contact);
  }

  async function handleSendDirectHrEmail() {
    if (!selectedContact) return;
    setHrModalError(null);

    if (!hasUploadedResume) {
      const msg = "Please upload your resume (PDF/DOCX) in Settings before sending HR emails.";
      setHrModalError(msg);
      notify(msg, "error");
      return;
    }

    if (!emailReady) {
      const msg = "Please connect your Gmail App Password or Google OAuth first to send real emails.";
      setHrModalError(msg);
      notify(msg, "error");
      return;
    }

    setSendingEmail(true);
    try {
      const res = await fetch("/api/hr-contacts/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: selectedContact.id,
          customSubject: emailSubject,
          customBody: emailBody,
        }),
      });
      const data = await res.json().catch(() => ({}));
      const sentCount = typeof data.sentCount === "number" ? data.sentCount : res.ok && data.ok !== false ? 1 : 0;
      if (res.ok && data.ok !== false && sentCount > 0) {
        notify(
          `Sent to ${selectedContact.company}: ${data.info || "Email delivered with your resume attached."}`,
          "success"
        );
        setSelectedContact(null);
        setHrModalError(null);
        await loadData();
      } else {
        if (res.status === 402 || data.quotaReached) {
          setQuotaUpgradeBanner({
            message:
              data.error ||
              "Direct HR Outreach monthly quota reached! Upgrade to ₹1,500 Pro or ₹2,500 Everything Unlimited.",
            suggestedUpgrade: data.suggestedUpgrade || "ultimate_2500",
          });
          setSelectedContact(null);
          notify(data.error || "Direct HR Outreach monthly quota reached!", "error");
          return;
        }
        const errMsg = String(
          data.error || data.info || "Could not send email. Please check your resume and Gmail connection."
        );
        setHrModalError(errMsg);
        notify(errMsg, "error");
      }
    } catch {
      const errMsg = "Network error sending HR email. Please try again.";
      setHrModalError(errMsg);
      notify(errMsg, "error");
    } finally {
      setSendingEmail(false);
    }
  }

  async function handleDraftAiReply(
    msg: InboxMessageItem,
    tone: "accept" | "availability" | "negotiate"
  ) {
    setAiReplyTone(tone);
    setDraftingAiReply(true);
    try {
      const res = await fetch("/api/student/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "draft_ai_reply",
          id: msg.id,
          messageId: msg.id,
          tone,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.draft) {
        setAiReplyDraft({
          forMessageId: msg.id,
          subject:
            data.draft.subject ||
            (msg.subject.startsWith("Re:") ? msg.subject : `Re: ${msg.subject}`),
          body: data.draft.body || "",
          toneLabel: data.draft.toneLabel,
          quickTips: Array.isArray(data.draft.quickTips) ? data.draft.quickTips : [],
        });
        notify("✨ Generated tailored AI Smart Reply!", "success");
      } else {
        notify(data.error || "Could not generate AI reply draft", "error");
      }
    } catch {
      notify("Network error generating AI reply draft", "error");
    } finally {
      setDraftingAiReply(false);
    }
  }

  async function handleSendAiReply(msg: InboxMessageItem) {
    if (!aiReplyDraft || !aiReplyDraft.body.trim()) return;
    setSendingAiReply(true);
    try {
      const res = await fetch("/api/student/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_reply",
          id: msg.id,
          messageId: msg.id,
          subject: aiReplyDraft.subject,
          body: aiReplyDraft.body,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok !== false) {
        notify(
          data.message ||
            (data.sentLive
              ? `Sent live Gmail reply to ${msg.company || msg.from_email}!`
              : `Saved & logged reply for ${msg.company || msg.from_email}!`),
          "success"
        );
        await loadData();
      } else {
        notify(data.error || data.message || "Could not send reply", "error");
      }
    } catch {
      notify("Could not send reply due to network error", "error");
    } finally {
      setSendingAiReply(false);
    }
  }

  async function handleDownloadIcs(msg: InboxMessageItem) {
    setDownloadingIcs(true);
    try {
      const res = await fetch("/api/student/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "download_ics",
          id: msg.id,
          messageId: msg.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.icsContent) {
        const blob = new Blob([data.icsContent], { type: "text/calendar;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download =
          data.filename ||
          `interview-${(msg.company || "invite").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        notify("📅 Downloaded .ics interview calendar invite!", "success");
      } else {
        notify(data.error || "Could not generate .ics calendar file", "error");
      }
    } catch {
      notify("Network error generating .ics calendar file", "error");
    } finally {
      setDownloadingIcs(false);
    }
  }

  async function handleJobApply(job: JobItem, status: "applied" | "queued" | "external_opened") {
    if (job.source === "campus_drive" && status === "applied" && !hasUploadedResume) {
      notify(
        "Please upload your resume (PDF/DOCX) in Settings before applying to Campus Drives.",
        "error"
      );
      return;
    }
    const effectiveStatus =
      job.source !== "campus_drive" && status === "applied" ? "external_opened" : status;
    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: job.id, status: effectiveStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(
          job.source === "campus_drive" && effectiveStatus === "applied"
            ? `Applied directly to ${job.company} (${job.title}) with your resume!`
            : effectiveStatus === "external_opened"
              ? `Marked ${job.company} as opened. Confirm submission after applying on their website.`
              : `Saved ${job.title} to your 1-Click Queue`,
          effectiveStatus === "applied" ? "success" : "info"
        );
        await loadData();
      } else {
        notify(data.error || "Could not save application", "error");
      }
    } catch {
      notify("Network error saving application", "error");
    }
  }

  async function handleStatusChange(appId: number, status: string) {
    const targetApp = applications.find((a) => a.id === appId);
    if (
      targetApp &&
      !isVerifiedSubmittedApp(targetApp) &&
      VERIFIED_SUBMITTED_STATUSES.has(status)
    ) {
      setConfirmingExternalApp({
        id: targetApp.id,
        company: targetApp.company,
        role_title: targetApp.role_title,
        apply_url: targetApp.apply_url,
      });
      return;
    }
    try {
      const res = await fetch("/api/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: appId, status }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(`Updated status to ${status}`, "info");
        await loadData();
      } else {
        notify(data.error || "Could not update status", "error");
      }
    } catch {
      notify("Network error updating status", "error");
    }
  }

  function openTrackModal(app: ApplicationItem) {
    setTrackApp(app);
    setTrackForm({
      status:
        app.status === "applied" || app.status === "queued" || app.status === "external_opened"
          ? "replied"
          : app.status,
      hr_replied: true,
      reply_summary: app.reply_summary || "",
      interview_round: app.interview_round || "HR Screening",
      interview_date: app.interview_date || "",
      interview_mode: app.interview_mode || "Google Meet",
      meeting_link: app.meeting_link || "",
      placed_ctc: app.placed_ctc || "",
    });
  }

  async function handleSaveTrackUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!trackApp) return;
    setSavingTrack(true);
    try {
      const res = await fetch("/api/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: trackApp.id, ...trackForm }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(`Saved HR reply / interview update for ${trackApp.company}!`, "success");
        setTrackApp(null);
        await loadData();
      } else if (res.status === 400 && data.code === "CONFIRMATION_REQUIRED") {
        const pendingApp = trackApp;
        setTrackApp(null);
        setConfirmingExternalApp({
          id: pendingApp.id,
          company: pendingApp.company,
          role_title: pendingApp.role_title,
          apply_url: pendingApp.apply_url,
        });
        notify(
          data.error || "Please confirm this application was submitted before logging an HR reply.",
          "info"
        );
      } else {
        notify(data.error || "Failed to save update", "error");
      }
    } catch {
      notify("Network error saving update", "error");
    } finally {
      setSavingTrack(false);
    }
  }

  function buildCoverLetterForJob(job: JobItem, style: CoverLetterTone = jobCoverStyle) {
    return synthesizeCoverLetterForTarget(
      {
        company: job.company,
        roleTitle: job.title,
        jobDescription: job.description,
        jobTags: job.tags,
      },
      style
    ).body;
  }

  async function handleRegeneratePreviewCoverLetter(styleOverride?: CoverLetterTone) {
    if (!previewApp) return;
    const chosenStyle = styleOverride ?? previewCoverStyle;
    setPreviewCoverStyle(chosenStyle);
    setRegeneratingPreview(true);
    try {
      const res = await fetch("/api/student/cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate",
          applicationId: previewApp.id,
          customCompany: previewApp.company,
          customRole: previewApp.role_title,
          customTags: previewApp.matched_skills,
          style: chosenStyle,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.result?.body) {
        setPreviewApp((prev) =>
          prev
            ? {
                ...prev,
                cover_letter: data.result.body,
                email_subject: data.result.subject || prev.email_subject,
                matched_skills:
                  Array.isArray(data.result.relevantTech) && data.result.relevantTech.length > 0
                    ? data.result.relevantTech
                    : prev.matched_skills,
              }
            : null
        );
        notify("🔄 Regenerated cover letter from Resume + LinkedIn!", "success");
      } else {
        const local = synthesizeCoverLetterForTarget(
          {
            company: previewApp.company,
            roleTitle: previewApp.role_title,
            jobTags: previewApp.matched_skills,
          },
          chosenStyle
        );
        setPreviewApp((prev) =>
          prev
            ? {
                ...prev,
                cover_letter: local.body,
                email_subject: local.subject,
                matched_skills: local.relevantTech,
              }
            : null
        );
        notify("🔄 Synthesized fresh Resume + LinkedIn cover letter!", "success");
      }
    } catch {
      const local = synthesizeCoverLetterForTarget(
        {
          company: previewApp.company,
          roleTitle: previewApp.role_title,
          jobTags: previewApp.matched_skills,
        },
        chosenStyle
      );
      setPreviewApp((prev) =>
        prev
          ? {
              ...prev,
              cover_letter: local.body,
              email_subject: local.subject,
              matched_skills: local.relevantTech,
            }
          : null
      );
    } finally {
      setRegeneratingPreview(false);
    }
  }

  async function handleUpgradeAllCoverLetters() {
    setUpgradingAllCovers(true);
    try {
      const res = await fetch("/api/student/cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "regenerate_all_applications" }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        await loadData();
        if (previewApp) {
          await handleRegeneratePreviewCoverLetter(previewCoverStyle);
        }
        const count =
          data.updatedCount ?? data.applicationsUpdated ?? data.updated ?? totalTrackedAppsCount;
        notify(
          `⚡ Upgraded ${count} saved application cover letter(s) with Resume + LinkedIn + JD Tech!`,
          "success"
        );
      } else {
        notify(data.error || "Could not upgrade saved cover letters", "error");
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Network error upgrading cover letters",
        "error"
      );
    } finally {
      setUpgradingAllCovers(false);
    }
  }

  function formatPassoutDisplay(raw?: string): string {
    const val = (raw || "").trim();
    if (!val) return "2026";
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val);
    if (!m) return val;
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const monthIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
    const dayNum = Number(m[3]);
    return `${dayNum} ${months[monthIdx]} ${m[1]}`;
  }

  async function finishOnboarding() {
    const parsedRoles = parseCommaList(targetRolesDraft);
    const parsedLocations = parseCommaList(preferredLocationsDraft);
    const ok = await saveProfilePatch(
      {
        ...formState,
        target_roles: parsedRoles.length > 0 ? parsedRoles : formState.target_roles,
        preferred_locations: parsedLocations,
        graduation_year: personaForm.graduation_year,
        linkedin_connected: Boolean(formState.linkedin_url),
        naukri_connected: Boolean(formState.naukri_url),
        onboarding_completed: true,
      },
      true,
      true
    );
    if (!ok) return;
    setShowOnboarding(false);
    notify("Setup complete! Your student profile is live.", "success");

    // Re-check fresh session/profile state so newly saved resume or SMTP isn't missed by stale closure
    try {
      const meRes = await fetch("/api/auth/me", { cache: "no-store" });
      if (meRes.ok) {
        const meData = await meRes.json().catch(() => null);
        const freshProf = meData?.profile as StudentProfile | undefined;
        const freshHasResume = Boolean(
          freshProf?.resume_filename || freshProf?.resume_path || (freshProf?.resume_text && freshProf.resume_text.trim().length >= 50)
        );
        const freshEmailReady = Boolean(
          (freshProf?.smtp_verified && freshProf?.smtp_user && freshProf?.has_smtp_pass) ||
            freshProf?.google_gmail_connected ||
            meData?.globalSmtpConfigured
        );
        if (freshHasResume && freshEmailReady) {
          await handleRunAutopilot();
        }
      }
    } catch {
      // ignore non-fatal post-onboarding check
    }
  }

  const resumeSkillsKey = `${personaForm.candidate_track}|${profile.resume_filename || ""}|${profile.skills.join(",")}|${profile.target_roles.join(",")}`;
  useEffect(() => {
    setActiveJobId(null);
  }, [resumeSkillsKey]);

  const anyPortalModalOpen = Boolean(
    selectedContact ||
      trackApp ||
      showLogEmailModal ||
      showLinkedInSyncModal ||
      previewApp ||
      cockpitItem ||
      confirmingExternalApp
  );
  useEffect(() => {
    if (!anyPortalModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (confirmingExternalApp) setConfirmingExternalApp(null);
      else if (cockpitItem) setCockpitItem(null);
      else if (previewApp) setPreviewApp(null);
      else if (showLinkedInSyncModal) setShowLinkedInSyncModal(false);
      else if (showLogEmailModal) setShowLogEmailModal(false);
      else if (trackApp) setTrackApp(null);
      else if (selectedContact) setSelectedContact(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    anyPortalModalOpen,
    confirmingExternalApp,
    cockpitItem,
    previewApp,
    showLinkedInSyncModal,
    showLogEmailModal,
    trackApp,
    selectedContact,
  ]);

  const [portalOriginForBookmarklet, setPortalOriginForBookmarklet] = useState("http://localhost:3000");
  useEffect(() => {
    if (typeof window !== "undefined") {
      setPortalOriginForBookmarklet(window.location.origin);
    }
  }, []);

  const categoryPlatformSet =
    jobCategoryTab === "all"
      ? null
      : new Set(JOB_PLATFORMS.filter((p) => p.category === jobCategoryTab).map((p) => p.id));

  const filteredJobs = jobs
    .filter((j) => {
      if (jobSource !== "all") {
        if (j.source !== jobSource) return false;
      } else if (categoryPlatformSet && !categoryPlatformSet.has(j.source)) {
        return false;
      }
      if (onlySkillMatchedJobs) {
        if (j.match_score < 65 && (!j.matched_skills || j.matched_skills.length === 0)) {
          return false;
        }
      }
      if (jobSearch.trim()) {
        const q = jobSearch.toLowerCase();
        return `${j.title} ${j.company} ${j.location} ${j.tags.join(" ")}`.toLowerCase().includes(q);
      }
      return true;
    })
    .sort((a, b) =>
      jobSortBy === "latest"
        ? b.id - a.id
        : b.match_score - a.match_score || b.id - a.id
    );

  const activeJob =
    filteredJobs.find((j) => j.id === activeJobId) || filteredJobs[0] || null;

  const defaultAutoFillCoverLetter = useMemo(
    () =>
      synthesizeCoverLetterForTarget(
        {
          company: "Hiring Team",
          roleTitle:
            profile.target_roles[0] ||
            profile.linkedin_profile?.openToRoles?.[0] ||
            "Software Engineer",
        },
        "concise"
      ).body,
    [synthesizeCoverLetterForTarget, profile.target_roles, profile.linkedin_profile?.openToRoles]
  );

  const activeJobTailoredNote = useMemo(() => {
    if (!activeJob) return null;
    return synthesizeCoverLetterForTarget(
      {
        company: activeJob.company,
        roleTitle: activeJob.title,
        jobDescription: activeJob.description,
        jobTags: activeJob.tags,
      },
      jobCoverStyle
    );
  }, [activeJob, jobCoverStyle, synthesizeCoverLetterForTarget]);

  // ONBOARDING WIZARD (Apple / Stripe Editorial Style)
  if (showOnboarding) {
    return (
      <div className="min-h-screen w-full max-w-[100vw] overflow-x-hidden bg-[#f5f5f7] flex flex-col">
        <nav
          className="navbar navbar-light navbar-editorial sticky-top py-2 w-100 max-w-full"
          aria-label="Onboarding navigation"
        >
          <div className="container-fluid px-3 px-sm-4 px-xl-5 w-full">
            <span className="navbar-brand sakuga-brand d-inline-flex align-items-center gap-2 fw-bold text-nowrap text-dark">
              <ApplyPulseEmblem />
              <span className="tracking-tight" style={{ fontSize: "1.04rem" }}>
                ApplyPulse Setup
              </span>
            </span>
            <button
              type="button"
              onClick={async () => {
                await saveProfilePatch({ onboarding_completed: true }, true);
                setShowOnboarding(false);
              }}
              className="btn btn-sm btn-outline-dark sakuga-btn-outline rounded-pill fw-semibold d-inline-flex align-items-center gap-1.5 text-nowrap"
            >
              <span>Skip to Dashboard</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </nav>

        <main className="flex-1 max-w-4xl w-full mx-auto px-5 py-10 space-y-6">
          <div className="flex items-center justify-between">
            {[
              { n: 1, label: "Upload Resume" },
              { n: 2, label: "Email & Profiles" },
              { n: 3, label: "Preferences" },
            ].map((s) => (
              <div key={s.n} className="flex items-center gap-2">
                <div
                  className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold ${
                    onboardingStep > s.n
                      ? "bg-emerald-600 text-white"
                      : onboardingStep === s.n
                        ? "bg-[#1d1d1f] text-white"
                        : "bg-black/10 text-[#6e6e73]"
                  }`}
                >
                  {onboardingStep > s.n ? <Check className="w-3.5 h-3.5" /> : s.n}
                </div>
                <span
                  className={`text-xs font-semibold ${
                    onboardingStep === s.n ? "text-[#1d1d1f]" : "text-[#6e6e73]"
                  }`}
                >
                  {s.label}
                </span>
              </div>
            ))}
          </div>

          <div className="bento-card rounded-[28px] p-7 sm:p-9 space-y-6">
            {onboardingStep === 1 && (
              <>
                <div>
                  <h2 className="text-xl font-extrabold text-[#1d1d1f]">
                    Step 1: Upload your Resume
                  </h2>
                  <p className="text-xs text-[#6e6e73] mt-1">
                    Stored securely and attached automatically to every HR email and Campus Drive.
                  </p>
                </div>

                <label className="block border-2 border-dashed border-black/15 hover:border-indigo-500 rounded-2xl p-8 text-center transition cursor-pointer bg-[#f5f5f7]">
                  <Upload className="w-8 h-8 text-indigo-600 mx-auto mb-2" />
                  <div className="text-sm font-bold text-[#1d1d1f]">
                    {uploadingResume
                      ? "Parsing & saving resume..."
                      : profile.resume_filename
                        ? `Uploaded: ${profile.resume_filename} (click to replace)`
                        : "Click to upload PDF, DOCX, or TXT resume"}
                  </div>
                  <div className="text-xs text-[#6e6e73] mt-1">
                    Skills &amp; roles are extracted automatically
                  </div>
                  <input
                    type="file"
                    accept=".pdf,.docx,.txt,.md"
                    className="hidden"
                    onChange={handleResumeUpload}
                  />
                </label>

                {formState.skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {formState.skills.map((s) => (
                      <span
                        key={s}
                        className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    onClick={() => setOnboardingStep(2)}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full btn-editorial text-xs font-semibold cursor-pointer"
                  >
                    Continue <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </>
            )}

            {onboardingStep === 2 && (
              <>
                <div>
                  <h2 className="text-xl font-extrabold text-[#1d1d1f]">
                    Step 2: Connect Gmail &amp; Job Profiles
                  </h2>
                  <p className="text-xs text-[#6e6e73] mt-1">
                    Connect your Gmail App Password so real HR emails send from your own address.
                  </p>
                </div>

                <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 p-4 text-xs text-indigo-950 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold">How to get a Gmail App Password (30 sec):</div>
                    <button
                      type="button"
                      onClick={() => setShowGmailGuideModal(true)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Step-by-Step Setup Guide &amp; Links
                    </button>
                  </div>
                  <div>
                    1. Visit{" "}
                    <a
                      href="https://myaccount.google.com/apppasswords"
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold underline text-indigo-700 hover:text-indigo-900"
                    >
                      myaccount.google.com/apppasswords
                    </a>{" "}
                    (2-Step Verification must be ON).
                  </div>
                  <div>2. Create an app password named &ldquo;ApplyPulse&rdquo; and paste below.</div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                      Gmail Address
                    </label>
                    <input
                      type="email"
                      value={formState.smtp_user}
                      onChange={(e) => updateFormField("smtp_user", e.target.value)}
                      className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="flex items-center justify-between text-xs font-semibold text-[#1d1d1f] mb-1">
                      <span>Gmail App Password</span>
                      {hasSavedSmtpPass && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700">
                          Saved &amp; Encrypted ✓
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={formState.smtp_pass}
                      onChange={(e) => updateFormField("smtp_pass", e.target.value)}
                      placeholder={hasSavedSmtpPass ? "•••••••••••••••• (Saved & Encrypted)" : "16-char code"}
                      className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={handleTestSmtp}
                    disabled={testingSmtp}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {testingSmtp ? "Sending..." : "Send Test Email to Myself"}
                  </button>
                  {profile.smtp_verified && (
                    <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" /> Verified
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-black/5">
                  <div>
                    <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                      LinkedIn URL
                    </label>
                    <input
                      type="url"
                      value={formState.linkedin_url}
                      onChange={(e) => updateFormField("linkedin_url", e.target.value)}
                      className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                      Naukri URL
                    </label>
                    <input
                      type="url"
                      value={formState.naukri_url}
                      onChange={(e) => updateFormField("naukri_url", e.target.value)}
                      className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="flex justify-between pt-2">
                  <button
                    onClick={() => setOnboardingStep(1)}
                    className="px-4 py-2 rounded-full border border-black/15 text-xs font-semibold text-[#1d1d1f] cursor-pointer"
                  >
                    ← Back
                  </button>
                  <button
                    onClick={() => setOnboardingStep(3)}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full btn-editorial text-xs font-semibold cursor-pointer"
                  >
                    Continue <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </>
            )}

            {onboardingStep === 3 && (
              <>
                <div>
                  <h2 className="text-xl font-extrabold text-[#1d1d1f]">
                    Step 3: Auto-Apply Preferences
                  </h2>
                  <p className="text-xs text-[#6e6e73] mt-1">
                    Set your target roles, preferred locations, and daily cap.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 min-w-0 max-w-full">
                  <div className="min-w-0">
                    <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      value={formState.phone}
                      onChange={(e) => updateFormField("phone", e.target.value)}
                      className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="min-w-0">
                    <FullCalendarDatePicker
                      label="Passout / Graduation Date"
                      value={personaForm.graduation_year}
                      onChange={(nextDate) => updatePersonaField("graduation_year", nextDate)}
                      minYear={1990}
                      maxYear={2035}
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                      Daily Limit: <strong>{formState.daily_limit}/day</strong>
                    </label>
                    <input
                      type="range"
                      min={1}
                      max={100}
                      value={formState.daily_limit}
                      onChange={(e) => updateFormField("daily_limit", Number(e.target.value))}
                      className="w-full accent-indigo-600 mt-2"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                    Target Roles (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={targetRolesDraft}
                    onChange={(e) => {
                      formStateDirtyRef.current = true;
                      setTargetRolesDraft(e.target.value);
                    }}
                    onBlur={() =>
                      setFormState((prev) => ({
                        ...prev,
                        target_roles: parseCommaList(targetRolesDraft),
                      }))
                    }
                    placeholder="e.g. Software Engineer, Backend Developer, Full Stack Developer"
                    className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                    Preferred Cities (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={preferredLocationsDraft}
                    onChange={(e) => {
                      formStateDirtyRef.current = true;
                      setPreferredLocationsDraft(e.target.value);
                    }}
                    onBlur={() =>
                      setFormState((prev) => ({
                        ...prev,
                        preferred_locations: parseCommaList(preferredLocationsDraft),
                      }))
                    }
                    placeholder="e.g. Bengaluru, Hyderabad, Remote"
                    className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                  />
                </div>

                <div className="flex justify-between pt-2">
                  <button
                    onClick={() => setOnboardingStep(2)}
                    className="px-4 py-2 rounded-full border border-black/15 text-xs font-semibold text-[#1d1d1f] cursor-pointer"
                  >
                    ← Back
                  </button>
                  <button
                    onClick={finishOnboarding}
                    disabled={savingProfile}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full btn-indigo text-xs font-semibold cursor-pointer"
                  >
                    <Zap className="w-4 h-4" />
                    Finish &amp; Enter Portal
                  </button>
                </div>
              </>
            )}
          </div>
        </main>
        <GmailSetupGuideModal
          open={showGmailGuideModal}
          onClose={() => setShowGmailGuideModal(false)}
        />
      </div>
    );
  }

  // Computed KPIs (Tracker + Synced Gmail HR Replies & Interviews + Unapplied Totals)
  const verifiedSubmittedApps = applications.filter((a) => isVerifiedSubmittedApp(a));
  const externalOpenedApps = applications.filter((a) => a.status === "external_opened");
  const externalOpenedCount = appCounts?.externalOpened ?? externalOpenedApps.length;
  const submittedCount = appCounts?.submitted ?? verifiedSubmittedApps.length;
  const repliedCount =
    appCounts?.replied ??
    applications.filter(
      (a) =>
        Boolean(a.verified_submission) &&
        (a.hr_replied || ["replied", "interview", "offer", "placed"].includes(a.status))
    ).length;
  const interviewCount =
    appCounts?.interviews ??
    applications.filter(
      (a) =>
        Boolean(a.verified_submission) &&
        (["interview", "offer", "placed"].includes(a.status) || Boolean(a.interview_round))
    ).length;
  const offerCount =
    appCounts?.offers ??
    applications.filter(
      (a) => Boolean(a.verified_submission) && ["offer", "placed"].includes(a.status)
    ).length;
  const totalTrackedAppsCount = appCounts?.total ?? applications.length;
  const campusJobsCount = jobs.filter((j) => j.source === "campus_drive").length;
  const unappliedJobsCount = jobs.filter(
    (j) => !j.application_status || j.application_status === "queued"
  ).length;
  const unappliedHrCount = contacts.filter(
    (c) => !c.application_status || c.application_status === "queued"
  ).length;
  const totalUnapplied = unappliedJobsCount + unappliedHrCount;

  const skillMatchedJobsCount = jobs.filter(
    (j) => j.match_score >= 65 || (j.matched_skills && j.matched_skills.length > 0)
  ).length;

  const filteredContacts = contacts.filter((c) => {
    if (!hrSearch.trim()) return true;
    const q = hrSearch.toLowerCase();
    return `${c.company} ${c.company_type} ${c.location} ${c.primary_email} ${c.notes}`
      .toLowerCase()
      .includes(q);
  });

  const liProfile =
    syncedLiProfile &&
    (!profile.linkedin_profile?.syncedAt ||
      (syncedLiProfile.syncedAt && syncedLiProfile.syncedAt >= profile.linkedin_profile.syncedAt))
      ? syncedLiProfile
      : profile.linkedin_profile;
  const certCount = Array.isArray(liProfile?.certifications) ? liProfile.certifications.length : 0;
  const shortGradYearBadge =
    /^(\d{4})/.exec(
      personaForm.graduation_year || profile.graduation_year || user.graduation_year || ""
    )?.[1] || "2026";
  const hasSyncedWorkExp = Boolean(
    liProfile?.totalExperience && /\d+\+?\s*(?:yr|year)/i.test(liProfile.totalExperience)
  );
  const truthfulExpBadge =
    personaForm.candidate_track === "student_passout" &&
    !personaForm.years_of_experience &&
    !hasSyncedWorkExp
      ? `Class of ${shortGradYearBadge} · Fresher`
      : (
          personaForm.years_of_experience ||
          liProfile?.totalExperience ||
          profile.experience_level ||
          "Experienced"
        ).replace(/\s*Experience$/i, " Exp");
  const cleanLinkedInUrl =
    liProfile?.publicUrl || profile.linkedin_url || user.linkedin_url || "";
  const displayFullName =
    liProfile?.fullName && liProfile.fullName.length > (user.full_name || "").length
      ? `${user.full_name} (${liProfile.fullName})`
      : user.full_name;
  const displayHeadline =
    (liProfile?.synced && liProfile?.headline ? liProfile.headline : "") ||
    (profile.headline && !/job\s*seeker/i.test(profile.headline) ? profile.headline : "") ||
    liProfile?.headline ||
    profile.headline ||
    `${user.college_branch || "Engineering"} Graduate · ${
      profile.target_roles[0] || "Software Developer"
    }`;

  const initials =
    (liProfile?.fullName || user.full_name || "Student")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "ST";

  const normalizeExternalUrl = (raw: string) => {
    const trimmed = (raw || "").trim();
    if (!trimmed) return "";
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  };

  const fullName = liProfile?.fullName || profile.full_name || user.full_name || "";
  const nameParts = fullName.trim().split(/\s+/);
  const firstName = nameParts[0] || "";
  const lastName = nameParts.slice(1).join(" ") || "";

  const autoFillProfileSummary = {
    full_name: fullName,
    first_name: firstName,
    last_name: lastName,
    email: profile.email || user.email || "",
    phone: profile.phone || user.phone || "",
    training_centre: user.center || "Remote / Global",
    education_branch:
      liProfile?.education?.[0]?.degree || profile.college_branch || user.college_branch || "",
    graduation_year: profile.graduation_year || user.graduation_year || "",
    experience_level:
      personaForm.candidate_track === "student_passout" && !personaForm.years_of_experience
        ? "Graduating Student / Fresher"
        : personaForm.years_of_experience ||
          profile.years_of_experience ||
          liProfile?.totalExperience ||
          profile.experience_level ||
          "Fresher",
    expected_min_ctc: profile.min_salary || "As per company standards",
    linkedin_url: cleanLinkedInUrl,
    naukri_url: profile.naukri_url || user.naukri_url || "",
    skills: profile.skills,
    target_roles: profile.target_roles,
    preferred_cities: profile.preferred_locations,
    headline: displayHeadline,
    cover_letter: defaultAutoFillCoverLetter,
  };

  const safeAutoFillJson = JSON.stringify({
    name: autoFillProfileSummary.full_name,
    first_name: autoFillProfileSummary.first_name,
    last_name: autoFillProfileSummary.last_name,
    email: autoFillProfileSummary.email,
    phone: autoFillProfileSummary.phone,
    linkedin: autoFillProfileSummary.linkedin_url,
    naukri: autoFillProfileSummary.naukri_url,
    city: autoFillProfileSummary.preferred_cities[0] || autoFillProfileSummary.training_centre,
    skills: autoFillProfileSummary.skills.join(", "),
    headline: autoFillProfileSummary.headline,
    cover_letter: autoFillProfileSummary.cover_letter,
  })
    .replace(/%/g, "\\u0025")
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e");

  const bookmarkletUrl = `javascript:(function(){var d=${safeAutoFillJson};var filled=0;function setVal(el,val){if(!val||el.disabled||el.readOnly)return;var proto=el.tagName==='TEXTAREA'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype;var s=Object.getOwnPropertyDescriptor(proto,'value');if(s&&s.set){s.set.call(el,val);}else{el.value=val;}el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));filled++;}document.querySelectorAll('input,textarea').forEach(function(el){var t=(el.type||'').toLowerCase();if(['hidden','submit','button','checkbox','radio','file','password'].indexOf(t)!==-1)return;var k=[el.name,el.id,el.placeholder,el.getAttribute('aria-label'),el.autocomplete].filter(Boolean).join(' ').toLowerCase();if(el.tagName==='TEXTAREA'||/cover.?letter|cover|summary|bio|pitch|additional|message/.test(k)){if(/skill|tech/.test(k))setVal(el,d.skills);else setVal(el,d.cover_letter);}else if(/first.?name|fname|given/.test(k)){setVal(el,d.first_name);}else if(/last.?name|lname|surname|family/.test(k)){setVal(el,d.last_name);}else if(!/company|user.?name/.test(k)&&(/\\bname\\b|full.?name|applicant|candidate/.test(k))){setVal(el,d.name);}else if(t==='email'||/email|e-mail/.test(k)){setVal(el,d.email);}else if(t==='tel'||/phone|mobile|\\btel\\b|contact/.test(k)){setVal(el,d.phone);}else if(/linkedin/.test(k)){setVal(el,d.linkedin);}else if(/naukri|portfolio|website/.test(k)){setVal(el,d.naukri||d.linkedin);}else if(/city|location|address/.test(k)){setVal(el,d.city);}else if(/skill|tech|stack/.test(k)){setVal(el,d.skills);}else if(/headline|role|title/.test(k)){setVal(el,d.headline);}});var b=document.createElement('div');b.textContent='\\u26A1 ApplyPulse Auto-Filled '+filled+' field(s) for '+d.name;b.style.cssText='position:fixed;bottom:24px;right:24px;z-index:2147483647;background:#1d1d1f;color:#fff;padding:12px 20px;border-radius:999px;font:600 13px/1.4 -apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,0.25);';document.body.appendChild(b);setTimeout(function(){b.remove();},3800);})();`;

  const gmailHrSearchUrl =
    "https://mail.google.com/mail/u/0/#search/in%3Aanywhere+(interview+OR+shortlisted+OR+assessment+OR+offer+OR+recruiter+OR+application)";
  const gmailSyncBookmarkletUrl = `javascript:(function(){var items=[];document.querySelectorAll('tr.zA').forEach(function(r){if(items.length>=35)return;var emEl=r.querySelector('[email]');var fromEmail=emEl?emEl.getAttribute('email')||'':'';var fromName=emEl?(emEl.getAttribute('name')||emEl.innerText||'').trim():(r.querySelector('.yW')?r.querySelector('.yW').innerText.trim():'');var subjEl=r.querySelector('.bog')||r.querySelector('.y6');var subject=subjEl?subjEl.innerText.trim():'';var snipEl=r.querySelector('.y2');var snippet=snipEl?snipEl.innerText.replace(/^\\s*-\\s*/,'').trim():'';var dtEl=r.querySelector('.xW span[title]')||r.querySelector('.xW');var receivedAt=dtEl?(dtEl.getAttribute('title')||dtEl.innerText||'').trim():'';if(subject||fromEmail){items.push({fromName:fromName,fromEmail:fromEmail,subject:subject,snippet:snippet.slice(0,500),bodyText:snippet.slice(0,1200),receivedAt:receivedAt});}});var h2=document.querySelector('h2.hP');if(h2){var openSubj=h2.innerText.trim();document.querySelectorAll('div.gs').forEach(function(m){if(items.length>=40)return;var sEl=m.querySelector('[email]');var bodyEl=m.querySelector('.a3s');var bTxt=bodyEl?bodyEl.innerText.trim():'';if(sEl||bTxt){items.unshift({fromName:sEl?(sEl.getAttribute('name')||sEl.innerText||'').trim():'',fromEmail:sEl?sEl.getAttribute('email')||'':'',subject:openSubj,snippet:bTxt.slice(0,300),bodyText:bTxt.slice(0,3500)});}});}if(!items.length){alert('Open your Gmail tab (mail.google.com) showing HR or recruiter emails, then click this bookmark!');return;}var p=btoa(Array.from(new TextEncoder().encode(JSON.stringify({emails:items.slice(0,35)})),function(b){return String.fromCharCode(b)}).join(''));window.open('${portalOriginForBookmarklet}/?gmail_sync='+encodeURIComponent(p),'_blank');})();`;
  const linkedInSyncBookmarkletUrl = `javascript:(function(){var h1=document.querySelector('h1');var name=h1?h1.innerText.trim():'';var hlEl=document.querySelector('.text-body-medium.break-words')||document.querySelector('[data-generated-suggestion-target]')||document.querySelector('.pv-text-details__left-panel .text-body-medium');var headline=hlEl?hlEl.innerText.trim():'';var locEl=document.querySelector('.text-body-small.inline.t-black--light.break-words');var loc=locEl?locEl.innerText.trim():'';var fullTxt=(document.querySelector('main')||document.body).innerText;var txt=fullTxt.slice(0,9000);var payload=btoa(Array.from(new TextEncoder().encode(JSON.stringify({publicUrl:location.href.split('?')[0],rawText:txt,livePayload:{fullName:name,headline:headline,location:loc}})),function(b){return String.fromCharCode(b)}).join(''));navigator.clipboard.writeText(fullTxt.slice(0,14000)).catch(function(){});window.open('${portalOriginForBookmarklet}/?linkedin_sync='+encodeURIComponent(payload),'_blank');})();`;
  const setAutoFillBookmarkletHref = (el: HTMLAnchorElement | null) => {
    if (el && el.getAttribute("href") !== bookmarkletUrl) {
      el.setAttribute("href", bookmarkletUrl);
    }
  };
  const setGmailBookmarkletHref = (el: HTMLAnchorElement | null) => {
    if (el && el.getAttribute("href") !== gmailSyncBookmarkletUrl) {
      el.setAttribute("href", gmailSyncBookmarkletUrl);
    }
  };
  const setLinkedInBookmarkletHref = (el: HTMLAnchorElement | null) => {
    if (el && el.getAttribute("href") !== linkedInSyncBookmarkletUrl) {
      el.setAttribute("href", linkedInSyncBookmarkletUrl);
    }
  };

  function triggerSampleAutoFill() {
    setShowAutoFillPreview(true);
    setPreviewFormFields({
      name: autoFillProfileSummary.full_name,
      email: autoFillProfileSummary.email,
      phone: autoFillProfileSummary.phone,
      linkedin: autoFillProfileSummary.linkedin_url,
      city: autoFillProfileSummary.preferred_cities[0] || autoFillProfileSummary.training_centre,
      skills: autoFillProfileSummary.skills.join(", "),
      cover_letter: autoFillProfileSummary.cover_letter,
    });
    const msg = `⚡ ApplyPulse Auto-Filled 7 fields for ${autoFillProfileSummary.full_name}`;
    setAutoFillBanner(msg);
    notify(msg, "success");
  }

  const isStudentPassoutMode =
    personaForm.candidate_track === "student_passout" ||
    subscriptionInfo?.planId === "student_full_access";

  const planSidebarBadge =
    isStudentPassoutMode
      ? "Full Access"
      : subscriptionInfo?.planId === "ultimate_2500"
        ? "₹2,500"
        : subscriptionInfo?.planId === "pro_1500"
          ? "₹1,500"
          : subscriptionInfo?.planId === "starter_899"
            ? "₹899"
            : "Upgrade";

  const navItems: { key: TabKey; label: string; icon: React.ReactNode; badge?: number; accentBadge?: string }[] = [
    { key: "overview", label: "Overview", icon: <LayoutDashboard className="w-4 h-4" /> },
    { key: "profile", label: "My Profile", icon: <User className="w-4 h-4" /> },
    {
      key: "ats",
      label: "ATS Studio",
      icon: <Sparkles className="w-4 h-4" />,
      accentBadge: atsOverview ? `${atsOverview.overallScore}%` : "NEW",
    },
    {
      key: "interview",
      label: "Live Interview",
      icon: <Mic className="w-4 h-4" />,
      accentBadge: "L1–L6 Pro",
    },
    { key: "jobs", label: "Jobs & Drives", icon: <Briefcase className="w-4 h-4" />, badge: jobs.length },
    {
      key: "hackathons",
      label: "Hackathons",
      icon: <Trophy className="w-4 h-4" />,
      badge: hackathons.length > 0 ? hackathons.length : undefined,
      accentBadge: hackathons.length > 0 ? undefined : "Global",
    },
    { key: "hr", label: "HR Outreach", icon: <Mail className="w-4 h-4" />, badge: contacts.length },
    {
      key: "applications",
      label: "Tracker",
      icon: <ClipboardCheck className="w-4 h-4" />,
      badge: totalTrackedAppsCount,
      accentBadge: interviewCount > 0 ? `${interviewCount} Int` : undefined,
    },
    {
      key: "inbox",
      label: "HR Replies",
      icon: <Inbox className="w-4 h-4" />,
      badge: Math.max(inboxMessages.length, repliedCount),
    },
    {
      key: "billing",
      label: "Plans & Billing",
      icon: <CreditCard className="w-4 h-4" />,
      accentBadge: planSidebarBadge,
    },
    { key: "settings", label: "Settings", icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen lg:h-screen w-full max-w-[100vw] overflow-x-hidden lg:overflow-hidden bg-[#f5f5f7] flex flex-col">
      {/* 1. TOP HORIZONTAL BOOTSTRAP 5 FROSTED NAVBAR + SAKUGA VFX ACCENTS */}
      <nav
        className="navbar navbar-expand-xl navbar-light navbar-editorial sticky-top shrink-0 py-2 w-100 max-w-full"
        aria-label="Student portal navigation"
      >
        <div className="container-fluid px-3 px-sm-4 px-xxl-4 w-full gap-2">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab("overview");
              setNavOpen(false);
            }}
            className="navbar-brand sakuga-brand d-inline-flex align-items-center gap-2 fw-bold text-nowrap text-dark"
          >
            <ApplyPulseEmblem />
            <span className="tracking-tight" style={{ fontSize: "1.05rem" }}>
              ApplyPulse
            </span>
          </a>

          <button
            className="navbar-toggler d-xl-none d-inline-flex align-items-center justify-content-center"
            type="button"
            aria-controls="applypulse-student-nav"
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
            id="applypulse-student-nav"
            className={`collapse navbar-collapse gap-2 ${navOpen ? "show" : ""}`}
          >
            {/* Quick Global Search in Topbar */}
            <div className="sakuga-search-wrap my-2 my-xl-0 me-xl-2">
              <Search
                className="w-3.5 h-3.5 text-secondary position-absolute pointer-events-none"
                style={{ left: "13px", top: "50%", transform: "translateY(-50%)" }}
              />
              <input
                type="text"
                value={jobSearch}
                onChange={(e) => {
                  setJobSearch(e.target.value);
                  if (activeTab !== "jobs" && e.target.value.trim()) setActiveTab("jobs");
                }}
                placeholder="Search jobs, companies, skills..."
                className="sakuga-search-input"
              />
            </div>

            <div className="ms-xl-auto d-flex flex-wrap flex-xl-nowrap align-items-center gap-2 pb-2 pb-xl-0">
              <span
                title={
                  sseConnected
                    ? `Live Real-Time Stream Connected${
                        lastLiveSyncAt
                          ? ` · Last synced ${new Date(lastLiveSyncAt).toLocaleTimeString()}`
                          : ""
                      }${canLiveSyncGmail ? " · Gmail Auto-Sync (45s)" : ""}`
                    : `Live Real-Time Sync Active (reconnecting stream...)${
                        lastLiveSyncAt
                          ? ` · Last synced ${new Date(lastLiveSyncAt).toLocaleTimeString()}`
                          : ""
                      }`
                }
                className="sakuga-live-pill d-inline-flex align-items-center gap-1.5 rounded-pill text-nowrap"
              >
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    sseConnected || lastLiveSyncAt
                      ? "bg-emerald-500 animate-pulse"
                      : "bg-amber-500 animate-pulse"
                  }`}
                />
                <span className="d-none d-xxl-inline">
                  {sseConnected || lastLiveSyncAt ? "Live · Real-time" : "Live · Connecting"}
                </span>
                <span className="d-inline d-xxl-none">
                  {sseConnected || lastLiveSyncAt ? "Live" : "Syncing"}
                </span>
              </span>

              {/* 1-Click Dual Persona Mode Switcher Pill (Student Full Access vs Working Pro) */}
              <div
                className="sakuga-segmented d-inline-flex align-items-center rounded-pill text-nowrap"
                title="Switch 1-Click between Graduating/Passout Student (100% Free Full Access) and Working Professional Mode"
              >
                <button
                  type="button"
                  disabled={switchingTrack}
                  onClick={() => handleSwitchCandidateTrack("student_passout")}
                  className={`sakuga-segmented-btn d-inline-flex align-items-center gap-1 cursor-pointer ${
                    personaForm.candidate_track === "student_passout"
                      ? "is-student-active"
                      : ""
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                  <span className="d-none d-xxl-inline">Student · Free</span>
                  <span className="d-inline d-xxl-none">Student</span>
                </button>
                <button
                  type="button"
                  disabled={switchingTrack}
                  onClick={() => handleSwitchCandidateTrack("working_professional")}
                  className={`sakuga-segmented-btn d-inline-flex align-items-center gap-1 cursor-pointer ${
                    personaForm.candidate_track === "working_professional"
                      ? "is-pro-active"
                      : ""
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5 shrink-0" />
                  <span className="d-none d-xxl-inline">Working Pro</span>
                  <span className="d-inline d-xxl-none">Pro</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("billing");
                  setNavOpen(false);
                }}
                title="Manage Monthly Subscription Plan & Usage Quota"
                className={`sakuga-quota-pill d-inline-flex align-items-center gap-1.5 rounded-pill text-nowrap cursor-pointer border ${
                  isStudentPassoutMode || subscriptionInfo?.planId === "ultimate_2500"
                    ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200"
                    : subscriptionInfo?.planId === "pro_1500"
                      ? "bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200"
                      : subscriptionInfo?.planId === "starter_899"
                        ? "bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200"
                        : "bg-white hover:bg-[#f5f5f7] text-[#1d1d1f] border-black/15"
                }`}
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isStudentPassoutMode
                    ? "Full Access · ∞ Free"
                    : subscriptionInfo
                      ? subscriptionInfo.planId === "ultimate_2500"
                        ? "₹2,500 · ∞ Unlimited"
                        : subscriptionInfo.planId === "pro_1500"
                          ? "₹1,500 · ∞ Jobs"
                          : subscriptionInfo.planId === "starter_899"
                            ? `₹899 · ${subscriptionInfo.jobsAppliedInCycle}/${subscriptionInfo.jobApplyLimit}`
                            : (
                              <>
                                Trial · {subscriptionInfo.jobsAppliedInCycle}/{subscriptionInfo.jobApplyLimit}
                                <span className="d-none d-xxl-inline"> · Upgrade</span>
                              </>
                            )
                      : "Plans & Quota"}
                </span>
                {!isStudentPassoutMode &&
                  (!subscriptionInfo || subscriptionInfo.planId === "trial_free") && (
                    <SakugaSparkIcon color="#6366f1" />
                  )}
              </button>

              <SakugaActionButton
                variant="indigo"
                disabled={runningAutopilot}
                onClick={() => {
                  setNavOpen(false);
                  handleRunAutopilot("all", "all");
                }}
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {runningAutopilot ? (
                    "Applying All..."
                  ) : (
                    <>
                      <span className="d-none d-xxl-inline">
                        Auto-Apply All ({totalUnapplied > 0 ? `${totalUnapplied} Left` : `✓ ${submittedCount} Applied`})
                      </span>
                      <span className="d-inline d-xxl-none">
                        Auto-Apply ({totalUnapplied > 0 ? totalUnapplied : `✓ ${submittedCount}`})
                      </span>
                    </>
                  )}
                </span>
              </SakugaActionButton>

              <span className="sakuga-nav-divider d-none d-xxl-inline-block" aria-hidden="true" />

              <button
                type="button"
                onClick={() => {
                  setActiveTab("profile");
                  setNavOpen(false);
                }}
                title="Open My LinkedIn-Synced 360° Profile"
                className="sakuga-profile-btn text-start text-xxl-end d-block d-xl-none d-xxl-block lh-sm text-nowrap cursor-pointer"
              >
                <div
                  className="fw-bold text-dark d-flex align-items-center justify-content-start justify-content-xxl-end gap-1.5"
                  style={{ fontSize: "0.78rem" }}
                >
                  <span className="text-truncate" style={{ maxWidth: "140px" }}>
                    {liProfile?.fullName || user.full_name}
                  </span>
                  {cleanLinkedInUrl && (
                    <span
                      className="d-inline-flex align-items-center justify-content-center rounded-1 text-white fw-extrabold shrink-0"
                      style={{ background: "#0a66c2", fontSize: "0.58rem", padding: "1px 4px" }}
                    >
                      in
                    </span>
                  )}
                </div>
                <div
                  className="text-secondary text-truncate"
                  style={{ fontSize: "0.66rem", maxWidth: "160px" }}
                >
                  {displayHeadline}
                </div>
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="btn btn-sm btn-outline-dark sakuga-btn-outline rounded-pill d-inline-flex align-items-center gap-1.5 text-nowrap fw-semibold"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* 2. BODY: FIXED LEFT VERTICAL SIDEBAR + INDEPENDENTLY SCROLLABLE MAIN WORKSPACE */}
      <div className="flex-1 min-h-0 min-w-0 w-full max-w-full px-4 lg:px-8 py-4 lg:overflow-hidden overflow-x-hidden flex flex-col lg:flex-row gap-5">
        {/* Left Vertical Editorial Sidebar (Fixed in place on desktop, collapsible via menu button on mobile) */}
        <aside
          className={`w-full lg:w-64 shrink-0 ${
            navOpen ? "flex" : "hidden lg:flex"
          } flex-col gap-2.5 lg:h-full lg:overflow-y-auto no-scrollbar`}
        >
          {/* Synced LinkedIn Identity Card (Visible on every tab!) */}
          <div className="bento-card rounded-3xl p-3 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("profile")}
                className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
              >
                <div className="relative shrink-0">
                  <div className="h-10 w-10 rounded-full bg-[#1d1d1f] text-white flex items-center justify-center text-xs font-extrabold ring-2 ring-emerald-500 ring-offset-2">
                    {initials}
                  </div>
                  <span
                    className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-[#0a66c2] text-white flex items-center justify-center text-[9px] font-extrabold shadow-xs"
                    title="LinkedIn Synced"
                  >
                    in
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[#1d1d1f] truncate">
                    {liProfile?.fullName || user.full_name}
                  </div>
                  <div className="text-[10px] font-semibold text-emerald-700 truncate">
                    #OpenToWork · {user.center || "Remote / Global"}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleSyncLinkedIn()}
                disabled={syncingLinkedIn}
                title="Sync LinkedIn Profile Data"
                className="p-1.5 rounded-full bg-[#f5f5f7] hover:bg-sky-50 text-[#0a66c2] cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingLinkedIn ? "animate-spin" : ""}`} />
              </button>
            </div>
            <div className="text-[11px] text-[#52525b] line-clamp-2 leading-snug">
              {displayHeadline}
            </div>
            <div className="flex flex-wrap items-center gap-1 text-[10px]">
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 font-bold text-emerald-800">
                {truthfulExpBadge}
              </span>
              {certCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-50 font-bold text-amber-800">
                  {certCount} Cert{certCount === 1 ? "" : "s"}
                </span>
              )}
              <span className="px-2 py-0.5 rounded-full bg-indigo-50 font-bold text-indigo-700">
                {profile.skills.length} Skill{profile.skills.length === 1 ? "" : "s"}
              </span>
              <button
                type="button"
                onClick={() => setActiveTab("ats")}
                title="Open ATS Score & AI Career Copilot"
                className={`px-2 py-0.5 rounded-full font-extrabold transition cursor-pointer inline-flex items-center gap-1 ${
                  atsOverview && atsOverview.overallScore >= 80
                    ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                    : "bg-indigo-100 text-indigo-800 hover:bg-indigo-200"
                }`}
              >
                <Sparkles className="w-2.5 h-2.5" />
                {atsOverview ? `ATS ${atsOverview.overallScore}/100` : "ATS Copilot"}
              </button>
            </div>
          </div>

          <div className="bento-card rounded-3xl p-2 space-y-0.5">
            {navItems.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => {
                    setActiveTab(item.key);
                    setNavOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-1.5 rounded-2xl text-xs font-semibold transition cursor-pointer ${
                    active
                      ? "bg-[#1d1d1f] text-white shadow-sm"
                      : "text-[#52525b] hover:bg-[#f5f5f7] hover:text-[#1d1d1f]"
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="flex items-center gap-1 shrink-0">
                    {item.accentBadge && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          active
                            ? "bg-emerald-400/25 text-emerald-200"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {item.accentBadge}
                      </span>
                    )}
                    {typeof item.badge === "number" && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          active ? "bg-white/20 text-white" : "bg-[#f5f5f7] text-[#52525b]"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Sidebar Autopilot Quick Card */}
          <div className="bento-card rounded-3xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73]">
                Autopilot Status
              </span>
              <span
                className={`h-2 w-2 rounded-full ${
                  formState.auto_apply_enabled ? "bg-emerald-500" : "bg-zinc-400"
                }`}
              />
            </div>
            <div className="space-y-1 text-xs text-[#52525b]">
              <button
                type="button"
                onClick={() => setActiveTab("settings")}
                title="Manage or upload your Resume PDF"
                className="w-full flex items-center gap-2 truncate text-left hover:text-indigo-700 transition cursor-pointer"
              >
                <Paperclip className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span className="truncate font-medium">
                  {profile.resume_filename || "Upload Resume PDF"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("settings")}
                title="Configure real Gmail sender"
                className="w-full flex items-center gap-2 truncate text-left hover:text-emerald-700 transition cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">
                  {emailReady ? profile.smtp_user || "SMTP Active" : "Connect Gmail"}
                </span>
              </button>
            </div>
            {/* Live Mini Tracker Strip Inside Fixed Sidebar */}
            <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-black/5 text-center">
              <button
                type="button"
                onClick={() => {
                  setAppFilter("submitted");
                  setActiveTab("applications");
                }}
                className="rounded-2xl bg-[#f5f5f7] hover:bg-black/10 py-1.5 px-1 transition cursor-pointer"
              >
                <div className="text-sm font-extrabold text-[#1d1d1f] leading-none">
                  {submittedCount}
                </div>
                <div className="text-[9px] font-bold uppercase text-[#6e6e73] mt-0.5">Applied</div>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("inbox")}
                className="rounded-2xl bg-indigo-50/80 hover:bg-indigo-100 py-1.5 px-1 transition cursor-pointer"
              >
                <div className="text-sm font-extrabold text-indigo-600 leading-none">
                  {repliedCount}
                </div>
                <div className="text-[9px] font-bold uppercase text-indigo-700 mt-0.5">Replies</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAppFilter("interviews");
                  setActiveTab("applications");
                }}
                className="rounded-2xl bg-emerald-50/90 hover:bg-emerald-100 py-1.5 px-1 transition cursor-pointer"
              >
                <div className="text-sm font-extrabold text-emerald-600 leading-none">
                  {interviewCount}
                </div>
                <div className="text-[9px] font-bold uppercase text-emerald-700 mt-0.5">
                  Interviews
                </div>
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleRunAutopilot("all", "all")}
              disabled={runningAutopilot}
              className="w-full py-2 rounded-full btn-indigo text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {runningAutopilot
                  ? "Applying All..."
                  : totalUnapplied > 0
                    ? `⚡ Auto-Apply All (${totalUnapplied})`
                    : `✓ All ${submittedCount} Applied · Sync & Apply`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("inbox");
                handleSyncGmailReplies();
              }}
              disabled={syncingReplies}
              className="w-full py-1.5 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-[#1d1d1f] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3 h-3 ${syncingReplies ? "animate-spin" : ""}`} />
              {syncingReplies ? "Syncing Gmail..." : (gmailLiveConnected || profile.smtp_verified || profile.google_gmail_connected) ? "Sync Gmail Replies" : "Connect Live Gmail"}
            </button>
          </div>
        </aside>

        {/* Main Content Workspace (Scrolls independently while left panel stays fixed) */}
        <main
          ref={mainScrollRef}
          className="flex-1 min-w-0 min-h-0 max-w-full lg:h-full lg:overflow-y-auto overflow-x-hidden lg:pr-1 pb-8 space-y-6"
        >
          {/* Luxury Quota Reached · Upgrade Plan Banner / Prompt */}
          {activeTab !== "billing" &&
            !isStudentPassoutMode &&
            (quotaUpgradeBanner ||
              (subscriptionInfo &&
                subscriptionInfo.jobApplyLimit > 0 &&
                subscriptionInfo.jobsRemaining <= 0)) && (
              <div className="pastel-hero rounded-3xl p-5 border border-indigo-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0 max-w-full overflow-hidden shadow-xs">
                <div className="space-y-1 min-w-0">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                    <Crown className="w-3 h-3" /> Quota Reached · Upgrade Plan
                  </div>
                  <div className="text-sm sm:text-base font-extrabold text-[#1d1d1f]">
                    {quotaUpgradeBanner?.message ||
                      `You have used all ${subscriptionInfo?.jobApplyLimit} monthly job applications in ${subscriptionInfo?.planName || "your current plan"}.`}
                  </div>
                  <div className="text-xs text-[#52525b]">
                    Unlock 100% uncapped auto-apply across all {JOB_PLATFORMS.length} global job websites, unlimited HR outreach &amp; 5-minute real-time Gmail sync.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab("billing")}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full btn-indigo text-xs font-extrabold cursor-pointer shadow-xs"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    Upgrade to ₹1,500 Unlimited Jobs / ₹2,500 Everything Unlimited →
                  </button>
                  {quotaUpgradeBanner && (
                    <button
                      type="button"
                      onClick={() => setQuotaUpgradeBanner(null)}
                      title="Dismiss banner"
                      className="p-1.5 rounded-full bg-white/80 hover:bg-white text-[#6e6e73] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

          {/* Inline Auto-Apply Error Banner */}
          {autopilotError && (
            <div className="bento-card rounded-2xl p-4 border border-rose-200 bg-rose-50/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-rose-950">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Auto-Apply blocked:</strong> {autopilotError}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {(!hasUploadedResume ||
                  !emailReady ||
                  /535|badcredentials|invalid login|app password|smtp|gmail/i.test(
                    autopilotError
                  )) && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("settings")}
                    className="px-3.5 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white cursor-pointer"
                  >
                    Open Settings →
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAutopilotError(null)}
                  className="p-1.5 rounded-full hover:bg-rose-100 text-rose-700 cursor-pointer"
                  title="Dismiss"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Inline Data Load Error Banner */}
          {loadDataError && (
            <div className="bento-card rounded-2xl p-4 border border-rose-200 bg-rose-50/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-rose-950">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{loadDataError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadData(false)}
                className="px-4 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {/* Setup Alert Banner if missing Resume or Gmail */}
          {(!hasUploadedResume || !emailReady) && activeTab !== "settings" && (
            <div className="bento-card rounded-2xl p-4 border-amber-200 bg-amber-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-950">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Complete setup for real auto-apply:</strong>{" "}
                  {!hasUploadedResume && "Upload your PDF resume. "}
                  {!emailReady && "Connect your Gmail App Password or Google OAuth to send real HR emails."}
                </span>
              </div>
              <button
                onClick={() => setActiveTab("settings")}
                className="shrink-0 px-4 py-1.5 rounded-full bg-amber-600 hover:bg-amber-700 text-xs font-semibold text-white cursor-pointer"
              >
                Finish Setup →
              </button>
            </div>
          )}

          {/* TAB 1: EDITORIAL BENTO OVERVIEW */}
          {activeTab === "overview" && (
            <div className="w-full max-w-full min-w-0 space-y-6">
              {/* Soft Pastel Gradient Hero */}
              <div className="pastel-hero rounded-[28px] p-7 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 min-w-0 max-w-full overflow-hidden">
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold ${
                        formState.auto_apply_enabled
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-white/80 text-[#6e6e73] border border-black/10"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          formState.auto_apply_enabled ? "bg-emerald-500" : "bg-zinc-400"
                        }`}
                      />
                      {formState.auto_apply_enabled ? "Auto-Apply Running" : "Auto-Apply Paused"}
                    </span>
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/80 border border-black/5 text-[11px] font-semibold text-indigo-700">
                      <MapPin className="w-3 h-3" /> {user.center ? `${user.center} Hub` : "Global / Remote"}
                    </span>
                  </div>
                  <h1 className="text-3xl sm:text-4xl font-extrabold text-[#1d1d1f] tracking-tight">
                    Welcome back, {user.full_name}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#52525b]">
                    Daily limit: <strong>{profile.daily_limit}</strong> · Min match:{" "}
                    <strong>{profile.min_match_score}%</strong> ·{" "}
                    {emailReady
                      ? `Sending from ${profile.smtp_user || "Placement SMTP"}`
                      : "Connect Gmail to enable real HR emails"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() =>
                      saveProfilePatch({ auto_apply_enabled: !formState.auto_apply_enabled })
                    }
                    className="px-4 py-2.5 rounded-full bg-white/90 hover:bg-white border border-black/10 text-xs font-semibold text-[#1d1d1f] cursor-pointer"
                  >
                    {formState.auto_apply_enabled ? "Pause" : "Enable"}
                  </button>
                  <button
                    onClick={handleSyncJobs}
                    disabled={syncingJobs}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/90 hover:bg-white border border-black/10 text-xs font-semibold text-[#1d1d1f] cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingJobs ? "animate-spin" : ""}`} />
                    Sync Jobs
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRunAutopilot("all", "all")}
                    disabled={runningAutopilot}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full btn-editorial text-xs font-semibold cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    {runningAutopilot
                      ? "Applying All Jobs..."
                      : totalUnapplied > 0
                        ? `⚡ Auto-Apply All (${totalUnapplied} Left)`
                        : `✓ All ${submittedCount} Applied · Sync & Apply`}
                  </button>
                </div>
              </div>

              {/* Spacious Clickable Apple Bento KPI Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setAppFilter("submitted");
                    setActiveTab("applications");
                  }}
                  className="text-left bento-card bento-card-hover rounded-3xl p-6 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-[#6e6e73]">
                    <span>Applications Submitted</span>
                    <ArrowRight className="w-3.5 h-3.5 text-indigo-600" />
                  </div>
                  <div className="text-4xl font-extrabold text-[#1d1d1f] mt-2 tracking-tight">
                    {submittedCount}
                  </div>
                  <div className="text-xs text-emerald-700 font-medium mt-1.5">
                    {externalOpenedCount > 0
                      ? `${externalOpenedCount} opened awaiting confirmation →`
                      : "Click to view submitted applications →"}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("inbox")}
                  className="text-left bento-card bento-card-hover rounded-3xl p-6 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-[#6e6e73]">
                    <span>HR Replies &amp; Gmail</span>
                    <ArrowRight className="w-3.5 h-3.5 text-indigo-600" />
                  </div>
                  <div className="text-4xl font-extrabold text-indigo-600 mt-2 tracking-tight">
                    {repliedCount}
                  </div>
                  <div className="text-xs text-[#6e6e73] mt-1.5">
                    Read HR emails inside ApplyPulse ({inboxMessages.length} synced) →
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setJobCategoryTab("campus");
                    setJobSource("campus_drive");
                    setActiveTab("jobs");
                  }}
                  className="text-left bento-card bento-card-hover rounded-3xl p-6 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-[#6e6e73]">
                    <span>Campus Drives Open</span>
                    <ArrowRight className="w-3.5 h-3.5 text-indigo-600" />
                  </div>
                  <div className="text-4xl font-extrabold text-[#1d1d1f] mt-2 tracking-tight">
                    {campusJobsCount}
                  </div>
                  <div className="text-xs text-[#6e6e73] mt-1.5">
                    Click to open Campus Drives (+{jobs.length - campusJobsCount} across{" "}
                    {JOB_PLATFORMS.length} websites) →
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAppFilter("interviews");
                    setActiveTab("applications");
                  }}
                  className="text-left bento-card bento-card-hover rounded-3xl p-6 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-[#6e6e73]">
                    <span>Interviews &amp; Offers</span>
                    <ArrowRight className="w-3.5 h-3.5 text-emerald-600" />
                  </div>
                  <div className="text-4xl font-extrabold text-emerald-600 mt-2 tracking-tight">
                    {interviewCount}
                  </div>
                  <div className="text-xs text-[#6e6e73] mt-1.5">
                    {offerCount > 0 ? `${offerCount} Offer(s) · ` : ""}Open Interview Tracker →
                  </div>
                </button>
              </div>

              {/* ATS Resume Readiness & AI Career Copilot Banner / Card */}
              <div className="bento-card rounded-3xl p-6 sm:p-7 border border-indigo-100/80 space-y-4 min-w-0 max-w-full overflow-hidden">
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5">
                  <div className="flex items-start sm:items-center gap-4 min-w-0">
                    <div className="shrink-0">
                      <MatchRing score={atsOverview?.overallScore ?? 0} size={66} />
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
                          <Sparkles className="w-3.5 h-3.5" /> ATS Resume Readiness &amp; AI Career Copilot
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                            (atsOverview?.overallScore ?? 0) >= 80
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-indigo-50 text-indigo-700 border border-indigo-200"
                          }`}
                        >
                          {atsOverview ? `${atsOverview.overallScore}/100 · ${atsOverview.grade}` : "Live 5-Pillar Audit"}
                        </span>
                        {atsOverview && (
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/70 text-[11px] font-bold">
                            {atsOverview.missingCount} Missing Keyword{atsOverview.missingCount === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>
                      <h2 className="text-lg sm:text-xl font-extrabold text-[#1d1d1f] tracking-tight">
                        {atsOverview
                          ? `Your Resume Scores ${atsOverview.overallScore}/100 (${atsOverview.grade}) — ${
                              atsOverview.missingCount > 0
                                ? `Close ${atsOverview.missingCount} JD keyword gap(s) to push past 95+!`
                                : "Ready to clear top recruiter ATS filters!"
                            }`
                          : "Benchmark your resume against any Job Description, export a 95+ ATS PDF & practice AI Mock Interviews"}
                      </h2>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#52525b]">
                        <span>
                          5-Pillar Scoring · XYZ Bullet Point Rewrites · Harvard Single-Column PDF · STAR + Tech Interview Prep
                        </span>
                        {atsOverview?.missingCriticalKeywords &&
                          atsOverview.missingCriticalKeywords.slice(0, 3).map((kw) => (
                            <span
                              key={kw}
                              className="px-2 py-0.5 rounded-full bg-[#f5f5f7] text-[#1d1d1f] text-[10px] font-semibold"
                            >
                              + {kw}
                            </span>
                          ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveTab("ats")}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full btn-indigo text-xs font-semibold cursor-pointer shadow-xs"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Scan Resume vs JD
                    </button>
                    <a
                      href={`/api/student/resume/${user.id}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white text-decoration-none cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Clean ATS PDF
                    </a>
                    <button
                      type="button"
                      onClick={() => setActiveTab("interview")}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full btn-editorial text-xs font-semibold cursor-pointer"
                    >
                      <Mic className="w-3.5 h-3.5" />
                      Practice Live AI Interview
                    </button>
                  </div>
                </div>
              </div>

              {/* 6-Level Self-Contained Live AI Interview Simulator Quick-Launch CTA Card */}
              <div className="pastel-hero rounded-3xl p-6 sm:p-7 border border-indigo-200/80 space-y-4 min-w-0 max-w-full overflow-hidden">
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5 min-w-0">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1d1d1f] text-white text-[11px] font-extrabold uppercase tracking-wider">
                        <Mic className="w-3.5 h-3.5 text-emerald-400" /> Live AI Interview Studio · Levels 1–6 Pro
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-extrabold">
                        100% Self-Contained · Zero API Keys
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white/85 border border-black/10 text-indigo-800 text-[11px] font-bold">
                        {personaForm.candidate_track === "student_passout"
                          ? "🎓 Campus Placement Track · Full Access"
                          : `💼 Lateral Senior Track (${personaForm.years_of_experience || "Experienced"})`}
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-[#1d1d1f] tracking-tight">
                      Practice Live Voice + Webcam AI Interviews Across 6 Progressive Pro Stages
                    </h2>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#3f3f46]">
                      {[
                        "L1 · HR & Intro",
                        "L2 · Core Tech & Stack",
                        "L3 · Live Coding & SQL",
                        "L4 · System Design",
                        "L5 · Behavioral STAR",
                        "L6 · Executive Bar Raiser",
                      ].map((stage) => (
                        <span
                          key={stage}
                          className="px-2.5 py-1 rounded-full bg-white/90 border border-black/10 text-[#1d1d1f]"
                        >
                          {stage}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveTab("interview")}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full btn-indigo text-xs font-extrabold cursor-pointer shadow-xs"
                    >
                      <Mic className="w-4 h-4" />
                      🎙️ Practice Live AI Interview (Levels 1–6 Pro) →
                    </button>
                  </div>
                </div>
              </div>

              {/* Worldwide Hackathons & Coding Challenges Quick-Action Card */}
              <div className="bento-card rounded-3xl p-6 sm:p-7 border border-amber-200/80 bg-gradient-to-br from-amber-50/50 via-white to-amber-50/20 space-y-4 min-w-0 max-w-full overflow-hidden">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1d1d1f] text-white text-[11px] font-extrabold uppercase tracking-wider">
                        <Trophy className="w-3.5 h-3.5 text-amber-400" /> Worldwide Hackathons &amp; Challenges
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-extrabold">
                        100% Realtime Live Feeds
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100/70 border border-amber-300 text-amber-900 text-[11px] font-bold">
                        Direct Click-to-Participate · Strictly NO Auto-Apply
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-[#1d1d1f] tracking-tight">
                      Explore Open Competitions &amp; Global Coding Hackathons
                    </h2>
                    <p className="text-xs text-[#52525b] max-w-2xl leading-relaxed">
                      Participate directly across <strong>Devpost</strong>, <strong>Major League Hacking (MLH)</strong>, <strong>Unstop</strong>, <strong>Hack Club</strong>, and global web3/AI competitions. Win cash prizes, build project portfolios, and get noticed by global engineering teams.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#6e6e73]">
                      <span>🏆 {hackathons.length > 0 ? `${hackathons.length} Live Global Hackathons` : "Live Global Hackathons"}</span>
                      <span>·</span>
                      <span>💰 Live Global Prize Pools</span>
                      <span>·</span>
                      <span>🌐 Online, Hybrid &amp; In-Person</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveTab("hackathons")}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1d1d1f] hover:bg-black text-white text-xs font-extrabold cursor-pointer shadow-xs transition"
                    >
                      <Trophy className="w-4 h-4 text-amber-400" />
                      Explore Hackathons ({hackathons.length > 0 ? hackathons.length : "Global"}) →
                    </button>
                  </div>
                </div>
              </div>

              {/* Live In-App HR Replies & Interview Feed on Overview */}
              <div className="bento-card rounded-3xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                      <Inbox className="w-3.5 h-3.5" /> Live Gmail &amp; Placement Tracker
                    </div>
                    <h2 className="text-lg font-extrabold text-[#1d1d1f] tracking-tight mt-0.5">
                      HR Replies, Shortlists &amp; Scheduled Interviews
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSyncGmailReplies}
                      disabled={syncingReplies}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-xs font-semibold text-[#1d1d1f] cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingReplies ? "animate-spin" : ""}`} />
                      {syncingReplies ? "Scanning Gmail..." : (gmailLiveConnected || profile.smtp_verified || profile.google_gmail_connected) ? "Sync Gmail Now" : "Connect Live Gmail"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowLogEmailModal(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Log HR Reply / Interview
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("inbox")}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-editorial text-xs font-semibold cursor-pointer"
                    >
                      Open Full Inbox ({inboxMessages.length}) →
                    </button>
                  </div>
                </div>

                {inboxMessages.length === 0 ? (
                  <div className="rounded-2xl bg-[#f5f5f7] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="text-xs text-[#52525b] space-y-1">
                      <div className="font-bold text-[#1d1d1f]">
                        No HR replies or interview emails synced yet
                      </div>
                      <div>
                        Click <strong>Sync Gmail Now</strong> to pull HR replies, interview invites,
                        and Google Meet/Zoom links directly from{" "}
                        <strong>{profile.smtp_user || user.email}</strong>, or click{" "}
                        <strong>Log HR Reply / Interview</strong> to record one manually.
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    {inboxMessages.slice(0, 3).map((msg) => (
                      <button
                        key={msg.id}
                        type="button"
                        onClick={() => {
                          setSelectedInboxId(msg.id);
                          setActiveTab("inbox");
                        }}
                        className="text-left rounded-2xl bg-[#f5f5f7] hover:bg-indigo-50/60 border border-black/5 p-4 transition cursor-pointer space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              msg.category === "offer"
                                ? "bg-amber-100 text-amber-800"
                                : msg.category === "interview" || msg.category === "assessment"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-indigo-100 text-indigo-800"
                            }`}
                          >
                            {msg.category.replace("_", " ")}
                          </span>
                          <span className="text-[10px] text-[#6e6e73]">
                            {msg.received_at.slice(0, 10)}
                          </span>
                        </div>
                        <div className="text-xs font-extrabold text-[#1d1d1f] truncate">
                          {msg.company} — {msg.subject}
                        </div>
                        <div className="text-[11px] text-[#52525b] line-clamp-2">
                          {msg.snippet || msg.body_text}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Connected LinkedIn (Rich Synced Card) & Naukri Profiles Bento */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-w-0 max-w-full">
                <div className="lg:col-span-8 min-w-0 max-w-full bento-card bento-card-hover rounded-3xl p-6 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="h-12 w-12 rounded-2xl bg-[#0a66c2] text-white flex items-center justify-center shrink-0 shadow-xs">
                        <Linkedin className="w-6 h-6" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-extrabold text-[#1d1d1f]">
                            {liProfile?.fullName || user.full_name}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-sky-50 text-[#0a66c2] text-[10px] font-bold uppercase">
                            LinkedIn Synced
                          </span>
                          {liProfile?.experience?.[0] && (
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                              {liProfile.experience[0].company}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-[#3f3f46] mt-0.5">
                          {displayHeadline}
                        </div>
                        <div className="text-[11px] text-[#6e6e73] truncate mt-0.5">
                          {cleanLinkedInUrl || "Connect your LinkedIn URL to sync profile"}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowLinkedInSyncModal(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-sky-50 hover:bg-sky-100 text-[#0a66c2] text-xs font-bold cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${syncingLinkedIn ? "animate-spin" : ""}`}
                        />
                        Sync LinkedIn
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("profile")}
                        className="px-3.5 py-1.5 rounded-full btn-editorial text-xs font-semibold cursor-pointer"
                      >
                        Full Profile →
                      </button>
                    </div>
                  </div>

                  {liProfile?.about && (
                    <div className="bg-[#f5f5f7] rounded-2xl px-4 py-3.5">
                      <p className="text-xs text-[#52525b] leading-relaxed mb-0">
                        {liProfile.about}
                      </p>
                    </div>
                  )}

                  {/* LinkedIn Experience & Certifications Pills right on Overview */}
                  {liProfile && (liProfile.experience.length > 0 || liProfile.certifications.length > 0) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="rounded-2xl bg-[#f5f5f7] p-3 space-y-1.5">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#6e6e73]">
                          LinkedIn Experience ({liProfile.experience.length})
                        </div>
                        {liProfile.experience.slice(0, 4).map((exp, i) => (
                          <div key={i} className="text-xs">
                            <span className="font-bold text-[#1d1d1f]">{exp.title}</span>{" "}
                            <span className="text-[#52525b]">@ {exp.company}</span>
                          </div>
                        ))}
                        {liProfile.experience.length > 4 && (
                          <div className="text-[10px] font-semibold text-indigo-600">
                            +{liProfile.experience.length - 4} more roles
                          </div>
                        )}
                      </div>
                      <div className="rounded-2xl bg-amber-50/70 border border-amber-200/60 p-3 space-y-1.5">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                          Certifications ({liProfile.certifications.length})
                        </div>
                        {liProfile.certifications.slice(0, 6).map((cert, i) => (
                          <div key={i} className="text-xs font-semibold text-[#1d1d1f] truncate">
                            ★ {cert.name}
                          </div>
                        ))}
                        {liProfile.certifications.length > 6 && (
                          <div className="text-[10px] font-semibold text-amber-800">
                            +{liProfile.certifications.length - 6} more certifications
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {profile.skills.slice(0, 10).map((sk) => (
                      <span
                        key={sk}
                        className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-4 min-w-0 max-w-full bento-card bento-card-hover rounded-3xl p-6 flex flex-col justify-between gap-4">
                  <div className="space-y-4 min-w-0">
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3 min-w-0">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-11 w-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                          <Globe className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#1d1d1f]">Naukri &amp; Trailhead</div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                profile.naukri_url
                                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                  : "bg-[#f5f5f7] text-[#6e6e73] border border-black/5"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  profile.naukri_url ? "bg-emerald-500 animate-pulse" : "bg-gray-400"
                                }`}
                              />
                              {profile.naukri_url ? "Connected · Verified" : "Not Linked"}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Middle Content 1: Badges & Profile status */}
                    <div className="flex flex-wrap gap-1.5">
                      {profile.naukri_url ? (
                        <>
                          <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                            Naukri FastForward
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                            Active Job Seeker
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-sky-50 text-sky-800 text-[10px] font-bold">
                            Direct Recruiter Visibility
                          </span>
                        </>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-[#f5f5f7] text-[#52525b] text-[10px] font-semibold">
                          Link Naukri URL below to activate recruiter visibility
                        </span>
                      )}
                      {liProfile?.trailheadOrPortfolioUrl ? (
                        <a
                          href={normalizeExternalUrl(liProfile.trailheadOrPortfolioUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-200/60 text-[10px] font-bold hover:underline"
                        >
                          <span>★ Trailhead / Portfolio</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold">
                          Trailhead Ready
                        </span>
                      )}
                    </div>

                    {/* Middle Content 2: 3-Bullet Checklist */}
                    <div className="rounded-2xl bg-[#f5f5f7] p-3.5 space-y-1.5 text-xs text-[#52525b]">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#6e6e73]">
                        Recruiter Pipeline Benefits
                      </div>
                      <div className="space-y-1 text-[11px]">
                        <div className="flex items-center gap-1.5 text-[#1d1d1f] font-medium">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Instant 1-Click Profile Autofill</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[#1d1d1f] font-medium">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Recruiter Search Ranking (Top 10%)</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[#1d1d1f] font-medium">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Synced with ApplyPulse Autopilot</span>
                        </div>
                      </div>
                    </div>

                    {/* Middle Content 3: Inline Link Naukri Form or Active URL */}
                    {profile.naukri_url && !editingNaukri ? (
                      <div className="rounded-xl bg-white border border-black/10 p-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[10px] uppercase font-bold text-[#6e6e73]">Linked Naukri URL</div>
                          <a
                            href={normalizeExternalUrl(profile.naukri_url)}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-semibold text-indigo-600 hover:underline truncate block"
                          >
                            {profile.naukri_url}
                          </a>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setInlineNaukriUrl(profile.naukri_url);
                            setEditingNaukri(true);
                          }}
                          className="px-2.5 py-1 rounded-lg hover:bg-black/5 text-[11px] font-semibold text-[#6e6e73] hover:text-[#1d1d1f] shrink-0 cursor-pointer"
                        >
                          Change
                        </button>
                      </div>
                    ) : (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const val = inlineNaukriUrl.trim();
                          if (!val) {
                            notify("Please enter a valid Naukri profile link", "error");
                            return;
                          }
                          setSavingNaukri(true);
                          const ok = await saveProfilePatch({
                            naukri_url: val,
                            naukri_connected: true,
                          });
                          setSavingNaukri(false);
                          if (ok) {
                            setEditingNaukri(false);
                            notify("Linked Naukri Profile!", "success");
                          }
                        }}
                        className="space-y-2 pt-1"
                      >
                        <div className="text-[11px] font-bold text-[#1d1d1f]">
                          {profile.naukri_url ? "Update Naukri URL" : "Link Your Naukri Profile"}
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="url"
                            value={inlineNaukriUrl}
                            onChange={(e) => setInlineNaukriUrl(e.target.value)}
                            placeholder="https://www.naukri.com/mnjuser/profile..."
                            className="flex-1 min-w-0 rounded-xl editorial-input bg-white px-3 py-1.5 text-xs text-[#1d1d1f]"
                          />
                          <button
                            type="submit"
                            disabled={savingNaukri}
                            className="px-3 py-1.5 rounded-xl btn-indigo text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60"
                          >
                            {savingNaukri ? "Saving..." : "Save"}
                          </button>
                          {editingNaukri && (
                            <button
                              type="button"
                              onClick={() => setEditingNaukri(false)}
                              className="px-2 py-1.5 rounded-xl bg-gray-100 text-xs font-semibold text-gray-700 cursor-pointer"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </form>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="flex items-center justify-between pt-3 border-t border-black/5">
                    <span className="text-[11px] text-[#6e6e73]">Auto-Fill &amp; Search Ready</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab("settings")}
                      className="px-4 py-1.5 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-xs font-semibold text-[#1d1d1f] cursor-pointer shrink-0"
                    >
                      All Profile Settings →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 1B: STUDENT 360° PROFILE & RESUME AUTO-FILL VIEW */}
          {activeTab === "profile" && (
            <div className="w-full max-w-full min-w-0 space-y-6">
              {/* a) Pastel Editorial Profile Header Card */}
              <div className="pastel-hero rounded-[28px] p-7 sm:p-8 flex flex-col xl:flex-row xl:items-center justify-between gap-6 min-w-0 max-w-full overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
                  <div className="h-20 w-20 rounded-full bg-[#1d1d1f] text-white flex items-center justify-center text-2xl font-extrabold tracking-tight shadow-md shrink-0">
                    {initials}
                  </div>
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/85 border border-black/10 text-[11px] font-semibold text-indigo-700">
                        <MapPin className="w-3 h-3" /> {user.center ? `${user.center} Hub` : "Global / Remote"}
                      </span>
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/85 border border-black/10 text-[11px] font-semibold text-[#1d1d1f]">
                        {personaForm.college_branch || user.college_branch || profile.college_branch || "Engineering"} ·{" "}
                        {personaForm.candidate_track === "student_passout" && !hasSyncedWorkExp
                          ? `Class of ${formatPassoutDisplay(personaForm.graduation_year || user.graduation_year || profile.graduation_year || "2026")}`
                          : personaForm.years_of_experience || liProfile?.totalExperience || profile.experience_level}
                      </span>
                      {/* Active Persona Track Badge in Profile Header */}
                      {personaForm.candidate_track === "student_passout" ? (
                        <button
                          type="button"
                          disabled={switchingTrack}
                          onClick={() => handleSwitchCandidateTrack("working_professional")}
                          title="Currently in Passout Student Mode (Free Full Access) — Click to switch to Working Pro"
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold transition cursor-pointer hover:bg-emerald-700"
                        >
                          <GraduationCap className="w-3 h-3" />
                          <span>🎓 Passout Student · Full Access</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={switchingTrack}
                          onClick={() => handleSwitchCandidateTrack("student_passout")}
                          title="Currently in Working Pro Mode — Click to switch to Passout Student"
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#1d1d1f] text-white text-[11px] font-bold transition cursor-pointer hover:bg-black"
                        >
                          <Briefcase className="w-3 h-3" />
                          <span>💼 Working Pro</span>
                        </button>
                      )}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#1d1d1f] tracking-tight truncate">
                          {displayFullName}
                        </h1>
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#0a66c2] text-white text-xs font-extrabold tracking-wide shadow-2xs">
                          {truthfulExpBadge}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold uppercase tracking-wide">
                          #OpenToWork
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveTab("ats")}
                          title="Jump to ATS Score & Copilot to boost your resume score to 95+"
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold tracking-wide shadow-2xs cursor-pointer transition"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {atsOverview
                            ? `ATS Score: ${atsOverview.overallScore}/100 (${atsOverview.grade}) · Boost to 95+ →`
                            : "ATS Score & Copilot · Boost to 95+ →"}
                        </button>
                      </div>
                      <p className="text-sm font-semibold text-[#3f3f46] mt-1">
                        {displayHeadline}
                      </p>
                      {liProfile?.location && (
                        <p className="text-xs text-[#6e6e73] mt-0.5 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-indigo-600" /> {liProfile.location}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-black/5 text-[#1d1d1f] font-medium">
                        <Mail className="w-3.5 h-3.5 text-indigo-600" />
                        {user.email}
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-black/5 text-[#1d1d1f] font-medium">
                        Phone: {profile.phone || user.phone || "Add in Settings"}
                      </span>
                      {cleanLinkedInUrl ? (
                        <a
                          href={normalizeExternalUrl(cleanLinkedInUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0a66c2] hover:bg-[#004182] text-white font-semibold text-decoration-none transition"
                        >
                          <Linkedin className="w-3.5 h-3.5" />{" "}
                          {liProfile?.handle ? `/in/${liProfile.handle}` : "LinkedIn"}{" "}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowLinkedInSyncModal(true)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/80 hover:bg-white border border-black/10 text-[#0a66c2] font-semibold cursor-pointer"
                        >
                          <Linkedin className="w-3.5 h-3.5" /> + Connect &amp; Sync LinkedIn
                        </button>
                      )}
                      {liProfile?.trailheadOrPortfolioUrl && (
                        <a
                          href={normalizeExternalUrl(liProfile.trailheadOrPortfolioUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-semibold text-decoration-none transition"
                        >
                          <Award className="w-3.5 h-3.5" /> Trailhead / Portfolio{" "}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {profile.naukri_url || user.naukri_url ? (
                        <a
                          href={normalizeExternalUrl(profile.naukri_url || user.naukri_url)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-semibold text-decoration-none transition"
                        >
                          <Globe className="w-3.5 h-3.5" /> Naukri{" "}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveTab("settings")}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/80 hover:bg-white border border-black/10 text-[#52525b] font-semibold cursor-pointer"
                        >
                          <Globe className="w-3.5 h-3.5 text-indigo-600" /> + Add Naukri
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowLinkedInSyncModal(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#0a66c2] hover:bg-[#004182] text-xs font-bold text-white cursor-pointer shadow-xs"
                  >
                    <Linkedin className="w-3.5 h-3.5" />
                    {syncingLinkedIn ? "Syncing..." : "Sync LinkedIn Data"}
                  </button>
                  {profile.resume_path && (
                    <a
                      href={`/api/student/resume/${user.id}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/90 hover:bg-white border border-black/10 text-xs font-semibold text-[#1d1d1f] text-decoration-none transition"
                    >
                      <Download className="w-3.5 h-3.5 text-indigo-600" />
                      Download Resume PDF
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveTab("settings")}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full btn-editorial text-xs font-semibold cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    Edit Profile &amp; Resume
                  </button>
                </div>
              </div>

              {/* b) Funnel Summary Bento Strip (5 mini cards including Clickable ATS Score) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                <button
                  type="button"
                  onClick={() => setActiveTab("ats")}
                  className="text-left bento-card bento-card-hover rounded-3xl p-5 border border-indigo-100 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-indigo-700">
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" /> ATS Resume Score
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-indigo-600" />
                  </div>
                  <div className="text-3xl font-extrabold text-[#1d1d1f] mt-1.5 tracking-tight">
                    {atsOverview ? `${atsOverview.overallScore}/100` : "Scan →"}
                  </div>
                  <div className="text-[11px] text-indigo-700 font-semibold mt-1">
                    {atsOverview ? `${atsOverview.grade} · Boost to 95+` : "Open ATS Copilot Studio"}
                  </div>
                </button>

                <div className="bento-card rounded-3xl p-5">
                  <div className="text-xs font-semibold text-[#6e6e73]">Applications Submitted</div>
                  <div className="text-3xl font-extrabold text-[#1d1d1f] mt-1.5 tracking-tight">
                    {submittedCount}
                  </div>
                  <div className="text-[11px] text-emerald-700 font-medium mt-1">
                    Across Campus, HR &amp; APIs
                  </div>
                </div>

                <div className="bento-card rounded-3xl p-5">
                  <div className="text-xs font-semibold text-[#6e6e73]">HR Replies</div>
                  <div className="text-3xl font-extrabold text-indigo-600 mt-1.5 tracking-tight">
                    {repliedCount}
                  </div>
                  <div className="text-[11px] text-[#6e6e73] mt-1">
                    Verified inbox responses
                  </div>
                </div>

                <div className="bento-card rounded-3xl p-5">
                  <div className="text-xs font-semibold text-[#6e6e73]">Interviews &amp; Offers</div>
                  <div className="text-3xl font-extrabold text-emerald-600 mt-1.5 tracking-tight">
                    {interviewCount}
                  </div>
                  <div className="text-[11px] text-[#6e6e73] mt-1">
                    Active placement pipeline
                  </div>
                </div>

                <div className="bento-card rounded-3xl p-5">
                  <div className="text-xs font-semibold text-[#6e6e73]">Auto-Apply Status</div>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        formState.auto_apply_enabled ? "bg-emerald-500" : "bg-zinc-400"
                      }`}
                    />
                    <span
                      className={`text-3xl font-extrabold tracking-tight ${
                        formState.auto_apply_enabled ? "text-emerald-600" : "text-[#6e6e73]"
                      }`}
                    >
                      {formState.auto_apply_enabled ? "ON" : "Paused"}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#6e6e73] mt-1">
                    Cap: {profile.daily_limit}/day · Min {profile.min_match_score}% match
                  </div>
                </div>
              </div>

              {/* b1) Dual Candidate Persona Track Selector & Tailored Profile Form */}
              <form
                onSubmit={handleSavePersonaDetails}
                className="bento-card rounded-[28px] p-6 sm:p-7 space-y-5 min-w-0 max-w-full"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-black/5 pb-4 min-w-0">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
                      <GraduationCap className="w-3.5 h-3.5" /> Dual Candidate Persona · 1-Click Mode Switcher
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1d1d1f] tracking-tight mt-0.5">
                      Choose Your Career Track &amp; Tailored Profile Details
                    </h2>
                    <p className="text-xs text-[#6e6e73]">
                      Switch anytime between Graduating / Passout Student (100% Free Unlimited Full Access) and Working Professional (Lateral Hiring &amp; SaaS Plans).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveTab("interview")}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-xs font-bold text-[#1d1d1f] cursor-pointer"
                    >
                      <Mic className="w-3.5 h-3.5 text-indigo-600" />
                      Open Live AI Interview →
                    </button>
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full btn-indigo text-xs font-extrabold cursor-pointer disabled:opacity-60 shadow-2xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {savingProfile ? "Saving Persona..." : "Save Persona Profile"}
                    </button>
                  </div>
                </div>

                {/* 2-Card Track Selector */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0 max-w-full">
                  <button
                    type="button"
                    disabled={switchingTrack}
                    onClick={() => handleSwitchCandidateTrack("student_passout")}
                    className={`text-left rounded-3xl p-5 border transition cursor-pointer min-w-0 max-w-full space-y-2 ${
                      personaForm.candidate_track === "student_passout"
                        ? "bg-emerald-50/80 border-emerald-400 ring-2 ring-emerald-500/20 shadow-xs"
                        : "bg-[#f5f5f7] hover:bg-emerald-50/40 border-black/10"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-extrabold">
                        🎓 Graduating / Passout Student — Full Access
                      </span>
                      {personaForm.candidate_track === "student_passout" && (
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" /> Active
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-extrabold text-[#1d1d1f]">
                      100% Free Unlimited Jobs, HR Outreach &amp; Levels 1–6 AI Interview Studio
                    </div>
                    <p className="text-xs text-[#52525b] leading-relaxed mb-0">
                      Built for 2024–2028 graduating &amp; passout students. Unlocks Campus Drives, Fresher/SDE-1 matching, CGPA &amp; capstone showcase, and uncapped auto-apply at ₹0.
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={switchingTrack}
                    onClick={() => handleSwitchCandidateTrack("working_professional")}
                    className={`text-left rounded-3xl p-5 border transition cursor-pointer min-w-0 max-w-full space-y-2 ${
                      personaForm.candidate_track === "working_professional"
                        ? "bg-indigo-50/80 border-indigo-400 ring-2 ring-indigo-500/20 shadow-xs"
                        : "bg-[#f5f5f7] hover:bg-indigo-50/40 border-black/10"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1d1d1f] text-white text-[11px] font-extrabold">
                        💼 Working Professional — Lateral Job Seeker
                      </span>
                      {personaForm.candidate_track === "working_professional" && (
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-indigo-700">
                          <CheckCircle2 className="w-4 h-4" /> Active
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-extrabold text-[#1d1d1f]">
                      Experienced Lateral Matching, Executive Outreach &amp; System Design Interviews
                    </div>
                    <p className="text-xs text-[#52525b] leading-relaxed mb-0">
                      Tailored for 1–12+ years experienced engineers &amp; leads. Highlights current company, CTC, notice period, architectural impact, and Pro/Ultimate SaaS tiers.
                    </p>
                  </button>
                </div>

                {/* Persona-Specific Tailored Fields */}
                {personaForm.candidate_track === "student_passout" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1 min-w-0 max-w-full">
                    <div className="min-w-0">
                      <FullCalendarDatePicker
                        label="Passout / Graduation Date"
                        value={personaForm.graduation_year}
                        onChange={(nextDate) => updatePersonaField("graduation_year", nextDate)}
                        minYear={1990}
                        maxYear={2035}
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        Degree &amp; Branch
                      </label>
                      <input
                        type="text"
                        value={personaForm.college_branch}
                        onChange={(e) => updatePersonaField("college_branch", e.target.value)}
                        placeholder="e.g. B.Tech CSE / AI & ML"
                        className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        CGPA / Percentage
                      </label>
                      <input
                        type="text"
                        value={personaForm.cgpa}
                        onChange={(e) => updatePersonaField("cgpa", e.target.value)}
                        placeholder="e.g. 8.7 CGPA / 84%"
                        className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        Active Backlogs
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={personaForm.active_backlogs}
                        onChange={(e) =>
                          updatePersonaField(
                            "active_backlogs",
                            Math.max(0, Number(e.target.value) || 0)
                          )
                        }
                        className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2 min-w-0">
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        Internship Summary (Company, Role &amp; Key Deliverable)
                      </label>
                      <textarea
                        rows={2}
                        value={personaForm.internship_summary}
                        onChange={(e) => updatePersonaField("internship_summary", e.target.value)}
                        placeholder="e.g. Software Developer Intern — Built full-stack REST APIs & responsive React dashboards"
                        className="w-full max-w-full min-w-0 rounded-xl editorial-input p-2.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2 min-w-0">
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        Academic Capstone Projects (One per line)
                      </label>
                      <textarea
                        rows={2}
                        value={personaForm.academic_projects_text}
                        onChange={(e) =>
                          updatePersonaField("academic_projects_text", e.target.value)
                        }
                        placeholder={"AI Resume & Placement Portal (Next.js, TypeScript, SQLite)\nSmart Attendance & Analytics Microservice"}
                        className="w-full max-w-full min-w-0 rounded-xl editorial-input p-2.5 text-xs"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-1 min-w-0 max-w-full">
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        Total Years of Experience
                      </label>
                      <input
                        type="text"
                        value={personaForm.years_of_experience}
                        onChange={(e) => updatePersonaField("years_of_experience", e.target.value)}
                        placeholder="e.g. 7+ Years"
                        className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        Current / Most Recent Company
                      </label>
                      <input
                        type="text"
                        value={personaForm.current_company}
                        onChange={(e) => updatePersonaField("current_company", e.target.value)}
                        placeholder="e.g. Stripe / Infosys / Microsoft"
                        className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        Current Designation
                      </label>
                      <input
                        type="text"
                        value={personaForm.current_designation}
                        onChange={(e) => updatePersonaField("current_designation", e.target.value)}
                        placeholder="e.g. Senior Software Engineer / Lead Developer"
                        className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        Current CTC
                      </label>
                      <input
                        type="text"
                        value={personaForm.current_ctc}
                        onChange={(e) => updatePersonaField("current_ctc", e.target.value)}
                        placeholder="e.g. 22 LPA"
                        className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        Expected Minimum CTC
                      </label>
                      <input
                        type="text"
                        value={personaForm.min_salary}
                        onChange={(e) => updatePersonaField("min_salary", e.target.value)}
                        placeholder="e.g. 30 LPA"
                        className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        Notice Period
                      </label>
                      <select
                        value={personaForm.notice_period}
                        onChange={(e) => updatePersonaField("notice_period", e.target.value)}
                        className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                      >
                        {[
                          "Immediate Joiner",
                          "15 Days",
                          "30 Days",
                          "45 Days",
                          "60 Days",
                          "90 Days (Negotiable)",
                        ].map((np) => (
                          <option key={np} value={np}>
                            {np}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </form>

              {/* b2) FULL LINKEDIN 360° PROFILE DATA SHOWCASE (About, Experience, Education, Certifications) */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start min-w-0 max-w-full">
                {/* Left Column: LinkedIn About + Experience Timeline */}
                <div className="xl:col-span-7 min-w-0 max-w-full space-y-6">
                  {/* LinkedIn About / Bio Card */}
                  <div className="bento-card rounded-[28px] p-6 sm:p-7 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0a66c2]">
                        <Linkedin className="w-3.5 h-3.5" /> LinkedIn About &amp; Summary
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSyncLinkedIn()}
                        disabled={syncingLinkedIn}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-sky-50 hover:bg-sky-100 text-[#0a66c2] text-[11px] font-bold cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${syncingLinkedIn ? "animate-spin" : ""}`}
                        />
                        {syncingLinkedIn ? "Syncing..." : "Refresh LinkedIn"}
                      </button>
                    </div>
                    <p className="text-xs sm:text-sm text-[#3f3f46] leading-relaxed">
                      {liProfile?.about ||
                        `${displayFullName} — ${displayHeadline}. Skilled in ${profile.skills.join(
                          ", "
                        )}.`}
                    </p>
                  </div>

                  {/* LinkedIn Experience Timeline Card */}
                  <div className="bento-card rounded-[28px] p-6 sm:p-7 space-y-4">
                    <div className="flex items-center justify-between border-b border-black/5 pb-3">
                      <div>
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0a66c2]">
                          <Briefcase className="w-3.5 h-3.5" /> LinkedIn &amp; Resume Experience
                        </div>
                        <h2 className="text-lg font-extrabold text-[#1d1d1f] tracking-tight mt-0.5">
                          Work Experience ·{" "}
                          <span className="text-[#0a66c2]">
                            {personaForm.years_of_experience ||
                              profile.years_of_experience ||
                              liProfile?.totalExperience ||
                              profile.experience_level}
                          </span>
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowLinkedInSyncModal(true)}
                        className="text-xs font-semibold text-[#0a66c2] hover:underline cursor-pointer"
                      >
                        + Import LinkedIn PDF / Update
                      </button>
                    </div>

                    {!liProfile?.experience || liProfile.experience.length === 0 ? (
                      <div className="rounded-2xl bg-[#f5f5f7] p-5 text-xs text-[#6e6e73] flex items-center justify-between gap-3">
                        <span>
                          {profile.experience_level} candidate · Click{" "}
                          <strong>Sync LinkedIn Data</strong> or upload your LinkedIn PDF to display
                          your full work/internship timeline.
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {liProfile.experience.map((exp, idx) => (
                          <div
                            key={`${exp.company}-${idx}`}
                            className="rounded-2xl bg-[#f5f5f7] p-4 flex items-start gap-3.5"
                          >
                            <div className="h-11 w-11 rounded-2xl bg-white border border-black/5 text-[#1d1d1f] flex items-center justify-center font-extrabold text-xs shrink-0 shadow-2xs">
                              {exp.company.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0 space-y-1 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="text-sm font-extrabold text-[#1d1d1f]">
                                  {exp.title}
                                </div>
                                <span className="px-2.5 py-0.5 rounded-full bg-white text-[10px] font-bold text-indigo-700 border border-black/5">
                                  {exp.duration}
                                </span>
                              </div>
                              <div className="text-xs font-semibold text-[#52525b]">
                                {exp.company}
                                {exp.location ? ` · ${exp.location}` : ""}
                              </div>
                              {exp.highlights && exp.highlights.length > 0 && (
                                <ul className="list-disc pl-4 pt-1 space-y-1 text-[11px] text-[#52525b]">
                                  {exp.highlights.map((hl, hi) => (
                                    <li key={hi}>{hl}</li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: LinkedIn Certifications + Education */}
                <div className="xl:col-span-5 min-w-0 max-w-full space-y-6">
                  {/* Licenses & Certifications */}
                  <div className="bento-card rounded-[28px] p-6 sm:p-7 space-y-4">
                    <div className="border-b border-black/5 pb-3">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700">
                        <Award className="w-3.5 h-3.5" /> Licenses &amp; Certifications
                      </div>
                      <h2 className="text-lg font-extrabold text-[#1d1d1f] tracking-tight mt-0.5">
                        Verified Credentials ({liProfile?.certifications?.length || 0})
                      </h2>
                    </div>

                    {!liProfile?.certifications || liProfile.certifications.length === 0 ? (
                      <div className="rounded-2xl bg-[#f5f5f7] p-4 text-xs text-[#6e6e73]">
                        Upload your LinkedIn PDF or Resume with certifications to display verified
                        badges here.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {liProfile.certifications.map((cert, idx) => (
                          <div
                            key={`${cert.name}-${idx}`}
                            className="rounded-2xl bg-amber-50/70 border border-amber-200/70 p-3.5 flex items-start gap-3"
                          >
                            <div className="h-9 w-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                              <Award className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-[#1d1d1f]">
                                {cert.name}
                              </div>
                              <div className="text-[11px] font-semibold text-amber-900 mt-0.5">
                                {cert.issuer}
                                {cert.date ? ` · Issued ${cert.date}` : ""}
                              </div>
                              {cert.credentialId && (
                                <div className="text-[10px] font-mono text-[#6e6e73] mt-0.5">
                                  Credential ID: {cert.credentialId}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Education Card */}
                  <div className="bento-card rounded-[28px] p-6 sm:p-7 space-y-4">
                    <div className="border-b border-black/5 pb-3">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                        <Building2 className="w-3.5 h-3.5" /> Education &amp; Academic Background
                      </div>
                      <h2 className="text-lg font-extrabold text-[#1d1d1f] tracking-tight mt-0.5">
                        Education
                      </h2>
                    </div>

                    <div className="space-y-3">
                      {(liProfile?.education && liProfile.education.length > 0
                        ? liProfile.education
                        : [
                            {
                              degree:
                                personaForm.college_branch ||
                                profile.college_branch ||
                                user.college_branch ||
                                "Engineering",
                              school: user.center
                                ? `${user.center} Hub`
                                : `${
                                    personaForm.college_branch ||
                                    profile.college_branch ||
                                    user.college_branch ||
                                    "University"
                                  } Campus`,
                              year:
                                personaForm.graduation_year ||
                                profile.graduation_year ||
                                user.graduation_year ||
                                "2026",
                            },
                          ]
                      ).map((edu, idx) => (
                        <div
                          key={`${edu.degree}-${idx}`}
                          className="rounded-2xl bg-[#f5f5f7] p-4 space-y-0.5"
                        >
                          <div className="text-xs font-extrabold text-[#1d1d1f]">{edu.degree}</div>
                          <div className="text-xs text-[#52525b]">{edu.school}</div>
                          {edu.year && (
                            <div className="text-[11px] font-semibold text-indigo-700">
                              Class / Year: {edu.year}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* c) Resume Auto-Fill Data Card & d) 1-Click External Job Form Auto-Filler Card */}
              <div className="grid grid-cols-1 2xl:grid-cols-12 gap-6 items-start min-w-0 max-w-full">
                {/* c) Resume Auto-Fill Data Card */}
                <div className="2xl:col-span-7 min-w-0 max-w-full bento-card rounded-[28px] p-6 sm:p-7 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/5 pb-4">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                        <Sparkles className="w-3.5 h-3.5" /> Structured Resume Profile
                      </div>
                      <h2 className="text-xl font-extrabold text-[#1d1d1f] tracking-tight mt-0.5">
                        Resume Auto-Fill Data
                      </h2>
                      <p className="text-xs text-[#6e6e73]">
                        Automatically prepared from your uploaded resume &amp; student profile for
                        instant form filling.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const summaryText = [
                          `Full Name: ${autoFillProfileSummary.full_name}`,
                          `Email: ${autoFillProfileSummary.email}`,
                          `Phone: ${autoFillProfileSummary.phone || "N/A"}`,
                          `Training Centre: ${autoFillProfileSummary.training_centre}`,
                          `Education / Branch: ${autoFillProfileSummary.education_branch || "N/A"}`,
                          `Graduation Year: ${autoFillProfileSummary.graduation_year || "N/A"}`,
                          `Experience Level: ${autoFillProfileSummary.experience_level}`,
                          `Expected Min CTC: ${autoFillProfileSummary.expected_min_ctc}`,
                          `LinkedIn URL: ${autoFillProfileSummary.linkedin_url || "N/A"}`,
                          `Naukri URL: ${autoFillProfileSummary.naukri_url || "N/A"}`,
                          `Skills: ${autoFillProfileSummary.skills.join(", ") || "N/A"}`,
                          `Target Roles: ${autoFillProfileSummary.target_roles.join(", ") || "N/A"}`,
                          `Preferred Cities: ${autoFillProfileSummary.preferred_cities.join(", ") || "N/A"}`,
                          "",
                          "--- JSON ---",
                          JSON.stringify(autoFillProfileSummary, null, 2),
                        ].join("\n");
                        void copyToClipboard(summaryText, "Copied Full Auto-Fill JSON & Summary!", "success");
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full btn-indigo text-xs font-semibold cursor-pointer shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy Full Auto-Fill JSON / Summary
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {[
                      { label: "Full Name", value: autoFillProfileSummary.full_name },
                      { label: "Email", value: autoFillProfileSummary.email },
                      { label: "Phone", value: autoFillProfileSummary.phone || "Not provided yet" },
                      { label: "Training Centre", value: autoFillProfileSummary.training_centre },
                      {
                        label: "Education / Branch",
                        value: autoFillProfileSummary.education_branch || "Not specified",
                      },
                      {
                        label: "Graduation Year",
                        value: autoFillProfileSummary.graduation_year || "2025",
                      },
                      {
                        label: "Experience Level",
                        value: autoFillProfileSummary.experience_level,
                      },
                      {
                        label: "Expected Min CTC",
                        value: autoFillProfileSummary.expected_min_ctc,
                      },
                      {
                        label: "LinkedIn URL",
                        value: autoFillProfileSummary.linkedin_url || "Not connected",
                      },
                      {
                        label: "Naukri URL",
                        value: autoFillProfileSummary.naukri_url || "Not connected",
                      },
                      {
                        label: "LinkedIn Experience",
                        value:
                          liProfile?.experience && liProfile.experience.length > 0
                            ? liProfile.experience
                                .map((e) => `${e.title} @ ${e.company} (${e.duration})`)
                                .join(" | ")
                            : autoFillProfileSummary.experience_level,
                      },
                      {
                        label: "Certifications",
                        value:
                          liProfile?.certifications && liProfile.certifications.length > 0
                            ? liProfile.certifications.map((c) => c.name).join(" | ")
                            : "Add via Sync LinkedIn",
                      },
                    ].map((field) => (
                      <div
                        key={field.label}
                        className="rounded-2xl bg-[#f5f5f7] px-4 py-3 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73]">
                            {field.label}
                          </div>
                          <div className="text-xs font-semibold text-[#1d1d1f] mt-0.5 break-all">
                            {field.value}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void copyToClipboard(field.value, `Copied ${field.label}!`, "info");
                          }}
                          title={`Copy ${field.label}`}
                          className="p-1.5 rounded-lg hover:bg-black/10 text-[#6e6e73] hover:text-[#1d1d1f] cursor-pointer shrink-0"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-3 pt-1">
                    <div className="rounded-2xl bg-[#f5f5f7] p-4">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73] mb-2">
                        Skills ({profile.skills.length})
                      </div>
                      {profile.skills.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {profile.skills.map((skill) => (
                            <span
                              key={skill}
                              className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100 text-xs font-semibold"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div className="text-xs text-[#6e6e73]">
                          Upload your resume to extract skills automatically.
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="rounded-2xl bg-[#f5f5f7] p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73] mb-2">
                          Target Roles
                        </div>
                        {profile.target_roles.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {profile.target_roles.map((role) => (
                              <span
                                key={role}
                                className="px-2.5 py-1 rounded-full bg-white text-[#1d1d1f] border border-black/10 text-xs font-semibold"
                              >
                                {role}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <div className="text-xs text-[#6e6e73]">No target roles set yet.</div>
                        )}
                      </div>

                      <div className="rounded-2xl bg-[#f5f5f7] p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73] mb-2">
                          Preferred Cities
                        </div>
                        {profile.preferred_locations.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {profile.preferred_locations.map((city) => (
                              <span
                                key={city}
                                className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold"
                              >
                                {city}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <div className="text-xs text-[#6e6e73]">Open to all locations.</div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* d) 1-Click External Job Form Auto-Filler Card */}
                <div className="2xl:col-span-5 min-w-0 max-w-full bento-card rounded-[28px] p-6 sm:p-7 space-y-5">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                      <Zap className="w-3.5 h-3.5" /> Safe Browser Form Companion
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1d1d1f] tracking-tight">
                      1-Click External Job Form Auto-Filler
                    </h2>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {[
                        "LinkedIn",
                        "Naukri",
                        "Upwork",
                        "Workday",
                        "Greenhouse",
                        "Lever",
                        "Indeed",
                      ].map((portal) => (
                        <span
                          key={portal}
                          className="px-2.5 py-0.5 rounded-full bg-[#f5f5f7] text-[11px] font-semibold text-[#52525b]"
                        >
                          {portal}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 p-4 text-xs text-indigo-950 leading-relaxed space-y-2">
                    <div>
                      <strong>How ApplyPulse Protects Your Accounts:</strong> Campus Drives &amp;
                      Direct HR Outreach auto-submit on the backend with your PDF resume attached.
                    </div>
                    <div>
                      For external portals where you are logged into your own account (LinkedIn,
                      Naukri, Upwork, Workday, Greenhouse, Lever, Indeed), drag the{" "}
                      <strong>&ldquo;⚡ ApplyPulse Auto-Fill&rdquo;</strong> button below to your
                      browser bookmarks bar (or click <strong>&ldquo;Test Auto-Fill Preview&rdquo;</strong>)
                      to fill Name, Email, Phone, LinkedIn, City, Skills, and Cover Letter on any
                      job application form in 1 click without risking account bans!
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#f5f5f7] p-4 space-y-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73]">
                      Step 1: Drag to Bookmarks Bar — or Copy / Preview
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <a
                        ref={setAutoFillBookmarkletHref}
                        onClick={(e) => {
                          e.preventDefault();
                          triggerSampleAutoFill();
                        }}
                        title="Drag me to your Browser Bookmarks Bar!"
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1d1d1f] hover:bg-black text-white text-xs font-bold shadow-sm cursor-grab active:cursor-grabbing text-decoration-none select-none"
                      >
                        <Zap className="w-3.5 h-3.5 text-amber-400" />
                        ⚡ ApplyPulse Auto-Fill
                      </a>

                      <button
                        type="button"
                        onClick={triggerSampleAutoFill}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Test Auto-Fill Preview
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          void copyToClipboard(
                            bookmarkletUrl,
                            "Copied Auto-Fill Bookmarklet Script! Paste it as a Bookmark URL in your browser.",
                            "success"
                          );
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-black/5 border border-black/10 text-xs font-semibold text-[#1d1d1f] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copy Auto-Fill Script
                      </button>
                    </div>
                    <p className="text-[11px] text-[#6e6e73] mb-0">
                      Tip: Press <strong>Ctrl+Shift+B</strong> (Windows) or{" "}
                      <strong>Cmd+Shift+B</strong> (Mac) to show your browser Bookmarks Bar, then
                      drag the dark pill onto it. On any job form, click the bookmark once!
                    </p>
                  </div>

                  {/* Interactive Test Auto-Fill Preview Sandbox */}
                  {showAutoFillPreview && (
                    <div className="rounded-2xl border border-emerald-200 bg-white p-4 space-y-3 shadow-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-extrabold text-[#1d1d1f]">
                          Live External Job Form Sandbox (Greenhouse / Workday Style)
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewFormFields({
                                name: "",
                                email: "",
                                phone: "",
                                linkedin: "",
                                city: "",
                                skills: "",
                                cover_letter: "",
                              });
                              setAutoFillBanner(null);
                            }}
                            className="px-2.5 py-1 rounded-full bg-[#f5f5f7] text-[11px] font-semibold text-[#52525b] cursor-pointer"
                          >
                            Clear
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAutoFillPreview(false)}
                            className="p-1 rounded-full hover:bg-[#f5f5f7] text-[#6e6e73] cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {autoFillBanner && (
                        <div className="rounded-full bg-[#1d1d1f] text-white px-3.5 py-2 text-[11px] font-semibold flex items-center justify-between">
                          <span>{autoFillBanner}</span>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-[#6e6e73] mb-0.5">
                            Full Name
                          </label>
                          <input
                            type="text"
                            value={previewFormFields.name}
                            onChange={(e) =>
                              setPreviewFormFields({ ...previewFormFields, name: e.target.value })
                            }
                            placeholder="Applicant Name"
                            className="w-full rounded-xl editorial-input px-3 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-[#6e6e73] mb-0.5">
                            Email
                          </label>
                          <input
                            type="email"
                            value={previewFormFields.email}
                            onChange={(e) =>
                              setPreviewFormFields({ ...previewFormFields, email: e.target.value })
                            }
                            placeholder="Email Address"
                            className="w-full rounded-xl editorial-input px-3 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-[#6e6e73] mb-0.5">
                            Phone
                          </label>
                          <input
                            type="tel"
                            value={previewFormFields.phone}
                            onChange={(e) =>
                              setPreviewFormFields({ ...previewFormFields, phone: e.target.value })
                            }
                            placeholder="Phone Number"
                            className="w-full rounded-xl editorial-input px-3 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-[#6e6e73] mb-0.5">
                            Current City
                          </label>
                          <input
                            type="text"
                            value={previewFormFields.city}
                            onChange={(e) =>
                              setPreviewFormFields({ ...previewFormFields, city: e.target.value })
                            }
                            placeholder="Location / City"
                            className="w-full rounded-xl editorial-input px-3 py-1.5 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold uppercase text-[#6e6e73] mb-0.5">
                            LinkedIn URL
                          </label>
                          <input
                            type="url"
                            value={previewFormFields.linkedin}
                            onChange={(e) =>
                              setPreviewFormFields({
                                ...previewFormFields,
                                linkedin: e.target.value,
                              })
                            }
                            placeholder="https://linkedin.com/in/..."
                            className="w-full rounded-xl editorial-input px-3 py-1.5 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold uppercase text-[#6e6e73] mb-0.5">
                            Skills
                          </label>
                          <input
                            type="text"
                            value={previewFormFields.skills}
                            onChange={(e) =>
                              setPreviewFormFields({ ...previewFormFields, skills: e.target.value })
                            }
                            placeholder="Extracted Skills"
                            className="w-full rounded-xl editorial-input px-3 py-1.5 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold uppercase text-[#6e6e73] mb-0.5">
                            Cover Letter / Summary
                          </label>
                          <textarea
                            rows={4}
                            value={previewFormFields.cover_letter}
                            onChange={(e) =>
                              setPreviewFormFields({
                                ...previewFormFields,
                                cover_letter: e.target.value,
                              })
                            }
                            placeholder="Cover Letter"
                            className="w-full rounded-xl editorial-input p-2.5 text-xs font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 1C: ATS SCORE & AI CAREER COPILOT STUDIO */}
          {activeTab === "ats" && (
            <AtsStudioTab
              user={user}
              profile={profile}
              jobs={jobs}
              initialJobId={atsTargetJobId}
              onAddSkills={async (newSkills: string[]) => {
                const seen = new Set(profile.skills.map((s) => s.toLowerCase()));
                const additions: string[] = [];
                for (const raw of newSkills) {
                  const trimmed = (raw || "").trim();
                  if (trimmed && !seen.has(trimmed.toLowerCase())) {
                    seen.add(trimmed.toLowerCase());
                    additions.push(trimmed);
                  }
                }
                const merged = [...profile.skills, ...additions];
                setFormState((prev) => ({ ...prev, skills: merged }));
                const ok = await saveProfilePatch({ skills: merged }, true);
                if (ok && additions.length > 0) {
                  notify(
                    `Added ${additions.length} missing skill(s) to your profile & refreshed ATS score!`,
                    "success"
                  );
                }
                await loadData();
              }}
              notify={notify}
            />
          )}

          {/* TAB 1D: 6-LEVEL LIVE AI INTERVIEW SIMULATOR (ZERO EXTERNAL API KEYS) */}
          {activeTab === "interview" && (
            <LiveInterviewArena
              profile={{
                full_name: liProfile?.fullName || profile.full_name || user.full_name,
                headline: displayHeadline,
                experience_level:
                  personaForm.candidate_track === "working_professional"
                    ? personaForm.years_of_experience ||
                      liProfile?.totalExperience ||
                      profile.experience_level
                    : "Graduating Student / Fresher",
                candidate_track: personaForm.candidate_track,
                skills: profile.skills,
                target_roles: profile.target_roles,
                college_branch:
                  personaForm.college_branch || profile.college_branch || user.college_branch,
                graduation_year:
                  personaForm.graduation_year || profile.graduation_year || user.graduation_year,
                current_company:
                  personaForm.current_company || liProfile?.experience?.[0]?.company || "",
                current_designation:
                  personaForm.current_designation || liProfile?.experience?.[0]?.title || "",
                years_of_experience:
                  personaForm.years_of_experience || liProfile?.totalExperience || "",
              }}
              jobs={jobs}
              onStageUnlocked={() => {
                void loadData();
              }}
            />
          )}

          {/* TAB 2: 3. SPLIT-SCREEN JOB PORTAL (LEFT LIST + RIGHT LIVE APPLY PANEL) */}
          {activeTab === "jobs" && (
            <div className="w-full max-w-full min-w-0 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0 max-w-full">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                    <Globe className="w-3.5 h-3.5" /> {JOB_PLATFORMS.length >= 120 ? "120+" : "100+"} Global &amp; International Job Websites, Big Tech &amp; Direct ATS
                  </div>
                  <h1 className="text-2xl font-extrabold text-[#1d1d1f] tracking-tight mt-0.5">
                    Jobs, International Portals &amp; Campus Drives ({JOB_PLATFORMS.length} Websites)
                  </h1>
                  <p className="text-xs text-[#6e6e73]">
                    Filter across {JOB_PLATFORMS.length} India, USA, Canada, UK, Europe, Dubai/UAE, Singapore, Japan, Australia, Big Tech &amp; Direct ATS portals — inspect skills, check ATS score, and apply.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSyncJobs}
                    disabled={syncingJobs}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-black/15 hover:bg-[#f5f5f7] text-xs font-semibold text-[#1d1d1f] cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingJobs ? "animate-spin" : ""}`} />
                    {syncingJobs
                      ? `Syncing ${JOB_PLATFORMS.length} Websites...`
                      : `Sync All ${JOB_PLATFORMS.length} Websites`}
                  </button>
                  {(jobSource !== "all" || jobCategoryTab !== "all") && (
                    <button
                      type="button"
                      onClick={() => handleRunAutopilot(jobSource, jobCategoryTab)}
                      disabled={runningAutopilot}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-bold text-indigo-700 cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      {jobSource !== "all"
                        ? `Apply ${getPlatformLabel(jobSource)} (${filteredJobs.length})`
                        : `Apply Category (${filteredJobs.length})`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRunAutopilot("all", "all")}
                    disabled={runningAutopilot}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-indigo text-xs font-semibold cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    {runningAutopilot
                      ? "Applying All..."
                      : `⚡ Auto-Apply All ${jobs.length} Jobs`}
                  </button>
                </div>
              </div>

              {externalApplyQueue.length > 0 && (
                <div className="bento-card rounded-3xl p-5 border border-indigo-200 bg-gradient-to-br from-indigo-50/80 via-white to-emerald-50/40 space-y-3 min-w-0 max-w-full">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">
                        <Sparkles className="w-3.5 h-3.5" /> External Website Agentic Apply Queue ({externalApplyQueue.length} Ready)
                      </div>
                      <p className="text-xs text-[#52525b] mt-0.5">
                        These external sites don&apos;t publish an HR email — your JD-tailored cover letter &amp; autofill packet are prepared. Click to open the site and paste/autofill directly.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void launchBatchExternalSites(3)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-indigo text-xs font-bold cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        {extensionReady
                          ? `⚡ Swarm Auto-Fill Top ${Math.min(3, externalApplyQueue.length)} Sites`
                          : `Launch Top ${Math.min(3, externalApplyQueue.length)} Sites`}
                      </button>
                      {!extensionReady && (
                        <a
                          href="/applypulse-chrome-extension.zip"
                          download="applypulse-chrome-extension.zip"
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 hover:bg-emerald-100 text-decoration-none"
                          title="Unzip and Load Unpacked in chrome://extensions for automatic form fill + resume upload on external job sites"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Swarm Extension (.zip)
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setExternalApplyQueue([])}
                        className="px-3 py-2 rounded-full bg-white border border-black/10 text-xs font-semibold text-[#52525b] hover:text-[#1d1d1f] cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {externalApplyQueue.slice(0, 6).map((item, idx) => (
                      <div
                        key={item.applicationId || item.jobId || `${item.company}-${item.roleTitle}-${idx}`}
                        className="rounded-2xl bg-white border border-black/10 p-3.5 flex flex-col justify-between gap-2.5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#1d1d1f] truncate">
                              {item.company}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold whitespace-nowrap">
                              {item.atsPlatform} · {item.matchScore}%
                            </span>
                          </div>
                          <div className="text-xs text-[#52525b] truncate mt-0.5">
                            {item.roleTitle}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openExternalApplyCockpit(item)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            Guided Cockpit
                          </button>
                          <button
                            type="button"
                            onClick={() => void launchExternalSiteApply(item)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-[#1d1d1f] hover:bg-black text-white text-xs font-semibold cursor-pointer"
                            title="Open site directly in a new tab & copy cover letter"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Open
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {externalOpenedApps.length > 0 && (
                <div className="bento-card rounded-3xl p-5 border border-amber-200 bg-gradient-to-br from-amber-50/80 via-white to-orange-50/40 space-y-3 min-w-0 max-w-full">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
                        <Clock className="w-3.5 h-3.5" /> Pending Confirmation (Opened) ({externalOpenedApps.length})
                      </div>
                      <p className="text-xs text-[#52525b] mt-0.5">
                        You opened these external websites. Confirm only after submitting your application on their site — opened links do not count toward Applications Submitted until confirmed.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAppFilter("external_opened");
                        setActiveTab("applications");
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-white border border-amber-300 text-xs font-bold text-amber-900 hover:bg-amber-50 cursor-pointer"
                    >
                      View All in Tracker →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {externalOpenedApps.slice(0, 6).map((item) => (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-white border border-amber-200/80 p-3.5 flex flex-col justify-between gap-2.5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#1d1d1f] truncate">
                              {item.company}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold whitespace-nowrap">
                              Opened · Pending
                            </span>
                          </div>
                          <div className="text-xs text-[#52525b] truncate mt-0.5">
                            {item.role_title}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmingExternalApp({
                                id: item.id,
                                company: item.company,
                                role_title: item.role_title,
                                apply_url: item.apply_url,
                              })
                            }
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Submitted
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleReturnExternalToQueue(item.id, item.company)}
                            className="px-2.5 py-1.5 rounded-xl bg-[#f5f5f7] hover:bg-black/10 text-[#1d1d1f] text-[11px] font-semibold cursor-pointer"
                          >
                            Not Submitted
                          </button>
                          {item.apply_url && (
                            <a
                              href={normalizeExternalUrl(item.apply_url)}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1.5 rounded-xl bg-white border border-black/10 text-[11px] font-semibold text-[#1d1d1f] text-decoration-none"
                              title="Open site again"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Platform Ecosystem Category Bar + Inline Website Search + Website Filter Pills */}
              <div className="bento-card rounded-3xl p-4 space-y-3 min-w-0 max-w-full overflow-hidden">
                {/* 1. Platform Ecosystem Category Bar + Inline Portal Search */}
                <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    {JOB_PLATFORM_CATEGORIES.map((cat) => {
                      const isCatActive = jobCategoryTab === cat.id;
                      const catSet =
                        cat.id === "all"
                          ? null
                          : new Set(
                              JOB_PLATFORMS.filter((p) => p.category === cat.id).map((p) => p.id)
                            );
                      const catJobCount = catSet
                        ? jobs.filter((j) => catSet.has(j.source)).length
                        : jobs.length;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setJobCategoryTab(cat.id);
                            setJobSource("all");
                            const firstInCat = catSet
                              ? jobs.find((j) => catSet.has(j.source))
                              : jobs[0];
                            if (firstInCat) setActiveJobId(firstInCat.id);
                          }}
                          className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                            isCatActive
                              ? "bg-[#1d1d1f] text-white shadow-2xs"
                              : "bg-[#f5f5f7] text-[#3f3f46] hover:bg-black/10 hover:text-[#1d1d1f]"
                          }`}
                        >
                          {cat.label}{" "}
                          <span className={isCatActive ? "text-white/75" : "text-[#6e6e73]"}>
                            ({catJobCount})
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Compact Inline Search Across 120+ Global & International Job Websites */}
                  <div className="relative w-full sm:w-72 lg:w-80 min-w-0 max-w-full">
                    <Search className="w-3.5 h-3.5 text-[#6e6e73] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={platformSearch}
                      onChange={(e) => setPlatformSearch(e.target.value)}
                      placeholder="Search 120+ global & India sites (Google, Reed UK, StepStone, Bayt, Stripe, TCS...)"
                      className="w-full max-w-full min-w-0 rounded-full editorial-input pl-8 pr-7 py-1.5 text-[11px]"
                    />
                    {platformSearch && (
                      <button
                        type="button"
                        onClick={() => setPlatformSearch("")}
                        title="Clear website search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6e6e73] hover:text-[#1d1d1f] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* 2. Website Filter Pills within Selected Category / Search */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-black/5 min-w-0">
                  {(() => {
                    const pq = platformSearch.trim().toLowerCase();
                    const sourceCountsMap = new Map<string, number>();
                    for (const j of jobs) {
                      sourceCountsMap.set(j.source, (sourceCountsMap.get(j.source) || 0) + 1);
                    }
                    const categoryFiltered =
                      jobCategoryTab === "all"
                        ? JOB_PLATFORMS
                        : JOB_PLATFORMS.filter((p) => p.category === jobCategoryTab);
                    const matchingPlatforms = (
                      pq
                        ? categoryFiltered.filter(
                            (p) =>
                              p.label.toLowerCase().includes(pq) ||
                              p.id.toLowerCase().includes(pq) ||
                              p.category.toLowerCase().includes(pq)
                          )
                        : categoryFiltered
                    )
                      .slice()
                      .sort(
                        (a, b) =>
                          (sourceCountsMap.get(b.id) || 0) - (sourceCountsMap.get(a.id) || 0)
                      );
                    const activePlatforms = matchingPlatforms.filter(
                      (p) => (sourceCountsMap.get(p.id) || 0) > 0 || p.id === jobSource
                    );
                    const hiddenZeroCount = Math.max(
                      0,
                      matchingPlatforms.length - activePlatforms.length
                    );
                    const shouldCollapse = !pq && !showAllPlatformPills && activePlatforms.length > 0;
                    let visiblePlatforms = shouldCollapse ? activePlatforms : matchingPlatforms;
                    if (
                      shouldCollapse &&
                      jobSource !== "all" &&
                      !visiblePlatforms.some((p) => p.id === jobSource)
                    ) {
                      const selectedMeta = matchingPlatforms.find((p) => p.id === jobSource);
                      if (selectedMeta) visiblePlatforms = [selectedMeta, ...visiblePlatforms];
                    }
                    const allCatCount = categoryPlatformSet
                      ? jobs.filter((j) => categoryPlatformSet.has(j.source)).length
                      : jobs.length;
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setJobSource("all");
                            const firstJob = categoryPlatformSet
                              ? jobs.find((j) => categoryPlatformSet.has(j.source))
                              : jobs[0];
                            if (firstJob) setActiveJobId(firstJob.id);
                          }}
                          className={`px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                            jobSource === "all"
                              ? "bg-indigo-600 text-white"
                              : "bg-white border border-black/10 text-[#52525b] hover:text-[#1d1d1f]"
                          }`}
                        >
                          {jobCategoryTab === "all"
                            ? `All Live Sources (${activePlatforms.length})`
                            : "All in Category"}{" "}
                          <span className={jobSource === "all" ? "text-white/80" : "text-[#6e6e73]"}>
                            ({allCatCount})
                          </span>
                        </button>
                        {visiblePlatforms.map((platform) => {
                          const count = sourceCountsMap.get(platform.id) || 0;
                          const isActive = jobSource === platform.id;
                          return (
                            <button
                              key={platform.id}
                              type="button"
                              onClick={() => {
                                setJobSource(platform.id);
                                const firstInSource = jobs.find((j) => j.source === platform.id);
                                if (firstInSource) setActiveJobId(firstInSource.id);
                              }}
                              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                                isActive
                                  ? "bg-indigo-600 text-white"
                                  : "bg-white border border-black/10 text-[#52525b] hover:text-[#1d1d1f]"
                              }`}
                            >
                              {platform.label}{" "}
                              <span className={isActive ? "text-white/80" : "text-[#6e6e73]"}>
                                ({count})
                              </span>
                            </button>
                          );
                        })}
                        {pq && matchingPlatforms.length === 0 && (
                          <span className="text-xs text-[#6e6e73] px-2">
                            No website matches &ldquo;{platformSearch}&rdquo; in this tab.
                          </span>
                        )}
                        {!pq && hiddenZeroCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowAllPlatformPills((v) => !v)}
                            className="px-3 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold transition cursor-pointer"
                          >
                            {showAllPlatformPills
                              ? "Hide (0) Portals"
                              : `+ Show ${hiddenZeroCount} Direct Career Portals`}
                          </button>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* 1-Click Live Skill-Matched Search Across All 106 Integrated Job Websites */}
              <div className="bento-card rounded-2xl p-3.5 flex flex-wrap items-center gap-1.5 min-w-0 max-w-full overflow-hidden">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73] me-1">
                  Instant Search with Your Skills:
                </span>
                {(() => {
                  const rawKw =
                    profile.target_roles[0] ||
                    profile.skills.slice(0, 2).join(" ") ||
                    "Software Developer";
                  const kwEncoded = encodeURIComponent(rawKw);
                  const kwSlug =
                    rawKw
                      .trim()
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "-")
                      .replace(/^-|-$/g, "") || "software-developer";
                  const pq = platformSearch.trim().toLowerCase();
                  const baseCandidates =
                    jobCategoryTab === "all"
                      ? JOB_PLATFORMS
                      : JOB_PLATFORMS.filter((p) => p.category === jobCategoryTab);
                  const candidatePlatforms = pq
                    ? baseCandidates.filter(
                        (p) =>
                          p.label.toLowerCase().includes(pq) || p.id.toLowerCase().includes(pq)
                      )
                    : baseCandidates;
                  const displayedPlatforms =
                    jobCategoryTab === "all" && !pq && !showAllSearchSites
                      ? candidatePlatforms.slice(0, 18)
                      : candidatePlatforms;
                  return (
                    <>
                      {displayedPlatforms.map((pl) => {
                        const targetUrl = pl.buildSearchUrl(kwEncoded, kwSlug);
                        const isExternal = /^https?:\/\//i.test(targetUrl);
                        if (!isExternal) {
                          return (
                            <button
                              key={pl.id}
                              type="button"
                              onClick={() => setJobSource(pl.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-semibold cursor-pointer transition"
                            >
                              {pl.label}
                            </button>
                          );
                        }
                        return (
                          <a
                            key={pl.id}
                            href={targetUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f5f5f7] hover:bg-indigo-50 hover:text-indigo-700 text-[11px] font-semibold text-[#1d1d1f] text-decoration-none transition"
                          >
                            {pl.label} <ExternalLink className="w-3 h-3" />
                          </a>
                        );
                      })}
                      {jobCategoryTab === "all" && !pq && candidatePlatforms.length > 18 && (
                        <button
                          type="button"
                          onClick={() => setShowAllSearchSites((v) => !v)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold cursor-pointer transition"
                        >
                          {showAllSearchSites
                            ? "Show Top 18"
                            : `Show All ${JOB_PLATFORMS.length} Websites`}
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>

              {/* Resume Relevance Sort & Skill-Match Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 px-1 min-w-0 max-w-full">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setOnlySkillMatchedJobs((prev) => !prev);
                      setActiveJobId(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer border ${
                      onlySkillMatchedJobs
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs"
                        : "bg-white hover:bg-emerald-50 text-[#1d1d1f] border-black/10"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Matched to My Skills (65%+)</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                        onlySkillMatchedJobs ? "bg-white/20 text-white" : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {skillMatchedJobsCount}
                    </span>
                  </button>
                  {profile.skills.slice(0, 4).map((sk) => (
                    <span
                      key={sk}
                      className="px-2.5 py-1 rounded-full bg-indigo-50/80 border border-indigo-100 text-indigo-800 text-[11px] font-semibold"
                    >
                      ✓ {sk}
                    </span>
                  ))}
                </div>

                <div className="inline-flex items-center rounded-full bg-white border border-black/10 p-0.5 text-xs font-bold shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setJobSortBy("best_match");
                      setActiveJobId(null);
                    }}
                    className={`px-3 py-1 rounded-full transition cursor-pointer ${
                      jobSortBy === "best_match"
                        ? "bg-[#1d1d1f] text-white shadow-2xs"
                        : "text-[#52525b] hover:text-[#1d1d1f]"
                    }`}
                  >
                    🎯 Best Match for Your Resume
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setJobSortBy("latest");
                      setActiveJobId(null);
                    }}
                    className={`px-3 py-1 rounded-full transition cursor-pointer ${
                      jobSortBy === "latest"
                        ? "bg-[#1d1d1f] text-white shadow-2xs"
                        : "text-[#52525b] hover:text-[#1d1d1f]"
                    }`}
                  >
                    🕒 Latest Posted
                  </button>
                </div>
              </div>

              {filteredJobs.length === 0 ? (
                <div className="bento-card rounded-3xl p-12 text-center space-y-3">
                  <Briefcase className="w-8 h-8 text-[#6e6e73] mx-auto" />
                  <div className="text-sm font-bold text-[#1d1d1f]">No matching jobs found</div>
                  <p className="text-xs text-[#6e6e73]">
                    Click Sync to fetch live jobs or clear your search filter.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start min-w-0 max-w-full">
                  {/* LEFT SCROLLABLE JOB LIST */}
                  <div className="xl:col-span-5 min-w-0 max-w-full space-y-2.5 max-h-[740px] overflow-y-auto no-scrollbar pr-1">
                    {filteredJobs.map((job) => {
                      const isSelected = activeJob?.id === job.id;
                      return (
                        <button
                          key={job.id}
                          type="button"
                          data-swarm-target="job-card"
                          onClick={() => setActiveJobId(job.id)}
                          className={`w-full text-left rounded-2xl p-4 transition cursor-pointer border ${
                            isSelected
                              ? "bg-white border-indigo-500 shadow-md ring-2 ring-indigo-500/15"
                              : "bg-white border-black/[0.07] hover:border-black/20"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                    job.source === "campus_drive"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-[#f5f5f7] text-[#6e6e73]"
                                  }`}
                                >
                                  {job.source === "campus_drive"
                                    ? "Campus Drive"
                                    : getPlatformLabel(job.source)}
                                </span>
                                {job.application_status && (
                                  <span
                                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                      job.application_status === "external_opened"
                                        ? "bg-amber-100 text-amber-800"
                                        : job.application_status === "queued"
                                          ? "bg-[#f5f5f7] text-[#52525b]"
                                          : job.application_status === "failed"
                                            ? "bg-rose-100 text-rose-800"
                                            : "bg-emerald-50 text-emerald-700"
                                    }`}
                                  >
                                    {job.application_status === "external_opened"
                                      ? "Opened · Pending"
                                      : VERIFIED_SUBMITTED_STATUSES.has(job.application_status)
                                        ? `✓ ${job.application_status}`
                                        : job.application_status}
                                  </span>
                                )}
                              </div>
                              <div className="text-sm font-bold text-[#1d1d1f] truncate">
                                {job.title}
                              </div>
                              <div className="text-xs text-[#6e6e73] truncate">
                                {job.company} · {job.location}
                              </div>
                              <div className="text-xs font-semibold text-emerald-700">
                                {job.salary}
                              </div>
                            </div>
                            <MatchRing score={job.match_score} size={44} />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* RIGHT LIVE JOB DETAIL & 1-CLICK APPLY PANE */}
                  {activeJob && (
                    <div className="xl:col-span-7 min-w-0 max-w-full bento-card rounded-[28px] p-6 sm:p-7 space-y-5 xl:sticky xl:top-0">
                      <div className="flex items-start justify-between gap-4 border-b border-black/5 pb-5">
                        <div className="space-y-1.5 min-w-0">
                          <span
                            className={`inline-block text-[10px] font-bold uppercase px-2.5 py-1 rounded-full ${
                              activeJob.source === "campus_drive"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-indigo-50 text-indigo-700"
                            }`}
                          >
                            {activeJob.source === "campus_drive"
                              ? "Campus & Direct Drive · Instant Direct Apply"
                              : getPlatformLabel(activeJob.source)}
                          </span>
                          <h2 className="text-2xl font-extrabold text-[#1d1d1f] tracking-tight">
                            {activeJob.title}
                          </h2>
                          <div className="text-sm font-semibold text-[#52525b]">
                            {activeJob.company} ·{" "}
                            <span className="font-normal text-[#6e6e73]">{activeJob.location}</span>
                          </div>
                          <div className="text-sm font-bold text-emerald-700">
                            {activeJob.salary}
                          </div>
                        </div>
                        <MatchRing score={activeJob.match_score} size={58} />
                      </div>

                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-[#6e6e73] mb-2">
                          Role Description
                        </div>
                        <p className="text-xs sm:text-sm text-[#3f3f46] leading-relaxed">
                          {activeJob.description}
                        </p>
                      </div>

                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-[#6e6e73] mb-2">
                          Required &amp; Matched Skills
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {activeJob.tags.map((tag) => {
                            const matched = activeJob.matched_skills.some(
                              (ms) => ms.toLowerCase() === tag.toLowerCase()
                            );
                            return (
                              <span
                                key={tag}
                                className={`text-xs px-3 py-1 rounded-full font-semibold ${
                                  matched
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-[#f5f5f7] text-[#52525b]"
                                }`}
                              >
                                {matched ? "✓ " : ""}
                                {tag}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      {/* Tailored Cover Letter Preview (Resume + LinkedIn + JD-Aligned Tech) */}
                      {activeJobTailoredNote && (() => {
                        const tailoredNote = activeJobTailoredNote;
                        return (
                          <div className="space-y-2.5 min-w-0 max-w-full">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-bold uppercase tracking-wider text-[#6e6e73]">
                                  Tailored Application Note
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-sky-50 text-[#0a66c2] text-[10px] font-bold">
                                  ✓ LinkedIn + Resume
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {(["executive", "technical", "concise"] as const).map((st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() => setJobCoverStyle(st)}
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold capitalize transition cursor-pointer ${
                                      jobCoverStyle === st
                                        ? "bg-[#1d1d1f] text-white"
                                        : "bg-[#f5f5f7] text-[#52525b] hover:text-[#1d1d1f]"
                                    }`}
                                  >
                                    {st}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => {
                                    void copyToClipboard(
                                      tailoredNote.body,
                                      "Copied tailored Resume + LinkedIn cover letter!",
                                      "success"
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 text-xs font-bold text-indigo-700 cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" /> Copy Note
                                </button>
                              </div>
                            </div>

                            {/* Word-Boundary Verified Aligned Tech Pills */}
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[#6e6e73] mr-1">
                                Aligned Tech:
                              </span>
                              {tailoredNote.relevantTech.map((tech) => (
                                <span
                                  key={tech}
                                  className="px-2.5 py-0.5 rounded-full bg-indigo-50/80 border border-indigo-100 text-indigo-800 text-[10px] font-semibold"
                                >
                                  {tech}
                                </span>
                              ))}
                            </div>

                            <textarea
                              readOnly
                              rows={8}
                              value={tailoredNote.body}
                              className="w-full max-w-full min-w-0 rounded-2xl editorial-input p-3.5 text-xs font-mono leading-relaxed"
                            />
                          </div>
                        );
                      })()}

                      {/* Primary Action Bar */}
                      {(() => {
                        const matchingJobApp = applications.find(
                          (a) =>
                            a.company.toLowerCase() === activeJob.company.toLowerCase() &&
                            a.role_title.toLowerCase() === activeJob.title.toLowerCase()
                        );
                        const isJobVerifiedApplied =
                          (matchingJobApp && isVerifiedSubmittedApp(matchingJobApp)) ||
                          Boolean(
                            activeJob.application_status &&
                              VERIFIED_SUBMITTED_STATUSES.has(activeJob.application_status)
                          );
                        const isJobExternalOpened =
                          matchingJobApp?.status === "external_opened" ||
                          activeJob.application_status === "external_opened";
                        const jobCoverText = activeJobTailoredNote?.body ?? buildCoverLetterForJob(activeJob);

                        return (
                          <div className="space-y-2.5 pt-2">
                            {activeJob.source === "campus_drive" && !hasUploadedResume && (
                              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                                <span>
                                  Upload your resume (PDF/DOCX) in Settings before applying directly to Campus Drives.
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setActiveTab("settings")}
                                  className="font-bold underline cursor-pointer shrink-0"
                                >
                                  Upload Resume →
                                </button>
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-2.5">
                              {activeJob.source === "campus_drive" ? (
                                isJobVerifiedApplied ? (
                                  <span className="inline-flex items-center gap-1.5 px-5 py-3 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
                                    <CheckCircle2 className="w-4 h-4" /> ✓ Applied (Verified)
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleJobApply(activeJob, "applied")}
                                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white cursor-pointer"
                                  >
                                    <Building2 className="w-4 h-4" />
                                    Apply Directly with Resume
                                  </button>
                                )
                              ) : isJobVerifiedApplied ? (
                                <>
                                  <span className="inline-flex items-center gap-1.5 px-5 py-3 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
                                    <CheckCircle2 className="w-4 h-4" /> ✓ Applied (Verified)
                                  </span>
                                  {activeJob.apply_url && (
                                    <a
                                      href={normalizeExternalUrl(activeJob.apply_url)}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-xs font-semibold text-[#1d1d1f] text-decoration-none"
                                    >
                                      View Listing <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                </>
                              ) : isJobExternalOpened ? (
                                <>
                                  {activeJob.apply_url && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void launchExternalSiteApply({
                                          applicationId: matchingJobApp?.id || 0,
                                          jobId: activeJob.id,
                                          company: activeJob.company,
                                          roleTitle: activeJob.title,
                                          applyUrl: activeJob.apply_url,
                                          atsPlatform: getPlatformLabel(activeJob.source),
                                          coverLetter: jobCoverText,
                                        })
                                      }
                                      className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-xs font-semibold text-[#1d1d1f] cursor-pointer"
                                    >
                                      Open Site Again <ExternalLink className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmingExternalApp({
                                        id: matchingJobApp?.id || 0,
                                        jobId: activeJob.id,
                                        company: activeJob.company,
                                        role_title: activeJob.title,
                                        apply_url: activeJob.apply_url,
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 px-5 py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-4 h-4" /> Confirm Submitted
                                  </button>
                                  {matchingJobApp && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleReturnExternalToQueue(
                                          matchingJobApp.id,
                                          activeJob.company
                                        )
                                      }
                                      className="px-4 py-3 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-xs font-semibold text-[#1d1d1f] cursor-pointer"
                                    >
                                      Not Submitted / Return to Queue
                                    </button>
                                  )}
                                </>
                              ) : (
                                <>
                                  {activeJob.apply_url && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void launchExternalSiteApply({
                                          applicationId: matchingJobApp?.id || 0,
                                          jobId: activeJob.id,
                                          company: activeJob.company,
                                          roleTitle: activeJob.title,
                                          applyUrl: activeJob.apply_url,
                                          atsPlatform: getPlatformLabel(activeJob.source),
                                          coverLetter: jobCoverText,
                                        })
                                      }
                                      className="inline-flex items-center gap-2 px-5 py-3 rounded-full btn-editorial text-xs font-semibold cursor-pointer"
                                    >
                                      Open Job &amp; Apply <ExternalLink className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleJobApply(activeJob, "queued")}
                                    className="px-4 py-3 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-xs font-semibold text-[#1d1d1f] cursor-pointer"
                                  >
                                    Save to Queue
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setAtsTargetJobId(activeJob.id);
                                  setActiveTab("ats");
                                }}
                                className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-extrabold text-indigo-700 transition cursor-pointer shadow-2xs"
                              >
                                <Sparkles className="w-4 h-4 text-indigo-600" />
                                🎯 Check ATS Score &amp; Tailor Resume
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2B: WORLDWIDE REALTIME HACKATHONS (NO AUTO-APPLY) */}
          {activeTab === "hackathons" && (
            <HackathonsTab
              profile={profile}
              notify={notify}
              initialHackathons={hackathons}
              onHackathonsUpdated={(updated) => setHackathons(updated)}
            />
          )}

          {/* TAB 3: DIRECT HR OUTREACH */}
          {activeTab === "hr" && (
            <div className="w-full max-w-full min-w-0 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-extrabold text-[#1d1d1f] tracking-tight">
                    Direct HR Email Outreach
                  </h1>
                  <p className="text-xs text-[#6e6e73]">
                    Send real personalized emails with your resume PDF attached directly to verified
                    company HRs.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRunAutopilot("hr_email", "all")}
                    disabled={runningAutopilot}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full btn-indigo text-xs font-semibold cursor-pointer"
                  >
                    <Zap className="w-4 h-4" />
                    {runningAutopilot
                      ? "Sending Batch..."
                      : `⚡ Auto-Apply Next ${Math.min(25, unappliedHrCount || contacts.length)} HR Contacts (25/batch)`}
                  </button>
                  {user.role === "admin" && (
                    <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full btn-editorial text-xs font-semibold cursor-pointer mb-0">
                      <FileSpreadsheet className="w-4 h-4" />
                      {uploadingExcel ? "Importing..." : "Import HR Excel (.xlsx)"}
                      <input
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        className="hidden"
                        onChange={handleExcelUpload}
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-[#6e6e73] absolute left-3.5 top-2.5" />
                <input
                  type="text"
                  value={hrSearch}
                  onChange={(e) => setHrSearch(e.target.value)}
                  placeholder="Search company, city, HR email..."
                  className="w-full rounded-full editorial-input pl-10 pr-4 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0 max-w-full">
                {filteredContacts.slice(0, hrVisibleCount).map((c) => {
                  const isAlreadySent = Boolean(
                    c.application_status && VERIFIED_SUBMITTED_STATUSES.has(c.application_status)
                  );
                  return (
                  <div
                    key={c.id}
                    className="min-w-0 max-w-full bento-card bento-card-hover rounded-3xl p-5 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-[#1d1d1f] text-sm">{c.company}</h3>
                          {c.application_status && (
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                c.application_status === "external_opened"
                                  ? "bg-amber-100 text-amber-800"
                                  : c.application_status === "queued"
                                    ? "bg-[#f5f5f7] text-[#52525b]"
                                    : c.application_status === "failed"
                                      ? "bg-rose-100 text-rose-800"
                                      : "bg-emerald-50 text-emerald-700"
                              }`}
                            >
                              {c.application_status === "external_opened"
                                ? "Opened · Pending"
                                : isAlreadySent
                                  ? `✓ ${c.application_status}`
                                  : c.application_status}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-indigo-600 font-semibold mt-0.5">
                          {c.company_type}
                        </div>
                        <div className="text-xs text-[#6e6e73] mt-0.5">{c.location || "India"}</div>
                      </div>
                      <MatchRing score={c.match_score} size={46} />
                    </div>

                    <div className="text-xs font-mono text-[#1d1d1f] bg-[#f5f5f7] rounded-xl px-3 py-2 truncate">
                      {c.primary_email}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-black/5">
                      {c.careers_url ? (
                        <a
                          href={c.careers_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-[#6e6e73] hover:text-[#1d1d1f]"
                        >
                          Careers <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-[11px] text-[#6e6e73]">{c.source_file}</span>
                      )}
                      <button
                        onClick={() => openHrModal(c)}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold cursor-pointer ${
                          isAlreadySent
                            ? "bg-[#f5f5f7] hover:bg-black/10 text-[#1d1d1f]"
                            : "btn-indigo"
                        }`}
                      >
                        <Send className="w-3.5 h-3.5" />
                        {isAlreadySent ? "Resend Email" : "Compose & Send"}
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>

              {filteredContacts.length > hrVisibleCount && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setHrVisibleCount((c) => c + 40)}
                    className="px-5 py-2.5 rounded-full bg-white border border-black/15 hover:bg-[#f5f5f7] text-xs font-bold text-[#1d1d1f] cursor-pointer"
                  >
                    Show More ({filteredContacts.length - hrVisibleCount} remaining)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: PLACEMENT TRACKER & INTERVIEW PIPELINE */}
          {activeTab === "applications" && (
            <div className="w-full max-w-full min-w-0 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-extrabold text-[#1d1d1f] tracking-tight">
                    Placement Tracker &amp; Interview Pipeline
                  </h1>
                  <p className="text-xs text-[#6e6e73]">
                    Live funnel of every application, Gmail-synced HR reply, scheduled interview,
                    and placement offer.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowLogEmailModal(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Log HR Reply / Interview
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("inbox")}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-black/10 hover:bg-[#f5f5f7] text-xs font-semibold text-[#1d1d1f] cursor-pointer"
                  >
                    <Inbox className="w-3.5 h-3.5 text-indigo-600" />
                    Read HR Replies ({inboxMessages.length})
                  </button>
                  <button
                    onClick={handleSyncGmailReplies}
                    disabled={syncingReplies}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-black/10 hover:bg-[#f5f5f7] text-xs font-semibold text-[#1d1d1f] cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingReplies ? "animate-spin" : ""}`} />
                    {syncingReplies ? "Scanning Gmail..." : (gmailLiveConnected || profile.smtp_verified || profile.google_gmail_connected) ? "Sync Gmail" : "Connect Gmail"}
                  </button>
                  {!(gmailLiveConnected || profile.smtp_verified || profile.google_gmail_connected) ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setActiveTab("jobs")}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-black/10 hover:bg-[#f5f5f7] text-xs font-semibold text-[#1d1d1f] cursor-pointer"
                      >
                        <Briefcase className="w-3.5 h-3.5 text-indigo-600" />
                        Browse Live Jobs →
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab("inbox");
                          setShowGmailConnectCard(true);
                          notify("Enter your Gmail + 16-letter Google App Password below to connect live Gmail sync!", "info");
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-indigo text-xs font-semibold cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Connect Live Gmail
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleRunAutopilot("all", "all")}
                      disabled={runningAutopilot}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-full btn-indigo text-xs font-semibold cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" />{" "}
                      {runningAutopilot ? "Sending Real HR Batch..." : "Send Real HR Batch"}
                    </button>
                  )}
                </div>
              </div>

              {/* 5-Stage Interactive Pipeline Funnel Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3.5">
                {[
                  {
                    key: "all" as const,
                    label: "Total Tracked",
                    count: totalTrackedAppsCount,
                    sub: "All channels",
                    color: "text-[#1d1d1f]",
                  },
                  {
                    key: "submitted" as const,
                    label: "Applied",
                    count: submittedCount,
                    sub: "Submitted to portals/HR",
                    color: "text-[#1d1d1f]",
                  },
                  {
                    key: "replied" as const,
                    label: "HR Replies",
                    count: repliedCount,
                    sub: "Gmail & HR responses",
                    color: "text-indigo-600",
                  },
                  {
                    key: "interviews" as const,
                    label: "Interviews",
                    count: interviewCount,
                    sub: "Scheduled & active rounds",
                    color: "text-emerald-600",
                  },
                  {
                    key: "offers" as const,
                    label: "Offers & Placed",
                    count: offerCount,
                    sub: "Final selections",
                    color: "text-amber-600",
                  },
                ].map((stage) => {
                  const active = appFilter === stage.key;
                  return (
                    <button
                      key={stage.key}
                      type="button"
                      onClick={() => setAppFilter(stage.key)}
                      className={`text-left rounded-3xl p-4 transition cursor-pointer border ${
                        active
                          ? "bg-white border-indigo-500 shadow-md ring-2 ring-indigo-500/15"
                          : "bento-card bento-card-hover border-transparent"
                      }`}
                    >
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73]">
                        {stage.label}
                      </div>
                      <div className={`text-3xl font-extrabold mt-1 tracking-tight ${stage.color}`}>
                        {stage.count}
                      </div>
                      <div className="text-[11px] text-[#6e6e73] mt-0.5 truncate">{stage.sub}</div>
                    </button>
                  );
                })}
              </div>

              {/* Active Interviews Spotlight Strip whenever interviewCount > 0 */}
              {interviewCount > 0 && (
                <div className="pastel-hero rounded-3xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                      <Video className="w-4 h-4" /> Scheduled Interviews &amp; Active Rounds (
                      {interviewCount})
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("inbox")}
                      className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
                    >
                      View HR Emails in Inbox →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {applications
                      .filter(
                        (a) =>
                          Boolean(a.verified_submission) &&
                          (["interview", "offer", "placed"].includes(a.status) ||
                            Boolean(a.interview_round))
                      )
                      .slice(0, 6)
                      .map((iv) => {
                        const linkedMsg = inboxMessages.find((m) => m.application_id === iv.id);
                        return (
                          <div
                            key={iv.id}
                            className="rounded-2xl bg-white/95 border border-black/5 p-4 space-y-2 shadow-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-sm font-extrabold text-[#1d1d1f] truncate">
                                  {iv.company}
                                </div>
                                <div className="text-xs text-[#6e6e73] truncate">{iv.role_title}</div>
                              </div>
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase shrink-0">
                                {iv.interview_round || iv.status}
                              </span>
                            </div>
                            {(iv.interview_date || iv.interview_mode) && (
                              <div className="text-xs font-semibold text-indigo-700 flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {iv.interview_date || "Date TBD"}
                                  {iv.interview_mode ? ` · ${iv.interview_mode}` : ""}
                                </span>
                              </div>
                            )}
                            {iv.reply_summary && (
                              <div className="text-[11px] text-[#52525b] line-clamp-2">
                                {iv.reply_summary}
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {iv.meeting_link && (
                                <a
                                  href={normalizeExternalUrl(iv.meeting_link)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold text-decoration-none"
                                >
                                  <Video className="w-3 h-3" /> Join Call
                                </a>
                              )}
                              {linkedMsg && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedInboxId(linkedMsg.id);
                                    setActiveTab("inbox");
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-semibold cursor-pointer"
                                >
                                  <Mail className="w-3 h-3" /> Read HR Email
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openTrackModal(iv)}
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-[#1d1d1f] text-[11px] font-semibold cursor-pointer"
                              >
                                Edit Round
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Clickable Application Filter Bar */}
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: "all", label: `All Applications (${totalTrackedAppsCount})` },
                  { id: "submitted", label: `Submitted (${submittedCount})` },
                  {
                    id: "external_opened",
                    label: `Pending Confirmation (${externalOpenedCount})`,
                  },
                  { id: "replied", label: `HR Replied (${repliedCount})` },
                  { id: "interviews", label: `Interviews (${interviewCount})` },
                  { id: "offers", label: `Offers / Placed (${offerCount})` },
                  {
                    id: "queued",
                    label: `1-Click Queue (${appCounts?.queued ?? applications.filter((a) => a.status === "queued").length})`,
                  },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAppFilter(f.id as typeof appFilter)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      appFilter === f.id
                        ? "bg-[#1d1d1f] text-white"
                        : "bg-white border border-black/10 text-[#52525b] hover:text-[#1d1d1f]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {(() => {
                const visibleApps = applications.filter((a) => {
                  if (appFilter === "submitted") return isVerifiedSubmittedApp(a);
                  if (appFilter === "external_opened") return a.status === "external_opened";
                  if (appFilter === "replied")
                    return (
                      Boolean(a.verified_submission) &&
                      (a.hr_replied ||
                        ["replied", "interview", "offer", "placed"].includes(a.status))
                    );
                  if (appFilter === "interviews")
                    return (
                      Boolean(a.verified_submission) &&
                      (["interview", "offer", "placed"].includes(a.status) ||
                        Boolean(a.interview_round))
                    );
                  if (appFilter === "offers")
                    return (
                      Boolean(a.verified_submission) &&
                      ["offer", "placed"].includes(a.status)
                    );
                  if (appFilter === "queued") return a.status === "queued";
                  return true;
                });

                if (applications.length === 0) {
                  return (
                    <div className="bento-card rounded-3xl p-8 sm:p-10 text-center space-y-4 max-w-2xl mx-auto">
                      <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mx-auto text-indigo-600 shadow-xs">
                        <CheckCircle2 className="w-7 h-7 text-indigo-600" />
                      </div>
                      <div className="space-y-1.5">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-extrabold uppercase tracking-wider">
                          100% Genuine · Zero Fake Data
                        </div>
                        <h3 className="text-base sm:text-lg font-black text-[#1d1d1f] tracking-tight">
                          Realtime Placement Funnel
                        </h3>
                        <p className="text-xs text-[#6e6e73] leading-relaxed max-w-lg mx-auto">
                          Only real applications you submit to hiring portals, genuine HR outreach emails sent from your connected Gmail, and authentic recruiter replies synced live appear here. No fabricated or synthetic numbers.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                        <button
                          type="button"
                          onClick={() => setActiveTab("jobs")}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-indigo text-xs font-bold cursor-pointer"
                        >
                          <Briefcase className="w-3.5 h-3.5" />
                          Browse Live Jobs
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab("hr")}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-black/10 hover:bg-[#f5f5f7] text-xs font-bold text-[#1d1d1f] cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5 text-indigo-600" />
                          Send HR Outreach
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab("inbox");
                            setShowGmailConnectCard(true);
                            notify("Enter your Gmail + 16-letter Google App Password below to connect live Gmail sync!", "info");
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-xs font-bold text-[#1d1d1f] cursor-pointer"
                        >
                          <Mail className="w-3.5 h-3.5 text-indigo-600" />
                          Connect Live Gmail
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowLogEmailModal(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-xs font-bold text-emerald-800 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Log HR Reply
                        </button>
                      </div>
                    </div>
                  );
                }

                if (visibleApps.length === 0) {
                  return (
                    <div className="bento-card rounded-3xl p-10 text-center space-y-3">
                      <Clock className="w-8 h-8 text-[#6e6e73] mx-auto" />
                      <div className="text-sm font-bold text-[#1d1d1f]">
                        No items in &quot;{appFilter}&quot; yet ({applications.length} total applications tracked)
                      </div>
                      <p className="text-xs text-[#6e6e73]">
                        Sync Gmail to auto-detect HR replies &amp; interviews, or click Log HR Reply / Interview to record one.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowLogEmailModal(true)}
                          className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white cursor-pointer"
                        >
                          + Log HR Reply / Interview
                        </button>
                        {applications.length > 0 && appFilter !== "all" && (
                          <button
                            type="button"
                            onClick={() => setAppFilter("all")}
                            className="px-4 py-2 rounded-full btn-editorial text-xs font-semibold cursor-pointer"
                          >
                            Show All {applications.length} Applications
                          </button>
                        )}
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="w-full max-w-full min-w-0 bento-card rounded-3xl overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-black/5 bg-[#f5f5f7]/70 text-[11px] uppercase tracking-wider text-[#6e6e73]">
                          <th className="p-4">Company &amp; Role</th>
                          <th className="p-4">Channel</th>
                          <th className="p-4">HR Reply &amp; Interview</th>
                          <th className="p-4">Status</th>
                          <th className="p-4">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/5">
                        {visibleApps.map((app) => {
                          const linkedEmail = inboxMessages.find((m) => m.application_id === app.id);
                          return (
                            <tr key={app.id} className="hover:bg-[#f5f5f7]/50">
                              <td className="p-4">
                                <div className="font-bold text-[#1d1d1f]">{app.company}</div>
                                <div className="text-[#6e6e73]">{app.role_title}</div>
                                {app.recipient_email && (
                                  <div className="text-[11px] text-indigo-600 font-mono">
                                    {app.recipient_email}
                                  </div>
                                )}
                              </td>
                              <td className="p-4 whitespace-nowrap">
                                <span className="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full bg-[#f5f5f7] text-[#1d1d1f] font-semibold">
                                  {app.channel === "hr_email"
                                    ? "Direct HR Email"
                                    : getPlatformLabel(app.channel)}
                                </span>
                              </td>
                              <td className="p-4 max-w-xs text-[#52525b]">
                                <div>{app.delivery_note || "Tracked in portal"}</div>
                                {(app.hr_replied ||
                                  ["replied", "interview", "offer", "placed"].includes(app.status)) && (
                                  <div className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                    <MessageSquare className="w-3 h-3" /> HR Replied
                                    {app.interview_round ? ` · ${app.interview_round}` : ""}
                                  </div>
                                )}
                                {app.reply_summary && (
                                  <div className="text-[11px] text-[#1d1d1f] mt-1 italic">
                                    &ldquo;{app.reply_summary}&rdquo;
                                  </div>
                                )}
                                {app.interview_date && (
                                  <div className="text-[11px] text-indigo-700 font-semibold mt-0.5 inline-flex items-center gap-1">
                                    <Calendar className="w-3 h-3" /> {app.interview_date}{" "}
                                    {app.interview_mode ? `(${app.interview_mode})` : ""}
                                  </div>
                                )}
                                {app.meeting_link && (
                                  <div className="mt-1">
                                    <a
                                      href={normalizeExternalUrl(app.meeting_link)}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
                                    >
                                      <Video className="w-3 h-3" /> Join Meeting Link
                                    </a>
                                  </div>
                                )}
                              </td>
                              <td className="p-4">
                                <select
                                  value={app.status}
                                  onChange={(e) => handleStatusChange(app.id, e.target.value)}
                                  className="max-w-full min-w-0 rounded-xl editorial-input px-2.5 py-1.5 text-xs"
                                >
                                  <option value="queued">Queued</option>
                                  <option value="external_opened">Opened (Pending Confirmation)</option>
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
                              <td className="p-4">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {app.status === "external_opened" && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setConfirmingExternalApp({
                                            id: app.id,
                                            company: app.company,
                                            role_title: app.role_title,
                                            apply_url: app.apply_url,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                                      >
                                        <CheckCircle2 className="w-3 h-3" /> Confirm Submitted
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleReturnExternalToQueue(app.id, app.company)
                                        }
                                        className="px-3 py-1.5 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-[#1d1d1f] font-semibold cursor-pointer"
                                      >
                                        Not Submitted
                                      </button>
                                      {app.apply_url && (
                                        <a
                                          href={normalizeExternalUrl(app.apply_url)}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-black/10 hover:bg-[#f5f5f7] text-[#1d1d1f] font-semibold text-decoration-none"
                                        >
                                          <ExternalLink className="w-3 h-3" /> Open Site
                                        </a>
                                      )}
                                    </>
                                  )}
                                  {app.status === "queued" && app.apply_url && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void launchExternalSiteApply({
                                          applicationId: app.id,
                                          jobId: 0,
                                          company: app.company,
                                          roleTitle: app.role_title,
                                          applyUrl: app.apply_url,
                                          atsPlatform: getPlatformLabel(app.channel),
                                          coverLetter: app.cover_letter || "",
                                        })
                                      }
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#1d1d1f] hover:bg-black text-white font-semibold cursor-pointer"
                                    >
                                      <ExternalLink className="w-3 h-3" /> Open Site &amp; Apply
                                    </button>
                                  )}
                                  {linkedEmail && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedInboxId(linkedEmail.id);
                                        setActiveTab("inbox");
                                      }}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
                                    >
                                      <Inbox className="w-3 h-3" /> Read Email
                                    </button>
                                  )}
                                  <button
                                    onClick={() => openTrackModal(app)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    {app.hr_replied ? "Update Reply" : "Log HR Reply"}
                                  </button>
                                  <button
                                    onClick={() => setPreviewApp(app)}
                                    className="px-3 py-1.5 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-[#1d1d1f] font-semibold cursor-pointer"
                                  >
                                    Note
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 4B: IN-APP HR REPLIES & GMAIL INBOX READER */}
          {activeTab === "inbox" && (
            <div className="w-full max-w-full min-w-0 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 min-w-0 max-w-full">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                      <Inbox className="w-3.5 h-3.5" /> Connected Inbox ·{" "}
                      {profile.smtp_user || user.email}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        subscriptionInfo?.planId === "ultimate_2500"
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : subscriptionInfo?.planId === "pro_1500"
                            ? "bg-indigo-50 text-indigo-800 border border-indigo-200"
                            : "bg-white text-[#52525b] border border-black/10"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          subscriptionInfo?.planId === "ultimate_2500"
                            ? "bg-emerald-500 animate-pulse"
                            : "bg-indigo-500"
                        }`}
                      />
                      {subscriptionInfo?.planId === "ultimate_2500"
                        ? "Incremental UID Sync · 5m Realtime Pool"
                        : subscriptionInfo?.planId === "pro_1500"
                          ? "Incremental UID Sync · 60m Auto Pool"
                          : "Incremental UID Sync · Manual Trigger"}
                    </span>
                  </div>
                  <h1 className="text-2xl font-extrabold text-[#1d1d1f] tracking-tight mt-1">
                    HR Replies, Interview Invites &amp; Gmail Sync
                  </h1>
                  <p className="text-xs text-[#6e6e73]">
                    Read HR emails, meeting links, assessments, and offers directly inside
                    ApplyPulse — draft AI replies &amp; export <code>.ics</code> calendar invites in 1 click.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowLogEmailModal(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Paste / Log HR Email
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSyncGmailReplies(true)}
                    disabled={syncingReplies}
                    title="Scan [Gmail]/All Mail across the last 60 days & match against all 830+ applied jobs"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-[#f5f5f7] border border-black/10 text-xs font-semibold text-[#1d1d1f] cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-indigo-600 ${syncingReplies ? "animate-spin" : ""}`} />
                    Deep Scan All Mail (60d)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSyncGmailReplies(false)}
                    disabled={syncingReplies}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full btn-indigo text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingReplies ? "animate-spin" : ""}`} />
                    {syncingReplies ? "Syncing Gmail Inbox..." : "Sync Gmail Inbox Now"}
                  </button>
                </div>
              </div>

              {/* Inline Collapsible Connect Real Gmail Bento Card */}
              <div className="bento-card rounded-3xl p-5 space-y-4 min-w-0 max-w-full overflow-hidden">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold ${
                          gmailLiveConnected
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-indigo-50 text-indigo-800 border border-indigo-200"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            gmailLiveConnected ? "bg-emerald-500 animate-pulse" : "bg-indigo-500"
                          }`}
                        />
                        {gmailLiveConnected
                          ? `Live Gmail Connected (${profile.smtp_user || profile.google_email || gmailConnectEmail || user.email})`
                          : `Connect Your Real Gmail Inbox · Matched Across ${submittedCount} Applied Jobs`}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#f5f5f7] text-[#52525b] text-[10px] font-bold">
                        Auto-Detects Interviews, Offers &amp; Meeting Links
                      </span>
                    </div>
                    {gmailSyncHint && !gmailLiveConnected && (
                      <p className="text-xs text-[#52525b] mb-0 leading-relaxed">
                        💡 {gmailSyncHint}
                      </p>
                    )}
                    {gmailSyncError && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>{gmailSyncError}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={gmailHrSearchUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-xs font-bold text-[#1d1d1f] text-decoration-none transition"
                    >
                      <Mail className="w-3.5 h-3.5 text-indigo-600" />
                      Open Gmail HR Search <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setShowGmailConnectCard((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#1d1d1f] hover:bg-[#323236] text-xs font-bold text-white cursor-pointer"
                    >
                      {showGmailConnectCard
                        ? "Hide Gmail Setup ▲"
                        : gmailLiveConnected
                          ? "Manage Gmail Connection ▼"
                          : "Connect Real Gmail ▼"}
                    </button>
                  </div>
                </div>

                {showGmailConnectCard && (
                  <div className="space-y-4 pt-3 border-t border-black/5 min-w-0 max-w-full">
                    {/* Segmented Mode Selector: Auto-Sync vs Instant Paste */}
                    <div className="flex items-center gap-2 p-1 bg-[#f5f5f7] rounded-full w-fit max-w-full">
                      <button
                        type="button"
                        onClick={() => setGmailConnectTab("auto")}
                        className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                          gmailConnectTab === "auto"
                            ? "bg-white text-[#1d1d1f] shadow-xs"
                            : "text-[#6e6e73] hover:text-[#1d1d1f]"
                        }`}
                      >
                        <Zap className="w-3.5 h-3.5 text-amber-500" />
                        <span>⚡ Auto-Sync Gmail (30s Setup)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setGmailConnectTab("paste")}
                        className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                          gmailConnectTab === "paste"
                            ? "bg-white text-[#1d1d1f] shadow-xs"
                            : "text-[#6e6e73] hover:text-[#1d1d1f]"
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5 text-indigo-600" />
                        <span>📋 Instant Paste (No Password)</span>
                      </button>
                    </div>

                    {/* Tab 1: Auto-Sync Gmail */}
                    {gmailConnectTab === "auto" && (
                      <div className="space-y-4 min-w-0 max-w-full">
                        {/* 1-Click Google OAuth Connection (ONLY rendered when configured) */}
                        {googleOAuthStatus?.configured === true && (
                          <div className="rounded-2xl p-4 bg-gradient-to-r from-indigo-50/90 via-sky-50/70 to-emerald-50/70 border border-indigo-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-black text-[#1d1d1f] flex items-center gap-1.5">
                                  <GoogleIcon className="w-4 h-4 shrink-0" />
                                  Google (Gmail) 1-Click OAuth Sync
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold shrink-0 border border-emerald-300">
                                  RECOMMENDED · ZERO PASSWORD
                                </span>
                              </div>
                              <p className="text-[11px] text-[#52525b] mb-0 leading-relaxed">
                                Connect directly with your Google Account in 1 click over secure HTTPS REST API.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                window.location.href = "/api/auth/google?intent=connect_gmail";
                              }}
                              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-white hover:bg-slate-50 border border-black/15 text-[#1d1d1f] text-xs font-black transition cursor-pointer shadow-xs shrink-0"
                            >
                              <GoogleIcon className="w-4 h-4 shrink-0" />
                              <span>Continue with Google (1-Click Sync)</span>
                            </button>
                          </div>
                        )}

                        {/* Step-by-Step Guide Trigger + Visual 3-Step Strip */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#6e6e73]">
                            Need help enabling 2FA, IMAP, or creating your 16-character App Password?
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowGmailGuideModal(true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer shadow-xs"
                          >
                            <Sparkles className="w-3 h-3" />
                            Step-by-Step Setup Guide &amp; Google Links
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <a
                            href="https://myaccount.google.com/apppasswords"
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-2xl bg-[#f5f5f7] p-3.5 border border-black/5 hover:border-indigo-300 hover:bg-white text-decoration-none group transition space-y-1 block"
                          >
                            <div className="text-xs font-bold text-[#1d1d1f] group-hover:text-indigo-600 flex items-center justify-between">
                              <span>1. Open Google App Passwords ↗</span>
                              <ExternalLink className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                            </div>
                            <p className="text-[11px] text-[#6e6e73] mb-0 leading-relaxed">
                              Turn ON <strong>2-Step Verification</strong> on your Google Account, then click here to open Google App Passwords.
                            </p>
                          </a>

                          <div className="rounded-2xl bg-[#f5f5f7] p-3.5 border border-black/5 space-y-1">
                            <div className="text-xs font-bold text-[#1d1d1f]">
                              2. Generate 16-Letter Key
                            </div>
                            <p className="text-[11px] text-[#6e6e73] mb-0 leading-relaxed">
                              Enter app name <strong>ApplyPulse</strong> &amp; click <strong>Create</strong> to get Google&apos;s 16-letter App Password (Google blocks regular passwords).
                            </p>
                          </div>

                          <div className="rounded-2xl bg-[#f5f5f7] p-3.5 border border-black/5 space-y-1">
                            <div className="text-xs font-bold text-[#1d1d1f]">
                              3. Connect Live Gmail
                            </div>
                            <p className="text-[11px] text-[#6e6e73] mb-0 leading-relaxed">
                              Paste your <strong>@gmail.com</strong> email + 16-letter App Password below for automatic 5-minute scanning &amp; real HR outreach!
                            </p>
                          </div>
                        </div>

                        {/* Instant Paste No-Password Reminder Pill */}
                        <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="text-xs text-[#1d1d1f] flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />
                            <span>
                              <strong>Don&apos;t want to create an App Password right now?</strong> Click Tab 2 to paste any recruiter email with zero password!
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setGmailConnectTab("paste")}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-600 hover:text-white text-[11px] font-bold transition cursor-pointer shrink-0"
                          >
                            <FileText className="w-3 h-3" />
                            Tab 2: Instant Paste HR Email →
                          </button>
                        </div>

                        {/* Spacious 2-Column Form */}
                        <form onSubmit={handleConnectLiveGmail} className="rounded-2xl bg-[#f5f5f7] p-4 space-y-3.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                            <div className="min-w-0">
                              <label className="block text-xs font-bold text-[#1d1d1f] mb-1">
                                Gmail Address
                              </label>
                              <input
                                type="email"
                                value={gmailConnectEmail}
                                onChange={(e) => setGmailConnectEmail(e.target.value)}
                                placeholder="yourname@gmail.com"
                                className="w-full max-w-full min-w-0 rounded-xl editorial-input bg-white px-3.5 py-2.5 text-xs text-[#1d1d1f]"
                              />
                            </div>
                            <div className="min-w-0">
                              <label className="block text-xs font-bold text-[#1d1d1f] mb-1">
                                16-Letter Google App Password
                              </label>
                              <div className="relative">
                                <input
                                  type={showAppPass ? "text" : "password"}
                                  name="apc_gmail_app_pass_16"
                                  autoComplete="new-password"
                                  value={gmailConnectAppPass}
                                  onChange={(e) => setGmailConnectAppPass(e.target.value)}
                                  placeholder={
                                    profile.has_smtp_pass
                                      ? "•••• •••• •••• •••• (update)"
                                      : "abcd efgh ijkl mnop"
                                  }
                                  className="w-full max-w-full min-w-0 rounded-xl editorial-input bg-white px-3.5 py-2.5 pr-10 text-xs font-mono text-[#1d1d1f]"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowAppPass((prev) => !prev)}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
                                  title={showAppPass ? "Hide password" : "Show password"}
                                >
                                  {showAppPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                            <span className="text-[11px] text-[#6e6e73]">
                              🔒 Spaces &amp; dashes are stripped automatically · Credentials encrypted at rest
                            </span>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {profile.has_smtp_pass && profile.smtp_user && !gmailConnectAppPass.trim() && (
                                <button
                                  type="button"
                                  disabled={testingSmtp || connectingLiveGmail}
                                  onClick={handleTestSmtp}
                                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60 shadow-2xs"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {testingSmtp ? "Verifying..." : `Use Saved (${profile.smtp_user})`}
                                </button>
                              )}
                              <button
                                type="submit"
                                disabled={connectingLiveGmail}
                                className="inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-full btn-indigo text-xs font-bold cursor-pointer disabled:opacity-60 shadow-2xs shrink-0"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {connectingLiveGmail ? "Verifying & Syncing Gmail..." : "Connect & Sync My Gmail"}
                              </button>
                            </div>
                          </div>
                        </form>
                      </div>
                    )}

                    {/* Tab 2: Instant Paste (No Password Needed) */}
                    {gmailConnectTab === "paste" && (
                      <div className="space-y-4 min-w-0 max-w-full">
                        <div className="rounded-2xl p-4 bg-[#f5f5f7] space-y-3.5">
                          <div className="space-y-1">
                            <div className="text-xs font-bold text-[#1d1d1f] flex items-center gap-1.5">
                              <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                              Paste Any Email from Gmail (Instant Detection)
                            </div>
                            <p className="text-[11px] text-[#52525b] mb-0 leading-relaxed">
                              Copied an interview invite, assessment, or HR email from Gmail? Paste it below — ApplyPulse automatically detects the company, interview date, and Google Meet/Zoom link and adds it to your tracker!
                            </p>
                          </div>

                          <form onSubmit={handleExtractPastedEmail} className="space-y-3">
                            <div>
                              <label className="block text-[11px] font-bold text-[#1d1d1f] mb-1">
                                Subject / Company <span className="font-normal text-[#6e6e73]">(optional)</span>
                              </label>
                              <input
                                type="text"
                                value={pasteSubjectHint}
                                onChange={(e) => setPasteSubjectHint(e.target.value)}
                                placeholder="e.g., Interview Invitation - Google L4 Software Engineer"
                                className="w-full max-w-full min-w-0 rounded-xl editorial-input bg-white px-3.5 py-2 text-xs text-[#1d1d1f]"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-[#1d1d1f] mb-1">
                                Full Email Text
                              </label>
                              <textarea
                                rows={6}
                                value={pasteRawEmailText}
                                onChange={(e) => setPasteRawEmailText(e.target.value)}
                                placeholder="Paste the recruiter's email text here — dates, meeting links, and company names are auto-detected!"
                                className="w-full max-w-full min-w-0 rounded-xl editorial-input bg-white px-3.5 py-2.5 text-xs text-[#1d1d1f] leading-relaxed font-sans"
                              />
                            </div>

                            <div className="flex justify-end">
                              <button
                                type="submit"
                                disabled={extractingPastedEmail}
                                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full btn-indigo text-xs font-bold cursor-pointer disabled:opacity-60 shadow-2xs"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                {extractingPastedEmail ? "Analyzing & Adding..." : "Extract & Add to Inbox"}
                              </button>
                            </div>
                          </form>
                        </div>

                        {/* Desktop Chrome Quick Tools */}
                        <div className="rounded-2xl p-3.5 bg-[#f5f5f7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <div className="text-[11px] font-bold text-[#1d1d1f]">
                              Desktop Chrome Shortcut
                            </div>
                            <p className="text-[10px] text-[#6e6e73] mb-0">
                              Open your Gmail tab in Chrome and drag this bookmarklet for 1-click sync.
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <a
                              href={gmailHrSearchUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-indigo-50 border border-black/10 text-[11px] font-bold text-indigo-700 text-decoration-none transition"
                            >
                              <ExternalLink className="w-3 h-3" />
                              Open Gmail HR Search ↗
                            </a>
                            <a
                              ref={setGmailBookmarkletHref}
                              onClick={(e) => {
                                e.preventDefault();
                                notify(
                                  "Drag this pill onto your browser Bookmarks Bar (Ctrl+Shift+B), then click it once while viewing Gmail!",
                                  "info"
                                );
                              }}
                              title="Drag this button onto your browser Bookmarks Bar, then click it on mail.google.com"
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1d1d1f] hover:bg-[#323236] text-[11px] font-bold text-white text-decoration-none cursor-grab shadow-2xs"
                            >
                              <Zap className="w-3 h-3 text-amber-400 shrink-0" />
                              ⚡ 1-Click Bookmarklet
                            </a>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Inbox KPI & Filter Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { id: "all" as const, label: `All Job Emails (${inboxMessages.length})` },
                    {
                      id: "interview" as const,
                      label: `Interviews & Tests (${
                        inboxMessages.filter(
                          (m) => m.category === "interview" || m.category === "assessment"
                        ).length
                      })`,
                    },
                    {
                      id: "hr_reply" as const,
                      label: `HR Replies (${
                        inboxMessages.filter((m) => m.category === "hr_reply").length
                      })`,
                    },
                    {
                      id: "offer" as const,
                      label: `Offers (${inboxMessages.filter((m) => m.category === "offer").length})`,
                    },
                    {
                      id: "application_update" as const,
                      label: `Portal Updates (${
                        inboxMessages.filter((m) => m.category === "application_update").length
                      })`,
                    },
                  ].map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setInboxFilter(pill.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                        inboxFilter === pill.id
                          ? "bg-[#1d1d1f] text-white"
                          : "bg-white border border-black/10 text-[#52525b] hover:text-[#1d1d1f]"
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#6e6e73] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={inboxSearch}
                    onChange={(e) => setInboxSearch(e.target.value)}
                    placeholder="Search HR, company, subject..."
                    className="w-full rounded-full editorial-input pl-9 pr-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              {(() => {
                const filteredInbox = inboxMessages.filter((m) => {
                  if (inboxFilter === "interview") {
                    if (m.category !== "interview" && m.category !== "assessment") return false;
                  } else if (inboxFilter !== "all" && m.category !== inboxFilter) {
                    return false;
                  }
                  if (inboxSearch.trim()) {
                    const q = inboxSearch.toLowerCase();
                    return `${m.company} ${m.from_name} ${m.from_email} ${m.subject} ${m.body_text}`
                      .toLowerCase()
                      .includes(q);
                  }
                  return true;
                });

                const normalizeBrandForLookup = (raw: string) =>
                  (raw || "")
                    .toLowerCase()
                    .replace(/\(.*?\)/g, " ")
                    .replace(
                      /\b(india|usi|gds|development\s+cent(?:er|re)|global|official|careers|technologies|technology|private|pvt|limited|ltd|inc|llc|corp|solutions|services|consulting|verified\s+clients|nextstep)\b/gi,
                      " "
                    )
                    .replace(/[^a-z0-9]+/g, " ")
                    .trim();

                const findMatchedApplication = (msg: InboxMessageItem | null): ApplicationItem | null => {
                  if (!msg) return null;
                  if (msg.application_id) {
                    const byId = applications.find((a) => a.id === msg.application_id);
                    if (byId) return byId;
                  }
                  const msgBrand = normalizeBrandForLookup(msg.company || msg.from_name || "");
                  if (!msgBrand || msgBrand.length < 2) return null;
                  return (
                    applications.find((a) => {
                      const appBrand = normalizeBrandForLookup(a.company);
                      if (!appBrand) return false;
                      return (
                        appBrand === msgBrand ||
                        (msgBrand.length >= 3 && appBrand.includes(msgBrand)) ||
                        (appBrand.length >= 3 && msgBrand.includes(appBrand))
                      );
                    }) || null
                  );
                };

                const activeMsg =
                  filteredInbox.find((m) => m.id === selectedInboxId) || filteredInbox[0] || null;
                const linkedTrackerApp = findMatchedApplication(activeMsg);

                if (filteredInbox.length === 0) {
                  return (
                    <div className="bento-card rounded-3xl p-12 text-center space-y-3">
                      <Inbox className="w-10 h-10 text-indigo-500 mx-auto" />
                      <div className="text-base font-extrabold text-[#1d1d1f]">
                        {inboxMessages.length === 0
                          ? "Your In-App HR & Interview Inbox is Ready"
                          : "No emails match this filter"}
                      </div>
                      <p className="text-xs text-[#6e6e73] max-w-lg mx-auto">
                        Click <strong>Sync Gmail Inbox Now</strong> to fetch HR replies, interview
                        schedules, coding assessments, and offers straight into ApplyPulse, or paste
                        an HR email to auto-extract the meeting link &amp; update your Interview
                        Count.
                      </p>
                      <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                        <button
                          type="button"
                          onClick={handleSyncGmailReplies}
                          disabled={syncingReplies}
                          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full btn-indigo text-xs font-semibold cursor-pointer"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${syncingReplies ? "animate-spin" : ""}`}
                          />
                          {syncingReplies ? "Scanning Gmail..." : "Sync Gmail Inbox"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowLogEmailModal(true)}
                          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Paste / Log HR Email
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start min-w-0 max-w-full">
                    {/* Left Scrollable HR Email List */}
                    <div className="xl:col-span-5 min-w-0 max-w-full space-y-2.5 max-h-[680px] overflow-y-auto no-scrollbar pr-1">
                      {filteredInbox.map((msg) => {
                        const selected = activeMsg?.id === msg.id;
                        return (
                          <button
                            key={msg.id}
                            type="button"
                            onClick={() => {
                              setSelectedInboxId(msg.id);
                              if (msg.is_unread) {
                                setInboxMessages((prev) =>
                                  prev.map((m) =>
                                    m.id === msg.id ? { ...m, is_unread: false } : m
                                  )
                                );
                                fetch("/api/student/inbox", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ action: "mark_read", id: msg.id }),
                                }).catch(() => {});
                              }
                            }}
                            className={`w-full text-left rounded-2xl p-4 transition cursor-pointer border space-y-1.5 ${
                              selected
                                ? "bg-white border-indigo-500 shadow-md ring-2 ring-indigo-500/15"
                                : "bg-white border-black/[0.07] hover:border-black/20"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                  msg.category === "offer"
                                    ? "bg-amber-100 text-amber-800"
                                    : msg.category === "interview" || msg.category === "assessment"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : msg.category === "hr_reply"
                                        ? "bg-indigo-100 text-indigo-800"
                                        : "bg-[#f5f5f7] text-[#52525b]"
                                }`}
                              >
                                {msg.category.replace("_", " ")}
                              </span>
                              <span className="text-[11px] text-[#6e6e73]">
                                {msg.received_at.slice(0, 10)}
                              </span>
                            </div>
                            <div className="text-sm font-extrabold text-[#1d1d1f] truncate">
                              {msg.company || msg.from_name}
                            </div>
                            <div className="text-xs font-semibold text-[#3f3f46] truncate">
                              {msg.subject}
                            </div>
                            <div className="text-[11px] text-[#6e6e73] line-clamp-2">
                              {msg.snippet || msg.body_text}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {msg.application_id && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">
                                  <CheckCircle2 className="w-3 h-3" /> Matched Applied Job
                                </span>
                              )}
                              {msg.meeting_link && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                                  <Video className="w-3 h-3" /> Video Interview Link Inside
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Right Full In-App Email & Interview Reader */}
                    {activeMsg && (
                      <div className="xl:col-span-7 min-w-0 max-w-full bento-card rounded-[28px] p-6 sm:p-7 space-y-5 xl:sticky xl:top-0">
                        {/* Matched Applied Job Banner Inside the Email Reader Pane */}
                        {linkedTrackerApp && (
                          <div className="rounded-2xl bg-indigo-50/80 border border-indigo-200/90 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0 max-w-full">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold uppercase tracking-wide">
                                  <Check className="w-3 h-3" /> ✓ Matched to Your Applied Job
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-indigo-800 text-[10px] font-extrabold">
                                  {linkedTrackerApp.match_score}% Match
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-white border border-black/10 text-[#52525b] text-[10px] font-semibold">
                                  {getPlatformLabel(linkedTrackerApp.channel)}
                                </span>
                              </div>
                              <div className="text-xs sm:text-sm font-extrabold text-[#1d1d1f] truncate">
                                {linkedTrackerApp.company} · {linkedTrackerApp.role_title}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <select
                                value={linkedTrackerApp.status}
                                onChange={(e) =>
                                  handleStatusChange(linkedTrackerApp.id, e.target.value)
                                }
                                aria-label="Matched application pipeline stage"
                                className="max-w-full min-w-0 rounded-full editorial-input bg-white px-3 py-1.5 text-xs font-bold"
                              >
                                <option value="applied">Applied</option>
                                <option value="replied">HR Replied</option>
                                <option value="interview">Interview Scheduled</option>
                                <option value="offer">Offer Received</option>
                                <option value="placed">Placed</option>
                                <option value="rejected">Rejected</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  setAppFilter("all");
                                  setActiveTab("applications");
                                }}
                                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#1d1d1f] hover:bg-[#323236] text-xs font-bold text-white cursor-pointer"
                              >
                                View in Tracker →
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="border-b border-black/5 pb-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase ${
                                activeMsg.category === "offer"
                                  ? "bg-amber-100 text-amber-800"
                                  : activeMsg.category === "interview" ||
                                      activeMsg.category === "assessment"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-indigo-100 text-indigo-800"
                              }`}
                            >
                              {activeMsg.category.replace("_", " ")} ·{" "}
                              {activeMsg.source_type === "gmail_imap"
                                ? "Live Gmail IMAP"
                                : activeMsg.source_type === "gmail_web_sync"
                                  ? "Synced from Open Gmail Tab"
                                  : activeMsg.source_type === "pipeline_smart_sync"
                                    ? "Matched Pipeline Sync"
                                    : "Synced in ApplyPulse"}
                            </span>
                            <span className="text-xs text-[#6e6e73]">
                              {activeMsg.received_at.replace("T", " ").slice(0, 16)}
                            </span>
                          </div>

                          <h2 className="text-xl sm:text-2xl font-extrabold text-[#1d1d1f] tracking-tight break-words">
                            {activeMsg.subject}
                          </h2>

                          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                            <div className="min-w-0 break-all">
                              <span className="font-bold text-[#1d1d1f]">
                                {activeMsg.from_name || activeMsg.company}
                              </span>{" "}
                              <span className="text-[#6e6e73] font-mono">
                                &lt;{activeMsg.from_email}&gt;
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Extracted Interview Meeting Link / Schedule Banner */}
                        {(activeMsg.meeting_link ||
                          activeMsg.detected_date ||
                          linkedTrackerApp?.interview_date) && (
                          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-0.5 text-xs">
                              <div className="font-extrabold text-emerald-900 flex items-center gap-1.5">
                                <Calendar className="w-4 h-4 text-emerald-700" />
                                Interview / Schedule Details
                              </div>
                              <div className="text-emerald-800">
                                {linkedTrackerApp?.interview_round || "Interview / Screening"} ·{" "}
                                {linkedTrackerApp?.interview_date ||
                                  activeMsg.detected_date ||
                                  "Check email message below"}
                              </div>
                            </div>
                            {activeMsg.meeting_link && (
                              <a
                                href={normalizeExternalUrl(activeMsg.meeting_link)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white text-decoration-none shrink-0"
                              >
                                <Video className="w-3.5 h-3.5" /> Join Video Interview
                              </a>
                            )}
                          </div>
                        )}

                        {/* Full Email Body Text Inside ApplyPulse */}
                        <div className="rounded-2xl bg-[#f8fafc] border border-black/8 p-5 sm:p-6 text-xs sm:text-sm text-[#1d1d1f] leading-relaxed space-y-3 max-h-[420px] overflow-y-auto font-sans break-words">
                          {formatEmailBodyParagraphs(
                            activeMsg.body_text || activeMsg.snippet || "No additional text content."
                          ).map((para, idx) => (
                            <p key={idx} className="m-0 text-left">
                              {para}
                            </p>
                          ))}
                        </div>

                        {/* Action Bar */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleDraftAiReply(activeMsg, aiReplyTone)}
                            disabled={draftingAiReply}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full btn-indigo text-xs font-bold cursor-pointer disabled:opacity-60 shadow-2xs"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            {draftingAiReply ? "Drafting Smart Reply..." : "✨ AI Draft Smart Reply"}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDownloadIcs(activeMsg)}
                            disabled={downloadingIcs}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                            {downloadingIcs ? "Building .ics..." : "Add Interview to Calendar (.ics)"}
                          </button>

                          {linkedTrackerApp && (
                            <button
                              type="button"
                              onClick={() => openTrackModal(linkedTrackerApp)}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white cursor-pointer"
                            >
                              <Award className="w-3.5 h-3.5" /> Update Interview Round / Offer
                            </button>
                          )}
                          {activeMsg.from_email && (
                            <a
                              href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
                                activeMsg.from_email
                              )}&su=${encodeURIComponent(
                                activeMsg.subject.startsWith("Re:")
                                  ? activeMsg.subject
                                  : `Re: ${activeMsg.subject}`
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-[#f5f5f7] border border-black/15 text-xs font-semibold text-[#1d1d1f] text-decoration-none"
                            >
                              <ExternalLink className="w-3.5 h-3.5" /> Open in Gmail
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setAppFilter("interviews");
                              setActiveTab("applications");
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-xs font-semibold text-[#1d1d1f] cursor-pointer"
                          >
                            View in Pipeline Tracker →
                          </button>
                        </div>

                        {/* Tone Switcher Pills + Editable AI Smart Reply Composer */}
                        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3 min-w-0 max-w-full">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700 inline-flex items-center gap-1.5">
                              <Sparkles className="w-3.5 h-3.5" /> AI Smart Reply Tone
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {[
                                { id: "accept" as const, label: "Accept Slot" },
                                { id: "availability" as const, label: "Share Availability" },
                                { id: "negotiate" as const, label: "Discuss Offer" },
                              ].map((t) => {
                                const activeTone =
                                  aiReplyTone === t.id &&
                                  aiReplyDraft?.forMessageId === activeMsg.id;
                                return (
                                  <button
                                    key={t.id}
                                    type="button"
                                    disabled={draftingAiReply}
                                    onClick={() => handleDraftAiReply(activeMsg, t.id)}
                                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                      activeTone
                                        ? "bg-indigo-600 text-white shadow-2xs"
                                        : "bg-white hover:bg-indigo-50 text-[#3f3f46] border border-black/10"
                                    }`}
                                  >
                                    {t.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {aiReplyDraft && aiReplyDraft.forMessageId === activeMsg.id && (
                            <div className="space-y-2.5 pt-1">
                              {aiReplyDraft.quickTips && aiReplyDraft.quickTips.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {aiReplyDraft.quickTips.map((tip, idx) => (
                                    <span
                                      key={idx}
                                      className="px-2.5 py-0.5 rounded-full bg-white border border-indigo-100 text-[10px] font-semibold text-indigo-800"
                                    >
                                      💡 {tip}
                                    </span>
                                  ))}
                                </div>
                              )}
                              <div>
                                <label className="block text-[10px] font-bold uppercase text-[#6e6e73] mb-1">
                                  Reply Subject
                                </label>
                                <input
                                  type="text"
                                  value={aiReplyDraft.subject}
                                  onChange={(e) =>
                                    setAiReplyDraft({ ...aiReplyDraft, subject: e.target.value })
                                  }
                                  className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs bg-white"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold uppercase text-[#6e6e73] mb-1">
                                  Editable Reply Message (To: {activeMsg.from_email || activeMsg.company})
                                </label>
                                <textarea
                                  rows={6}
                                  value={aiReplyDraft.body}
                                  onChange={(e) =>
                                    setAiReplyDraft({ ...aiReplyDraft, body: e.target.value })
                                  }
                                  className="w-full max-w-full min-w-0 rounded-xl editorial-input p-3 text-xs font-mono bg-white"
                                />
                              </div>
                              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    void copyToClipboard(
                                      `Subject: ${aiReplyDraft.subject}\n\n${aiReplyDraft.body}`,
                                      "Copied AI Smart Reply to clipboard!",
                                      "success"
                                    );
                                  }}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-black/5 border border-black/15 text-xs font-semibold text-[#1d1d1f] cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" /> Copy Reply
                                </button>
                                <button
                                  type="button"
                                  disabled={sendingAiReply}
                                  onClick={() => handleSendAiReply(activeMsg)}
                                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full btn-indigo text-xs font-bold cursor-pointer disabled:opacity-60"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  {sendingAiReply ? "Sending Reply..." : "Send Reply via Gmail"}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 4C: PLANS, BILLING & REAL-TIME SAAS QUOTA */}
          {activeTab === "billing" && (
            <SubscriptionTab
              candidateTrack={personaForm.candidate_track}
              onSwitchTrack={handleSwitchCandidateTrack}
              onSubscriptionChanged={() => {
                setQuotaUpgradeBanner(null);
                void loadData();
              }}
              onOpenJobsTab={() => setActiveTab("jobs")}
            />
          )}

          {/* TAB 5: RESUME, EMAIL & RULES */}
          {activeTab === "settings" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const mergedSkills = Array.from(
                  new Set([
                    ...(Array.isArray(formState.skills) ? formState.skills : []),
                    ...parseCommaList(newSkill),
                  ])
                );
                const mergedRoles = Array.from(
                  new Set([
                    ...(Array.isArray(formState.target_roles) ? formState.target_roles : []),
                    ...parseCommaList(newRole),
                  ])
                );
                const mergedLocations = Array.from(
                  new Set([
                    ...(Array.isArray(formState.preferred_locations)
                      ? formState.preferred_locations
                      : []),
                    ...parseCommaList(newLocation),
                  ])
                );
                if (newSkill.trim()) setNewSkill("");
                if (newRole.trim()) setNewRole("");
                if (newLocation.trim()) setNewLocation("");
                setFormState((prev) => ({
                  ...prev,
                  skills: mergedSkills,
                  target_roles: mergedRoles,
                  preferred_locations: mergedLocations,
                }));
                const trimmedYears = (personaForm.years_of_experience || "").trim();
                const nextExpLevel =
                  personaForm.candidate_track === "student_passout" && !trimmedYears
                    ? "Graduating Student / Fresher"
                    : trimmedYears
                      ? personaForm.current_designation.trim()
                        ? `${trimmedYears} (${personaForm.current_designation.trim()})`
                        : trimmedYears
                      : formState.experience_level || profile.experience_level;
                const rawSmtpPass = (formState.smtp_pass || "").trim();
                const trimmedSmtpPass =
                  rawSmtpPass === SAVED_SMTP_PASS_SENTINEL
                    ? ""
                    : rawSmtpPass.replace(/[\s-]+/g, "").trim();
                const trimmedSmtpUser = (formState.smtp_user || "").trim();
                const trimmedSmtpHost = (formState.smtp_host || "").trim() || "smtp.gmail.com";
                const normalizedSmtpPort =
                  Number.isFinite(Number(formState.smtp_port)) && Number(formState.smtp_port) > 0
                    ? Math.trunc(Number(formState.smtp_port))
                    : 587;
                const trimmedLinkedinUrl = (formState.linkedin_url || "").trim();
                const trimmedNaukriUrl = (formState.naukri_url || "").trim();
                const enteredNewSmtpPass = Boolean(trimmedSmtpPass);
                const patchPayload: Record<string, unknown> = {
                  ...formState,
                  skills: mergedSkills,
                  target_roles: mergedRoles,
                  preferred_locations: mergedLocations,
                  center: (formState.center || "").trim(),
                  headline: (formState.headline || "").trim(),
                  phone: (formState.phone || "").trim(),
                  linkedin_url: trimmedLinkedinUrl,
                  naukri_url: trimmedNaukriUrl,
                  smtp_host: trimmedSmtpHost,
                  smtp_port: normalizedSmtpPort,
                  smtp_user: trimmedSmtpUser,
                  graduation_year: (personaForm.graduation_year || "").trim(),
                  years_of_experience: trimmedYears,
                  experience_level: nextExpLevel,
                  linkedin_connected: Boolean(trimmedLinkedinUrl),
                  naukri_connected: Boolean(trimmedNaukriUrl),
                };
                if (enteredNewSmtpPass) {
                  patchPayload.smtp_pass = trimmedSmtpPass;
                } else {
                  delete patchPayload.smtp_pass;
                }
                saveProfilePatch(patchPayload, false, true).then(async (savedOk) => {
                  if (savedOk && enteredNewSmtpPass) {
                    setSmtpPassSavedOverride(true);
                    setEditingSavedSmtpPass(false);
                    if (trimmedSmtpUser) {
                      const testRes = await fetch("/api/student/smtp-test", { method: "POST" }).catch(
                        () => null
                      );
                      if (testRes && testRes.ok) {
                        setFormState((s) => ({ ...s, smtp_pass: "" }));
                        await Promise.all([onRefreshSession(), loadData(true)]);
                        notify("✅ Gmail App Password saved & verified!", "success");
                      } else {
                        setFormState((s) => ({ ...s, smtp_pass: "" }));
                        const testErr = testRes ? await testRes.json().catch(() => ({})) : {};
                        notify(
                          testErr?.error ||
                            "Settings saved, but Gmail App Password verification failed. Please double-check your App Password.",
                          "error"
                        );
                      }
                    } else {
                      setFormState((s) => ({ ...s, smtp_pass: "" }));
                      notify("✅ Gmail App Password saved & encrypted!", "success");
                    }
                  }
                });
              }}
              className="w-full max-w-full min-w-0 space-y-6"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-extrabold text-[#1d1d1f] tracking-tight">
                    Resume, Email &amp; Preferences
                  </h1>
                  <p className="text-xs text-[#6e6e73]">
                    Manage your stored resume PDF, real Gmail sender, and profile details.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2.5 rounded-full btn-editorial text-xs font-semibold cursor-pointer"
                >
                  {savingProfile ? "Saving..." : "Save Changes"}
                </button>
              </div>

              <div className="bento-card rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#1d1d1f]">
                      {profile.resume_filename || "No resume uploaded yet"}
                    </div>
                    <div className="text-xs text-[#6e6e73]">
                      Attached automatically to Direct HR emails &amp; Campus Drives.
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {profile.resume_path && (
                    <a
                      href={`/api/student/resume/${user.id}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-xs font-semibold text-[#1d1d1f] text-decoration-none"
                    >
                      <Download className="w-3.5 h-3.5" /> Download
                    </a>
                  )}
                  <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-editorial text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingResume ? "Uploading..." : "Upload Resume"}
                    <input
                      type="file"
                      accept=".pdf,.docx,.txt,.md"
                      className="hidden"
                      onChange={handleResumeUpload}
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 min-w-0 max-w-full">
                <div className="min-w-0 max-w-full bento-card rounded-3xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#1d1d1f]">
                      Real Email Sender (Gmail / SMTP)
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowGmailGuideModal(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[11px] font-bold text-indigo-700 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        16-Char Setup Guide
                      </button>
                      {profile.smtp_verified || profile.google_gmail_connected ? (
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                        {profile.google_gmail_connected ? "Google OAuth Connected" : "Verified"}
                      </span>
                    ) : profile.smtp_user && hasSavedSmtpPass ? (
                      <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full">
                        Unverified — Test SMTP to send
                      </span>
                    ) : null}
                    </div>
                  </div>

                  {googleOAuthStatus?.configured && (
                    <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200/70 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-indigo-950">
                        <span className="font-bold">1-Click Google Gmail Connect</span>
                        <div className="text-[11px] text-indigo-800/90">
                          {profile.google_gmail_connected
                            ? `Connected as ${profile.google_email || profile.smtp_user || user.email}`
                            : "Authorize Gmail OAuth to send HR emails & sync replies without an App Password."}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          window.location.href = "/api/auth/google?intent=connect_gmail";
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-[#fafafa] border border-black/15 text-xs font-bold text-[#1d1d1f] cursor-pointer shadow-2xs shrink-0"
                      >
                        <GoogleIcon className="w-3.5 h-3.5 shrink-0" />
                        {profile.google_gmail_connected ? "Reconnect Google" : "Connect with Google"}
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        SMTP Host
                      </label>
                      <input
                        type="text"
                        value={formState.smtp_host}
                        onChange={(e) => updateFormField("smtp_host", e.target.value)}
                        className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">Port</label>
                      <input
                        type="number"
                        value={formState.smtp_port}
                        onChange={(e) => updateFormField("smtp_port", Number(e.target.value))}
                        className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                      Gmail Address
                    </label>
                    <input
                      type="email"
                      value={formState.smtp_user}
                      onChange={(e) => updateFormField("smtp_user", e.target.value)}
                      className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="flex items-center justify-between gap-2 text-xs font-semibold text-[#1d1d1f] mb-1">
                      <span>App Password (blank keeps saved)</span>
                      {hasSavedSmtpPass && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700">
                          Saved &amp; Encrypted ✓
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={
                        editingSavedSmtpPass || formState.smtp_pass
                          ? formState.smtp_pass
                          : hasSavedSmtpPass
                            ? SAVED_SMTP_PASS_SENTINEL
                            : ""
                      }
                      onFocus={() => {
                        if (hasSavedSmtpPass && !formState.smtp_pass) {
                          setEditingSavedSmtpPass(true);
                        }
                      }}
                      onBlur={() => {
                        if (!formState.smtp_pass.trim()) {
                          setEditingSavedSmtpPass(false);
                        }
                      }}
                      onChange={(e) => {
                        setEditingSavedSmtpPass(true);
                        updateFormField("smtp_pass", e.target.value);
                      }}
                      placeholder={
                        hasSavedSmtpPass ? "•••••••••••••••• (Saved & Encrypted)" : "16-char Google App Password"
                      }
                      className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                    />
                    {hasSavedSmtpPass && (
                      <p className="text-[11px] text-emerald-700 mt-1 font-medium mb-0">
                        16-char App Password saved &amp; encrypted — leave blank to keep it, or enter a new one to replace.
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleTestSmtp}
                    disabled={testingSmtp}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {testingSmtp ? "Sending..." : "Save & Send Test Email"}
                  </button>

                  <div className="pt-3 border-t border-black/5 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        Profile Headline
                      </label>
                      <input
                        type="text"
                        value={formState.headline}
                        onChange={(e) => updateFormField("headline", e.target.value)}
                        placeholder="e.g. Senior Java Backend Engineer | Spring Boot & AWS"
                        className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0 max-w-full">
                      <div className="min-w-0">
                        <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                          Phone Number
                        </label>
                        <input
                          type="text"
                          value={formState.phone}
                          onChange={(e) => updateFormField("phone", e.target.value)}
                          placeholder="e.g. +91 98765 43210"
                          className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                          Total Years of Experience
                        </label>
                        <input
                          type="text"
                          value={personaForm.years_of_experience}
                          onChange={(e) =>
                            updatePersonaField("years_of_experience", e.target.value)
                          }
                          placeholder="e.g. 7+ Years or Fresher"
                          className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0 max-w-full">
                      <div className="min-w-0">
                        <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                          City / University / Hub
                        </label>
                        <input
                          type="text"
                          value={formState.center}
                          list="hub-suggestions-settings"
                          placeholder="e.g., Hyderabad, Bengaluru, Remote"
                          onChange={(e) => updateFormField("center", e.target.value)}
                          className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                        />
                        <datalist id="hub-suggestions-settings">
                          {RN_CENTERS.map((c) => (
                            <option key={c} value={c} />
                          ))}
                        </datalist>
                      </div>
                      <div className="min-w-0">
                        <FullCalendarDatePicker
                          label="Passout / Graduation Date"
                          value={personaForm.graduation_year}
                          onChange={(nextDate) => updatePersonaField("graduation_year", nextDate)}
                          minYear={1990}
                          maxYear={2035}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        LinkedIn Profile URL
                      </label>
                      <input
                        type="url"
                        value={formState.linkedin_url}
                        onChange={(e) => updateFormField("linkedin_url", e.target.value)}
                        className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        Naukri Profile URL
                      </label>
                      <input
                        type="url"
                        value={formState.naukri_url}
                        onChange={(e) => updateFormField("naukri_url", e.target.value)}
                        className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="min-w-0 max-w-full bento-card rounded-3xl p-6 space-y-4">
                  <h3 className="text-sm font-bold text-[#1d1d1f]">Skills &amp; Matching Rules</h3>

                  <div>
                    <label className="block text-xs font-semibold text-[#1d1d1f] mb-1.5">
                      Skills
                    </label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {formState.skills.map((s) => (
                        <span
                          key={s}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold"
                        >
                          {s}
                          <button
                            type="button"
                            onClick={() =>
                              updateFormField(
                                "skills",
                                formState.skills.filter((x) => x !== s)
                              )
                            }
                            className="cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newSkill}
                        onChange={(e) => setNewSkill(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const additions = parseCommaList(newSkill);
                            if (additions.length > 0) {
                              updateFormField(
                                "skills",
                                Array.from(new Set([...formState.skills, ...additions]))
                              );
                              setNewSkill("");
                            }
                          }
                        }}
                        placeholder="Add skill (press Enter or +)..."
                        className="flex-1 rounded-xl editorial-input px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const additions = parseCommaList(newSkill);
                          if (additions.length > 0) {
                            updateFormField(
                              "skills",
                              Array.from(new Set([...formState.skills, ...additions]))
                            );
                            setNewSkill("");
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl btn-editorial text-xs cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1d1d1f] mb-1.5">
                      Target Roles
                    </label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {formState.target_roles.map((r) => (
                        <span
                          key={r}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f5f5f7] text-[#1d1d1f] text-xs font-semibold"
                        >
                          {r}
                          <button
                            type="button"
                            onClick={() =>
                              updateFormField(
                                "target_roles",
                                formState.target_roles.filter((x) => x !== r)
                              )
                            }
                            className="cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newRole}
                        onChange={(e) => setNewRole(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const additions = parseCommaList(newRole);
                            if (additions.length > 0) {
                              updateFormField(
                                "target_roles",
                                Array.from(new Set([...formState.target_roles, ...additions]))
                              );
                              setNewRole("");
                            }
                          }
                        }}
                        placeholder="Add role (press Enter or +)..."
                        className="flex-1 rounded-xl editorial-input px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const additions = parseCommaList(newRole);
                          if (additions.length > 0) {
                            updateFormField(
                              "target_roles",
                              Array.from(new Set([...formState.target_roles, ...additions]))
                            );
                            setNewRole("");
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl btn-editorial text-xs cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1d1d1f] mb-1.5">
                      Preferred Cities
                    </label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {formState.preferred_locations.map((l) => (
                        <span
                          key={l}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold"
                        >
                          {l}
                          <button
                            type="button"
                            onClick={() =>
                              updateFormField(
                                "preferred_locations",
                                formState.preferred_locations.filter((x) => x !== l)
                              )
                            }
                            className="cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newLocation}
                        onChange={(e) => setNewLocation(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const additions = parseCommaList(newLocation);
                            if (additions.length > 0) {
                              updateFormField(
                                "preferred_locations",
                                Array.from(
                                  new Set([...formState.preferred_locations, ...additions])
                                )
                              );
                              setNewLocation("");
                            }
                          }
                        }}
                        placeholder="Add city or Remote (press Enter or +)..."
                        className="flex-1 rounded-xl editorial-input px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const additions = parseCommaList(newLocation);
                          if (additions.length > 0) {
                            updateFormField(
                              "preferred_locations",
                              Array.from(
                                new Set([...formState.preferred_locations, ...additions])
                              )
                            );
                            setNewLocation("");
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl btn-editorial text-xs cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-1">
                    <div>
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        Daily Cap: <strong>{formState.daily_limit}</strong>
                      </label>
                      <input
                        type="range"
                        min={1}
                        max={100}
                        value={formState.daily_limit}
                        onChange={(e) => updateFormField("daily_limit", Number(e.target.value))}
                        className="w-full accent-indigo-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        Min Match: <strong>{formState.min_match_score}%</strong>
                      </label>
                      <input
                        type="range"
                        min={20}
                        max={90}
                        step={5}
                        value={formState.min_match_score}
                        onChange={(e) =>
                          updateFormField("min_match_score", Number(e.target.value))
                        }
                        className="w-full accent-emerald-600"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </form>
          )}
          <footer className="mt-8">
            <MapaBrandFooter />
          </footer>
        </main>
      </div>

      {/* MODAL: Direct HR Email Composer */}
      {selectedContact && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedContact(null)}
        >
          <div
            className="bento-card rounded-[28px] max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase text-indigo-600">
                    Direct HR Email · Resume + LinkedIn Tailored
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                    {selectedContact.company_type || "Tech Hiring"}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-[#1d1d1f] mt-0.5">
                  {selectedContact.company}
                </h3>
                <div className="text-xs font-mono text-[#6e6e73] break-all">
                  To: {selectedContact.primary_email}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedContact(null);
                  setHrModalError(null);
                }}
                className="p-1.5 rounded-full hover:bg-[#f5f5f7] text-[#6e6e73] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!emailReady && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 flex items-center justify-between gap-2">
                <span>Connect your Gmail App Password or Google OAuth first to send real emails.</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedContact(null);
                    setHrModalError(null);
                    setActiveTab("settings");
                  }}
                  className="font-bold underline cursor-pointer shrink-0"
                >
                  Setup Email
                </button>
              </div>
            )}

            {!hasUploadedResume && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 flex items-center justify-between gap-2">
                <span>Upload your resume (PDF/DOCX) before sending HR emails — attachments are mandatory.</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedContact(null);
                    setHrModalError(null);
                    setActiveTab("settings");
                  }}
                  className="font-bold underline cursor-pointer shrink-0"
                >
                  Upload Resume
                </button>
              </div>
            )}

            {hrModalError && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{hrModalError}</span>
              </div>
            )}

            {/* Tone Switcher & Regenerate Button */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#f5f5f7] px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#52525b] mr-1">Tone:</span>
                {(["executive", "technical", "concise"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => openHrModal(selectedContact, st)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold capitalize transition cursor-pointer ${
                      hrCoverStyle === st
                        ? "bg-[#1d1d1f] text-white"
                        : "bg-white text-[#52525b] hover:text-[#1d1d1f] border border-black/10"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const order: CoverLetterTone[] = ["executive", "technical", "concise"];
                  const nextTone = order[(order.indexOf(hrCoverStyle) + 1) % order.length];
                  openHrModal(selectedContact, nextTone);
                  notify(`✨ Regenerated HR email in ${nextTone} tone!`, "info");
                }}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold cursor-pointer"
              >
                <Sparkles className="w-3 h-3" /> ✨ Regenerate Tone
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">Subject</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">Body</label>
                <textarea
                  rows={9}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full max-w-full min-w-0 rounded-xl editorial-input p-3 text-xs font-mono leading-relaxed"
                />
              </div>
              <div className="text-xs text-[#6e6e73] flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-indigo-600" />
                {hasUploadedResume
                  ? `Attachment: ${profile.resume_filename}`
                  : "No resume uploaded yet — upload required before sending"}
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  void copyToClipboard(
                    `Subject: ${emailSubject}\n\n${emailBody}`,
                    "Copied HR outreach email!",
                    "success"
                  );
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-black/15 text-xs font-semibold text-[#1d1d1f] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Copy Email
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedContact(null);
                  setHrModalError(null);
                }}
                className="px-4 py-2 rounded-full bg-[#f5f5f7] text-xs font-semibold text-[#1d1d1f] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSendDirectHrEmail}
                disabled={sendingEmail || !emailReady || !hasUploadedResume}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full btn-indigo text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {sendingEmail ? "Sending..." : "Send Real Email"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Log HR Reply / Interview / Placed */}
      {trackApp && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setTrackApp(null)}
        >
          <form
            onSubmit={handleSaveTrackUpdate}
            className="bento-card rounded-[28px] max-w-lg w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase text-emerald-600">
                  HR Reply &amp; Interview Tracker
                </div>
                <h3 className="text-base font-extrabold text-[#1d1d1f]">
                  {trackApp.company} — {trackApp.role_title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTrackApp(null)}
                className="p-1.5 rounded-full hover:bg-[#f5f5f7] text-[#6e6e73] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 min-w-0">
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">Stage</label>
                <select
                  value={trackForm.status}
                  onChange={(e) => setTrackForm({ ...trackForm, status: e.target.value })}
                  className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                >
                  <option value="replied">HR Replied</option>
                  <option value="interview">Interview Scheduled</option>
                  <option value="offer">Offer Received</option>
                  <option value="placed">Placed (Accepted)</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                  Interview Round
                </label>
                <select
                  value={trackForm.interview_round}
                  onChange={(e) => setTrackForm({ ...trackForm, interview_round: e.target.value })}
                  className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                >
                  {INTERVIEW_ROUNDS.map((r) => (
                    <option key={r} value={r}>
                      {r || "Select round..."}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 min-w-0">
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                  Interview Date
                </label>
                <input
                  type="date"
                  value={trackForm.interview_date}
                  onChange={(e) => setTrackForm({ ...trackForm, interview_date: e.target.value })}
                  className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">Mode</label>
                <select
                  value={trackForm.interview_mode}
                  onChange={(e) => setTrackForm({ ...trackForm, interview_mode: e.target.value })}
                  className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                >
                  {INTERVIEW_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m || "Select mode..."}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                Video Interview Link (Google Meet / Zoom / MS Teams)
              </label>
              <input
                type="url"
                value={trackForm.meeting_link}
                onChange={(e) => setTrackForm({ ...trackForm, meeting_link: e.target.value })}
                placeholder="https://meet.google.com/... or https://zoom.us/..."
                className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                HR Reply Summary
              </label>
              <textarea
                rows={3}
                value={trackForm.reply_summary}
                onChange={(e) => setTrackForm({ ...trackForm, reply_summary: e.target.value })}
                placeholder="e.g., HR shortlisted resume and sent Google Meet link for Technical Round 1"
                className="w-full rounded-xl editorial-input p-3 text-xs"
              />
            </div>

            {(trackForm.status === "offer" || trackForm.status === "placed") && (
              <div>
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                  Offered / Placed CTC
                </label>
                <input
                  type="text"
                  value={trackForm.placed_ctc}
                  onChange={(e) => setTrackForm({ ...trackForm, placed_ctc: e.target.value })}
                  placeholder="e.g., 6.5 LPA"
                  className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTrackApp(null)}
                className="px-4 py-2 rounded-full bg-[#f5f5f7] text-xs font-semibold text-[#1d1d1f] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTrack}
                className="px-5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white cursor-pointer"
              >
                {savingTrack ? "Saving..." : "Save Update"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Paste / Log HR Email or Interview Directly Into Inbox & Tracker */}
      {showLogEmailModal && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowLogEmailModal(false)}
        >
          <form
            onSubmit={handleSaveLoggedEmail}
            className="bento-card rounded-[28px] max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase text-indigo-600">
                  In-App HR Email &amp; Interview Logger
                </div>
                <h3 className="text-lg font-extrabold text-[#1d1d1f]">
                  Save HR Reply / Interview Email to ApplyPulse
                </h3>
                <p className="text-xs text-[#6e6e73] mt-0.5">
                  Automatically updates your HR Replies Inbox, Interview Count &amp; RN Center
                  Dashboard.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLogEmailModal(false)}
                className="p-1.5 rounded-full hover:bg-[#f5f5f7] text-[#6e6e73] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                  Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={logEmailForm.company}
                  onChange={(e) => setLogEmailForm({ ...logEmailForm, company: e.target.value })}
                  placeholder="e.g., Stripe / Infosys / Zoho"
                  className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                  Role Title
                </label>
                <input
                  type="text"
                  value={logEmailForm.role_title}
                  onChange={(e) =>
                    setLogEmailForm({ ...logEmailForm, role_title: e.target.value })
                  }
                  placeholder={`e.g., ${profile.target_roles[0] || "Software Engineer"}`}
                  className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                  Message Type *
                </label>
                <select
                  value={logEmailForm.category}
                  onChange={(e) =>
                    setLogEmailForm({
                      ...logEmailForm,
                      category: e.target.value as InboxMessageItem["category"],
                    })
                  }
                  className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                >
                  <option value="interview">Interview Invite (Increments Interview Count)</option>
                  <option value="assessment">Online Coding / Aptitude Assessment</option>
                  <option value="hr_reply">HR Reply / Shortlist Inquiry</option>
                  <option value="offer">Job Offer / Selected</option>
                </select>
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                  HR Email Address
                </label>
                <input
                  type="email"
                  value={logEmailForm.from_email}
                  onChange={(e) =>
                    setLogEmailForm({ ...logEmailForm, from_email: e.target.value })
                  }
                  placeholder="careers@company.com"
                  className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                />
              </div>
            </div>

            {(logEmailForm.category === "interview" || logEmailForm.category === "assessment") && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 min-w-0">
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">Round</label>
                  <select
                    value={logEmailForm.interview_round}
                    onChange={(e) =>
                      setLogEmailForm({ ...logEmailForm, interview_round: e.target.value })
                    }
                    className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-xs"
                  >
                    {INTERVIEW_ROUNDS.filter(Boolean).map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">Date</label>
                  <input
                    type="date"
                    value={logEmailForm.interview_date}
                    onChange={(e) =>
                      setLogEmailForm({ ...logEmailForm, interview_date: e.target.value })
                    }
                    className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                    Meet / Zoom Link
                  </label>
                  <input
                    type="url"
                    value={logEmailForm.meeting_link}
                    onChange={(e) =>
                      setLogEmailForm({ ...logEmailForm, meeting_link: e.target.value })
                    }
                    placeholder="https://meet.google.com/..."
                    className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                Email Subject *
              </label>
              <input
                type="text"
                required
                value={logEmailForm.subject}
                onChange={(e) => setLogEmailForm({ ...logEmailForm, subject: e.target.value })}
                placeholder={`e.g., Interview Invitation — ${profile.target_roles[0] || "Software Engineer"}`}
                className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                Full HR Email Body (Paste from Gmail / Email)
              </label>
              <textarea
                rows={5}
                value={logEmailForm.body_text}
                onChange={(e) => setLogEmailForm({ ...logEmailForm, body_text: e.target.value })}
                placeholder="Paste the HR's email text here — Google Meet / Zoom links and dates are auto-detected!"
                className="w-full rounded-xl editorial-input p-3 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowLogEmailModal(false)}
                className="px-4 py-2 rounded-full bg-[#f5f5f7] text-xs font-semibold text-[#1d1d1f] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingLogEmail}
                className="px-5 py-2.5 rounded-full btn-indigo text-xs font-semibold cursor-pointer"
              >
                {savingLogEmail ? "Saving..." : "Save to Inbox & Update Tracker"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Sync & Enrich LinkedIn Profile Data */}
      {showLinkedInSyncModal && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowLinkedInSyncModal(false)}
        >
          <div
            className="bento-card rounded-[28px] max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase text-[#0a66c2]">
                  <Linkedin className="w-3.5 h-3.5" /> LinkedIn Profile Sync Engine
                </div>
                <h3 className="text-lg font-extrabold text-[#1d1d1f] mt-0.5">
                  Fetch &amp; Sync Your LinkedIn Profile Across ApplyPulse
                </h3>
                <p className="text-xs text-[#6e6e73] mt-0.5">
                  Automatically updates your Headline, About, Experience, Education, Certifications,
                  Skills, Cover Letters &amp; Match Scores everywhere.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLinkedInSyncModal(false)}
                className="p-1.5 rounded-full hover:bg-[#f5f5f7] text-[#6e6e73] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                  Your LinkedIn Profile URL
                </label>
                <input
                  type="text"
                  value={linkedInUrlInput}
                  onChange={(e) => setLinkedInUrlInput(e.target.value)}
                  placeholder="https://www.linkedin.com/in/your-handle"
                  className="w-full rounded-xl editorial-input px-3.5 py-2.5 text-xs"
                />
              </div>

              {/* Option A: Upload LinkedIn Official "Save to PDF" */}
              <div className="rounded-2xl bg-sky-50/80 border border-sky-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-sky-950 space-y-0.5">
                  <div className="font-extrabold">
                    100% Complete Sync: Upload LinkedIn &ldquo;Save to PDF&rdquo;
                  </div>
                  <div className="text-[11px] text-sky-900/85">
                    On your LinkedIn profile, click <strong>More → Save to PDF</strong> and upload
                    it here to import every Experience role, Certification &amp; Skill instantly.
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0a66c2] hover:bg-[#004182] text-white text-xs font-bold cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  {syncingLinkedIn ? "Importing..." : "Upload LinkedIn PDF"}
                  <input
                    type="file"
                    accept=".pdf,.txt"
                    className="hidden"
                    onChange={handleLinkedInPdfImport}
                  />
                </label>
              </div>

              {/* Option B: 1-Click Copy from Your Open LinkedIn Tab + Paste */}
              <div className="rounded-2xl bg-[#f5f5f7] p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#1d1d1f]">
                    Or 1-Click Extract From Your Open LinkedIn Browser Tab
                  </span>
                  {cleanLinkedInUrl && (
                    <a
                      href={normalizeExternalUrl(cleanLinkedInUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0a66c2] hover:underline"
                    >
                      Open My LinkedIn Tab <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <p className="text-[11px] text-[#52525b]">
                  Drag this button to your Bookmarks Bar, click it while viewing your own LinkedIn
                  profile tab, then paste (<code>Ctrl+V</code>) below:
                </p>
                <a
                  ref={setLinkedInBookmarkletHref}
                  onClick={(e) => {
                    e.preventDefault();
                    notify(
                      "Drag this blue button to your Bookmarks Bar, then click it once on your open LinkedIn tab — it auto-sends everything back here!",
                      "info"
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#0a66c2] text-white text-xs font-bold text-decoration-none shadow-xs"
                >
                  ⚡ 1-Click Sync Open LinkedIn Tab → ApplyPulse
                </a>
                <textarea
                  rows={4}
                  value={linkedInPastedText}
                  onChange={(e) => setLinkedInPastedText(e.target.value)}
                  placeholder="Paste (Ctrl+V) your LinkedIn profile text here to import your exact Headline, Experience, Education, Certifications & Skills..."
                  className="w-full rounded-xl editorial-input p-3 text-xs mt-1"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowLinkedInSyncModal(false)}
                className="px-4 py-2 rounded-full bg-[#f5f5f7] text-xs font-semibold text-[#1d1d1f] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleSyncLinkedIn(linkedInPastedText, linkedInUrlInput)}
                disabled={syncingLinkedIn}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#0a66c2] hover:bg-[#004182] text-xs font-bold text-white cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingLinkedIn ? "animate-spin" : ""}`} />
                {syncingLinkedIn ? "Syncing LinkedIn..." : "Fetch & Sync LinkedIn Now"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Preview & Upgrade Saved Application Cover Letter */}
      {previewApp && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewApp(null)}
        >
          <div
            className="bento-card rounded-[28px] max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase text-indigo-600">
                  <FileText className="w-3.5 h-3.5" /> Tailored Resume + LinkedIn Cover Letter
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#1d1d1f] mt-0.5">
                  {previewApp.company} — {previewApp.role_title}
                </h3>
                <p className="text-xs text-[#6e6e73] mt-0.5 break-words">
                  {previewApp.email_subject}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewApp(null)}
                className="p-1.5 rounded-full hover:bg-[#f5f5f7] text-[#6e6e73] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {previewApp.matched_skills && previewApp.matched_skills.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#6e6e73] mr-1">
                  Aligned Tech:
                </span>
                {previewApp.matched_skills.map((sk) => (
                  <span
                    key={sk}
                    className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100 text-[10px] font-semibold"
                  >
                    {sk}
                  </span>
                ))}
              </div>
            )}

            {/* Style Toggle + Regenerate Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#f5f5f7] px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#52525b] mr-1">Style:</span>
                {(["executive", "technical", "concise"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={regeneratingPreview}
                    onClick={() => handleRegeneratePreviewCoverLetter(st)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold capitalize transition cursor-pointer ${
                      previewCoverStyle === st
                        ? "bg-[#1d1d1f] text-white"
                        : "bg-white text-[#52525b] hover:text-[#1d1d1f] border border-black/10"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={regeneratingPreview}
                onClick={() => handleRegeneratePreviewCoverLetter(previewCoverStyle)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-indigo-50 border border-black/10 text-xs font-bold text-indigo-700 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${regeneratingPreview ? "animate-spin" : ""}`} />
                {regeneratingPreview
                  ? "Regenerating..."
                  : "🔄 Regenerate from Resume + LinkedIn"}
              </button>
            </div>

            <pre className="whitespace-pre-wrap rounded-2xl bg-[#f5f5f7] p-4 text-xs text-[#1d1d1f] font-mono max-h-80 overflow-y-auto leading-relaxed">
              {previewApp.cover_letter}
            </pre>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={upgradingAllCovers}
                onClick={handleUpgradeAllCoverLetters}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
              >
                <Zap className="w-3.5 h-3.5" />
                {upgradingAllCovers
                  ? "Upgrading All..."
                  : "⚡ Upgrade All Saved Cover Letters"}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void copyToClipboard(
                      previewApp.cover_letter,
                      "Copied cover letter to clipboard!",
                      "success"
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-indigo text-xs font-bold cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy Cover Letter
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewApp(null)}
                  className="px-4 py-2 rounded-full bg-[#f5f5f7] text-xs font-semibold text-[#1d1d1f] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* MODAL: In-App Swarm External-Apply Cockpit (Zero-Extension Guided Flow + Docked Window) */}
      {cockpitItem && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setCockpitItem(null)}
        >
          <div
            className="bento-card rounded-[28px] max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 sm:p-6 border-b border-black/5 flex items-start justify-between gap-3 bg-gradient-to-r from-indigo-50/70 via-white to-emerald-50/50">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">
                  <Sparkles className="w-3.5 h-3.5" /> In-App Swarm Apply Cockpit ·{" "}
                  {cockpitData?.atsPlatform || cockpitItem.atsPlatform || "External ATS"}
                </div>
                <h3 className="text-lg font-extrabold text-[#1d1d1f] truncate mt-0.5">
                  {cockpitItem.company} — {cockpitItem.roleTitle}
                </h3>
                <p className="text-xs text-[#52525b] mt-0.5">
                  All fields, screening answers, and JD-tailored cover letter are pre-filled below. Open the docked side-by-side window to submit, then confirm here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCockpitItem(null);
                  setCockpitData(null);
                }}
                className="p-1.5 rounded-full hover:bg-black/5 text-[#6e6e73] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openDockedExternalWindow(cockpitItem.applyUrl)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-indigo text-xs font-bold cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Docked Side-by-Side Form
                </button>
                {cockpitData?.resumeDownloadUrl && (
                  <a
                    href={cockpitData.resumeDownloadUrl}
                    download={cockpitData.resumeFilename || "Resume.pdf"}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-xs font-semibold text-[#1d1d1f] text-decoration-none"
                  >
                    <Download className="w-3.5 h-3.5 text-indigo-600" />
                    {cockpitData.resumeFilename || "Download Resume"}
                  </a>
                )}
              </div>

              {cockpitLoading ? (
                <div className="rounded-2xl bg-[#f5f5f7] p-6 text-center text-xs text-[#52525b]">
                  Scanning external job form &amp; drafting answers from your resume + JD...
                </div>
              ) : cockpitData ? (
                <>
                  {/* Pre-Filled Core Fields */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73]">
                      1-Click Copy Core Fields
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {cockpitData.coreFields.map((field) => (
                        <div
                          key={field.key}
                          className="rounded-xl border border-black/10 bg-white px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold text-[#6e6e73] uppercase">
                              {field.label}
                            </div>
                            <div className="text-xs font-semibold text-[#1d1d1f] truncate">
                              {field.value}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyCockpitValue(field.key, field.value)}
                            className="px-2.5 py-1 rounded-lg bg-[#f5f5f7] hover:bg-indigo-50 text-[11px] font-semibold text-[#1d1d1f] cursor-pointer shrink-0"
                          >
                            {copiedCockpitKey === field.key ? "Copied!" : "Copy"}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Extracted Screening Questions */}
                  {cockpitData.questions.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73]">
                        Screening Questions &amp; AI Drafted Answers
                      </div>
                      <div className="space-y-2">
                        {cockpitData.questions.map((q) => (
                          <div
                            key={q.id}
                            className="rounded-xl border border-black/10 bg-[#fafafa] p-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#1d1d1f]">
                                {q.label}
                                {q.required ? " *" : ""}
                              </span>
                              <button
                                type="button"
                                onClick={() => copyCockpitValue(q.id, q.answer)}
                                className="px-2.5 py-1 rounded-lg bg-white border border-black/10 hover:bg-indigo-50 text-[11px] font-semibold text-[#1d1d1f] cursor-pointer shrink-0"
                              >
                                {copiedCockpitKey === q.id ? "Copied!" : "Copy"}
                              </button>
                            </div>
                            <textarea
                              value={q.answer}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCockpitData((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        questions: prev.questions.map((item) =>
                                          item.id === q.id ? { ...item, answer: val } : item
                                        ),
                                      }
                                    : null
                                );
                              }}
                              rows={2}
                              className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-xs text-[#1d1d1f]"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* JD-Tailored Cover Letter */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73]">
                        JD-Tailored Cover Letter
                      </span>
                      <button
                        type="button"
                        onClick={() => copyCockpitValue("coverLetter", cockpitData.coverLetter)}
                        className="px-2.5 py-1 rounded-lg bg-[#f5f5f7] hover:bg-indigo-50 text-[11px] font-semibold text-[#1d1d1f] cursor-pointer"
                      >
                        {copiedCockpitKey === "coverLetter" ? "Copied!" : "Copy Cover Letter"}
                      </button>
                    </div>
                    <textarea
                      value={cockpitData.coverLetter}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCockpitData((prev) => (prev ? { ...prev, coverLetter: val } : null));
                      }}
                      rows={5}
                      className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-xs text-[#1d1d1f]"
                    />
                  </div>
                </>
              ) : null}
            </div>

            <div className="p-4 sm:p-5 border-t border-black/5 bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setCockpitItem(null);
                  setCockpitData(null);
                }}
                className="px-4 py-2 rounded-full bg-white border border-black/10 text-xs font-semibold text-[#1d1d1f] cursor-pointer"
              >
                Keep in Pending
              </button>
              <button
                type="button"
                disabled={cockpitConfirmBusy}
                onClick={() => void confirmCockpitSubmitted()}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {cockpitConfirmBusy ? "Confirming..." : "✓ Confirm Submitted to ApplyPulse"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Confirm External Website Submission */}
      {confirmingExternalApp && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConfirmingExternalApp(null)}
        >
          <div
            className="bento-card rounded-[28px] max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                  Confirm External Application
                </div>
                <h3 className="text-base font-extrabold text-[#1d1d1f] mt-0.5">
                  Did you submit your application on {confirmingExternalApp.company}&apos;s website?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmingExternalApp(null)}
                className="p-1.5 rounded-full hover:bg-[#f5f5f7] text-[#6e6e73] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#f5f5f7] p-3.5 text-xs space-y-1">
              <div className="font-bold text-[#1d1d1f]">{confirmingExternalApp.company}</div>
              <div className="text-[#52525b]">{confirmingExternalApp.role_title}</div>
            </div>

            <p className="text-xs text-[#52525b] leading-relaxed">
              Only confirm if you completed and submitted the form on their external portal. This will count as a verified submission in your tracker.
            </p>

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={confirmingExternalBusy}
                onClick={() => setConfirmingExternalApp(null)}
                className="px-4 py-2 rounded-full bg-[#f5f5f7] text-xs font-semibold text-[#1d1d1f] cursor-pointer"
              >
                Not Yet
              </button>
              <button
                type="button"
                disabled={confirmingExternalBusy}
                onClick={() => void handleConfirmExternalSubmitted()}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {confirmingExternalBusy ? "Confirming..." : "Yes, Confirm Submitted"}
              </button>
            </div>
          </div>
        </div>
      )}

      <GmailSetupGuideModal
        open={showGmailGuideModal}
        onClose={() => setShowGmailGuideModal(false)}
      />

      {/* Live Viral Multi-Colored AI Agent Cursor Swarm Overlay */}
      <AgentSwarmOverlay
        active={swarmActive}
        summaryText={swarmSummary}
        totalTargetCount={swarmTargetCount || Math.max(totalUnapplied, jobs.length)}
        completedCount={swarmCompletedCount}
        queuedExternalCount={swarmQueuedExternalCount}
        errorMessage={swarmError}
        planBadge={subscriptionInfo?.planId}
        onClose={() => setSwarmActive(false)}
        targets={[
          ...jobs.slice(0, 20).map((j) => ({
            company: j.company,
            role: j.title,
            platform: j.source,
          })),
          ...contacts.slice(0, 15).map((c) => ({
            company: c.company,
            role: c.suggested_role,
            platform: "hr_email",
          })),
        ]}
      />
    </div>
  );
}
