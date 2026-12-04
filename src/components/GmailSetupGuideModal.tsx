"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  KeyRound,
  Mail,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";

interface GmailSetupGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const GOOGLE_LINKS = [
  {
    id: "2fa",
    label: "2-Step Verification",
    url: "https://myaccount.google.com/signinoptions/two-step-verification",
    badge: "Step 1",
  },
  {
    id: "imap",
    label: "Gmail IMAP Settings",
    url: "https://mail.google.com/mail/u/0/#settings/fwdandpop",
    badge: "Step 2",
  },
  {
    id: "apppasswords",
    label: "Google App Passwords (16-Char)",
    url: "https://myaccount.google.com/apppasswords",
    badge: "Step 3",
  },
  {
    id: "security",
    label: "Google Account Security",
    url: "https://myaccount.google.com/security",
    badge: "Backup",
  },
] as const;

const SETUP_STEPS = [
  {
    step: 1,
    title: "Turn ON 2-Step Verification",
    subtitle: "Required by Google before App Passwords can be created",
    icon: ShieldCheck,
    bullets: [
      "Open Google 2-Step Verification using the button below and sign in to your @gmail.com account.",
      "Turn ON 2-Step Verification (phone prompt, SMS, or Authenticator app).",
      "If you skip this, Google hides the App Passwords page or shows \"Setting not available\".",
    ],
    primaryLink: {
      label: "Open Google 2-Step Verification",
      url: "https://myaccount.google.com/signinoptions/two-step-verification",
    },
    secondaryLink: {
      label: "Open Google Security",
      url: "https://myaccount.google.com/security",
    },
  },
  {
    step: 2,
    title: "Enable IMAP in Gmail Settings",
    subtitle: "Allows ApplyPulse to scan recruiter replies & interview invites",
    icon: Mail,
    bullets: [
      "Open Gmail Forwarding and POP/IMAP settings using the link below.",
      "Under IMAP access, select \"Enable IMAP\" and click Save Changes at the bottom.",
      "ApplyPulse uses smtp.gmail.com (port 587) for sending and imap.gmail.com (port 993) for reply sync.",
    ],
    primaryLink: {
      label: "Open Gmail IMAP Settings",
      url: "https://mail.google.com/mail/u/0/#settings/fwdandpop",
    },
    secondaryLink: null,
  },
  {
    step: 3,
    title: "Create Your 16-Character App Password",
    subtitle: "Generate a dedicated 16-letter key (never use your normal Gmail password)",
    icon: KeyRound,
    bullets: [
      "Open Google App Passwords using the button below.",
      "In the App name box, type ApplyPulse (click Copy below) and press Create.",
      "Google displays a 16-character code (like abcd efgh ijkl mnop) inside a yellow box — copy it!",
    ],
    primaryLink: {
      label: "Open Google App Passwords",
      url: "https://myaccount.google.com/apppasswords",
    },
    secondaryLink: null,
  },
  {
    step: 4,
    title: "Paste & Verify in ApplyPulse",
    subtitle: "Connect your @gmail.com + 16-character code in seconds",
    icon: Sparkles,
    bullets: [
      "Return to ApplyPulse, enter your full @gmail.com address, and paste the 16-character App Password (spaces are automatically handled).",
      "Click Verify & Connect Live Gmail (or Send Test Email) to confirm both SMTP sending and IMAP inbox scanning.",
      "Troubleshooting: If Google rejects it, re-check that 2-Step Verification is ON and you copied all 16 characters without typos.",
    ],
    primaryLink: null,
    secondaryLink: null,
  },
] as const;

export function GmailSetupGuideModal({ open, onClose }: GmailSetupGuideModalProps) {
  const [activeStep, setActiveStep] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setActiveStep(0);
      setCopiedId(null);
      setCopyError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const current = SETUP_STEPS[activeStep] || SETUP_STEPS[0];
  const StepIcon = current.icon;

  async function copyText(id: string, text: string) {
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (!copied) {
      setCopyError("Could not copy to clipboard. Please copy the link or value manually.");
      setTimeout(() => setCopyError(null), 3500);
      return;
    }
    setCopyError(null);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  }

  return (
    <div
      className="fixed inset-0 z-[1050] bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gmail-setup-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-3xl bg-white border border-black/10 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-black/5 bg-gradient-to-r from-indigo-50/80 via-white to-emerald-50/60 flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-100/80 px-2.5 py-0.5 rounded-full mb-1.5">
              <KeyRound className="w-3 h-3" />
              Gmail + IMAP + 16-Char App Password Guide
            </div>
            <h2
              id="gmail-setup-guide-title"
              className="text-base sm:text-lg font-extrabold text-[#1d1d1f] m-0"
            >
              How to Connect Your Gmail in 4 Quick Steps
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Gmail setup guide"
            className="w-8 h-8 rounded-full bg-black/5 hover:bg-black/10 flex items-center justify-center text-[#1d1d1f] cursor-pointer shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {copyError && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-800"
            >
              {copyError}
            </div>
          )}
          {/* Quick-Select Official Google Links */}
          <div className="rounded-2xl bg-[#f5f5f7] border border-black/5 p-3.5 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73]">
              Quick-Select Official Google Links (Opens in New Tab)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {GOOGLE_LINKS.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-2 rounded-xl bg-white hover:bg-indigo-50/70 border border-black/10 hover:border-indigo-300 px-3 py-2 text-xs font-bold text-[#1d1d1f] hover:text-indigo-700 text-decoration-none transition"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-indigo-100 text-indigo-700 shrink-0">
                      {link.badge}
                    </span>
                    <span className="truncate">{link.label}</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                </a>
              ))}
            </div>
          </div>

          {/* Step Tabs */}
          <div className="grid grid-cols-4 gap-1.5">
            {SETUP_STEPS.map((s, idx) => {
              const isActive = idx === activeStep;
              const isDone = idx < activeStep;
              return (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setActiveStep(idx)}
                  className={`rounded-xl px-2.5 py-2 text-left border transition cursor-pointer ${
                    isActive
                      ? "bg-[#1d1d1f] text-white border-[#1d1d1f] shadow-xs"
                      : isDone
                      ? "bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100/70"
                      : "bg-[#f5f5f7] text-[#52525b] border-black/5 hover:bg-black/5"
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wide">
                    <span>Step {s.step}</span>
                    {isDone && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                  </div>
                  <div className="text-[11px] font-bold truncate mt-0.5">{s.title}</div>
                </button>
              );
            })}
          </div>

          {/* Active Step Card */}
          <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <StepIcon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#1d1d1f] m-0">
                  Step {current.step}: {current.title}
                </h3>
                <p className="text-xs text-[#6e6e73] m-0 mt-0.5">{current.subtitle}</p>
              </div>
            </div>

            <ol className="space-y-2 pl-4 m-0 text-xs text-[#1d1d1f]">
              {current.bullets.map((bullet, i) => (
                <li key={i} className="leading-relaxed">
                  {bullet}
                </li>
              ))}
            </ol>

            {/* Step-specific copy helpers */}
            {current.step === 2 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => copyText("smtp", "smtp.gmail.com")}
                  className="flex items-center justify-between rounded-xl bg-white border border-black/10 px-3 py-2 text-[11px] font-mono text-[#1d1d1f] hover:border-indigo-300 cursor-pointer"
                >
                  <span>SMTP: smtp.gmail.com (587)</span>
                  {copiedId === "smtp" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#6e6e73]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => copyText("imap", "imap.gmail.com")}
                  className="flex items-center justify-between rounded-xl bg-white border border-black/10 px-3 py-2 text-[11px] font-mono text-[#1d1d1f] hover:border-indigo-300 cursor-pointer"
                >
                  <span>IMAP: imap.gmail.com (993)</span>
                  {copiedId === "imap" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#6e6e73]" />
                  )}
                </button>
              </div>
            )}

            {current.step === 3 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => copyText("appname", "ApplyPulse")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-indigo-200 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                >
                  {copiedId === "appname" ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Copied &ldquo;ApplyPulse&rdquo;
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy App Name: &ldquo;ApplyPulse&rdquo;
                    </>
                  )}
                </button>
                <span className="text-[11px] text-[#6e6e73]">
                  Example format: <code className="font-mono font-semibold">abcd efgh ijkl mnop</code>
                </span>
              </div>
            )}

            {(current.primaryLink || current.secondaryLink) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {current.primaryLink && (
                  <a
                    href={current.primaryLink.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold text-decoration-none transition"
                  >
                    <span>{current.primaryLink.label}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                {current.secondaryLink && (
                  <a
                    href={current.secondaryLink.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-black/5 border border-black/15 text-[#1d1d1f] text-xs font-semibold text-decoration-none transition"
                  >
                    <span>{current.secondaryLink.label}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="px-5 py-3.5 border-t border-black/5 bg-[#fafafa] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveStep((s) => Math.max(0, s - 1))}
            disabled={activeStep === 0}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full border border-black/15 bg-white text-xs font-semibold text-[#1d1d1f] disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Previous
          </button>

          <span className="text-[11px] font-semibold text-[#6e6e73]">
            Step {activeStep + 1} of {SETUP_STEPS.length}
          </span>

          {activeStep < SETUP_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setActiveStep((s) => Math.min(SETUP_STEPS.length - 1, s + 1))}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-[#1d1d1f] hover:bg-black text-white text-xs font-bold cursor-pointer"
            >
              Next Step
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Done — Paste My Code
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
