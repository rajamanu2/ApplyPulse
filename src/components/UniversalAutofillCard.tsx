"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Zap,
  Copy,
  Check,
  Bookmark,
  Sparkles,
  ShieldCheck,
  Play,
  ExternalLink,
  CheckCircle2,
  Code2,
  FileText,
  Building2,
  Award,
} from "lucide-react";

export interface UniversalAutofillProfile {
  full_name: string;
  email: string;
  phone: string;
  linkedin_url: string;
  naukri_url?: string;
  headline: string;
  experience_level: string;
  skills: string[];
  min_salary?: string;
  cover_letter?: string;
  experience_highlights?: string[];
  linkedin_companies?: string[];
  certifications?: string[];
  education?: string;
}

const SUPPORTED_ATS_PLATFORMS = [
  "Greenhouse",
  "Lever",
  "Ashby",
  "Workday",
  "SmartRecruiters",
  "LinkedIn",
  "Naukri",
  "Company Career Forms",
];

export function synthesizeAutofillCoverLetter(
  profile: UniversalAutofillProfile
): string {
  if (profile.cover_letter && profile.cover_letter.trim().length > 0) {
    return profile.cover_letter.trim();
  }

  const fullName = (profile.full_name || "Candidate").trim();
  const headline = (
    profile.headline || "Software & Platform Engineer"
  ).trim();
  const expLevel = (profile.experience_level || "").trim();
  const companies = (profile.linkedin_companies || [])
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 4);
  const highlights = (profile.experience_highlights || [])
    .map((h) => h.trim().replace(/^[-•*]\s*/, ""))
    .filter(Boolean)
    .slice(0, 3);
  const certs = (profile.certifications || [])
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 4);
  const skills = (profile.skills || [])
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8);
  const education = (profile.education || "").trim();

  const seniorityClause =
    expLevel && !/fresher/i.test(expLevel)
      ? ` bringing ${expLevel}`
      : expLevel
      ? ` (${expLevel})`
      : "";
  const companiesClause =
    companies.length > 0
      ? ` and hands-on engineering delivery across ${companies.join(", ")}`
      : "";

  const para1 = `Dear Hiring Team,\n\nI am excited to submit my application for this role. As ${headline}${seniorityClause}${companiesClause}, I specialize in building scalable, production-grade systems that translate complex technical requirements into measurable business outcomes.`;

  const para2 =
    highlights.length > 0
      ? `Selected impact highlights from my resume and LinkedIn work history include:\n${highlights
          .map((item) => `• ${item}`)
          .join("\n")}`
      : companies.length > 0
      ? `Across my roles at ${companies.join(
          " and "
        )}, I have consistently owned end-to-end architecture, clean code delivery, automated testing, and cross-functional stakeholder execution.`
      : `In my engineering projects and hands-on implementations, I focus on clean architecture, reliable API integrations, high test coverage, and rapid execution.`;

  const stackPhrase =
    skills.length > 0
      ? skills.join(", ")
      : "modern full-stack, cloud, and enterprise platform engineering";
  const certPhrase =
    certs.length > 0
      ? `, complemented by verified credentials in ${certs.join(", ")}`
      : "";
  const eduPhrase = education ? ` and academic background in ${education}` : "";

  const para3 = `My core technical stack spans ${stackPhrase}${certPhrase}${eduPhrase}. I would welcome the opportunity to discuss how my background and engineering velocity can contribute immediately to your team.`;

  const contactFooter = [
    profile.email?.trim(),
    profile.phone?.trim(),
    profile.linkedin_url?.trim(),
  ]
    .filter(Boolean)
    .join(" | ");

  const signature = `Best regards,\n${fullName}${
    contactFooter ? `\n${contactFooter}` : ""
  }`;

  return [para1, para2, para3, signature].join("\n\n");
}

function buildBookmarkletScript(
  profile: UniversalAutofillProfile,
  coverLetterOverride: string
): string {
  const fullName = (profile.full_name || "").trim();
  const nameParts = fullName.split(/\s+/).filter(Boolean);
  const firstName = nameParts[0] || "";
  const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : "";
  const skillsText = Array.isArray(profile.skills)
    ? profile.skills.filter(Boolean).join(", ")
    : "";

  const payload = {
    fullName,
    firstName,
    lastName,
    email: (profile.email || "").trim(),
    phone: (profile.phone || "").trim(),
    linkedin: (profile.linkedin_url || "").trim(),
    naukri: (profile.naukri_url || "").trim(),
    headline: (profile.headline || "").trim(),
    experience: (profile.experience_level || "").trim(),
    skills: skillsText,
    minSalary: (profile.min_salary || "").trim(),
    education: (profile.education || "").trim(),
    coverLetter: (
      coverLetterOverride || synthesizeAutofillCoverLetter(profile)
    ).trim(),
  };

  // Self-contained universal ATS autofill script:
  // - Fills <input> skill fields with comma-separated `p.skills`
  // - Fills <textarea> Cover Letter / Summary / Additional Info fields with true multi-paragraph `p.coverLetter`
  const jsLines = [
    "(function(){",
    `var p=${JSON.stringify(payload)};`,
    "function setVal(el,val){",
    "if(!val||el.disabled||el.readOnly)return false;",
    "var tag=el.tagName.toLowerCase();",
    "var proto=tag==='textarea'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype;",
    "var desc=Object.getOwnPropertyDescriptor(proto,'value');",
    "if(desc&&desc.set){desc.set.call(el,val);}else{el.value=val;}",
    "el.dispatchEvent(new Event('input',{bubbles:true}));",
    "el.dispatchEvent(new Event('change',{bubbles:true}));",
    "el.dispatchEvent(new Event('blur',{bubbles:true}));",
    "el.style.boxShadow='0 0 0 2px rgba(79,70,229,0.38)';",
    "el.style.backgroundColor='#f5f3ff';",
    "return true;",
    "}",
    "function getHint(el){",
    "var lbl='';",
    "if(el.id){var l=document.querySelector('label[for=\"'+CSS.escape(el.id)+'\"]');if(l)lbl=l.innerText||'';}",
    "if(!lbl&&el.closest('label'))lbl=el.closest('label').innerText||'';",
    "return [el.name||'',el.id||'',el.placeholder||'',el.getAttribute('aria-label')||'',el.getAttribute('autocomplete')||'',el.getAttribute('data-automation-id')||'',el.getAttribute('data-qa')||'',lbl].join(' ').toLowerCase();",
    "}",
    "var count=0;",
    "var nodes=document.querySelectorAll('input:not([type=\"hidden\"]):not([type=\"file\"]):not([type=\"checkbox\"]):not([type=\"radio\"]):not([type=\"submit\"]):not([type=\"button\"]),textarea');",
    "nodes.forEach(function(el){",
    "var h=getHint(el);",
    "var tag=el.tagName.toLowerCase();",
    "var t=(el.type||'text').toLowerCase();",
    "var v='';",
    "if(tag==='textarea'){",
    "if(/skill|tech.?stack|keyword/.test(h)&&!/cover|letter|summary|why|note|about|bio|additional|message/.test(h)){v=p.skills;}",
    "else{v=p.coverLetter;}",
    "}else{",
    "if(t==='email'||/e-?mail/.test(h)){v=p.email;}",
    "else if(t==='tel'||/phone|mobile|contact.?number|whatsapp|cell/.test(h)){v=p.phone;}",
    "else if(/linkedin/.test(h)){v=p.linkedin;}",
    "else if(/naukri|portfolio|website|personal.?url|github|trailhead/.test(h)){v=p.naukri||p.linkedin;}",
    "else if(/first.?name|given.?name|fname|legalnamesection_firstname/.test(h)){v=p.firstName||p.fullName;}",
    "else if(/last.?name|family.?name|surname|lname|legalnamesection_lastname/.test(h)){v=p.lastName||p.firstName;}",
    "else if(/(full.?name|candidate.?name|applicant.?name|\\bname\\b)/.test(h)&&!/company|employer|school|university|college|ref|project/.test(h)){v=p.fullName;}",
    "else if(/headline|current.?title|job.?title|designation|current.?role/.test(h)){v=p.headline;}",
    "else if(/experience|years|yoe|seniority/.test(h)){v=p.experience;}",
    "else if(/salary|ctc|compensation|pay/.test(h)){v=p.minSalary;}",
    "else if(/education|degree|university|college/.test(h)){v=p.education;}",
    "else if(/skill|tech|stack|tool|competenc/.test(h)){v=p.skills;}",
    "else if(/cover.?letter|summary|about|bio|note/.test(h)){v=p.coverLetter;}",
    "}",
    "if(v&&setVal(el,v))count++;",
    "});",
    "var old=document.getElementById('applypulse-autofill-toast');",
    "if(old)old.remove();",
    "var toast=document.createElement('div');",
    "toast.id='applypulse-autofill-toast';",
    "toast.style.cssText='position:fixed;bottom:24px;right:24px;z-index:2147483647;background:#ffffff;color:#1d1d1f;border:1px solid rgba(79,70,229,0.28);border-radius:9999px;padding:12px 20px;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;font-size:13px;font-weight:600;box-shadow:0 18px 40px -12px rgba(15,23,42,0.22);display:flex;align-items:center;gap:10px;';",
    "var badge=document.createElement('span');badge.style.cssText='display:inline-flex;width:24px;height:24px;border-radius:9999px;background:#4f46e5;color:#fff;align-items:center;justify-content:center;font-size:13px;';badge.textContent='⚡';",
    "var msg=document.createElement('span');msg.textContent='ApplyPulse Autofill: Populated '+count+' field'+(count===1?'':'s')+' + Tailored Cover Letter for '+(p.fullName||'Candidate');",
    "toast.appendChild(badge);toast.appendChild(msg);",
    "document.body.appendChild(toast);",
    "setTimeout(function(){if(toast&&toast.parentNode)toast.parentNode.removeChild(toast);},4500);",
    "})();",
  ];

  return `javascript:${encodeURIComponent(jsLines.join(""))}`;
}

export function UniversalAutofillCard({
  profile,
}: {
  profile: UniversalAutofillProfile;
}) {
  const bookmarkletRef = useRef<HTMLAnchorElement | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedCoverLetter, setCopiedCoverLetter] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [showCodePreview, setShowCodePreview] = useState(false);
  const [showSandbox, setShowSandbox] = useState(false);
  const [isEditingCoverLetter, setIsEditingCoverLetter] = useState(false);
  const [sandboxFilledCount, setSandboxFilledCount] = useState<number | null>(
    null
  );

  // Demo sandbox state so students can test <input> skills vs <textarea> multi-paragraph cover letter
  const [demoFirst, setDemoFirst] = useState("");
  const [demoLast, setDemoLast] = useState("");
  const [demoEmail, setDemoEmail] = useState("");
  const [demoPhone, setDemoPhone] = useState("");
  const [demoLinkedin, setDemoLinkedin] = useState("");
  const [demoSkillsInput, setDemoSkillsInput] = useState("");
  const [demoCoverTextarea, setDemoCoverTextarea] = useState("");

  const fullName = (profile.full_name || "").trim();
  const nameTokens = fullName.split(/\s+/).filter(Boolean);
  const firstName = nameTokens[0] || "";
  const lastName = nameTokens.length > 1 ? nameTokens.slice(1).join(" ") : "";
  const skillsCsv = Array.isArray(profile.skills)
    ? profile.skills.filter(Boolean).join(", ")
    : "";

  const synthesizedCoverLetter = useMemo(
    () => synthesizeAutofillCoverLetter(profile),
    [profile]
  );

  const [customCoverLetter, setCustomCoverLetter] = useState<string | null>(
    null
  );

  // Reset custom override whenever upstream profile cover letter updates
  useEffect(() => {
    setCustomCoverLetter(null);
  }, [synthesizedCoverLetter]);

  const activeCoverLetter = customCoverLetter ?? synthesizedCoverLetter;

  const bookmarkletHref = useMemo(
    () => buildBookmarkletScript(profile, activeCoverLetter),
    [profile, activeCoverLetter]
  );

  // Attach javascript: URI directly via DOM attribute so React 19 never blocks or warns on href="javascript:..."
  useEffect(() => {
    if (bookmarkletRef.current) {
      bookmarkletRef.current.setAttribute("href", bookmarkletHref);
    }
  }, [bookmarkletHref]);

  const copyTextSafely = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback to execCommand below
    }
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  };

  const reportCopyError = () => {
    setCopyError("Clipboard access was blocked by your browser. Please copy the text manually.");
    setTimeout(() => setCopyError(null), 3500);
  };

  const handleCopyBookmarklet = async () => {
    const ok = await copyTextSafely(bookmarkletHref);
    if (!ok) {
      reportCopyError();
      return;
    }
    setCopyError(null);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2600);
  };

  const handleCopyCoverLetter = async () => {
    const ok = await copyTextSafely(activeCoverLetter);
    if (!ok) {
      reportCopyError();
      return;
    }
    setCopyError(null);
    setCopiedCoverLetter(true);
    setTimeout(() => setCopiedCoverLetter(false), 2600);
  };

  const handleCopyField = async (label: string, value: string) => {
    if (!value) return;
    const ok = await copyTextSafely(value);
    if (!ok) {
      reportCopyError();
      return;
    }
    setCopyError(null);
    setCopiedField(label);
    setTimeout(() => {
      setCopiedField((prev) => (prev === label ? null : prev));
    }, 1800);
  };

  const handleRunSandboxAutofill = () => {
    setDemoFirst(firstName || fullName || "Aarav");
    setDemoLast(lastName || "Sharma");
    setDemoEmail(profile.email || "student@apc.edu");
    setDemoPhone(profile.phone || "+91 98765 43210");
    setDemoLinkedin(
      profile.linkedin_url || "https://linkedin.com/in/candidate"
    );
    setDemoSkillsInput(skillsCsv);
    setDemoCoverTextarea(activeCoverLetter);
    setSandboxFilledCount(7);
  };

  const linkedinCompanies = (profile.linkedin_companies || []).filter(Boolean);
  const certifications = (profile.certifications || []).filter(Boolean);
  const experienceHighlights = (profile.experience_highlights || []).filter(
    Boolean
  );

  const quickCopyPills = [
    { label: "Full Name", value: fullName },
    { label: "First Name", value: firstName },
    { label: "Last Name", value: lastName },
    { label: "Email", value: profile.email },
    { label: "Phone", value: profile.phone },
    { label: "LinkedIn", value: profile.linkedin_url },
    ...(profile.naukri_url
      ? [{ label: "Naukri URL", value: profile.naukri_url }]
      : []),
    { label: "Headline", value: profile.headline },
    { label: "Experience", value: profile.experience_level },
    ...(profile.education
      ? [{ label: "Education", value: profile.education }]
      : []),
    ...(profile.min_salary
      ? [{ label: "Expected CTC", value: profile.min_salary }]
      : []),
    { label: "Top Skills", value: skillsCsv },
  ].filter((item) => Boolean(item.value && item.value.trim().length > 0));

  return (
    <section className="bento-card rounded-3xl p-5 sm:p-6 w-full max-w-full min-w-0 overflow-hidden space-y-5">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 min-w-0">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/80">
              <Sparkles className="w-3.5 h-3.5" />
              Universal ATS Form Autofill Copilot
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80">
              <ShieldCheck className="w-3.5 h-3.5" />
              Zero Extension Install Required
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold tracking-tight text-[#1d1d1f]">
            1-Click External Career Site Autofill Bookmarklet
          </h3>
          <p className="text-xs sm:text-sm text-[#6e6e73] max-w-3xl leading-relaxed">
            Instantly populate your verified name, email, phone, LinkedIn, comma-separated{" "}
            <code className="px-1.5 py-0.5 rounded bg-[#f5f5f7] text-[#1d1d1f] text-[11px]">
              &lt;input&gt;
            </code>{" "}
            skills, and multi-paragraph Resume + LinkedIn{" "}
            <code className="px-1.5 py-0.5 rounded bg-[#f5f5f7] text-[#1d1d1f] text-[11px]">
              &lt;textarea&gt;
            </code>{" "}
            cover letter across{" "}
            <strong className="text-[#1d1d1f] font-semibold">
              Greenhouse, Lever, Ashby, Workday, SmartRecruiters, LinkedIn, Naukri
            </strong>
            , and company career forms.
          </p>
        </div>

        {/* Primary Bookmarklet Drag + 1-Click Copy Controls */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            ref={bookmarkletRef}
            onClick={(e) => {
              e.preventDefault();
              handleCopyBookmarklet();
            }}
            draggable
            title="Drag this button to your Browser Bookmarks Bar, or click to copy code"
            className="btn-indigo inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold shadow-sm cursor-grab active:cursor-grabbing select-none"
          >
            <Bookmark className="w-4 h-4" />
            <span>⚡ ApplyPulse Autofill</span>
          </a>

          <button
            type="button"
            onClick={handleCopyBookmarklet}
            className="btn-editorial inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold cursor-pointer"
          >
            {copiedCode ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span>Copied Bookmarklet!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy Bookmarklet Code</span>
              </>
            )}
          </button>
        </div>
      </div>

      {copyError && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-800"
        >
          {copyError}
        </div>
      )}

      {/* Supported ATS Badges */}
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6e6e73] mr-1">
          Works seamlessly on:
        </span>
        {SUPPORTED_ATS_PLATFORMS.map((platform) => (
          <span
            key={platform}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#f5f5f7] text-[#1d1d1f] border border-black/[0.07]"
          >
            <CheckCircle2 className="w-3 h-3 text-indigo-600 shrink-0" />
            {platform}
          </span>
        ))}
      </div>

      {/* 3-Step Setup Instructions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 min-w-0">
        <div className="rounded-2xl bg-[#f5f5f7]/80 border border-black/[0.06] p-4 min-w-0 space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold inline-flex items-center justify-center shrink-0">
              1
            </span>
            <span className="text-xs font-bold text-[#1d1d1f]">
              Show Browser Bookmarks Bar
            </span>
          </div>
          <p className="text-xs text-[#6e6e73] leading-relaxed">
            Press{" "}
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-black/10 text-[11px] font-semibold text-[#1d1d1f]">
              Ctrl + Shift + B
            </kbd>{" "}
            (Windows) or{" "}
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-black/10 text-[11px] font-semibold text-[#1d1d1f]">
              ⌘ + Shift + B
            </kbd>{" "}
            (Mac) in Chrome, Edge, Brave, or Safari.
          </p>
        </div>

        <div className="rounded-2xl bg-[#f5f5f7]/80 border border-black/[0.06] p-4 min-w-0 space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold inline-flex items-center justify-center shrink-0">
              2
            </span>
            <span className="text-xs font-bold text-[#1d1d1f]">
              Drag Pill or Paste Bookmarklet URL
            </span>
          </div>
          <p className="text-xs text-[#6e6e73] leading-relaxed">
            Drag <strong className="text-[#1d1d1f]">⚡ ApplyPulse Autofill</strong>{" "}
            directly onto your Bookmarks Bar — or click{" "}
            <strong className="text-[#1d1d1f]">Copy Bookmarklet Code</strong>,
            right-click your bar → <em>Add Page</em> → paste as URL.
          </p>
        </div>

        <div className="rounded-2xl bg-[#f5f5f7]/80 border border-black/[0.06] p-4 min-w-0 space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center shrink-0">
              3
            </span>
            <span className="text-xs font-bold text-[#1d1d1f]">
              1-Click Fill Inputs + Cover Letter
            </span>
          </div>
          <p className="text-xs text-[#6e6e73] leading-relaxed">
            Click the bookmark on any Greenhouse, Workday, Lever, or Ashby page to fill contact{" "}
            <strong className="text-[#1d1d1f]">inputs</strong> + your tailored multi-paragraph{" "}
            <strong className="text-[#1d1d1f]">cover letter textarea</strong>!
          </p>
        </div>
      </div>

      {/* Live Preview + 1-Click Copy Tailored Cover Letter Card */}
      <div className="rounded-2xl bg-white border border-black/[0.08] p-4 sm:p-5 min-w-0 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1d1d1f]">
                <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                Tailored Resume + LinkedIn Cover Letter (&lt;textarea&gt; Autofill Payload)
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-3 h-3" />
                Multi-Paragraph Ready
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {linkedinCompanies.length > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                  <Building2 className="w-3 h-3 shrink-0" />
                  LinkedIn: {linkedinCompanies.slice(0, 3).join(", ")}
                </span>
              )}
              {experienceHighlights.length > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#f5f5f7] text-[#1d1d1f] border border-black/[0.08]">
                  ✓ {experienceHighlights.length} Resume/LinkedIn Impact Bullet
                  {experienceHighlights.length === 1 ? "" : "s"}
                </span>
              )}
              {certifications.length > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200/80">
                  <Award className="w-3 h-3 shrink-0" />
                  {certifications.length} Verified Cert
                  {certifications.length === 1 ? "" : "s"}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsEditingCoverLetter((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-[#f5f5f7] text-[#1d1d1f] border border-black/10 hover:bg-black/[0.06] transition cursor-pointer"
            >
              {isEditingCoverLetter ? "Done Editing" : "Customize Text"}
            </button>
            <button
              type="button"
              onClick={handleCopyCoverLetter}
              className="btn-indigo inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold cursor-pointer"
            >
              {copiedCoverLetter ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Copied Tailored Cover Letter!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Tailored Cover Letter</span>
                </>
              )}
            </button>
          </div>
        </div>

        {isEditingCoverLetter ? (
          <div className="space-y-2">
            <textarea
              rows={9}
              value={activeCoverLetter}
              onChange={(e) => setCustomCoverLetter(e.target.value)}
              className="editorial-input rounded-2xl p-3.5 text-xs leading-relaxed w-full min-w-0 font-sans"
            />
            {customCoverLetter !== null && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setCustomCoverLetter(null)}
                  className="text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer"
                >
                  Reset to Auto-Synthesized Resume + LinkedIn Cover Letter
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl bg-[#f5f5f7]/75 border border-black/[0.07] p-4 max-h-64 overflow-y-auto whitespace-pre-wrap break-words text-xs leading-relaxed text-[#1d1d1f]">
            {activeCoverLetter}
          </div>
        )}
      </div>

      {/* Quick-Copy Individual Profile Field Pills */}
      <div className="rounded-2xl bg-white border border-black/[0.07] p-4 min-w-0 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-indigo-600" />
            <span className="text-xs font-bold text-[#1d1d1f]">
              Quick-Copy Profile Field Pills (Click Any Pill to Copy)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSandbox((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition cursor-pointer"
            >
              <Play className="w-3 h-3" />
              {showSandbox ? "Hide Live Test Form" : "Test Autofill Preview"}
            </button>
            <button
              type="button"
              onClick={() => setShowCodePreview((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-[#f5f5f7] text-[#1d1d1f] border border-black/10 hover:bg-black/[0.06] transition cursor-pointer"
            >
              <Code2 className="w-3 h-3" />
              {showCodePreview ? "Hide JS URI" : "Inspect Bookmarklet URI"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {quickCopyPills.length === 0 ? (
            <span className="text-xs text-[#6e6e73]">
              Complete your profile details to unlock 1-click field copy pills.
            </span>
          ) : (
            quickCopyPills.map((pill) => {
              const isCopied = copiedField === pill.label;
              const previewVal =
                pill.value.length > 36
                  ? `${pill.value.slice(0, 34)}…`
                  : pill.value;
              return (
                <button
                  key={pill.label}
                  type="button"
                  onClick={() => handleCopyField(pill.label, pill.value)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition max-w-full min-w-0 cursor-pointer ${
                    isCopied
                      ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                      : "bg-[#f5f5f7] text-[#1d1d1f] border-black/[0.08] hover:border-indigo-300 hover:bg-indigo-50/50"
                  }`}
                  title={`Copy ${pill.label}: ${pill.value}`}
                >
                  <span className="font-semibold text-[#6e6e73] shrink-0">
                    {pill.label}:
                  </span>
                  <span className="truncate font-semibold text-[#1d1d1f]">
                    {isCopied ? "Copied!" : previewVal}
                  </span>
                  {isCopied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <Copy className="w-3 h-3 text-[#6e6e73] shrink-0" />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Optional Interactive Sandbox Preview */}
      {showSandbox && (
        <div className="rounded-2xl bg-[#f5f5f7] border border-indigo-200/80 p-4 min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-[#1d1d1f] flex items-center gap-1.5">
                <ExternalLink className="w-3.5 h-3.5 text-indigo-600" />
                Simulated Greenhouse / Workday Application Form
              </h4>
              <p className="text-[11px] text-[#6e6e73]">
                Verifies comma-separated skills on{" "}
                <code className="text-[#1d1d1f]">&lt;input&gt;</code> and multi-paragraph Resume + LinkedIn Cover Letter on{" "}
                <code className="text-[#1d1d1f]">&lt;textarea&gt;</code>.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunSandboxAutofill}
              className="btn-indigo inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              Simulate 1-Click Autofill
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 min-w-0">
            <input
              type="text"
              readOnly
              value={demoFirst}
              placeholder="First Name *"
              className="editorial-input rounded-xl px-3 py-2 text-xs w-full min-w-0"
            />
            <input
              type="text"
              readOnly
              value={demoLast}
              placeholder="Last Name *"
              className="editorial-input rounded-xl px-3 py-2 text-xs w-full min-w-0"
            />
            <input
              type="email"
              readOnly
              value={demoEmail}
              placeholder="Email Address *"
              className="editorial-input rounded-xl px-3 py-2 text-xs w-full min-w-0"
            />
            <input
              type="tel"
              readOnly
              value={demoPhone}
              placeholder="Phone Number *"
              className="editorial-input rounded-xl px-3 py-2 text-xs w-full min-w-0"
            />
            <input
              type="url"
              readOnly
              value={demoLinkedin}
              placeholder="LinkedIn Profile URL"
              className="editorial-input rounded-xl px-3 py-2 text-xs w-full min-w-0 sm:col-span-2"
            />
            <input
              type="text"
              readOnly
              value={demoSkillsInput}
              placeholder="Technical Skills <input> (Comma-Separated)"
              className="editorial-input rounded-xl px-3 py-2 text-xs w-full min-w-0 sm:col-span-2 lg:col-span-3"
            />
            <textarea
              readOnly
              rows={5}
              value={demoCoverTextarea}
              placeholder="Cover Letter / Candidate Summary <textarea> (Multi-Paragraph Resume + LinkedIn)"
              className="editorial-input rounded-xl px-3 py-2 text-xs w-full min-w-0 sm:col-span-2 lg:col-span-3 leading-relaxed"
            />
          </div>

          {sandboxFilledCount !== null && (
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ⚡ ApplyPulse Autofill: Populated {sandboxFilledCount} fields +
              Multi-Paragraph Cover Letter for {fullName || "Candidate"}!
            </div>
          )}
        </div>
      )}

      {/* Optional Raw Bookmarklet Code Box */}
      {showCodePreview && (
        <div className="rounded-2xl bg-[#f5f5f7] border border-black/[0.08] p-3.5 min-w-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#6e6e73]">
              Pre-Compiled Bookmarklet URL (Paste into Chrome/Edge Bookmark URL field):
            </span>
            <button
              type="button"
              onClick={handleCopyBookmarklet}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white border border-black/10 text-[#1d1d1f] cursor-pointer"
            >
              {copiedCode ? (
                <Check className="w-3 h-3 text-emerald-600" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              {copiedCode ? "Copied" : "Copy URI"}
            </button>
          </div>
          <div className="rounded-xl bg-white border border-black/[0.06] p-2.5 max-h-24 overflow-y-auto break-all font-mono text-[11px] text-[#1d1d1f] select-all">
            {bookmarkletHref}
          </div>
        </div>
      )}
    </section>
  );
}

export default UniversalAutofillCard;
