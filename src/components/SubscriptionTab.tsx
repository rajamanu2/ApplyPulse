"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Sparkles,
  Check,
  CheckCircle2,
  Crown,
  Zap,
  ShieldCheck,
  CreditCard,
  QrCode,
  Building2,
  Printer,
  RefreshCw,
  ArrowRight,
  Clock,
  Tag,
  X,
  Infinity as InfinityIcon,
  Mail,
  Briefcase,
  FileText,
  AlertCircle,
  GraduationCap,
  Mic,
  Copy,
  Download,
  ExternalLink,
  Smartphone,
  Lock,
} from "lucide-react";

export type CandidateTrack = "student_passout" | "working_professional";

export type PlanTierId =
  | "student_full_access"
  | "free_trial"
  | "starter_899"
  | "pro_1500"
  | "ultimate_2500";

export interface SubscriptionTabProps {
  candidateTrack?: CandidateTrack | string;
  onSwitchTrack?: (track: CandidateTrack) => Promise<void> | void;
  onSubscriptionChanged?: () => void;
  onOpenJobsTab?: () => void;
}

interface NormalizedSubscription {
  planId: PlanTierId;
  candidateTrack: CandidateTrack;
  planName: string;
  badgeLabel: string;
  status: string;
  priceInr: number;
  jobLimit: number; // -1 = unlimited
  hrLimit: number; // -1 = unlimited
  jobsUsed: number;
  hrUsed: number;
  daysRemaining: number;
  startedAt: string;
  expiresAt: string;
  paymentMethod: string;
  transactionRef: string;
  realtimeGmailScan: boolean;
  gmailScanIntervalMin: number;
}

interface NormalizedInvoice {
  id: string | number;
  invoiceNo: string;
  planId: string;
  planName: string;
  amountInr: number;
  currency: string;
  paymentMethod: string;
  promoCode: string;
  transactionRef: string;
  status: string;
  createdAt: string;
}

interface TierCardSpec {
  id: "starter_899" | "pro_1500" | "ultimate_2500";
  title: string;
  priceInr: number;
  priceFormatted: string;
  period: string;
  subtitle: string;
  highlightPill: string;
  popularBanner?: string;
  accentStyle: "starter" | "pro" | "ultimate";
  features: { text: string; bold?: boolean }[];
}

const TIER_CARDS: TierCardSpec[] = [
  {
    id: "starter_899",
    title: "Starter 500",
    priceInr: 899,
    priceFormatted: "₹899",
    period: "/ 1 Month",
    subtitle: "Best for targeted job seekers starting automated applications",
    highlightPill: "500 Job Applications / Month",
    accentStyle: "starter",
    features: [
      { text: "500 Auto-Apply Jobs across 125 Websites", bold: true },
      { text: "Core 5-Pillar ATS Score" },
      { text: "1-Click ATS Auto-Fill Bookmarklet" },
      { text: "25 Direct HR Cold Emails" },
      { text: "Manual Gmail HR Sync" },
      { text: "Pipeline Tracker" },
    ],
  },
  {
    id: "pro_1500",
    title: "Pro Unlimited Jobs",
    priceInr: 1500,
    priceFormatted: "₹1,500",
    period: "/ 1 Month",
    subtitle: "Need more than 500? Apply to unlimited jobs globally",
    highlightPill: "UNLIMITED Job Applications",
    accentStyle: "pro",
    features: [
      {
        text: "Unlimited 1-Click Auto-Apply across all 125 India & International Portals",
        bold: true,
      },
      { text: "Full ATS JD Scanner + Printable Harvard PDF Resume" },
      { text: "Hourly Automated Gmail Reply Scan" },
      { text: "100 Direct HR Cold Emails/mo" },
      { text: "6-Level Live AI Interview Studio (Levels 1–6)" },
    ],
  },
  {
    id: "ultimate_2500",
    title: "Ultimate Pro Max",
    priceInr: 2500,
    priceFormatted: "₹2,500",
    period: "/ 1 Month",
    subtitle:
      "Maximum placement velocity — zero limits on every AI & outreach workflow",
    highlightPill: "EVERYTHING UNLIMITED + 5m Realtime",
    popularBanner: "★ MOST POPULAR · EVERYTHING UNLIMITED",
    accentStyle: "ultimate",
    features: [
      { text: "Unlimited Job Applications (125+ Sites)", bold: true },
      {
        text: "Unlimited Direct HR Cold Emails (182+ HRs & Imports)",
        bold: true,
      },
      {
        text: "Real-Time 5-Minute Gmail Inbox HR Reply & Interview Scanner",
        bold: true,
      },
      { text: "AI Smart Reply Drafter & .ics Calendar Sync", bold: true },
      {
        text: "All 6 Live AI Interview Stages (Lv.1 → Lv.6 PRO) & Salary Playbook",
        bold: true,
      },
      { text: "Priority Real-Time Execution", bold: true },
    ],
  },
];

const COMPARISON_ROWS: {
  feature: string;
  student: string;
  starter: string;
  pro: string;
  ultimate: string;
  highlightUltimate?: boolean;
}[] = [
  {
    feature: "Target Audience",
    student: "🎓 Passout Students (₹0)",
    starter: "💼 Working Pros",
    pro: "💼 Working Pros",
    ultimate: "💼 Senior / Fast-Switch Pros",
  },
  {
    feature: "Monthly 1-Click Job Auto-Applies",
    student: "∞ Unlimited (Sponsored)",
    starter: "500 Jobs / Month",
    pro: "∞ Unlimited Jobs",
    ultimate: "∞ Unlimited Jobs",
    highlightUltimate: true,
  },
  {
    feature: "Supported Career Websites & Portals",
    student: "All 125+ + Campus Drives",
    starter: "All 125 Websites",
    pro: "All 125 Global & India Portals",
    ultimate: "All 125 Portals (Priority Queue)",
  },
  {
    feature: "Direct HR Cold Email Outreach",
    student: "∞ Unlimited",
    starter: "25 HR Emails / Month",
    pro: "100 HR Emails / Month",
    ultimate: "∞ Unlimited (182+ HRs & Imports)",
    highlightUltimate: true,
  },
  {
    feature: "6-Level Live AI Interview Simulator",
    student: "Levels 1 → 6 PRO Unlocked",
    starter: "Levels 1 → 3 Core",
    pro: "Levels 1 → 6 PRO",
    ultimate: "Levels 1 → 6 PRO + Bar-Raiser",
    highlightUltimate: true,
  },
  {
    feature: "Gmail Inbox HR Reply & Interview Scanner",
    student: "5-Min Realtime Scan",
    starter: "Manual Sync",
    pro: "Hourly Auto-Scan (60 min)",
    ultimate: "Real-Time 5-Min IMAP UID Scan",
    highlightUltimate: true,
  },
  {
    feature: "AI Smart Reply Drafter & .ics Calendar Sync",
    student: "Included",
    starter: "—",
    pro: "Standard Templates",
    ultimate: "Unlimited AI Drafter + 1-Click .ics",
    highlightUltimate: true,
  },
  {
    feature: "1-Click External ATS Auto-Fill Bookmarklet",
    student: "Included",
    starter: "Included",
    pro: "Included",
    ultimate: "Included",
  },
];

function getHeroBadgeLabel(planId: PlanTierId): string {
  switch (planId) {
    case "student_full_access":
      return "🎓 Campus Student Mode · Full Access (₹0)";
    case "starter_899":
      return "Starter 500 · ₹899/mo";
    case "pro_1500":
      return "Pro Unlimited Jobs · ₹1,500/mo";
    case "ultimate_2500":
      return "Ultimate Everything Unlimited · ₹2,500/mo";
    default:
      return "Free Starter Trial";
  }
}

function normalizeTrack(val: unknown): CandidateTrack | null {
  if (val === "student_passout") return "student_passout";
  if (val === "working_professional") return "working_professional";
  return null;
}

function normalizeSubscription(
  raw: Record<string, unknown> | null | undefined,
  topLevelTrack?: unknown
): NormalizedSubscription {
  const r = (raw || {}) as Record<string, unknown>;
  const planObj = (r.plan || {}) as Record<string, unknown>;
  const usageObj = (r.usage || {}) as Record<string, unknown>;

  const rawPlanId = String(
    r.planId ?? r.plan_id ?? planObj.id ?? "free_trial"
  ) as PlanTierId;
  const validPlanIds: PlanTierId[] = [
    "student_full_access",
    "free_trial",
    "starter_899",
    "pro_1500",
    "ultimate_2500",
  ];
  const planId: PlanTierId = validPlanIds.includes(rawPlanId)
    ? rawPlanId
    : "free_trial";

  const candidateTrack: CandidateTrack =
    normalizeTrack(topLevelTrack) ??
    normalizeTrack(r.candidateTrack) ??
    normalizeTrack(r.candidate_track) ??
    (planId === "student_full_access"
      ? "student_passout"
      : "working_professional");

  const isStudentMode =
    planId === "student_full_access" || candidateTrack === "student_passout";

  const defaultJobLimit =
    isStudentMode || planId === "ultimate_2500" || planId === "pro_1500"
      ? -1
      : planId === "starter_899"
      ? 500
      : 25;
  const defaultHrLimit =
    isStudentMode || planId === "ultimate_2500"
      ? -1
      : planId === "pro_1500"
      ? 100
      : planId === "starter_899"
      ? 25
      : 5;

  const jobLimitRaw = Number(
    r.jobApplyLimit ??
      r.job_apply_limit ??
      planObj.jobApplyLimit ??
      defaultJobLimit
  );
  const hrLimitRaw = Number(
    r.hrOutreachLimit ??
      r.hr_outreach_limit ??
      planObj.hrOutreachLimit ??
      defaultHrLimit
  );

  const jobLimit =
    isStudentMode || planId === "pro_1500" || planId === "ultimate_2500"
      ? -1
      : Number.isFinite(jobLimitRaw)
      ? jobLimitRaw
      : defaultJobLimit;
  const hrLimit =
    isStudentMode || planId === "ultimate_2500"
      ? -1
      : Number.isFinite(hrLimitRaw)
      ? hrLimitRaw
      : defaultHrLimit;

  const jobsUsed = Number(
    usageObj.jobsAppliedInCycle ??
      usageObj.jobsUsed ??
      r.jobsAppliedInCycle ??
      r.jobsUsed ??
      r.jobUsed ??
      r.used ??
      0
  );
  const hrUsed = Number(
    usageObj.hrSentInCycle ??
      usageObj.hrUsed ??
      r.hrSentInCycle ??
      r.hrUsed ??
      r.hr_used ??
      0
  );

  const daysRemainingRaw = Number(
    r.daysRemaining ?? r.days_remaining ?? (isStudentMode ? 365 : 30)
  );
  const daysRemaining = Number.isFinite(daysRemainingRaw)
    ? Math.max(0, Math.round(daysRemainingRaw))
    : isStudentMode
    ? 365
    : 30;

  const defaultPrice = isStudentMode
    ? 0
    : planId === "ultimate_2500"
    ? 2500
    : planId === "pro_1500"
    ? 1500
    : planId === "starter_899"
    ? 899
    : 0;

  const effectivePlanId: PlanTierId = isStudentMode
    ? "student_full_access"
    : planId;

  return {
    planId: effectivePlanId,
    candidateTrack,
    planName: String(
      r.planName ??
        r.plan_name ??
        planObj.name ??
        getHeroBadgeLabel(effectivePlanId)
    ),
    badgeLabel: getHeroBadgeLabel(effectivePlanId),
    status: String(r.status ?? "active"),
    priceInr: isStudentMode
      ? 0
      : Number(r.priceInr ?? r.price_inr ?? planObj.priceInr ?? defaultPrice),
    jobLimit,
    hrLimit,
    jobsUsed: Number.isFinite(jobsUsed) ? Math.max(0, jobsUsed) : 0,
    hrUsed: Number.isFinite(hrUsed) ? Math.max(0, hrUsed) : 0,
    daysRemaining,
    startedAt: String(r.startedAt ?? r.started_at ?? ""),
    expiresAt: String(r.expiresAt ?? r.expires_at ?? ""),
    paymentMethod: String(
      r.paymentMethod ?? r.payment_method ?? (isStudentMode ? "Campus Sponsored" : "UPI")
    ),
    transactionRef: String(r.lastTransactionRef ?? r.last_transaction_ref ?? ""),
    realtimeGmailScan: Boolean(
      isStudentMode ||
        r.realtimeGmailScan ||
        planObj.realtimeGmailScan ||
        planId === "ultimate_2500" ||
        planId === "pro_1500"
    ),
    gmailScanIntervalMin: isStudentMode
      ? 5
      : Number(
          r.gmailScanIntervalMin ??
            planObj.gmailScanIntervalMin ??
            (planId === "ultimate_2500" ? 5 : planId === "pro_1500" ? 60 : 0)
        ),
  };
}

function normalizeInvoice(
  raw: Record<string, unknown>,
  idx: number
): NormalizedInvoice {
  return {
    id: (raw.id as string | number) ?? idx + 1,
    invoiceNo: String(
      raw.invoiceNo ?? raw.invoice_no ?? `INV-AP-2026-${String(1001 + idx)}`
    ),
    planId: String(raw.planId ?? raw.plan_id ?? "ultimate_2500"),
    planName: String(
      raw.planName ?? raw.plan_name ?? "ApplyPulse Monthly Plan"
    ),
    amountInr: Number(raw.amountInr ?? raw.amount_inr ?? 0),
    currency: String(raw.currency ?? "INR"),
    paymentMethod: String(raw.paymentMethod ?? raw.payment_method ?? "UPI"),
    promoCode: String(raw.promoCode ?? raw.promo_code ?? ""),
    transactionRef: String(
      raw.transactionRef ?? raw.transaction_ref ?? "UTR-AP-LIVE"
    ),
    status: String(raw.status ?? "paid"),
    createdAt: String(
      raw.createdAt ?? raw.created_at ?? new Date().toISOString()
    ),
  };
}

function escapeHtml(input: string): string {
  return String(input || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function openPrintableGstInvoice(invoice: NormalizedInvoice) {
  const totalInr = Math.max(0, Number(invoice.amountInr) || 0);
  const taxableValue = +(totalInr / 1.18).toFixed(2);
  const cgst = +((totalInr - taxableValue) / 2).toFixed(2);
  const sgst = +(totalInr - taxableValue - cgst).toFixed(2);
  const formattedDate = invoice.createdAt
    ? new Date(invoice.createdAt.replace(" ", "T")).toLocaleDateString(
        "en-IN",
        {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }
      )
    : new Date().toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });

  const win = window.open("", "_blank", "width=860,height=920");
  if (!win) return;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>GST Tax Invoice — ${escapeHtml(invoice.invoiceNo)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 36px 24px;
      background: #f5f5f7;
      color: #1d1d1f;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .sheet {
      max-width: 760px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid rgba(29,29,31,0.1);
      border-radius: 24px;
      padding: 40px;
      box-shadow: 0 16px 40px -20px rgba(15,23,42,0.12);
    }
    .top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 1px solid rgba(29,29,31,0.08);
      padding-bottom: 24px;
      margin-bottom: 24px;
    }
    .brand { font-size: 22px; font-weight: 800; letter-spacing: -0.02em; color: #1d1d1f; }
    .sub { font-size: 12px; color: #6e6e73; margin-top: 4px; line-height: 1.5; }
    .badge {
      display: inline-block;
      padding: 5px 14px;
      border-radius: 9999px;
      background: #ecfdf5;
      color: #047857;
      border: 1px solid #a7f3d0;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
      background: #f5f5f7;
      border-radius: 16px;
      padding: 16px 20px;
      margin-bottom: 28px;
    }
    .meta-label { font-size: 11px; color: #6e6e73; text-transform: uppercase; font-weight: 600; }
    .meta-val { font-size: 13px; font-weight: 700; color: #1d1d1f; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    th {
      text-align: left;
      font-size: 11px;
      text-transform: uppercase;
      color: #6e6e73;
      padding: 12px;
      border-bottom: 1px solid rgba(29,29,31,0.1);
    }
    td {
      padding: 14px 12px;
      font-size: 13px;
      border-bottom: 1px solid rgba(29,29,31,0.06);
    }
    .totals {
      margin-left: auto;
      width: 300px;
      background: #f5f5f7;
      border-radius: 16px;
      padding: 16px 20px;
    }
    .row { display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 8px; color: #6e6e73; }
    .row.grand {
      font-size: 16px;
      font-weight: 800;
      color: #1d1d1f;
      border-top: 1px solid rgba(29,29,31,0.1);
      padding-top: 10px;
      margin-top: 10px;
      margin-bottom: 0;
    }
    .actions { text-align: center; margin-bottom: 20px; }
    .btn {
      background: #1d1d1f;
      color: #fff;
      border: none;
      border-radius: 9999px;
      padding: 10px 24px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    @media print {
      body { background: #fff; padding: 0; }
      .sheet { box-shadow: none; border: none; padding: 16px; }
      .actions { display: none; }
    }
  </style>
</head>
<body>
  <div class="actions">
    <button class="btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="sheet">
    <div class="top">
      <div>
        <div class="brand">ApplyPulse Career Cloud</div>
        <div class="sub">
          AI Placement Automation &amp; Career SaaS Platform<br />
          GSTIN: 29AABCA8492K1Z5 · SAC Code: 998314 (Cloud SaaS Subscription)<br />
          Bengaluru, Karnataka, India
        </div>
      </div>
      <div style="text-align:right">
        <span class="badge">${escapeHtml(invoice.status || "PAID")} · GST RECEIPT</span>
        <div class="sub" style="margin-top:8px">
          <strong>Invoice No:</strong> ${escapeHtml(invoice.invoiceNo)}<br />
          <strong>Date:</strong> ${escapeHtml(formattedDate)}
        </div>
      </div>
    </div>

    <div class="meta-grid">
      <div>
        <div class="meta-label">Subscription Plan</div>
        <div class="meta-val">${escapeHtml(invoice.planName)}</div>
      </div>
      <div>
        <div class="meta-label">Payment Method</div>
        <div class="meta-val">${escapeHtml(invoice.paymentMethod.toUpperCase())}${
    invoice.promoCode ? ` (${escapeHtml(invoice.promoCode)})` : ""
  }</div>
      </div>
      <div>
        <div class="meta-label">Transaction Reference</div>
        <div class="meta-val">${escapeHtml(invoice.transactionRef)}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th>SAC</th>
          <th>Validity</th>
          <th style="text-align:right">Amount (INR)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <strong>${escapeHtml(invoice.planName)}</strong><br />
            <span style="font-size:12px;color:#6e6e73">Automated Job Application, Live AI Interview Copilot &amp; Gmail HR Sync Access</span>
          </td>
          <td>998314</td>
          <td>30 Days (1 Month)</td>
          <td style="text-align:right;font-weight:700">₹${taxableValue.toFixed(2)}</td>
        </tr>
      </tbody>
    </table>

    <div class="totals">
      <div class="row"><span>Taxable SaaS Amount</span><span>₹${taxableValue.toFixed(2)}</span></div>
      <div class="row"><span>CGST (9%)</span><span>₹${cgst.toFixed(2)}</span></div>
      <div class="row"><span>SGST (9%)</span><span>₹${sgst.toFixed(2)}</span></div>
      ${
        invoice.promoCode
          ? `<div class="row" style="color:#047857;font-weight:600"><span>Promo Applied</span><span>${escapeHtml(
              invoice.promoCode
            )}</span></div>`
          : ""
      }
      <div class="row grand"><span>Total Paid (INR)</span><span>₹${totalInr.toLocaleString("en-IN")}</span></div>
    </div>

    <p class="sub" style="margin-top:28px;text-align:center">
      Computer-generated GST tax invoice under Rule 46 of CGST Rules. No physical signature required.
    </p>
  </div>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

export function SubscriptionTab({
  candidateTrack: propCandidateTrack,
  onSwitchTrack,
  onSubscriptionChanged,
  onOpenJobsTab,
}: SubscriptionTabProps) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [switchingTrack, setSwitchingTrack] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [subscription, setSubscription] = useState<NormalizedSubscription>(() =>
    normalizeSubscription(
      { planId: "student_full_access" },
      normalizeTrack(propCandidateTrack) ?? "student_passout"
    )
  );
  const [apiTrack, setApiTrack] = useState<CandidateTrack | null>(null);
  const [invoices, setInvoices] = useState<NormalizedInvoice[]>([]);

  // Checkout Modal State
  const [checkoutTier, setCheckoutTier] = useState<TierCardSpec | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<
    "upi" | "card" | "netbanking"
  >("upi");
  const [upiId, setUpiId] = useState("");
  const [utrNumber, setUtrNumber] = useState("");
  const [upiOrder, setUpiOrder] = useState<{
    orderId: string;
    amountInr: number;
    exactAmountInr: number;
    baseAmountInr: number;
    discountInr: number;
    merchantVpa: string;
    merchantName: string;
    bankLabel: string;
    upiUri: string;
    qrDataUrl: string;
    expiresInSeconds: number;
  } | null>(null);
  const [upiOrderLoading, setUpiOrderLoading] = useState(false);
  const [upiSecondsLeft, setUpiSecondsLeft] = useState(0);
  const [copiedVpa, setCopiedVpa] = useState(false);
  const [cardName, setCardName] = useState("Candidate Name");
  const [cardNumber, setCardNumber] = useState("4532 •••• •••• 8914");
  const [cardExpiry, setCardExpiry] = useState("08/29");
  const [cardCvv, setCardCvv] = useState("•••");
  const [selectedBank, setSelectedBank] = useState("HDFC Bank");
  const [promoInput, setPromoInput] = useState("");
  const [promoWaivedFree, setPromoWaivedFree] = useState(false);
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [appliedPromo, setAppliedPromo] = useState<string>("");
  const [submittingCheckout, setSubmittingCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutSuccess, setCheckoutSuccess] = useState<{
    planTitle: string;
    invoiceId: string;
    amountPaidInr: number;
    utrNumber?: string;
    message: string;
  } | null>(null);

  const effectiveTrack: CandidateTrack =
    normalizeTrack(propCandidateTrack) ??
    apiTrack ??
    subscription.candidateTrack ??
    "student_passout";

  const isStudentMode = effectiveTrack === "student_passout";

  const fetchSubscriptionData = useCallback(
    async (isSilent = false, overrideTrack?: CandidateTrack) => {
      if (isSilent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);
      try {
        const res = await fetch("/api/subscription", { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok && !data?.subscription) {
          throw new Error(data?.error || "Unable to load subscription status");
        }
        const detectedTrack =
          overrideTrack ??
          normalizeTrack(data?.candidateTrack) ??
          normalizeTrack(data?.subscription?.candidateTrack) ??
          normalizeTrack(propCandidateTrack);
        if (detectedTrack) {
          setApiTrack(detectedTrack);
        }
        if (data?.subscription) {
          setSubscription(
            normalizeSubscription(
              data.subscription as Record<string, unknown>,
              detectedTrack
            )
          );
        }
        if (Array.isArray(data?.invoices)) {
          setInvoices(
            data.invoices.map((inv: Record<string, unknown>, idx: number) =>
              normalizeInvoice(inv, idx)
            )
          );
        }
        setRazorpayConfigured(Boolean(data?.paymentGateways?.razorpayConfigured));
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Failed to fetch subscription details"
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [propCandidateTrack]
  );

  useEffect(() => {
    fetchSubscriptionData(false);
  }, [fetchSubscriptionData]);

  const handlePersonaTrackSwitch = async (nextTrack: CandidateTrack) => {
    if (switchingTrack || nextTrack === effectiveTrack) return;
    setSwitchingTrack(true);
    setErrorMsg(null);
    try {
      // 1. Call checkout/subscription switch_track endpoint if supported by billing-engine
      const checkoutRes = await fetch("/api/subscription/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "switch_track",
          candidateTrack: nextTrack,
        }),
      });
      const checkoutData = await checkoutRes.json().catch(() => ({}));
      if (!checkoutRes.ok) {
        const msg =
          checkoutData?.error ||
          "Could not switch profile track. Verify eligibility or contact admin.";
        setErrorMsg(msg);
        return;
      }

      setApiTrack(nextTrack);

      // 2. Notify parent StudentPortal switcher or update student profile directly
      if (onSwitchTrack) {
        await onSwitchTrack(nextTrack);
      } else {
        const profRes = await fetch("/api/student/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ candidate_track: nextTrack }),
        });
        if (!profRes.ok) {
          const profData = await profRes.json().catch(() => ({}));
          const msg = profData?.error || "Failed to update profile mode";
          setErrorMsg(msg);
          return;
        }
      }

      await fetchSubscriptionData(true, nextTrack);
      onSubscriptionChanged?.();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to switch profile mode";
      setErrorMsg(msg);
    } finally {
      setSwitchingTrack(false);
    }
  };

  // Pricing calculation in Checkout Modal
  const pricingSummary = useMemo(() => {
    if (!checkoutTier) {
      return { baseInr: 0, discountInr: 0, finalInr: 0, promoNote: "" };
    }
    const baseInr = checkoutTier.priceInr;
    const code = appliedPromo.trim().toUpperCase();
    if (promoWaivedFree && code) {
      return {
        baseInr,
        discountInr: baseInr,
        finalInr: 0,
        promoNote: "100% Scholarship Waiver Applied (₹0)",
      };
    }
    if (code === "LAUNCH20") {
      const finalInr = Math.round(baseInr * 0.8);
      return {
        baseInr,
        discountInr: baseInr - finalInr,
        finalInr,
        promoNote: "20% Launch Offer Applied",
      };
    }
    return { baseInr, discountInr: 0, finalInr: baseInr, promoNote: "" };
  }, [checkoutTier, appliedPromo, promoWaivedFree]);

  const generateUpiQrOrder = useCallback(
    async (tierId: TierCardSpec["id"], promoCode?: string) => {
      setUpiOrderLoading(true);
      setCheckoutError(null);
      try {
        const res = await fetch("/api/payments/upi/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            planId: tierId,
            promoCode: promoCode || undefined,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.ok || !data?.order) {
          throw new Error(
            data?.error || "Unable to generate UPI QR code. Please retry."
          );
        }
        setUpiOrder(data.order);
        setUpiSecondsLeft(Number(data.order.expiresInSeconds || 900));
      } catch (err) {
        setUpiOrder(null);
        setCheckoutError(
          err instanceof Error
            ? err.message
            : "Failed to initialize UPI QR payment gateway"
        );
      } finally {
        setUpiOrderLoading(false);
      }
    },
    []
  );

  // Live 15-minute Razorpay-style QR expiry countdown
  useEffect(() => {
    if (!checkoutTier || !upiOrder || checkoutSuccess || upiSecondsLeft <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setUpiSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [checkoutTier, upiOrder, checkoutSuccess, upiSecondsLeft]);

  // Real-time payment auto-detection poller (every 4s checks HDFC IMAP alerts & SMS webhook matches)
  useEffect(() => {
    if (
      !checkoutTier ||
      !upiOrder?.orderId ||
      checkoutSuccess ||
      paymentMethod !== "upi" ||
      pricingSummary.finalInr <= 0 ||
      upiSecondsLeft <= 0
    ) {
      return;
    }

    let cancelled = false;
    const checkStatus = async () => {
      try {
        const res = await fetch(
          `/api/payments/upi/status?orderId=${encodeURIComponent(
            upiOrder.orderId
          )}&poll=1`,
          { cache: "no-store" }
        );
        const data = await res.json().catch(() => ({}));
        if (cancelled || !res.ok || !data?.order) return;

        if (data.order.status === "verified") {
          if (data.subscription) {
            setSubscription(
              normalizeSubscription(
                data.subscription as Record<string, unknown>,
                "working_professional"
              )
            );
          }
          await fetchSubscriptionData(true, "working_professional");
          onSubscriptionChanged?.();
          setCheckoutSuccess({
            planTitle: checkoutTier.title,
            invoiceId: String(
              data.order.invoiceNo || `INV-AP-2026-${Date.now().toString().slice(-4)}`
            ),
            amountPaidInr: Number(data.order.amountInr || pricingSummary.finalInr),
            utrNumber: String(data.order.utrNumber || ""),
            message: `${checkoutTier.title} auto-verified in real time via UPI QR (UTR ${
              data.order.utrNumber || "Confirmed"
            })!`,
          });
        } else if (data.order.status === "expired") {
          setUpiSecondsLeft(0);
        }
      } catch {
        // Silent retry on next poll tick
      }
    };

    const pollInterval = window.setInterval(() => {
      void checkStatus();
    }, 4000);

    return () => {
      cancelled = true;
      window.clearInterval(pollInterval);
    };
  }, [
    checkoutTier,
    upiOrder?.orderId,
    checkoutSuccess,
    paymentMethod,
    pricingSummary.finalInr,
    upiSecondsLeft,
    fetchSubscriptionData,
    onSubscriptionChanged,
  ]);

  const formattedCountdown = useMemo(() => {
    const mins = Math.floor(upiSecondsLeft / 60);
    const secs = upiSecondsLeft % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }, [upiSecondsLeft]);

  const handleCopyVpa = async (vpa: string) => {
    try {
      await navigator.clipboard.writeText(vpa);
      setCopiedVpa(true);
      window.setTimeout(() => setCopiedVpa(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadQr = () => {
    if (!upiOrder?.qrDataUrl) return;
    const link = document.createElement("a");
    link.href = upiOrder.qrDataUrl;
    link.download = `ApplyPulse-UPI-QR-${upiOrder.orderId}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const openCheckoutForTier = (tier: TierCardSpec) => {
    setCheckoutTier(tier);
    setCheckoutError(null);
    setCheckoutSuccess(null);
    setPromoInput("");
    setAppliedPromo("");
    setPromoWaivedFree(false);
    setUtrNumber("");
    setUpiOrder(null);
    setCopiedVpa(false);
    setPaymentMethod("upi");
    void generateUpiQrOrder(tier.id, "");
  };

  const handleApplyPromoCode = async (codeToApply?: string) => {
    const clean = (codeToApply ?? promoInput).trim().toUpperCase();
    setPromoInput(clean);
    if (!clean) {
      setAppliedPromo("");
      setPromoWaivedFree(false);
      setCheckoutError(null);
      if (checkoutTier) {
        void generateUpiQrOrder(checkoutTier.id, "");
      }
      return;
    }
    if (clean === "LAUNCH20") {
      setAppliedPromo(clean);
      setPromoWaivedFree(false);
      setCheckoutError(null);
      if (checkoutTier) {
        void generateUpiQrOrder(checkoutTier.id, clean);
      }
      return;
    }
    if (!checkoutTier) return;
    setCheckoutError(null);
    try {
      const res = await fetch("/api/payments/upi/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: checkoutTier.id, promoCode: clean }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.order?.promoCode === clean) {
        setAppliedPromo(clean);
        if (Number(data.order.amountInr) === 0) {
          setPromoWaivedFree(true);
          setUpiOrder(null);
          setUpiSecondsLeft(0);
        } else {
          setPromoWaivedFree(false);
          setUpiOrder(data.order);
          setUpiSecondsLeft(Number(data.order.expiresInSeconds || 900));
        }
      } else {
        setAppliedPromo("");
        setPromoWaivedFree(false);
        setCheckoutError("Invalid or expired promo code.");
      }
    } catch {
      setAppliedPromo("");
      setPromoWaivedFree(false);
      setCheckoutError("Unable to validate promo code right now.");
    }
  };

  const handleConfirmCheckout = async () => {
    if (!checkoutTier) return;
    setSubmittingCheckout(true);
    setCheckoutError(null);
    try {
      // If user is currently in student_passout mode and explicitly buys a Working Pro plan, switch to working_professional
      if (isStudentMode) {
        await fetch("/api/subscription/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "switch_track",
            candidateTrack: "working_professional",
          }),
        }).catch(() => null);
        if (onSwitchTrack) {
          await onSwitchTrack("working_professional");
        }
        setApiTrack("working_professional");
      }

      // Real Dynamic UPI QR Flow (when paying via UPI and amount > ₹0)
      if (paymentMethod === "upi" && pricingSummary.finalInr > 0) {
        if (!upiOrder?.orderId) {
          throw new Error(
            "UPI QR order is still loading. Please wait or click Refresh QR."
          );
        }
        if (upiSecondsLeft <= 0) {
          throw new Error(
            "This UPI QR code has expired. Click 'Regenerate Fresh QR' and scan again."
          );
        }
        const cleanUtr = utrNumber.replace(/\D/g, "");
        if (cleanUtr.length !== 12) {
          throw new Error(
            "Enter the 12-digit UPI UTR / Reference Number shown in your GPay, PhonePe, or Paytm payment receipt."
          );
        }

        const res = await fetch("/api/payments/upi/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId: upiOrder.orderId,
            utrNumber: cleanUtr,
            payerUpiId: upiId.trim() || undefined,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data?.ok === false) {
          throw new Error(
            data?.error || "UPI UTR verification failed. Please check your UTR."
          );
        }

        if (data?.subscription) {
          setSubscription(
            normalizeSubscription(
              data.subscription as Record<string, unknown>,
              "working_professional"
            )
          );
        }
        await fetchSubscriptionData(true, "working_professional");
        onSubscriptionChanged?.();

        setCheckoutSuccess({
          planTitle: checkoutTier.title,
          invoiceId: String(
            data?.invoiceId ||
              data?.invoice_no ||
              `INV-AP-2026-${Date.now().toString().slice(-4)}`
          ),
          amountPaidInr:
            typeof data?.amountPaidInr === "number"
              ? data.amountPaidInr
              : pricingSummary.finalInr,
          utrNumber: cleanUtr,
          message:
            data?.message ||
            `${checkoutTier.title} activated via UPI QR (UTR ${cleanUtr})!`,
        });
        return;
      }

      if (pricingSummary.finalInr > 0 && paymentMethod !== "upi" && !razorpayConfigured) {
        throw new Error(
          "Card and NetBanking gateway is not configured yet. Please complete payment via Verified UPI QR."
        );
      }

      // ₹0 Scholarship Promo or Secondary Card/NetBanking Flow
      const txRef = `${paymentMethod.toUpperCase()}-${Date.now()
        .toString(36)
        .toUpperCase()}`;
      const res = await fetch("/api/subscription/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: checkoutTier.id,
          paymentMethod,
          upiId: paymentMethod === "upi" ? upiId.trim() : undefined,
          promoCode: appliedPromo || undefined,
          transactionRef: txRef,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) {
        throw new Error(
          data?.error || "Payment activation failed. Please retry."
        );
      }

      if (data?.subscription) {
        setSubscription(
          normalizeSubscription(
            data.subscription as Record<string, unknown>,
            "working_professional"
          )
        );
      }
      await fetchSubscriptionData(true, "working_professional");
      onSubscriptionChanged?.();

      setCheckoutSuccess({
        planTitle: checkoutTier.title,
        invoiceId: String(
          data?.invoiceId ||
            data?.invoice_no ||
            `INV-AP-2026-${Date.now().toString().slice(-4)}`
        ),
        amountPaidInr:
          typeof data?.amountPaidInr === "number"
            ? data.amountPaidInr
            : pricingSummary.finalInr,
        message:
          data?.message ||
          `${checkoutTier.title} activated for 30 days! Your monthly quota cycle is live.`,
      });
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : "Unable to complete checkout"
      );
    } finally {
      setSubmittingCheckout(false);
    }
  };

  // Usage bar calculations
  const isJobsUnlimited =
    isStudentMode ||
    subscription.jobLimit === -1 ||
    subscription.planId === "student_full_access" ||
    subscription.planId === "pro_1500" ||
    subscription.planId === "ultimate_2500";
  const effectiveJobLimit =
    subscription.planId === "starter_899"
      ? 500
      : subscription.jobLimit > 0
      ? subscription.jobLimit
      : 25;
  const jobPct = isJobsUnlimited
    ? 100
    : Math.min(
        100,
        Math.round((subscription.jobsUsed / effectiveJobLimit) * 100)
      );

  const isHrUnlimited =
    isStudentMode ||
    subscription.hrLimit === -1 ||
    subscription.planId === "student_full_access" ||
    subscription.planId === "ultimate_2500";
  const effectiveHrLimit =
    subscription.planId === "pro_1500"
      ? 100
      : subscription.planId === "starter_899"
      ? 25
      : subscription.hrLimit > 0
      ? subscription.hrLimit
      : 5;
  const hrPct = isHrUnlimited
    ? 100
    : Math.min(
        100,
        Math.round((subscription.hrUsed / effectiveHrLimit) * 100)
      );

  const displayInvoices: NormalizedInvoice[] = useMemo(() => {
    if (invoices.length > 0) return invoices;
    if (
      subscription.planId !== "free_trial" &&
      subscription.planId !== "student_full_access"
    ) {
      return [
        {
          id: "active-cycle",
          invoiceNo: "INV-AP-2026-1001",
          planId: subscription.planId,
          planName: subscription.planName,
          amountInr: subscription.priceInr,
          currency: "INR",
          paymentMethod: subscription.paymentMethod || "UPI",
          promoCode: "",
          transactionRef: subscription.transactionRef || "UTR-AP-SEEDED",
          status: "paid",
          createdAt: subscription.startedAt || new Date().toISOString(),
        },
      ];
    }
    return [];
  }, [invoices, subscription]);

  return (
    <div className="w-full max-w-full min-w-0 overflow-x-hidden space-y-6">
      {/* TOP DUAL-PERSONA MODE BANNER & 1-CLICK SWITCHER */}
      <section className="bento-card rounded-3xl p-4 sm:p-5 min-w-0 max-w-full overflow-hidden flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
              Dual-Persona Access Mode
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#f5f5f7] text-[#1d1d1f] border border-black/[0.08]">
              1-Click Instant Switch
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-[#1d1d1f]">
            {isStudentMode
              ? "🎓 About-to-Passout Student Mode — 100% Sponsored Full Access (₹0)"
              : "💼 Working Professional Mode — 3-Tier Lateral Career SaaS"}
          </h3>
          <p className="text-xs text-[#6e6e73]">
            {isStudentMode
              ? "Graduating students enjoy unlimited applications, HR outreach, and all 6 Live AI Interview stages completely free."
              : "Dedicated high-velocity auto-apply, ATS copilot, and 6-Level Bar-Raiser interview prep for experienced lateral hires."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 bg-[#f5f5f7] p-1.5 rounded-full border border-black/[0.07] shrink-0">
          <button
            type="button"
            disabled={switchingTrack}
            onClick={() => handlePersonaTrackSwitch("student_passout")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
              isStudentMode
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-[#1d1d1f] hover:bg-white/80"
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5 shrink-0" />
            <span>🎓 About-to-Passout Student · Full Access</span>
          </button>
          <button
            type="button"
            disabled={switchingTrack}
            onClick={() => handlePersonaTrackSwitch("working_professional")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
              !isStudentMode
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-[#1d1d1f] hover:bg-white/80"
            }`}
          >
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>💼 Working Professional · 3-Tier SaaS</span>
          </button>
        </div>
      </section>

      {/* SECTION 1 — ACTIVE SUBSCRIPTION / STUDENT FULL ACCESS HERO */}
      {isStudentMode ? (
        /* STUDENT PASSOUT FULL ACCESS GLOWING EMERALD/INDIGO BENTO HERO */
        <section className="rounded-3xl p-5 sm:p-7 min-w-0 max-w-full overflow-hidden space-y-5 bg-gradient-to-br from-emerald-50/90 via-white to-indigo-50/85 border-2 border-emerald-300/80 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 min-w-0">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-extrabold bg-emerald-600 text-white shadow-xs">
                  <GraduationCap className="w-4 h-4" />
                  🎓 Campus &amp; Passout Student Mode Active — 100% FULL ACCESS (₹0 Sponsored)
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white text-indigo-700 border border-indigo-200">
                  <Sparkles className="w-3.5 h-3.5" />
                  Zero Monthly Fee · Academic Year Pass
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#1d1d1f]">
                Every Pro Career Tool Unlocked Free for Graduating Students
              </h2>
              <p className="text-xs sm:text-sm text-[#52525b] max-w-3xl leading-relaxed">
                Your campus student profile grants unrestricted access to{" "}
                <strong className="text-[#1d1d1f]">
                  Unlimited Job Applications (125+ Sites)
                </strong>
                ,{" "}
                <strong className="text-[#1d1d1f]">
                  Unlimited HR Cold Outreach
                </strong>
                ,{" "}
                <strong className="text-[#1d1d1f]">
                  All 6 Live AI Interview Stages (Levels 1 → 6 PRO)
                </strong>
                , and{" "}
                <strong className="text-[#1d1d1f]">
                  5-Min Realtime Gmail Sync
                </strong>
                .
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {onOpenJobsTab && (
                <button
                  type="button"
                  onClick={onOpenJobsTab}
                  className="btn-indigo inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  <Zap className="w-4 h-4" />
                  <span>⚡ Go Auto-Apply Now</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => fetchSubscriptionData(true)}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full text-xs font-semibold bg-white text-[#1d1d1f] border border-black/10 hover:bg-black/[0.03] transition cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    refreshing ? "animate-spin text-emerald-600" : ""
                  }`}
                />
                <span>{refreshing ? "Syncing…" : "Refresh Usage"}</span>
              </button>
            </div>
          </div>

          {/* 4 Sponsored Student Entitlements Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 min-w-0">
            <div className="bento-card rounded-2xl p-3.5 min-w-0 space-y-1 border-emerald-200/70">
              <div className="flex items-center justify-between gap-2">
                <Briefcase className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  ∞ UNLIMITED
                </span>
              </div>
              <div className="text-xs font-extrabold text-[#1d1d1f]">
                Unlimited Job Applications
              </div>
              <div className="text-[11px] text-[#6e6e73]">
                All 125+ Sites &amp; Campus Drives ({subscription.jobsUsed.toLocaleString()} applied)
              </div>
            </div>

            <div className="bento-card rounded-2xl p-3.5 min-w-0 space-y-1 border-emerald-200/70">
              <div className="flex items-center justify-between gap-2">
                <Mail className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  ∞ UNLIMITED
                </span>
              </div>
              <div className="text-xs font-extrabold text-[#1d1d1f]">
                Unlimited HR Cold Outreach
              </div>
              <div className="text-[11px] text-[#6e6e73]">
                182+ Verified HRs &amp; Custom Imports ({subscription.hrUsed.toLocaleString()} sent)
              </div>
            </div>

            <div className="bento-card rounded-2xl p-3.5 min-w-0 space-y-1 border-emerald-200/70">
              <div className="flex items-center justify-between gap-2">
                <Mic className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  LV.1 → LV.6 PRO
                </span>
              </div>
              <div className="text-xs font-extrabold text-[#1d1d1f]">
                All 6 Live AI Interview Stages
              </div>
              <div className="text-[11px] text-[#6e6e73]">
                Elevator Pitch to Bar-Raiser Pro Certification
              </div>
            </div>

            <div className="bento-card rounded-2xl p-3.5 min-w-0 space-y-1 border-emerald-200/70">
              <div className="flex items-center justify-between gap-2">
                <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  5-MIN REALTIME
                </span>
              </div>
              <div className="text-xs font-extrabold text-[#1d1d1f]">
                Realtime Gmail HR Scanner
              </div>
              <div className="text-[11px] text-[#6e6e73]">
                5-Min IMAP UID Sync + AI Reply &amp; .ics Calendar
              </div>
            </div>
          </div>
        </section>
      ) : (
        /* WORKING PROFESSIONAL ACTIVE SUBSCRIPTION & QUOTA BENTO HERO */
        <section className="pastel-hero rounded-3xl p-5 sm:p-6 min-w-0 max-w-full overflow-hidden space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 min-w-0">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold bg-indigo-600 text-white shadow-xs">
                  <Crown className="w-3.5 h-3.5" />
                  {getHeroBadgeLabel(
                    subscription.planId === "student_full_access"
                      ? "free_trial"
                      : subscription.planId
                  )}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/90 text-[#1d1d1f] border border-black/[0.08]">
                  <Clock className="w-3.5 h-3.5 text-indigo-600" />
                  {subscription.daysRemaining} days left · 1-Month Cycle
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Working Pro Mode
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#1d1d1f]">
                Working Professional Plans, Real-Time Quotas &amp; Billing
              </h2>
              <p className="text-xs sm:text-sm text-[#6e6e73] max-w-3xl leading-relaxed">
                Scale lateral job applications from{" "}
                <strong className="text-[#1d1d1f]">
                  500 targeted jobs/month (₹899)
                </strong>{" "}
                to{" "}
                <strong className="text-[#1d1d1f]">
                  Unlimited Global Auto-Apply (₹1,500)
                </strong>{" "}
                or{" "}
                <strong className="text-[#1d1d1f]">
                  Everything Unlimited + 5-Min Realtime Gmail Sync (₹2,500)
                </strong>
                .
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {onOpenJobsTab && (
                <button
                  type="button"
                  onClick={onOpenJobsTab}
                  className="btn-indigo inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  <Zap className="w-4 h-4" />
                  <span>⚡ Go Auto-Apply Now</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => fetchSubscriptionData(true)}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full text-xs font-semibold bg-white text-[#1d1d1f] border border-black/10 hover:bg-black/[0.03] transition cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    refreshing ? "animate-spin text-indigo-600" : ""
                  }`}
                />
                <span>{refreshing ? "Syncing…" : "Refresh Quota"}</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-900 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 2 CRISP USAGE PROGRESS BARS */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
            {/* Progress Bar 1: Monthly Job Auto-Applies */}
            <div className="bento-card rounded-2xl p-4 sm:p-5 min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 inline-flex items-center justify-center text-indigo-600 shrink-0">
                    <Briefcase className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1d1d1f] truncate">
                      Monthly Job Auto-Applies
                    </div>
                    <div className="text-[11px] text-[#6e6e73] truncate">
                      Across 125 India, Global &amp; ATS Career Portals
                    </div>
                  </div>
                </div>

                {isJobsUnlimited ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                    <InfinityIcon className="w-3.5 h-3.5" />
                    <span>∞ UNLIMITED</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-[#f5f5f7] text-[#1d1d1f] border border-black/[0.08] shrink-0">
                    {loading
                      ? "…"
                      : `${subscription.jobsUsed.toLocaleString()} / ${effectiveJobLimit}`}
                  </span>
                )}
              </div>

              <div className="w-full h-2.5 rounded-full bg-[#f5f5f7] overflow-hidden border border-black/[0.05]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isJobsUnlimited
                      ? "bg-gradient-to-r from-emerald-500 via-teal-500 to-indigo-500"
                      : jobPct >= 90
                      ? "bg-amber-500"
                      : "bg-indigo-600"
                  }`}
                  style={{
                    width: `${isJobsUnlimited ? 100 : Math.max(4, jobPct)}%`,
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6e6e73]">
                <span>
                  {isJobsUnlimited
                    ? `${subscription.jobsUsed.toLocaleString()} jobs applied in current 30-day cycle`
                    : `${Math.max(
                        0,
                        effectiveJobLimit - subscription.jobsUsed
                      ).toLocaleString()} applications remaining this month`}
                </span>
                <span className="font-semibold text-[#1d1d1f]">
                  {isJobsUnlimited ? "Zero Monthly Cap" : `${jobPct}% used`}
                </span>
              </div>
            </div>

            {/* Progress Bar 2: Direct HR Cold Outreach & Gmail Scanner */}
            <div className="bento-card rounded-2xl p-4 sm:p-5 min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-100 inline-flex items-center justify-center text-emerald-600 shrink-0">
                    <Mail className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1d1d1f] truncate">
                      Direct HR Cold Outreach &amp; Gmail Scanner
                    </div>
                    <div className="text-[11px] text-[#6e6e73] truncate">
                      Recruiter SMTP Dispatch &amp; Automated Reply Detection
                    </div>
                  </div>
                </div>

                {isHrUnlimited ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                    <span>∞ UNLIMITED + 5-Min Realtime Gmail Scan</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-[#f5f5f7] text-[#1d1d1f] border border-black/[0.08] shrink-0">
                    {loading
                      ? "…"
                      : `${subscription.hrUsed.toLocaleString()} / ${effectiveHrLimit}`}
                  </span>
                )}
              </div>

              <div className="w-full h-2.5 rounded-full bg-[#f5f5f7] overflow-hidden border border-black/[0.05]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isHrUnlimited
                      ? "bg-gradient-to-r from-emerald-500 via-emerald-600 to-indigo-500"
                      : hrPct >= 90
                      ? "bg-amber-500"
                      : "bg-indigo-600"
                  }`}
                  style={{
                    width: `${isHrUnlimited ? 100 : Math.max(4, hrPct)}%`,
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6e6e73]">
                <span>
                  {isHrUnlimited
                    ? `${subscription.hrUsed.toLocaleString()} HR cold emails dispatched · Zero Cap`
                    : `${Math.max(
                        0,
                        effectiveHrLimit - subscription.hrUsed
                      ).toLocaleString()} HR outreach emails left`}
                </span>
                <span className="font-semibold text-[#1d1d1f]">
                  {subscription.planId === "ultimate_2500"
                    ? "⚡ 5-Min IMAP UID Pool"
                    : subscription.planId === "pro_1500"
                    ? "Hourly Gmail Auto-Scan"
                    : "Manual Gmail Sync"}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SECTION 2 — THE 3 MONTHLY SUBSCRIPTION TIERS */}
      <section className="space-y-4 min-w-0 max-w-full">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 min-w-0">
          <div className="space-y-1 min-w-0">
            <h3 className="text-lg sm:text-xl font-bold tracking-tight text-[#1d1d1f]">
              {isStudentMode
                ? "For Working Professionals & Lateral Job Seekers (₹899 / ₹1,500 / ₹2,500 / mo)"
                : "Choose Your 1-Month Working Professional Plan"}
            </h3>
            <p className="text-xs sm:text-sm text-[#6e6e73]">
              {isStudentMode
                ? "Graduating students already have 100% Full Access (₹0) above. Experienced lateral job seekers can switch to Working Professional mode below."
                : "Transparent INR monthly pricing (inclusive of GST). Switch, upgrade, or test any tier immediately."}
            </p>
          </div>

          {isStudentMode ? (
            <button
              type="button"
              disabled={switchingTrack}
              onClick={() => handlePersonaTrackSwitch("working_professional")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Switch to Working Professional Mode →</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white border border-black/[0.08] text-[#1d1d1f] self-start sm:self-auto">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Instant Activation · Promo Codes Supported
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 min-w-0 max-w-full">
          {TIER_CARDS.map((tier) => {
            const isCurrent =
              !isStudentMode && subscription.planId === tier.id;
            const isUltimate = tier.accentStyle === "ultimate";

            let ctaLabel = `Activate Plan · ${tier.priceFormatted}`;
            if (isStudentMode) {
              ctaLabel = `Switch to Pro Mode · ${tier.priceFormatted}/mo`;
            } else if (isCurrent) {
              ctaLabel = `Current Plan · Renew / Switch (${tier.priceFormatted})`;
            } else if (
              subscription.planId !== "free_trial" &&
              subscription.planId !== "student_full_access"
            ) {
              ctaLabel = `Switch to ${tier.priceFormatted}`;
            }

            return (
              <div
                key={tier.id}
                className={`bento-card bento-card-hover rounded-3xl p-5 sm:p-6 flex flex-col justify-between min-w-0 max-w-full overflow-hidden relative ${
                  isUltimate
                    ? "ring-2 ring-indigo-500/80 border-indigo-200 bg-gradient-to-b from-white via-indigo-50/20 to-emerald-50/25"
                    : ""
                }`}
              >
                <div className="space-y-4 min-w-0">
                  {/* Top Banner / Active Pill Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {tier.popularBanner ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-extrabold tracking-wide bg-gradient-to-r from-indigo-600 to-emerald-600 text-white shadow-xs">
                        {tier.popularBanner}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#f5f5f7] text-[#6e6e73] border border-black/[0.06]">
                        Working Pro Monthly Pass
                      </span>
                    )}

                    {isCurrent && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" />
                        Active Plan
                      </span>
                    )}
                  </div>

                  {/* Title & Subtitle */}
                  <div className="space-y-1 min-w-0">
                    <h4 className="text-lg font-extrabold text-[#1d1d1f]">
                      {tier.title}
                    </h4>
                    <p className="text-xs text-[#6e6e73] leading-relaxed">
                      {tier.subtitle}
                    </p>
                  </div>

                  {/* Price Block */}
                  <div className="flex items-baseline gap-1.5 pt-1">
                    <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1d1d1f]">
                      {tier.priceFormatted}
                    </span>
                    <span className="text-xs font-semibold text-[#6e6e73]">
                      {tier.period}
                    </span>
                  </div>

                  {/* Key Highlight Pill */}
                  <div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border ${
                        isUltimate
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : tier.accentStyle === "pro"
                          ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                          : "bg-[#f5f5f7] text-[#1d1d1f] border-black/10"
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>{tier.highlightPill}</span>
                    </span>
                  </div>

                  {/* Features List */}
                  <ul className="space-y-2.5 pt-2 border-t border-black/[0.06]">
                    {tier.features.map((feat) => (
                      <li
                        key={feat.text}
                        className="flex items-start gap-2.5 text-xs text-[#1d1d1f] leading-relaxed min-w-0"
                      >
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            isUltimate ? "text-emerald-600" : "text-indigo-600"
                          }`}
                        />
                        <span
                          className={`break-words min-w-0 ${
                            feat.bold
                              ? "font-semibold"
                              : "font-normal text-[#3a3a3c]"
                          }`}
                        >
                          {feat.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Action Button */}
                <div className="pt-6 mt-4">
                  <button
                    type="button"
                    onClick={() => openCheckoutForTier(tier)}
                    className={`w-full py-3 px-4 rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                      isUltimate
                        ? "btn-indigo"
                        : isCurrent
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                        : "btn-editorial"
                    }`}
                  >
                    <span>{ctaLabel}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 4 — SIDE-BY-SIDE FEATURE COMPARISON TABLE & PRINTABLE GST INVOICE LEDGER */}
      <section className="grid grid-cols-1 gap-6 min-w-0 max-w-full">
        {/* Comparison Matrix */}
        <div className="bento-card rounded-3xl p-5 sm:p-6 min-w-0 max-w-full overflow-hidden space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#1d1d1f]">
                Dual-Persona &amp; Monthly Tier Comparison Matrix
              </h3>
              <p className="text-xs text-[#6e6e73]">
                Compare Campus Student Mode (₹0 Full Access) alongside Working Professional SaaS tiers (₹899 / ₹1,500 / ₹2,500).
              </p>
            </div>
          </div>

          <div className="w-full max-w-full overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-black/[0.08] text-[11px] uppercase tracking-wider text-[#6e6e73]">
                  <th className="py-3 pr-3 font-bold">Platform Capability</th>
                  <th className="py-3 px-2.5 font-bold text-emerald-700">
                    🎓 Student (₹0)
                  </th>
                  <th className="py-3 px-2.5 font-bold text-[#1d1d1f]">
                    ₹899 Starter
                  </th>
                  <th className="py-3 px-2.5 font-bold text-indigo-700">
                    ₹1,500 Pro
                  </th>
                  <th className="py-3 pl-2.5 font-bold text-emerald-700">
                    ₹2,500 Ultimate ★
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] text-xs">
                {COMPARISON_ROWS.map((row) => (
                  <tr
                    key={row.feature}
                    className="hover:bg-[#f5f5f7]/60 transition"
                  >
                    <td className="py-3 pr-3 font-semibold text-[#1d1d1f]">
                      {row.feature}
                    </td>
                    <td className="py-3 px-2.5 font-semibold text-emerald-700">
                      {row.student}
                    </td>
                    <td className="py-3 px-2.5 text-[#6e6e73]">{row.starter}</td>
                    <td className="py-3 px-2.5 font-medium text-[#1d1d1f]">
                      {row.pro}
                    </td>
                    <td
                      className={`py-3 pl-2.5 font-semibold ${
                        row.highlightUltimate
                          ? "text-emerald-700"
                          : "text-[#1d1d1f]"
                      }`}
                    >
                      {row.ultimate}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Printable GST Invoice Ledger */}
        <div className="bento-card rounded-3xl p-5 sm:p-6 min-w-0 max-w-full overflow-hidden space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-base sm:text-lg font-bold text-[#1d1d1f] flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-600" />
                GST Billing &amp; Invoice History Ledger
              </h3>
              <p className="text-xs text-[#6e6e73]">
                Instant SAC 998314 GST-compliant receipts with 1-click PDF / Print export.
              </p>
            </div>
            {displayInvoices.length > 0 && (
              <button
                type="button"
                onClick={() => openPrintableGstInvoice(displayInvoices[0])}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-[#f5f5f7] hover:bg-indigo-50 text-[#1d1d1f] border border-black/10 transition cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-indigo-600" />
                <span>Print Latest GST Receipt</span>
              </button>
            )}
          </div>

          {displayInvoices.length === 0 ? (
            <div className="rounded-2xl bg-[#f5f5f7] border border-black/[0.06] p-5 text-center space-y-1.5">
              <p className="text-xs font-semibold text-[#1d1d1f]">
                {isStudentMode
                  ? "Campus Student Full Access (₹0 Sponsored) is active — zero billing charges."
                  : "No paid invoices recorded yet on this account."}
              </p>
              <p className="text-xs text-[#6e6e73]">
                Whenever a Working Professional plan is activated above, your printable GST invoice appears here immediately.
              </p>
            </div>
          ) : (
            <div className="w-full max-w-full overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[620px]">
                <thead>
                  <tr className="border-b border-black/[0.08] text-[11px] uppercase tracking-wider text-[#6e6e73]">
                    <th className="py-2.5 pr-3 font-bold">Invoice No</th>
                    <th className="py-2.5 px-3 font-bold">Date</th>
                    <th className="py-2.5 px-3 font-bold">Plan</th>
                    <th className="py-2.5 px-3 font-bold">Method</th>
                    <th className="py-2.5 px-3 font-bold">Amount</th>
                    <th className="py-2.5 px-3 font-bold">Status</th>
                    <th className="py-2.5 pl-3 font-bold text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06] text-xs">
                  {displayInvoices.map((inv) => {
                    const dateLabel = inv.createdAt
                      ? new Date(
                          inv.createdAt.replace(" ", "T")
                        ).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })
                      : "Today";
                    return (
                      <tr key={String(inv.id) + inv.invoiceNo}>
                        <td className="py-3 pr-3 font-mono font-semibold text-[#1d1d1f]">
                          {inv.invoiceNo}
                        </td>
                        <td className="py-3 px-3 text-[#6e6e73]">{dateLabel}</td>
                        <td className="py-3 px-3 font-semibold text-[#1d1d1f]">
                          {inv.planName}
                        </td>
                        <td className="py-3 px-3 text-[#6e6e73]">
                          <span className="uppercase">{inv.paymentMethod}</span>
                          {inv.promoCode ? (
                            <span className="ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              {inv.promoCode}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-3 px-3 font-bold text-[#1d1d1f]">
                          ₹{inv.amountInr.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase">
                            <Check className="w-3 h-3" />
                            {inv.status}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => openPrintableGstInvoice(inv)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#f5f5f7] hover:bg-indigo-50 text-[#1d1d1f] border border-black/10 transition cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Print / Download GST Receipt</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 3 — RAZORPAY-STYLE DYNAMIC UPI QR CHECKOUT MODAL */}
      {checkoutTier && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => {
            if (!submittingCheckout) setCheckoutTier(null);
          }}
        >
          <div
            className="rounded-3xl bg-white border border-slate-200/80 shadow-2xl max-w-xl w-full my-auto max-h-[94vh] overflow-y-auto overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Razorpay-Style Branded Navy Header */}
            <div className="bg-gradient-to-r from-[#0b1f4b] via-[#122e6d] to-[#1d4ed8] text-white px-5 py-4 sm:px-6 sm:py-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0 shadow-inner">
                    <QrCode className="w-6 h-6 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                        {upiOrder?.merchantName || "ApplyPulse Career Cloud"}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-400/20 text-emerald-200 border border-emerald-300/30">
                        <ShieldCheck className="w-3 h-3" />
                        UPI Verified
                      </span>
                    </div>
                    <div className="text-[11px] text-blue-100/85 truncate mt-0.5">
                      {checkoutSuccess
                        ? "Payment Verified · Subscription Active"
                        : `${checkoutTier.title} · 30 Days Validity${
                            upiOrder?.orderId ? ` · #${upiOrder.orderId}` : ""
                          }`}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="text-right">
                    <div className="text-lg sm:text-xl font-black tracking-tight leading-none">
                      {paymentMethod === "upi" &&
                      upiOrder?.exactAmountInr &&
                      pricingSummary.finalInr > 0
                        ? `₹${upiOrder.exactAmountInr.toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}`
                        : `₹${pricingSummary.finalInr.toLocaleString("en-IN")}`}
                    </div>
                    {!checkoutSuccess &&
                      paymentMethod === "upi" &&
                      pricingSummary.finalInr > 0 &&
                      upiOrder && (
                        <div
                          className={`inline-flex items-center gap-1 text-[10px] font-bold mt-1 px-2 py-0.5 rounded-full ${
                            upiSecondsLeft <= 120
                              ? "bg-rose-500/30 text-rose-100"
                              : "bg-white/15 text-blue-100"
                          }`}
                        >
                          <Clock className="w-2.5 h-2.5" />
                          <span>
                            {upiSecondsLeft > 0
                              ? `QR expires ${formattedCountdown}`
                              : "QR Expired"}
                          </span>
                        </div>
                      )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setCheckoutTier(null)}
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 inline-flex items-center justify-center text-white cursor-pointer transition"
                    aria-label="Close checkout modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {checkoutSuccess ? (
                /* CELEBRATORY CONFIRMATION STATE */
                <div className="space-y-5 py-2 text-center">
                  <div className="w-16 h-16 rounded-full bg-emerald-50 border-2 border-emerald-200 text-emerald-600 mx-auto flex items-center justify-center shadow-xs">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>

                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <Sparkles className="w-3.5 h-3.5" />
                      {checkoutSuccess.planTitle} · 30 Days Active
                    </div>
                    <h4 className="text-xl font-extrabold text-[#1d1d1f]">
                      Payment Confirmed &amp; Plan Unlocked!
                    </h4>
                    <p className="text-xs sm:text-sm text-[#6e6e73] max-w-md mx-auto">
                      {checkoutSuccess.message}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#f5f5f7] border border-black/[0.06] p-4 grid grid-cols-3 gap-3 text-left">
                    <div>
                      <div className="text-[11px] text-[#6e6e73] font-semibold">
                        Invoice ID
                      </div>
                      <div className="text-xs font-mono font-bold text-[#1d1d1f] mt-0.5 truncate">
                        {checkoutSuccess.invoiceId}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#6e6e73] font-semibold">
                        Amount Paid
                      </div>
                      <div className="text-xs font-bold text-emerald-700 mt-0.5">
                        ₹{checkoutSuccess.amountPaidInr.toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#6e6e73] font-semibold">
                        {checkoutSuccess.utrNumber ? "UPI UTR Ref" : "Validity"}
                      </div>
                      <div className="text-xs font-mono font-bold text-[#1d1d1f] mt-0.5 truncate">
                        {checkoutSuccess.utrNumber || "30 Days"}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        const tierDone = checkoutTier;
                        setCheckoutTier(null);
                        if (tierDone && onOpenJobsTab) {
                          onOpenJobsTab();
                        }
                      }}
                      className="btn-indigo inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-bold cursor-pointer"
                    >
                      <Zap className="w-4 h-4" />
                      <span>Go Auto-Apply Now</span>
                    </button>

                    {displayInvoices.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          openPrintableGstInvoice(displayInvoices[0])
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-3 rounded-full text-xs font-semibold bg-[#f5f5f7] text-[#1d1d1f] border border-black/10 cursor-pointer"
                      >
                        <Printer className="w-4 h-4 text-indigo-600" />
                        <span>Print GST Receipt</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                /* INTERACTIVE CHECKOUT BODY */
                <div className="space-y-4">
                  {/* Promo / Campus Scholarship Box */}
                  <div className="rounded-2xl bg-[#f8fafc] border border-slate-200/80 p-3.5 space-y-2">
                    <label className="text-xs font-bold text-[#1d1d1f] flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-indigo-600" />
                      Promo Code / Cohort Scholarship
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={promoInput}
                        onChange={(e) =>
                          setPromoInput(e.target.value.toUpperCase())
                        }
                        placeholder="Enter promo code"
                        className="editorial-input rounded-full px-3.5 py-1.5 text-xs font-semibold flex-1 min-w-0 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => void handleApplyPromoCode()}
                        className="px-4 py-1.5 rounded-full text-xs font-bold bg-[#1d1d1f] text-white hover:bg-[#323236] transition cursor-pointer shrink-0"
                      >
                        Apply
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[#6e6e73]">
                        Quick apply:
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleApplyPromoCode("LAUNCH20")}
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                          appliedPromo === "LAUNCH20"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                            : "bg-white text-[#1d1d1f] border-slate-200 hover:border-indigo-300"
                        }`}
                      >
                        <span>LAUNCH20</span>
                        <span className="text-[#6e6e73]">· 20% Off</span>
                      </button>
                      {appliedPromo && (
                        <button
                          type="button"
                          onClick={() => handleApplyPromoCode("")}
                          className="text-[11px] font-semibold text-[#6e6e73] hover:text-[#1d1d1f] underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    {pricingSummary.promoNote && (
                      <div className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {pricingSummary.promoNote} — Saved ₹
                          {pricingSummary.discountInr.toLocaleString("en-IN")}
                        </span>
                      </div>
                    )}
                  </div>

                  {pricingSummary.finalInr === 0 ? (
                    <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-center space-y-1">
                      <div className="text-sm font-extrabold text-emerald-800">
                        100% Scholarship Waiver Applied — ₹0 Payable
                      </div>
                      <p className="text-xs text-emerald-700">
                        No UPI scan required. Click the button below to activate{" "}
                        <strong>{checkoutTier.title}</strong> immediately.
                      </p>
                    </div>
                  ) : (
                    /* Payment Method Tabs */
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("upi")}
                          className={`py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border transition cursor-pointer ${
                            paymentMethod === "upi"
                              ? "bg-[#122e6d] text-white border-[#122e6d] shadow-xs"
                              : "bg-[#f5f5f7] text-[#1d1d1f] border-black/10"
                          }`}
                        >
                          <QrCode className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">UPI QR (0% Fee)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("card")}
                          className={`py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border transition cursor-pointer ${
                            paymentMethod === "card"
                              ? "bg-[#122e6d] text-white border-[#122e6d] shadow-xs"
                              : "bg-[#f5f5f7] text-[#1d1d1f] border-black/10"
                          }`}
                        >
                          <CreditCard className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Card</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("netbanking")}
                          className={`py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border transition cursor-pointer ${
                            paymentMethod === "netbanking"
                              ? "bg-[#122e6d] text-white border-[#122e6d] shadow-xs"
                              : "bg-[#f5f5f7] text-[#1d1d1f] border-black/10"
                          }`}
                        >
                          <Building2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">NetBanking</span>
                        </button>
                      </div>

                      {/* RAZORPAY-STYLE DYNAMIC UPI QR PANEL */}
                      {paymentMethod === "upi" && (
                        <div className="rounded-2xl bg-gradient-to-b from-slate-50 to-white border border-slate-200 p-4 space-y-4">
                          <div className="flex flex-col sm:flex-row items-center gap-4">
                            {/* Live Scannable Dynamic QR Frame */}
                            <div className="relative p-2.5 rounded-2xl bg-white border-2 border-[#1d4ed8]/25 shadow-sm shrink-0">
                              <span className="absolute -top-1 -left-1 w-3.5 h-3.5 border-t-[3px] border-l-[3px] border-[#1d4ed8] rounded-tl-md" />
                              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 border-t-[3px] border-r-[3px] border-[#1d4ed8] rounded-tr-md" />
                              <span className="absolute -bottom-1 -left-1 w-3.5 h-3.5 border-b-[3px] border-l-[3px] border-[#1d4ed8] rounded-bl-md" />
                              <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 border-b-[3px] border-r-[3px] border-[#1d4ed8] rounded-br-md" />

                              <div className="w-44 h-44 flex items-center justify-center relative">
                                {upiOrderLoading ? (
                                  <div className="flex flex-col items-center gap-2 text-slate-500">
                                    <RefreshCw className="w-6 h-6 animate-spin text-[#1d4ed8]" />
                                    <span className="text-[11px] font-semibold">
                                      Generating UPI QR…
                                    </span>
                                  </div>
                                ) : upiOrder?.qrDataUrl ? (
                                  <>
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={upiOrder.qrDataUrl}
                                      alt={`Scan UPI QR to pay ₹${upiOrder.amountInr} to ${upiOrder.merchantVpa}`}
                                      className={`w-44 h-44 rounded-lg object-contain transition ${
                                        upiSecondsLeft <= 0
                                          ? "opacity-25 blur-[2px]"
                                          : ""
                                      }`}
                                    />
                                    {upiSecondsLeft <= 0 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          generateUpiQrOrder(
                                            checkoutTier.id,
                                            appliedPromo
                                          )
                                        }
                                        className="absolute inset-0 m-auto h-9 w-36 rounded-full bg-[#122e6d] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                                      >
                                        <RefreshCw className="w-3.5 h-3.5" />
                                        <span>Regenerate QR</span>
                                      </button>
                                    )}
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      generateUpiQrOrder(
                                        checkoutTier.id,
                                        appliedPromo
                                      )
                                    }
                                    className="px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                    <span>Retry QR</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Right Side: Scan Instructions, Receiver VPA & Quick Actions */}
                            <div className="flex-1 min-w-0 w-full space-y-2.5">
                              {/* Live Auto-Detect Status Banner */}
                              {upiOrder && upiSecondsLeft > 0 && (
                                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                                  <span className="relative flex h-2 w-2">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
                                  </span>
                                  <span>Live Auto-Detect Active</span>
                                </div>
                              )}

                              <div>
                                <div className="text-xs font-extrabold text-[#0b1f4b]">
                                  Step 1: Scan &amp; Pay{" "}
                                  {upiOrder?.exactAmountInr
                                    ? `₹${upiOrder.exactAmountInr.toLocaleString(
                                        "en-IN",
                                        {
                                          minimumFractionDigits: 2,
                                          maximumFractionDigits: 2,
                                        }
                                      )}`
                                    : `₹${pricingSummary.finalInr.toLocaleString(
                                        "en-IN"
                                      )}`}
                                </div>
                                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                                  Exact micro-paise amount is auto-locked in the
                                  QR for instant real-time verification.
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  PhonePe
                                </span>
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  GPay
                                </span>
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                                  Paytm
                                </span>
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                  BHIM / CRED
                                </span>
                              </div>

                              {/* Receiver VPA Copy Box */}
                              <div className="rounded-xl bg-slate-100/90 border border-slate-200 px-3 py-2 flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                    {upiOrder?.bankLabel || "HDFC Bank - 3078"} ·
                                    Receiver UPI ID
                                  </div>
                                  <div className="text-xs font-mono font-extrabold text-[#0b1f4b] truncate">
                                    {upiOrder?.merchantVpa ||
                                      "8008816919-3@ybl"}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopyVpa(
                                      upiOrder?.merchantVpa ||
                                        "8008816919-3@ybl"
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-[11px] font-bold text-[#122e6d] inline-flex items-center gap-1 cursor-pointer shrink-0 transition"
                                >
                                  {copiedVpa ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-600" />
                                      <span className="text-emerald-700">
                                        Copied
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3" />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>
                              </div>

                              {/* Action Buttons: Open UPI App + Download QR + Refresh */}
                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                {upiOrder?.upiUri && (
                                  <a
                                    href={upiOrder.upiUri}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-[11px] font-bold transition"
                                  >
                                    <Smartphone className="w-3.5 h-3.5" />
                                    <span>Open UPI App</span>
                                    <ExternalLink className="w-3 h-3 opacity-80" />
                                  </a>
                                )}
                                {upiOrder?.qrDataUrl && (
                                  <button
                                    type="button"
                                    onClick={handleDownloadQr}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer transition"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>Save QR</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={upiOrderLoading}
                                  onClick={() =>
                                    generateUpiQrOrder(
                                      checkoutTier.id,
                                      appliedPromo
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer transition disabled:opacity-50"
                                >
                                  <RefreshCw
                                    className={`w-3 h-3 ${
                                      upiOrderLoading ? "animate-spin" : ""
                                    }`}
                                  />
                                  <span>New QR</span>
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Step 2: 12-Digit UTR Confirmation */}
                          <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <label className="text-xs font-extrabold text-[#0b1f4b]">
                                Step 2: Enter 12-Digit UPI UTR / Reference No.
                              </label>
                              <span
                                className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full ${
                                  utrNumber.replace(/\D/g, "").length === 12
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {utrNumber.replace(/\D/g, "").length}/12 digits
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={12}
                                value={utrNumber}
                                onChange={(e) =>
                                  setUtrNumber(
                                    e.target.value.replace(/\D/g, "").slice(0, 12)
                                  )
                                }
                                placeholder="e.g. 432819402815 (12-digit UTR)"
                                className="editorial-input rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold tracking-wider w-full bg-white"
                              />
                              <input
                                type="text"
                                value={upiId}
                                onChange={(e) => setUpiId(e.target.value)}
                                placeholder="Your UPI ID (optional, e.g. name@ybl)"
                                className="editorial-input rounded-xl px-3.5 py-2.5 text-xs font-medium w-full bg-white"
                              />
                            </div>
                            <p className="text-[11px] text-slate-500">
                              After paying on PhonePe / GPay / Paytm, copy the
                              12-digit <strong>UTR / UPI Ref No.</strong> from
                              your payment receipt above to unlock instant
                              activation.
                            </p>
                          </div>
                        </div>
                      )}

                      {paymentMethod === "card" && (
                        <div className="rounded-2xl bg-white border border-black/[0.08] p-4 grid grid-cols-2 gap-3">
                          {!razorpayConfigured && (
                            <div className="col-span-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-semibold text-amber-900">
                              Card gateway is not configured on this server. Please switch to Verified UPI QR to complete your payment.
                            </div>
                          )}
                          <div className="col-span-2">
                            <label className="text-[11px] font-semibold text-[#6e6e73]">
                              Cardholder Name
                            </label>
                            <input
                              type="text"
                              value={cardName}
                              onChange={(e) => setCardName(e.target.value)}
                              className="editorial-input rounded-xl px-3.5 py-2 text-xs w-full mt-1"
                            />
                          </div>
                          <div className="col-span-2">
                            <label className="text-[11px] font-semibold text-[#6e6e73]">
                              Card Number (Visa / Mastercard / RuPay)
                            </label>
                            <input
                              type="text"
                              value={cardNumber}
                              onChange={(e) => setCardNumber(e.target.value)}
                              className="editorial-input rounded-xl px-3.5 py-2 text-xs font-mono w-full mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-[#6e6e73]">
                              Expiry (MM/YY)
                            </label>
                            <input
                              type="text"
                              value={cardExpiry}
                              onChange={(e) => setCardExpiry(e.target.value)}
                              className="editorial-input rounded-xl px-3.5 py-2 text-xs w-full mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-[#6e6e73]">
                              CVV
                            </label>
                            <input
                              type="password"
                              value={cardCvv}
                              onChange={(e) => setCardCvv(e.target.value)}
                              className="editorial-input rounded-xl px-3.5 py-2 text-xs w-full mt-1"
                            />
                          </div>
                        </div>
                      )}

                      {paymentMethod === "netbanking" && (
                        <div className="rounded-2xl bg-white border border-black/[0.08] p-4 space-y-2.5">
                          {!razorpayConfigured && (
                            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-semibold text-amber-900">
                              NetBanking gateway is not configured on this server. Please switch to Verified UPI QR to complete your payment.
                            </div>
                          )}
                          <div className="text-[11px] font-semibold text-[#6e6e73]">
                            Choose Bank for Instant NetBanking Authorization:
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {[
                              "HDFC Bank",
                              "ICICI Bank",
                              "State Bank of India",
                              "Axis Bank",
                              "Kotak Mahindra",
                            ].map((bank) => (
                              <button
                                key={bank}
                                type="button"
                                onClick={() => setSelectedBank(bank)}
                                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                                  selectedBank === bank
                                    ? "bg-indigo-50 text-indigo-700 border-indigo-300"
                                    : "bg-[#f5f5f7] text-[#1d1d1f] border-black/10"
                                }`}
                              >
                                {bank}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {checkoutError && (
                    <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 font-medium flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{checkoutError}</span>
                    </div>
                  )}

                  {/* Primary Pay & Verify Button */}
                  <button
                    type="button"
                    disabled={
                      submittingCheckout ||
                      upiOrderLoading ||
                      (pricingSummary.finalInr > 0 &&
                        paymentMethod !== "upi" &&
                        !razorpayConfigured)
                    }
                    onClick={handleConfirmCheckout}
                    className="w-full py-3.5 px-5 rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-60 bg-gradient-to-r from-[#0b1f4b] via-[#122e6d] to-[#1d4ed8] hover:brightness-110 text-white transition"
                  >
                    {submittingCheckout ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Verifying Payment &amp; Activating Plan…</span>
                      </>
                    ) : pricingSummary.finalInr === 0 ? (
                      <>
                        <Zap className="w-4 h-4" />
                        <span>Activate Free with {appliedPromo}</span>
                      </>
                    ) : paymentMethod === "upi" ? (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          Verify UTR &amp; Activate ₹
                          {pricingSummary.finalInr.toLocaleString("en-IN")} Plan
                        </span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4" />
                        <span>
                          Pay ₹{pricingSummary.finalInr.toLocaleString("en-IN")}{" "}
                          &amp; Activate Instantly
                        </span>
                      </>
                    )}
                  </button>

                  {/* Razorpay-Style Trust Footer */}
                  <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pt-0.5">
                    <Lock className="w-3 h-3" />
                    <span>
                      Secured by ApplyPulse AuraPay UPI · 0% Fee · Direct to{" "}
                      {upiOrder?.merchantVpa || "8008816919-3@ybl"}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SubscriptionTab;
