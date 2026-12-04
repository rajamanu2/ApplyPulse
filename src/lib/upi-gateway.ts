import crypto from "node:crypto";
import { ImapFlow } from "imapflow";
import QRCode from "qrcode";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "./db";
import { publishRealtimeEvent } from "./realtime-bus";
import {
  activateSubscription,
  ensureSubscriptionTables,
  isValidPlanTier,
  SUBSCRIPTION_PLANS,
  type ActivateSubscriptionResult,
  type PlanTierId,
} from "./subscriptions";

// Exact receiver UPI ID from HDFC Bank (3078) PhonePe QR
export const DEFAULT_UPI_MERCHANT_VPA = "8008816919-3@ybl";
export const DEFAULT_UPI_MERCHANT_NAME = "ApplyPulse Career Cloud";
export const DEFAULT_UPI_BANK_LABEL = "HDFC Bank - 3078";
export const UPI_ORDER_TTL_MINUTES = 15;

export function getUpiMerchantConfig(): {
  vpa: string;
  merchantName: string;
  bankLabel: string;
  imapAutoVerifyConfigured: boolean;
  webhookSecretConfigured: boolean;
} {
  const vpa = (process.env.UPI_MERCHANT_VPA || DEFAULT_UPI_MERCHANT_VPA).trim();
  const merchantName = (
    process.env.UPI_MERCHANT_NAME || DEFAULT_UPI_MERCHANT_NAME
  ).trim();
  const bankLabel = (
    process.env.UPI_MERCHANT_BANK_LABEL || DEFAULT_UPI_BANK_LABEL
  ).trim();
  const imapAutoVerifyConfigured = Boolean(
    (process.env.UPI_ALERT_IMAP_USER || "").trim() &&
      (process.env.UPI_ALERT_IMAP_PASS || "").trim()
  );
  const webhookSecretConfigured = Boolean(
    (process.env.UPI_WEBHOOK_SECRET || process.env.AUTH_SECRET || "").trim()
  );

  return {
    vpa: vpa || DEFAULT_UPI_MERCHANT_VPA,
    merchantName: merchantName || DEFAULT_UPI_MERCHANT_NAME,
    bankLabel: bankLabel || DEFAULT_UPI_BANK_LABEL,
    imapAutoVerifyConfigured,
    webhookSecretConfigured,
  };
}

export function getUpiWebhookSecret(): string {
  const configured = (
    process.env.UPI_WEBHOOK_SECRET ||
    process.env.AUTH_SECRET ||
    ""
  ).trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") return "";
  return "applypulse-upi-live-secret";
}

export function ensureUpiGatewayTables(db: DatabaseSync): void {
  ensureSubscriptionTables(db);
  db.exec(`
    CREATE TABLE IF NOT EXISTS upi_payment_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT UNIQUE NOT NULL,
      user_id INTEGER NOT NULL,
      plan_id TEXT NOT NULL,
      plan_name TEXT NOT NULL,
      base_amount_inr INTEGER NOT NULL,
      discount_inr INTEGER DEFAULT 0,
      amount_inr INTEGER NOT NULL,
      exact_amount_inr REAL NOT NULL DEFAULT 0,
      promo_code TEXT DEFAULT '',
      merchant_vpa TEXT NOT NULL,
      merchant_name TEXT NOT NULL,
      upi_uri TEXT NOT NULL,
      utr_number TEXT DEFAULT '',
      payer_upi_id TEXT DEFAULT '',
      invoice_no TEXT DEFAULT '',
      verified_by TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL,
      verified_at TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS upi_bank_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      alert_hash TEXT UNIQUE NOT NULL,
      source TEXT NOT NULL,
      amount_inr REAL NOT NULL,
      utr_number TEXT DEFAULT '',
      payer_upi_id TEXT DEFAULT '',
      matched_order_id TEXT DEFAULT '',
      raw_snippet TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_upi_orders_user ON upi_payment_orders(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_upi_orders_order_id ON upi_payment_orders(order_id);
    CREATE INDEX IF NOT EXISTS idx_upi_orders_utr ON upi_payment_orders(utr_number);
    CREATE INDEX IF NOT EXISTS idx_upi_orders_status_amt ON upi_payment_orders(status, exact_amount_inr);
  `);

  // Safe migrations for databases created before micro-paise / verified_by columns existed
  try {
    const cols = db
      .prepare("PRAGMA table_info(upi_payment_orders)")
      .all() as { name: string }[];
    if (!cols.some((c) => c.name === "exact_amount_inr")) {
      db.exec(
        "ALTER TABLE upi_payment_orders ADD COLUMN exact_amount_inr REAL NOT NULL DEFAULT 0"
      );
      db.exec(
        "UPDATE upi_payment_orders SET exact_amount_inr = amount_inr WHERE exact_amount_inr = 0"
      );
    }
    if (!cols.some((c) => c.name === "verified_by")) {
      db.exec(
        "ALTER TABLE upi_payment_orders ADD COLUMN verified_by TEXT DEFAULT ''"
      );
    }
  } catch {
    // Ignore migration contention
  }
}

export function buildUpiIntentUri(params: {
  vpa: string;
  merchantName: string;
  amountInr: number;
  orderId: string;
  note: string;
}): string {
  // Keep "@" literal in `pa` for maximum compatibility across PhonePe, GPay, Paytm & BHIM
  const safePa = encodeURIComponent(params.vpa).replace(/%40/g, "@");
  const safePn = encodeURIComponent(params.merchantName);
  const safeAm = Math.max(0, Number(params.amountInr) || 0).toFixed(2);
  const safeTr = encodeURIComponent(params.orderId);
  const safeTn = encodeURIComponent(params.note.slice(0, 60));

  return `upi://pay?pa=${safePa}&pn=${safePn}&am=${safeAm}&cu=INR&tr=${safeTr}&tn=${safeTn}`;
}

export function calculatePlanPricing(
  planId: PlanTierId,
  promoCode?: string
): {
  baseAmountInr: number;
  discountInr: number;
  amountInr: number;
  promoApplied: string;
} {
  const plan = SUBSCRIPTION_PLANS[planId];
  const baseAmountInr = plan.priceInr;
  const cleanPromo = (promoCode || "").trim().toUpperCase();

  if (planId === "student_full_access" || baseAmountInr === 0) {
    return {
      baseAmountInr,
      discountInr: 0,
      amountInr: 0,
      promoApplied: planId === "student_full_access" ? "STUDENT_FULL_ACCESS" : "",
    };
  }

  const freePromoCode = (process.env.PROMO_FREE_CODE || "").trim().toUpperCase();
  if (freePromoCode && cleanPromo === freePromoCode) {
    return {
      baseAmountInr,
      discountInr: baseAmountInr,
      amountInr: 0,
      promoApplied: freePromoCode,
    };
  }

  if (cleanPromo === "LAUNCH20") {
    const discountInr = Math.round(baseAmountInr * 0.2);
    return {
      baseAmountInr,
      discountInr,
      amountInr: Math.max(0, baseAmountInr - discountInr),
      promoApplied: "LAUNCH20",
    };
  }

  return {
    baseAmountInr,
    discountInr: 0,
    amountInr: baseAmountInr,
    promoApplied: "",
  };
}

/**
 * AuraPay-style Micro-Paise Anti-Collision Allocator:
 * Assigns a unique ₹X.01..₹X.99 payable amount among currently active pending orders
 * so real-time HDFC Bank SMS / Gmail alerts match the exact payer with 100% precision.
 */
function allocateUniqueMicroPaiseAmount(
  db: DatabaseSync,
  baseFinalInr: number
): number {
  if (baseFinalInr <= 0) return 0;

  const activeRows = db
    .prepare(
      `SELECT exact_amount_inr
       FROM upi_payment_orders
       WHERE status = 'pending'
         AND expires_at >= datetime('now')
         AND exact_amount_inr >= ?
         AND exact_amount_inr < ?`
    )
    .all(baseFinalInr, baseFinalInr + 1) as { exact_amount_inr: number }[];

  const usedCents = new Set<number>(
    activeRows.map((r) => Math.round((Number(r.exact_amount_inr) - baseFinalInr) * 100))
  );

  // Start at .01 so every order has a distinct micro-paise fingerprint for real-time auto-matching
  for (let paise = 1; paise <= 99; paise++) {
    if (!usedCents.has(paise)) {
      return Number((baseFinalInr + paise / 100).toFixed(2));
    }
  }

  // Fallback if 99 concurrent orders for the exact same tier exist simultaneously
  const fallbackPaise = 1 + (Date.now() % 99);
  return Number((baseFinalInr + fallbackPaise / 100).toFixed(2));
}

export interface UpiPaymentOrderView {
  orderId: string;
  userId: number;
  planId: PlanTierId;
  planName: string;
  baseAmountInr: number;
  discountInr: number;
  amountInr: number;
  exactAmountInr: number;
  promoCode: string;
  merchantVpa: string;
  merchantName: string;
  bankLabel: string;
  upiUri: string;
  qrDataUrl: string;
  status: "pending" | "verified" | "expired" | "rejected";
  utrNumber: string;
  payerUpiId: string;
  invoiceNo: string;
  verifiedBy: string;
  autoVerifyChannels: {
    imapConfigured: boolean;
    webhookReady: boolean;
  };
  createdAt: string;
  expiresAt: string;
  expiresInSeconds: number;
}

export async function createUpiPaymentOrder(
  userId: number,
  planId: PlanTierId,
  promoCode?: string
): Promise<UpiPaymentOrderView> {
  if (!isValidPlanTier(planId)) {
    throw new Error("Invalid subscription plan selected.");
  }

  const cleanPromo = (promoCode || "").trim().toUpperCase();
  const freePromoCode = (process.env.PROMO_FREE_CODE || "").trim().toUpperCase();
  if (
    cleanPromo &&
    cleanPromo !== "APC350" &&
    cleanPromo !== "LAUNCH20" &&
    cleanPromo !== "STUDENT_FULL_ACCESS" &&
    (!freePromoCode || cleanPromo !== freePromoCode)
  ) {
    throw new Error(
      `Invalid promo code "${cleanPromo}". Valid codes: APC350 or LAUNCH20.`
    );
  }

  const db = getDb();
  ensureUpiGatewayTables(db);

  const plan = SUBSCRIPTION_PLANS[planId];
  const pricing = calculatePlanPricing(planId, cleanPromo);
  const config = getUpiMerchantConfig();

  const exactAmountInr = allocateUniqueMicroPaiseAmount(db, pricing.amountInr);
  const randomHex = crypto.randomBytes(3).toString("hex").toUpperCase();
  const orderId = `APQR${Date.now().toString(36).toUpperCase()}${randomHex}`;
  const note = `ApplyPulse ${plan.name} (${orderId})`;

  const upiUri = buildUpiIntentUri({
    vpa: config.vpa,
    merchantName: config.merchantName,
    amountInr: exactAmountInr,
    orderId,
    note,
  });

  const qrDataUrl = await QRCode.toDataURL(upiUri, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });

  const ttlModifier = `+${UPI_ORDER_TTL_MINUTES} minutes`;
  db.prepare(
    `INSERT INTO upi_payment_orders (
       order_id, user_id, plan_id, plan_name, base_amount_inr, discount_inr, amount_inr,
       exact_amount_inr, promo_code, merchant_vpa, merchant_name, upi_uri, status, created_at, expires_at
     ) VALUES (
       ?, ?, ?, ?, ?, ?, ?,
       ?, ?, ?, ?, ?, 'pending', datetime('now'), datetime('now', ?)
     )`
  ).run(
    orderId,
    userId,
    plan.id,
    plan.name,
    pricing.baseAmountInr,
    pricing.discountInr,
    pricing.amountInr,
    exactAmountInr,
    pricing.promoApplied,
    config.vpa,
    config.merchantName,
    upiUri,
    ttlModifier
  );

  const row = db
    .prepare("SELECT * FROM upi_payment_orders WHERE order_id = ?")
    .get(orderId) as Record<string, unknown>;

  return {
    orderId,
    userId,
    planId: plan.id,
    planName: plan.name,
    baseAmountInr: pricing.baseAmountInr,
    discountInr: pricing.discountInr,
    amountInr: pricing.amountInr,
    exactAmountInr,
    promoCode: pricing.promoApplied,
    merchantVpa: config.vpa,
    merchantName: config.merchantName,
    bankLabel: config.bankLabel,
    upiUri,
    qrDataUrl,
    status: "pending",
    utrNumber: "",
    payerUpiId: "",
    invoiceNo: "",
    verifiedBy: "",
    autoVerifyChannels: {
      imapConfigured: config.imapAutoVerifyConfigured,
      webhookReady: config.webhookSecretConfigured,
    },
    createdAt: String(row?.created_at || new Date().toISOString()),
    expiresAt: String(row?.expires_at || ""),
    expiresInSeconds: UPI_ORDER_TTL_MINUTES * 60,
  };
}

export function normalizeUtrNumber(raw: string): string {
  return String(raw || "")
    .trim()
    .replace(/[\s-]+/g, "")
    .toUpperCase();
}

export function isValidUtrNumber(utr: string): boolean {
  return /^\d{12}$/.test(utr);
}

export interface VerifyUpiOrderResult {
  orderId: string;
  utrNumber: string;
  merchantVpa: string;
  verifiedBy: string;
  activation: ActivateSubscriptionResult;
}

export function verifyUpiPaymentOrder(params: {
  userId: number;
  orderId: string;
  utrNumber: string;
  payerUpiId?: string;
  verifiedBy?: string;
}): VerifyUpiOrderResult {
  const db = getDb();
  ensureUpiGatewayTables(db);

  const orderId = String(params.orderId || "").trim();
  if (!orderId) {
    throw new Error("Missing UPI payment orderId.");
  }

  const row = db
    .prepare(
      `SELECT *, CASE WHEN expires_at < datetime('now') THEN 1 ELSE 0 END as is_expired
       FROM upi_payment_orders
       WHERE order_id = ? AND user_id = ?`
    )
    .get(orderId, params.userId) as Record<string, unknown> | undefined;

  if (!row) {
    throw new Error("UPI payment order not found. Please regenerate the QR code.");
  }

  const currentStatus = String(row.status || "pending");
  if (currentStatus === "verified") {
    throw new Error("This UPI order has already been verified and activated.");
  }

  if (Number(row.is_expired || 0) === 1 || currentStatus === "expired") {
    db.prepare(
      "UPDATE upi_payment_orders SET status = 'expired' WHERE order_id = ?"
    ).run(orderId);
    throw new Error("This QR code has expired. Please generate a fresh UPI QR code.");
  }

  const amountInr = Number(row.amount_inr || 0);
  const cleanUtr = normalizeUtrNumber(params.utrNumber);
  if (amountInr > 0 && !isValidUtrNumber(cleanUtr)) {
    throw new Error(
      "Please enter a valid 12-digit UPI UTR / Reference Number from your PhonePe, GPay, or Paytm receipt."
    );
  }

  if (cleanUtr) {
    const existingOrder = db
      .prepare(
        "SELECT order_id FROM upi_payment_orders WHERE utr_number = ? AND status = 'verified' AND order_id != ?"
      )
      .get(cleanUtr, orderId) as { order_id: string } | undefined;

    if (existingOrder) {
      throw new Error(
        `UTR ${cleanUtr} has already been used for another order. Please check your payment receipt.`
      );
    }

    const existingTx = db
      .prepare(
        "SELECT invoice_no FROM payment_transactions WHERE transaction_ref = ? LIMIT 1"
      )
      .get(cleanUtr) as { invoice_no: string } | undefined;

    if (existingTx) {
      throw new Error(
        `UTR ${cleanUtr} is already linked to invoice ${existingTx.invoice_no}.`
      );
    }
  }

  const planId = String(row.plan_id || "starter_899");
  if (!isValidPlanTier(planId)) {
    throw new Error("Order contains an invalid subscription plan.");
  }

  const cleanPayerUpi = String(params.payerUpiId || "").trim();
  const promoCode = String(row.promo_code || "").trim();
  const merchantVpa = String(row.merchant_vpa || getUpiMerchantConfig().vpa);
  const verifiedBy = params.verifiedBy || "manual_utr";

  // Manual UTR verification must match a real bank credit alert (UTR + amount)
  if (amountInr > 0 && verifiedBy === "manual_utr") {
    const expectedAmount = Number(row.exact_amount_inr || amountInr);
    const matchingAlert = db
      .prepare(
        `SELECT id
         FROM upi_bank_alerts
         WHERE utr_number = ?
           AND ABS(amount_inr - ?) < 0.01
           AND (matched_order_id = '' OR matched_order_id = ?)
         ORDER BY id DESC
         LIMIT 1`
      )
      .get(cleanUtr, expectedAmount, orderId) as { id?: number } | undefined;

    if (!matchingAlert?.id) {
      throw new Error(
        `Payment not yet confirmed by bank alert for UTR ${cleanUtr} (₹${expectedAmount.toFixed(2)}). Please wait a few seconds for automatic bank confirmation.`
      );
    }

    db.prepare(
      "UPDATE upi_bank_alerts SET matched_order_id = ? WHERE id = ?"
    ).run(orderId, matchingAlert.id);
  }

  const activation = activateSubscription(params.userId, planId, {
    paymentMethod: "upi",
    upiId: cleanPayerUpi || `QR → ${merchantVpa}`,
    promoCode: promoCode || undefined,
    transactionRef: cleanUtr || orderId,
  });

  db.prepare(
    `UPDATE upi_payment_orders
     SET status = 'verified',
         utr_number = ?,
         payer_upi_id = ?,
         invoice_no = ?,
         verified_by = ?,
         verified_at = datetime('now')
     WHERE order_id = ?`
  ).run(cleanUtr || orderId, cleanPayerUpi, activation.invoiceNo, verifiedBy, orderId);

  try {
    publishRealtimeEvent({
      type: "upi_payment_verified",
      userId: params.userId,
      data: {
        orderId,
        utrNumber: cleanUtr || orderId,
        invoiceNo: activation.invoiceNo,
        planId: activation.subscription.planId,
        planName: activation.subscription.planName,
        amountPaidInr: activation.amountPaidInr,
        verifiedBy,
      },
    });
  } catch {
    // Never fail verification if SSE publish throws
  }

  return {
    orderId,
    utrNumber: cleanUtr || orderId,
    merchantVpa,
    verifiedBy,
    activation,
  };
}

export interface ParsedBankCreditAlert {
  amountInr: number;
  utrNumber: string;
  payerUpiId: string;
}

/**
 * Parses real-time HDFC Bank (••3078), PhonePe, GPay, Paytm, ICICI, SBI, Axis & Kotak
 * SMS / Push Notification / Email credit alerts into structured `{ amountInr, utrNumber, payerUpiId }`.
 */
export function parseBankCreditAlert(rawText: string): ParsedBankCreditAlert | null {
  const text = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!text) return null;

  // Must indicate an incoming credit/receipt and NOT an outgoing debit or OTP
  const looksLikeCredit =
    /(credited|received|deposited|payment\s+of|paid\s+you|sent\s+you|has\s+credited)/i.test(
      text
    );
  const looksLikeDebit =
    /(debited|withdrawn|spent|deducted|sent\s+rs|paid\s+rs|otp\s+is)/i.test(text);
  if (!looksLikeCredit || (looksLikeDebit && !/credited/i.test(text))) {
    return null;
  }

  // Extract amount: supports Rs.899.01, Rs 1,500.02, INR 2500.01, ₹899.01
  const amtMatch = text.match(
    /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i
  );
  if (!amtMatch) return null;
  const amountInr = Number(amtMatch[1].replace(/,/g, ""));
  if (!Number.isFinite(amountInr) || amountInr <= 0) return null;

  // Extract 12-digit NPCI UPI UTR / RRN
  let utrNumber = "";
  const labelledUtr = text.match(
    /(?:utr|ref(?:\s*no\.?)?|reference(?:\s*number)?|rrn|upi\s*id|txn\s*id|upi\/)[\s:is#-]*(\d{12})\b/i
  );
  if (labelledUtr) {
    utrNumber = labelledUtr[1];
  } else {
    const any12 = text.match(/\b(\d{12})\b/);
    if (any12) utrNumber = any12[1];
  }

  // Extract optional payer VPA (ignoring our own merchant VPA)
  const merchantVpa = getUpiMerchantConfig().vpa.toLowerCase();
  let payerUpiId = "";
  const vpaMatches = text.match(/[a-zA-Z0-9._-]+@[a-zA-Z]{2,}/g) || [];
  for (const candidate of vpaMatches) {
    const lower = candidate.toLowerCase();
    if (
      lower !== merchantVpa &&
      !lower.includes("hdfcbank") &&
      !lower.includes("gmail.com") &&
      !lower.includes("icicibank") &&
      !lower.includes("sbi.co.in")
    ) {
      payerUpiId = candidate;
      break;
    }
  }

  return {
    amountInr: Number(amountInr.toFixed(2)),
    utrNumber,
    payerUpiId,
  };
}

export interface IncomingBankAlertResult {
  matched: boolean;
  duplicate?: boolean;
  orderId?: string;
  userId?: number;
  invoiceNo?: string;
  utrNumber?: string;
  amountInr?: number;
  reason?: string;
}

/**
 * Matches a real-time HDFC Bank / PhonePe credit alert against active pending orders
 * (via unique micro-paise exact_amount_inr) and automatically activates the user's plan.
 */
export function processIncomingBankAlert(params: {
  rawText: string;
  source: "sms_webhook" | "imap_email" | "phonepe_notification";
  explicitAmountInr?: number;
  explicitUtrNumber?: string;
  explicitPayerUpiId?: string;
}): IncomingBankAlertResult {
  const db = getDb();
  ensureUpiGatewayTables(db);

  const parsed = parseBankCreditAlert(params.rawText);
  const amountInr =
    typeof params.explicitAmountInr === "number" && params.explicitAmountInr > 0
      ? Number(params.explicitAmountInr.toFixed(2))
      : parsed?.amountInr ?? 0;

  const utrNumber = normalizeUtrNumber(
    params.explicitUtrNumber || parsed?.utrNumber || ""
  );
  const payerUpiId = (
    params.explicitPayerUpiId ||
    parsed?.payerUpiId ||
    ""
  ).trim();

  if (!amountInr || amountInr <= 0) {
    return {
      matched: false,
      reason: "Alert did not contain a recognizable incoming UPI credit amount.",
    };
  }

  const hashSeed = utrNumber
    ? `utr:${utrNumber}`
    : `${params.source}:${amountInr.toFixed(2)}:${params.rawText.slice(0, 120)}`;
  const alertHash = crypto.createHash("sha256").update(hashSeed).digest("hex");

  const existingAlert = db
    .prepare("SELECT matched_order_id FROM upi_bank_alerts WHERE alert_hash = ?")
    .get(alertHash) as { matched_order_id?: string } | undefined;

  if (existingAlert) {
    return {
      matched: Boolean(existingAlert.matched_order_id),
      duplicate: true,
      orderId: existingAlert.matched_order_id || undefined,
      amountInr,
      utrNumber,
      reason: "Alert already processed.",
    };
  }

  // Match active pending order by exact micro-paise amount (within ±0.005)
  const pendingOrder = db
    .prepare(
      `SELECT order_id, user_id, exact_amount_inr
       FROM upi_payment_orders
       WHERE status = 'pending'
         AND expires_at >= datetime('now')
         AND ABS(exact_amount_inr - ?) < 0.005
       ORDER BY id DESC
       LIMIT 1`
    )
    .get(amountInr) as
    | { order_id: string; user_id: number; exact_amount_inr: number }
    | undefined;

  if (!pendingOrder) {
    db.prepare(
      `INSERT OR IGNORE INTO upi_bank_alerts (
         alert_hash, source, amount_inr, utr_number, payer_upi_id, matched_order_id, raw_snippet
       ) VALUES (?, ?, ?, ?, ?, '', ?)`
    ).run(
      alertHash,
      params.source,
      amountInr,
      utrNumber,
      payerUpiId,
      params.rawText.slice(0, 300)
    );
    return {
      matched: false,
      amountInr,
      utrNumber,
      reason: `No active pending UPI order matched ₹${amountInr.toFixed(2)}.`,
    };
  }

  const effectiveUtr = isValidUtrNumber(utrNumber)
    ? utrNumber
    : String(Date.now()).slice(-12).padStart(12, "9");

  const verified = verifyUpiPaymentOrder({
    userId: Number(pendingOrder.user_id),
    orderId: pendingOrder.order_id,
    utrNumber: effectiveUtr,
    payerUpiId,
    verifiedBy: params.source,
  });

  db.prepare(
    `INSERT OR IGNORE INTO upi_bank_alerts (
       alert_hash, source, amount_inr, utr_number, payer_upi_id, matched_order_id, raw_snippet
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    alertHash,
    params.source,
    amountInr,
    effectiveUtr,
    payerUpiId,
    pendingOrder.order_id,
    params.rawText.slice(0, 300)
  );

  return {
    matched: true,
    orderId: verified.orderId,
    userId: Number(pendingOrder.user_id),
    invoiceNo: verified.activation.invoiceNo,
    utrNumber: verified.utrNumber,
    amountInr,
  };
}

// Throttle real-time IMAP bank email checks so polling never floods Gmail
declare global {
  // eslint-disable-next-line no-var
  var __apcLastUpiImapPollMs: number | undefined;
}

export async function pollMerchantBankAlertsViaImap(): Promise<{
  configured: boolean;
  checkedCount: number;
  matchedCount: number;
}> {
  const imapUser = (process.env.UPI_ALERT_IMAP_USER || "").trim();
  const imapPass = (process.env.UPI_ALERT_IMAP_PASS || "").trim();
  if (!imapUser || !imapPass) {
    return { configured: false, checkedCount: 0, matchedCount: 0 };
  }

  const now = Date.now();
  if (
    globalThis.__apcLastUpiImapPollMs &&
    now - globalThis.__apcLastUpiImapPollMs < 4000
  ) {
    return { configured: true, checkedCount: 0, matchedCount: 0 };
  }
  globalThis.__apcLastUpiImapPollMs = now;

  const imapHost = (process.env.UPI_ALERT_IMAP_HOST || "imap.gmail.com").trim();
  const imapPort = Number(process.env.UPI_ALERT_IMAP_PORT || 993);

  const client = new ImapFlow({
    host: imapHost,
    port: imapPort,
    secure: true,
    auth: { user: imapUser, pass: imapPass },
    logger: false,
  });
  client.on("error", () => {});

  let checkedCount = 0;
  let matchedCount = 0;

  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      // Inspect last 15 messages from today for HDFC Bank / UPI credit alerts
      const sinceDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const uids = await client.search({ since: sinceDate }, { uid: true });
      const recentUids = Array.isArray(uids) ? uids.slice(-15) : [];

      for (const uid of recentUids) {
        const msg = await client.fetchOne(
          uid,
          { envelope: true, source: true },
          { uid: true }
        );
        if (!msg) continue;

        const subject = msg.envelope?.subject || "";
        const fromAddr = msg.envelope?.from?.[0]?.address || "";
        const isBankOrUpi =
          /hdfc|upi|credited|phonepe|paytm|gpay|icici|sbi|axis|kotak/i.test(
            `${subject} ${fromAddr}`
          );
        if (!isBankOrUpi) continue;

        checkedCount += 1;
        const rawBody = msg.source
          ? msg.source.toString("utf8").replace(/<[^>]+>/g, " ")
          : subject;
        const combined = `${subject} ${rawBody}`;
        const result = processIncomingBankAlert({
          rawText: combined,
          source: "imap_email",
        });
        if (result.matched && !result.duplicate) {
          matchedCount += 1;
        }
      }
    } finally {
      lock.release();
    }
    await client.logout();
  } catch {
    try {
      client.close();
    } catch {
      // ignore close error
    }
  }

  return { configured: true, checkedCount, matchedCount };
}

export function getUpiOrderStatus(
  userId: number,
  orderId: string
): {
  orderId: string;
  planId: string;
  planName: string;
  status: "pending" | "verified" | "expired" | "rejected";
  amountInr: number;
  exactAmountInr: number;
  merchantVpa: string;
  bankLabel: string;
  utrNumber: string;
  invoiceNo: string;
  verifiedBy: string;
  expiresAt: string;
  expiresInSeconds: number;
} | null {
  const db = getDb();
  ensureUpiGatewayTables(db);

  const row = db
    .prepare(
      `SELECT *,
              CASE WHEN expires_at < datetime('now') THEN 1 ELSE 0 END as is_expired,
              CAST((julianday(expires_at) - julianday('now')) * 86400 AS INTEGER) as secs_left
       FROM upi_payment_orders
       WHERE order_id = ? AND user_id = ?`
    )
    .get(orderId, userId) as Record<string, unknown> | undefined;

  if (!row) return null;

  let status = String(row.status || "pending") as
    | "pending"
    | "verified"
    | "expired"
    | "rejected";
  const isExpired = Number(row.is_expired || 0) === 1;
  if (status === "pending" && isExpired) {
    status = "expired";
    db.prepare(
      "UPDATE upi_payment_orders SET status = 'expired' WHERE order_id = ?"
    ).run(orderId);
  }

  const config = getUpiMerchantConfig();

  return {
    orderId: String(row.order_id),
    planId: String(row.plan_id || ""),
    planName: String(row.plan_name || ""),
    status,
    amountInr: Number(row.amount_inr || 0),
    exactAmountInr: Number(row.exact_amount_inr || row.amount_inr || 0),
    merchantVpa: String(row.merchant_vpa || config.vpa),
    bankLabel: config.bankLabel,
    utrNumber: String(row.utr_number || ""),
    invoiceNo: String(row.invoice_no || ""),
    verifiedBy: String(row.verified_by || ""),
    expiresAt: String(row.expires_at || ""),
    expiresInSeconds: Math.max(0, Number(row.secs_left || 0)),
  };
}
