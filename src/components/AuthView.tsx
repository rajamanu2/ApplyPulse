"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Briefcase,
  Mail,
  FileText,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  MapPin,
  GraduationCap,
  Building2,
  Mic,
  Trophy,
  FileCheck2,
  Zap,
  LogIn,
  Menu,
  X,
} from "lucide-react";
import { RN_CENTERS } from "@/lib/rn-centers";
import { FullCalendarDatePicker } from "./FullCalendarDatePicker";
import { SeoLandingSections } from "./SeoLandingSections";
import {
  ApplyPulseEmblem,
  SakugaActionButton,
  SakugaSparkIcon,
} from "./SakugaNavEffects";

interface AuthViewProps {
  onSuccess: () => void;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

export type CandidateTrackOption = "student_passout" | "working_professional";

const EXPERIENCE_BRACKETS = ["1–2 Yrs", "3–5 Yrs", "5–8 Yrs", "8+ Yrs"];
const NOTICE_PERIOD_OPTIONS = ["Immediate", "15 Days", "30 Days", "60 Days"];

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

export function AuthView({ onSuccess, notify }: AuthViewProps) {
  const [mode, setMode] = useState<"register" | "login" | "forgot">("register");
  const [candidateTrack, setCandidateTrack] =
    useState<CandidateTrackOption>("student_passout");

  // Shared credentials
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Forgot Password flow
  const [forgotStep, setForgotStep] = useState<1 | 2>(1);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotResetToken, setForgotResetToken] = useState("");
  const [forgotCode, setForgotCode] = useState("");
  const [forgotNewPass, setForgotNewPass] = useState("");
  const [forgotConfirmPass, setForgotConfirmPass] = useState("");
  const [forgotDelivery, setForgotDelivery] = useState<"email_sent" | "instant_verified" | null>(null);
  const [forgotGeneratedCode, setForgotGeneratedCode] = useState<string | null>(null);
  const [forgotAccountName, setForgotAccountName] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);

  // Passout Student fields
  const [branch, setBranch] = useState("");
  const [gradYear, setGradYear] = useState("2026-05-15");
  const [cgpa, setCgpa] = useState("");
  const [center, setCenter] = useState<string>("");

  // Working Professional fields
  const [currentDesignation, setCurrentDesignation] = useState("");
  const [currentCompany, setCurrentCompany] = useState("");
  const [yearsOfExperience, setYearsOfExperience] = useState("3–5 Yrs");
  const [noticePeriod, setNoticePeriod] = useState("30 Days");

  const [loading, setLoading] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [stats, setStats] = useState<{
    totalJobs?: number;
    totalHackathons?: number;
    totalHrContacts?: number;
  } | null>(null);

  const [googleOAuthStatus, setGoogleOAuthStatus] = useState<{
    ok?: boolean;
    configured?: boolean;
    callbackUrl?: string;
  } | null>(null);
  const [showGoogleSetupTip, setShowGoogleSetupTip] = useState(false);
  const [copiedCallback, setCopiedCallback] = useState(false);

  useEffect(() => {
    fetch("/api/public/stats")
      .then((r) => r.json())
      .then((d) => {
        if (d && (d.ok || typeof d.totalJobs === "number" || typeof d.jobsCount === "number")) {
          setStats({
            totalJobs: d.totalJobs ?? d.jobsCount ?? d.stats?.totalJobs ?? 1500,
            totalHackathons: d.totalHackathons ?? d.hackathonsCount ?? d.stats?.totalHackathons ?? 200,
            totalHrContacts: d.totalHrContacts ?? d.contactsCount ?? d.stats?.totalHrContacts ?? 180,
          });
        }
      })
      .catch(() => {});

    fetch("/api/auth/google/status")
      .then((r) => r.json())
      .then((d) => {
        if (d && d.ok) {
          setGoogleOAuthStatus(d);
        }
      })
      .catch(() => {});

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const googleErr = params.get("google_error");
      if (googleErr) {
        window.history.replaceState({}, "", window.location.pathname);
        if (googleErr === "not_configured") {
          notify(
            "Google OAuth is not configured on this deployment yet. Use email/password or add env variables.",
            "info"
          );
        } else if (googleErr === "state_mismatch" || googleErr === "invalid_state") {
          notify("Google sign-in timed out. Please try again.", "error");
        } else {
          notify(`Google sign-in error: ${googleErr.replace(/_/g, " ")}`, "error");
        }
      }
    }
  }, [notify]);

  function handleGoogleSignIn() {
    if (googleOAuthStatus?.configured) {
      const track = mode === "register" ? candidateTrack : "student_passout";
      window.location.href = `/api/auth/google?intent=login&track=${track}&gmail=1`;
    } else {
      setShowGoogleSetupTip((prev) => !prev);
    }
  }

  async function handleRequestResetCode(e: React.FormEvent) {
    e.preventDefault();
    const clean = forgotEmail.trim();
    if (!clean || !clean.includes("@")) {
      notify("Please enter a valid registered email address.", "error");
      return;
    }
    setForgotLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request", email: clean }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setForgotResetToken(data.resetToken || "");
        setForgotDelivery(data.delivery || "email_sent");
        if (data.verificationCode) {
          setForgotGeneratedCode(String(data.verificationCode));
        }
        if (data.accountName) {
          setForgotAccountName(String(data.accountName));
        }
        setForgotStep(2);
        notify(
          data.delivery === "email_sent"
            ? `6-digit reset code sent to ${clean}!`
            : "Verification code ready! Enter it below to set a new password.",
          "success"
        );
      } else {
        notify(data.error || "No account found with this email address.", "error");
      }
    } catch {
      notify("Failed to request password reset code.", "error");
    } finally {
      setForgotLoading(false);
    }
  }

  async function handlePerformReset(e: React.FormEvent) {
    e.preventDefault();
    if (!forgotCode.trim() || forgotCode.trim().length !== 6) {
      notify("Please enter the 6-digit verification code.", "error");
      return;
    }
    if (forgotNewPass.length < 6) {
      notify("New password must be at least 6 characters.", "error");
      return;
    }
    if (forgotNewPass !== forgotConfirmPass) {
      notify("Passwords do not match.", "error");
      return;
    }
    setForgotLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset",
          email: forgotEmail.trim(),
          resetToken: forgotResetToken,
          code: forgotCode.trim(),
          newPassword: forgotNewPass,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        notify("Password reset successfully! Logging you in...", "success");
        onSuccess();
      } else {
        notify(data.error || "Failed to reset password. Please verify your code.", "error");
      }
    } catch {
      notify("Failed to reset password. Please try again.", "error");
    } finally {
      setForgotLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email: email.trim().toLowerCase(), password }
          : {
              email: email.trim().toLowerCase(),
              password,
              full_name: fullName.trim(),
              candidate_track: candidateTrack,
              college_branch:
                candidateTrack === "student_passout"
                  ? branch.trim() || "Computer Science & Engineering"
                  : currentDesignation.trim() || "Working Professional",
              graduation_year: gradYear,
              center: center.trim() || "Remote / Global",
              cgpa: candidateTrack === "student_passout" ? cgpa.trim() : "",
              years_of_experience:
                candidateTrack === "working_professional"
                  ? yearsOfExperience
                  : "",
              current_company:
                candidateTrack === "working_professional"
                  ? currentCompany.trim()
                  : "",
              current_designation:
                candidateTrack === "working_professional"
                  ? currentDesignation.trim()
                  : "",
              notice_period:
                candidateTrack === "working_professional"
                  ? noticePeriod
                  : "Immediate",
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Authentication failed", "error");
      } else {
        notify(
          mode === "login"
            ? `Welcome back, ${data.user.full_name}`
            : candidateTrack === "student_passout"
            ? `Welcome, ${data.user.full_name}! Campus Student Full Access (₹0) activated.`
            : `Welcome, ${data.user.full_name}! Working Professional workspace ready.`,
          "success"
        );
        onSuccess();
      }
    } catch {
      notify("Unable to reach server. Please try again.", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div id="top" className="min-h-screen w-full max-w-[100vw] overflow-x-clip flex flex-col bg-[#f5f5f7]">
      {/* Apple Frosted White Bootstrap 5 Navbar + Sakuga VFX Accents */}
      <nav
        className="navbar navbar-expand-lg navbar-light navbar-editorial sticky-top py-2 w-100 max-w-full"
        aria-label="Primary navigation"
      >
        <div className="container-fluid px-3 px-sm-4 px-xl-5">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="navbar-brand sakuga-brand d-inline-flex align-items-center gap-2 fw-bold text-nowrap text-dark"
          >
            <ApplyPulseEmblem />
            <span className="tracking-tight" style={{ fontSize: "1.06rem" }}>
              ApplyPulse
            </span>
            <span className="badge rounded-pill fw-semibold sakuga-brand-badge d-none d-xxl-inline-flex align-items-center">
              Students &amp; Working Pros
            </span>
          </a>

          <button
            className="navbar-toggler d-lg-none d-inline-flex align-items-center justify-content-center"
            type="button"
            aria-controls="applypulse-main-nav"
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
            id="applypulse-main-nav"
            className={`collapse navbar-collapse ${navOpen ? "show" : ""}`}
          >
            <ul className="navbar-nav mx-lg-auto mb-3 mb-lg-0 pt-3 pt-lg-0 align-items-lg-center gap-1 gap-xl-2">
              <li className="nav-item">
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setCandidateTrack("student_passout");
                    setNavOpen(false);
                  }}
                  className={`nav-link sakuga-nav-link d-inline-flex align-items-center gap-1.5 text-nowrap ${
                    mode === "register" && candidateTrack === "student_passout"
                      ? "active"
                      : ""
                  }`}
                >
                  <GraduationCap className="w-4 h-4 sakuga-nav-icon" />
                  <span>Passout Students</span>
                  <span className="badge rounded-pill sakuga-free-pill">₹0</span>
                </button>
              </li>

              <li className="nav-item">
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setCandidateTrack("working_professional");
                    setNavOpen(false);
                  }}
                  className={`nav-link sakuga-nav-link d-inline-flex align-items-center gap-1.5 text-nowrap ${
                    mode === "register" &&
                    candidateTrack === "working_professional"
                      ? "active"
                      : ""
                  }`}
                >
                  <Briefcase className="w-4 h-4 sakuga-nav-icon" />
                  <span className="d-none d-xl-inline">Working Professionals</span>
                  <span className="d-inline d-xl-none">Working Pros</span>
                </button>
              </li>

              <li className="d-none d-lg-flex align-items-center" aria-hidden="true">
                <span className="sakuga-nav-divider" />
              </li>

              <li className="nav-item">
                <Link
                  href="/free-ats-resume-checker"
                  onClick={() => setNavOpen(false)}
                  className="nav-link sakuga-nav-link sakuga-nav-featured d-inline-flex align-items-center gap-1.5 text-nowrap"
                >
                  <FileCheck2 className="w-4 h-4 sakuga-nav-icon" />
                  <span>Free ATS Checker</span>
                  <SakugaSparkIcon color="#6366f1" />
                </Link>
              </li>

              <li className="nav-item">
                <Link
                  href="/vs/fastapply"
                  onClick={() => setNavOpen(false)}
                  className="nav-link sakuga-nav-link d-inline-flex align-items-center gap-1.5 text-nowrap"
                >
                  <Zap className="w-4 h-4 sakuga-nav-icon" />
                  <span>vs FastApply</span>
                </Link>
              </li>
            </ul>

            <div className="d-flex flex-wrap align-items-center gap-2 pt-2 pt-lg-0 pb-2 pb-lg-0 ms-lg-2">
              <button
                type="button"
                title="Candidate & Admin Sign In"
                onClick={() => {
                  setMode("login");
                  setNavOpen(false);
                }}
                className={`btn btn-sm btn-outline-dark sakuga-btn-outline rounded-pill fw-semibold d-inline-flex align-items-center gap-1.5 text-nowrap ${
                  mode === "login" ? "active" : ""
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>

              <SakugaActionButton
                onClick={() => {
                  setMode("register");
                  setNavOpen(false);
                }}
                variant="dark"
              >
                <span>Get Started</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </SakugaActionButton>
            </div>
          </div>
        </div>
      </nav>

      {/* Editorial Bento Split Layout */}
      <main className="flex-1 w-full max-w-full min-w-0 px-4 sm:px-6 lg:px-10 py-7 lg:py-9 grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
        {/* Left: Apple / Stripe Pastel Editorial Hero + Bento Grid */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-7 flex flex-col gap-5 min-w-0"
        >
          {/* Main Pastel Gradient Hero Card */}
          <div className="pastel-hero rounded-[28px] p-7 sm:p-10 space-y-5 flex-1 flex flex-col justify-between min-w-0 overflow-hidden">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/85 border border-black/5 text-indigo-700 text-xs font-semibold shadow-xs">
                  <Sparkles className="w-3.5 h-3.5" />
                  Built for Graduating Students &amp; Working Professionals
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                  🎓 Students: 100% Full Access (₹0)
                </span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#1d1d1f] leading-[1.08]">
                Auto apply for jobs across{" "}
                <span className="text-indigo-600">
                  125+ portals with AI.
                </span>
              </h1>

              <p className="text-[#52525b] text-sm sm:text-base max-w-xl leading-relaxed">
                Whether you&apos;re an{" "}
                <strong className="text-[#1d1d1f]">
                  About-to-Passout Student
                </strong>{" "}
                launching your first tech role with{" "}
                <strong className="text-emerald-700">₹0 Full Access</strong> or a{" "}
                <strong className="text-[#1d1d1f]">Working Professional</strong>{" "}
                targeting lateral roles across 125+ global portals, ApplyPulse automates
                tailored applications, HR outreach, Gmail reply tracking, and{" "}
                <strong className="text-[#1d1d1f]">
                  6-Level Live AI Mock Interviews (Lv.1 → Lv.6 PRO)
                </strong>
                .
              </p>
            </div>

            <div className="space-y-2 pt-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73] flex items-center justify-between">
                <span>Realtime Platform Pulse:</span>
                <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Live Worldwide
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 border border-black/5 text-xs font-semibold text-[#1d1d1f] shadow-2xs">
                  <Briefcase className="w-3.5 h-3.5 text-indigo-600" />
                  <strong className="text-indigo-600">{stats?.totalJobs ? `${stats.totalJobs.toLocaleString()}+` : "1,500+"}</strong> Live Open Jobs
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 border border-black/5 text-xs font-semibold text-[#1d1d1f] shadow-2xs">
                  <Trophy className="w-3.5 h-3.5 text-amber-500" />
                  <strong className="text-amber-600">{stats?.totalHackathons ? `${stats.totalHackathons}+` : "200+"}</strong> Worldwide Hackathons
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 border border-black/5 text-xs font-semibold text-[#1d1d1f] shadow-2xs">
                  <Mail className="w-3.5 h-3.5 text-emerald-600" />
                  <strong className="text-emerald-600">{stats?.totalHrContacts ? `${stats.totalHrContacts}+` : "180+"}</strong> Verified HR Contacts
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 border border-black/5 text-xs font-semibold text-[#1d1d1f] shadow-2xs">
                  <Mic className="w-3.5 h-3.5 text-violet-600" />
                  <strong>6-Level</strong> AI Interview
                </span>
              </div>
            </div>
          </div>

          {/* 4 Editorial Bento Feature Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 min-w-0">
            <div className="bento-card bento-card-hover rounded-3xl p-4 sm:p-5 min-w-0">
              <div className="h-10 w-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
                <FileText className="w-5 h-5" />
              </div>
              <div className="text-sm font-bold text-[#1d1d1f]">
                Global Job Feeds
              </div>
              <p className="text-xs text-[#6e6e73] mt-1 leading-relaxed">
                Aggregated tech portals with AI tailored cover letters.
              </p>
            </div>

            <div className="bento-card bento-card-hover rounded-3xl p-4 sm:p-5 min-w-0">
              <div className="h-10 w-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mb-3">
                <Trophy className="w-5 h-5" />
              </div>
              <div className="text-sm font-bold text-[#1d1d1f]">
                Worldwide Hackathons
              </div>
              <p className="text-xs text-[#6e6e73] mt-1 leading-relaxed">
                Devpost, MLH, Unstop &amp; Devfolio (Click-to-Participate).
              </p>
            </div>

            <div className="bento-card bento-card-hover rounded-3xl p-4 sm:p-5 min-w-0">
              <div className="h-10 w-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
                <Mic className="w-5 h-5" />
              </div>
              <div className="text-sm font-bold text-[#1d1d1f]">
                6-Level Live Arena
              </div>
              <p className="text-xs text-[#6e6e73] mt-1 leading-relaxed">
                Elevator Pitch (Lv.1) to Bar-Raiser PRO (Lv.6).
              </p>
            </div>

            <div className="bento-card bento-card-hover rounded-3xl p-4 sm:p-5 min-w-0">
              <div className="h-10 w-10 rounded-2xl bg-violet-50 text-violet-600 flex items-center justify-center mb-3">
                <Mail className="w-5 h-5" />
              </div>
              <div className="text-sm font-bold text-[#1d1d1f]">
                Realtime Gmail Sync
              </div>
              <p className="text-xs text-[#6e6e73] mt-1 leading-relaxed">
                Direct IMAP detection for recruiter replies &amp; offers.
              </p>
            </div>
          </div>
        </motion.div>

        {/* Right: Clean Pure White Editorial Auth Card */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-5 flex min-w-0"
        >
          <div className="bento-card rounded-[28px] p-6 sm:p-8 w-full min-w-0 flex flex-col justify-between">
            <div>
              {/* Sign Up vs Sign In Switcher */}
              {mode !== "forgot" ? (
                <div className="flex rounded-full bg-[#f5f5f7] p-1 mb-5">
                  <button
                    type="button"
                    onClick={() => setMode("register")}
                    className={`flex-1 py-2 text-xs font-bold rounded-full transition cursor-pointer ${
                      mode === "register"
                        ? "bg-white text-[#1d1d1f] shadow-xs"
                        : "text-[#6e6e73] hover:text-[#1d1d1f]"
                    }`}
                  >
                    Create Account
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("login")}
                    className={`flex-1 py-2 text-xs font-bold rounded-full transition cursor-pointer ${
                      mode === "login"
                        ? "bg-white text-[#1d1d1f] shadow-xs"
                        : "text-[#6e6e73] hover:text-[#1d1d1f]"
                    }`}
                  >
                    Sign In
                  </button>
                </div>
              ) : (
                <div className="mb-5 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setMode("login")}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6e6e73] hover:text-[#1d1d1f] cursor-pointer"
                  >
                    ← Back to Sign In
                  </button>
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                    Password Recovery
                  </span>
                </div>
              )}

              <div className="mb-4">
                <h2 className="text-2xl font-extrabold text-[#1d1d1f] tracking-tight">
                  {mode === "register"
                    ? "Choose your career track"
                    : mode === "login"
                      ? "Welcome back"
                      : "Reset your password"}
                </h2>
                <p className="text-xs text-[#6e6e73] mt-1">
                  {mode === "register"
                    ? "Graduating students enjoy ₹0 Full Access; Working Professionals get dedicated lateral job workflows."
                    : mode === "login"
                      ? "Sign in as a Passout Student, Working Professional, or Placement Cell Admin."
                      : "Enter your registered email to receive a 6-digit verification code."}
                </p>
              </div>

              {/* Google OAuth 2.0 Action Button (Only shown when configured in environment!) */}
              {mode !== "forgot" && googleOAuthStatus?.configured === true && (
                <div className="space-y-3 mb-4">
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    className="w-full inline-flex items-center justify-center gap-2.5 rounded-full py-2.5 px-4 bg-white hover:bg-[#fafafa] border border-black/10 hover:border-black/20 text-[#1d1d1f] text-xs font-bold transition cursor-pointer shadow-xs"
                  >
                    <GoogleIcon className="w-4 h-4 shrink-0" />
                    <span>Continue with Google (Gmail)</span>
                    <span className="text-[10px] text-emerald-700 font-semibold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200">
                      1-Click
                    </span>
                  </button>

                  {/* Subtle Divider */}
                  <div className="relative flex items-center justify-center">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-black/10" />
                    </div>
                    <span className="relative px-3 bg-white text-[11px] font-medium text-[#6e6e73]">
                      or continue with email
                    </span>
                  </div>
                </div>
              )}

              {mode === "forgot" ? (
                <div className="space-y-4">
                  {forgotStep === 1 ? (
                    <form onSubmit={handleRequestResetCode} className="space-y-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                          Registered Email Address
                        </label>
                        <input
                          type="email"
                          required
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder="yourname@gmail.com"
                          className="w-full rounded-xl editorial-input px-3.5 py-2.5 text-sm min-w-0"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={forgotLoading}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-full py-3 px-4 text-sm font-semibold btn-indigo cursor-pointer disabled:opacity-60"
                      >
                        {forgotLoading ? "Verifying Email..." : "Get 6-Digit Reset Code"}
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </button>
                      <div className="text-center pt-1">
                        <button
                          type="button"
                          onClick={() => setMode("login")}
                          className="text-xs text-[#6e6e73] hover:text-[#1d1d1f] cursor-pointer"
                        >
                          ← Back to Sign In
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handlePerformReset} className="space-y-3.5">
                      {forgotDelivery === "email_sent" ? (
                        <div className="rounded-2xl p-3.5 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                          <div className="font-bold flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>Code Sent to Your Email</span>
                          </div>
                          <p className="text-[11px] text-emerald-800 mb-0 leading-relaxed">
                            A 6-digit verification code was emailed to <strong>{forgotEmail}</strong>. Please check your inbox (and spam folder).
                          </p>
                        </div>
                      ) : (
                        <div className="rounded-2xl p-3.5 bg-indigo-50 border border-indigo-200 text-xs text-indigo-950 space-y-2">
                          <div className="font-bold flex items-center justify-between">
                            <span className="flex items-center gap-1.5">
                              <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
                              <span>Instant Security Verification</span>
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                              VERIFIED
                            </span>
                          </div>
                          <p className="text-[11px] text-indigo-900 mb-0 leading-relaxed">
                            Account verified for <strong>{forgotAccountName || forgotEmail}</strong>. Your 6-digit one-time code:
                          </p>
                          <div className="flex items-center justify-between bg-white rounded-xl p-2 border border-indigo-300">
                            <span className="font-mono text-base font-extrabold tracking-widest text-[#1d1d1f] px-2">
                              {forgotGeneratedCode}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                if (forgotGeneratedCode) {
                                  setForgotCode(forgotGeneratedCode);
                                  notify("Verification code applied!", "info");
                                }
                              }}
                              className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              1-Click Use Code
                            </button>
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                          6-Digit Verification Code
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={6}
                          value={forgotCode}
                          onChange={(e) => setForgotCode(e.target.value.replace(/\D/g, ""))}
                          placeholder="123456"
                          className="w-full rounded-xl editorial-input px-3.5 py-2.5 text-sm font-mono tracking-widest text-center min-w-0"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="min-w-0">
                          <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                            New Password
                          </label>
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={forgotNewPass}
                            onChange={(e) => setForgotNewPass(e.target.value)}
                            placeholder="Min 6 characters"
                            className="w-full rounded-xl editorial-input px-3.5 py-2 text-sm min-w-0"
                          />
                        </div>
                        <div className="min-w-0">
                          <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                            Confirm Password
                          </label>
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={forgotConfirmPass}
                            onChange={(e) => setForgotConfirmPass(e.target.value)}
                            placeholder="Re-type password"
                            className="w-full rounded-xl editorial-input px-3.5 py-2 text-sm min-w-0"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={forgotLoading}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-full py-3 px-4 text-sm font-semibold btn-indigo cursor-pointer disabled:opacity-60 shadow-xs"
                      >
                        {forgotLoading ? "Resetting Password..." : "Reset Password & Sign In"}
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </button>

                      <div className="pt-1 flex items-center justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => setForgotStep(1)}
                          className="text-[#6e6e73] hover:text-[#1d1d1f] underline cursor-pointer"
                        >
                          Different email?
                        </button>
                        <button
                          type="button"
                          onClick={() => setMode("login")}
                          className="text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
                        >
                          ← Back to Sign In
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === "register" && (
                  <>
                    {/* 2-MODE PROFILE TRACK SELECTOR */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setCandidateTrack("student_passout")}
                        className={`text-left rounded-2xl p-3 border transition cursor-pointer min-w-0 ${
                          candidateTrack === "student_passout"
                            ? "bg-emerald-50/70 border-emerald-400 ring-2 ring-emerald-500/20"
                            : "bg-[#f5f5f7] border-black/[0.08] hover:bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1d1d1f]">
                            <GraduationCap className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>🎓 Passout Student</span>
                          </span>
                          {candidateTrack === "student_passout" && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                        </div>
                        <div className="text-[11px] font-semibold text-emerald-700 mt-1">
                          Campus &amp; Entry-Level · Full Access ₹0
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setCandidateTrack("working_professional")
                        }
                        className={`text-left rounded-2xl p-3 border transition cursor-pointer min-w-0 ${
                          candidateTrack === "working_professional"
                            ? "bg-indigo-50/70 border-indigo-400 ring-2 ring-indigo-500/20"
                            : "bg-[#f5f5f7] border-black/[0.08] hover:bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1d1d1f]">
                            <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
                            <span>💼 Working Pro</span>
                          </span>
                          {candidateTrack === "working_professional" && (
                            <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />
                          )}
                        </div>
                        <div className="text-[11px] font-semibold text-indigo-700 mt-1">
                          Experienced · Lateral Switch
                        </div>
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={
                          candidateTrack === "student_passout"
                            ? "e.g., Ananya Reddy"
                            : "e.g., Vikram Aditya"
                        }
                        className="w-full rounded-xl editorial-input px-3.5 py-2 text-sm min-w-0"
                      />
                    </div>

                    {candidateTrack === "student_passout" ? (
                      /* PASSOUT STUDENT FIELDS */
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="min-w-0">
                            <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                              Degree / Branch
                            </label>
                            <input
                              type="text"
                              required
                              value={branch}
                              onChange={(e) => setBranch(e.target.value)}
                              placeholder="e.g., B.Tech Computer Science, MCA, Data Science"
                              className="w-full rounded-xl editorial-input px-3 py-2 text-sm min-w-0"
                            />
                          </div>
                          <div className="min-w-0">
                            <FullCalendarDatePicker
                              value={gradYear}
                              onChange={setGradYear}
                              label="Passout Date / Year"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="min-w-0">
                            <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                              City / University / Hub
                            </label>
                            <input
                              type="text"
                              value={center}
                              onChange={(e) => setCenter(e.target.value)}
                              list="hub-suggestions"
                              placeholder="e.g., Hyderabad, IIT Madras, Bengaluru, Remote"
                              className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-sm"
                            />
                            <datalist id="hub-suggestions">
                              {RN_CENTERS.map((c) => (
                                <option key={c} value={c} />
                              ))}
                            </datalist>
                          </div>
                          <div className="min-w-0">
                            <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                              CGPA (Opt.)
                            </label>
                            <input
                              type="text"
                              value={cgpa}
                              onChange={(e) => setCgpa(e.target.value)}
                              placeholder="e.g. 8.5"
                              className="w-full rounded-xl editorial-input px-3 py-2 text-sm min-w-0"
                            />
                          </div>
                        </div>
                      </>
                    ) : (
                      /* WORKING PROFESSIONAL FIELDS */
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="min-w-0">
                            <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                              Current Designation
                            </label>
                            <input
                              type="text"
                              required
                              value={currentDesignation}
                              onChange={(e) =>
                                setCurrentDesignation(e.target.value)
                              }
                              placeholder="e.g., Full Stack Developer, Cloud Architect"
                              className="w-full rounded-xl editorial-input px-3 py-2 text-sm min-w-0"
                            />
                          </div>
                          <div className="min-w-0">
                            <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                              Current Company
                            </label>
                            <input
                              type="text"
                              required
                              value={currentCompany}
                              onChange={(e) =>
                                setCurrentCompany(e.target.value)
                              }
                              placeholder="e.g., TCS / Accenture"
                              className="w-full rounded-xl editorial-input px-3 py-2 text-sm min-w-0"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div className="min-w-0">
                            <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                              Years of Exp.
                            </label>
                            <select
                              value={yearsOfExperience}
                              onChange={(e) =>
                                setYearsOfExperience(e.target.value)
                              }
                              className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-sm"
                            >
                              {EXPERIENCE_BRACKETS.map((exp) => (
                                <option key={exp} value={exp}>
                                  {exp}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="min-w-0">
                            <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                              Notice Period
                            </label>
                            <select
                              value={noticePeriod}
                              onChange={(e) => setNoticePeriod(e.target.value)}
                              className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-sm"
                            >
                              {NOTICE_PERIOD_OPTIONS.map((np) => (
                                <option key={np} value={np}>
                                  {np}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="min-w-0">
                            <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                              Location / Hub
                            </label>
                            <input
                              type="text"
                              value={center}
                              onChange={(e) => setCenter(e.target.value)}
                              list="hub-suggestions"
                              placeholder="e.g., Hyderabad, Remote"
                              className="w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-sm"
                            />
                          </div>
                        </div>
                      </>
                    )}
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#1d1d1f] mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="yourname@gmail.com"
                    className="w-full rounded-xl editorial-input px-3.5 py-2 text-sm min-w-0"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-[#1d1d1f]">
                      Password
                    </label>
                    {mode === "login" && (
                      <button
                        type="button"
                        onClick={() => {
                          setForgotEmail(email.trim());
                          setForgotStep(1);
                          setMode("forgot");
                        }}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-xl editorial-input px-3.5 py-2 text-sm min-w-0"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className={`w-full mt-2 inline-flex items-center justify-center gap-2 rounded-full py-3 px-4 text-sm font-semibold cursor-pointer disabled:opacity-60 ${
                    mode === "register" &&
                    candidateTrack === "working_professional"
                      ? "btn-indigo"
                      : "btn-editorial"
                  }`}
                >
                  {loading
                    ? "Please wait..."
                    : mode === "register"
                    ? candidateTrack === "student_passout"
                      ? "Activate Student Full Access (₹0)"
                      : "Create Working Pro Account"
                    : "Sign In"}
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </form>
            )}
            </div>

            <div className="mt-5 pt-4 border-t border-black/5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6e6e73]">
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" /> 125+ Portals &amp; 182+ HRs Ready
              </span>
              <button
                type="button"
                onClick={() =>
                  setMode(mode === "register" ? "login" : "register")
                }
                className="font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
              >
                {mode === "register"
                  ? "Sign in instead →"
                  : mode === "forgot"
                  ? "← Back to Sign In"
                  : "Register account →"}
              </button>
            </div>
          </div>
        </motion.div>
      </main>

      <SeoLandingSections />
    </div>
  );
}
