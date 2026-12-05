import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import type { DatabaseSync } from "node:sqlite";
import type * as FetchDoubleMod from "./fetch-double";

const require = createRequire(import.meta.url);
const { createJiti } = require("jiti") as typeof import("jiti");
const localJiti = createJiti(import.meta.url, { interopDefault: true });
const {
  installFetchDouble,
  resetFetchDouble,
} = localJiti("./fetch-double") as typeof FetchDoubleMod;
type FetchDoubleState = FetchDoubleMod.FetchDoubleState;
const headersShim = require("./next-headers-shim.cjs") as {
  createCookieJar: (initial?: Record<string, string>) => Map<string, string>;
  runWithRequestContext: <T>(
    ctx: { cookies: Map<string, string>; headers?: Headers | Record<string, string> },
    fn: () => T
  ) => T;
};
const nodemailerShim = require("./nodemailer-shim.cjs") as {
  ensureSmtpDoubleState: () => SmtpDoubleState;
  resetSmtpDouble: () => SmtpDoubleState;
};
const imapflowShim = require("./imapflow-shim.cjs") as {
  ensureImapDoubleState: () => ImapDoubleState;
  resetImapDouble: () => ImapDoubleState;
};

export const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
export const SEED_DB_PATH = path.join(REPO_ROOT, "seed", "portal.seed.db");

export interface SmtpAttachmentRecord {
  filename: string;
  contentType: string;
  path?: string;
  size: number;
  contentBuffer: Buffer;
}

export interface SmtpSentEmailRecord {
  transportOpts: { host?: string; port: number; secure: boolean; user?: string };
  from: string;
  to: string;
  replyTo: string;
  subject: string;
  text: string;
  inReplyTo?: string;
  references?: string;
  attachments: SmtpAttachmentRecord[];
  messageId: string;
}

export interface SmtpDoubleState {
  mode:
    | "succeed"
    | "auth_error"
    | "timeout_587_succeed_465"
    | "timeout_both"
    | "partial_fail"
    | "custom";
  failingRecipients: Set<string>;
  failureMessages: Map<string, string>;
  customHandler: ((transportOpts: unknown, mailOptions: unknown) => unknown) | null;
  sentEmails: SmtpSentEmailRecord[];
  attempts: Array<{ type: string; host?: string; port?: number; secure?: boolean; user?: string; to?: string }>;
  realCalls: number;
  seq: number;
}

export interface ImapFixtureMessage {
  uid: number;
  envelope: {
    from: Array<{ address: string; name?: string }>;
    subject: string;
    date?: Date | string;
    messageId?: string;
  };
  source: Buffer | string;
}

export interface ImapDoubleState {
  mode: "succeed" | "auth_error" | "timeout" | "imap_disabled";
  uidNext: number;
  mailboxes: string[];
  messages: ImapFixtureMessage[];
  connections: Array<{ host?: string; port?: number; user?: string }>;
  realCalls: number;
}

export type CookieJar = Map<string, string>;

let ipSeq = 1;
function nextTestIp(): string {
  ipSeq += 1;
  const third = Math.floor(ipSeq / 250) % 250;
  const fourth = (ipSeq % 250) + 1;
  return `10.77.${third}.${fourth}`;
}

export function clearApcGlobals(): void {
  const g = globalThis as Record<string, unknown>;
  const existingDb = g.__apcPortalDb as { close?: () => void } | undefined;
  if (existingDb && typeof existingDb.close === "function") {
    try {
      existingDb.close();
    } catch {
      // Ignore already closed DB
    }
  }
  for (const key of Object.keys(g)) {
    if (key.startsWith("__apc") && key !== "__apcTestHeaderAls" && key !== "__apcTestDoubles") {
      delete g[key];
    }
  }
}

export function buildMinimalPdfBuffer(lines?: string[]): Buffer {
  const textLines =
    lines && lines.length > 0
      ? lines
      : [
          "Candidate Resume - Full Stack Software Engineer",
          "Skills: TypeScript, React, Next.js, Node.js, PostgreSQL, AWS",
          "Experience: Built scalable cloud APIs and automated CI/CD pipelines.",
        ];

  const escapePdfStr = (s: string) =>
    s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

  const commands: string[] = ["BT", "/F1 12 Tf", "72 720 Td"];
  textLines.forEach((line, idx) => {
    if (idx > 0) commands.push("0 -16 Td");
    commands.push(`(${escapePdfStr(line)}) Tj`);
  });
  commands.push("ET");
  const streamContent = commands.join("\n") + "\n";

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, "latin1")} >>\nstream\n${streamContent}endstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n", "latin1")];
  let offset = chunks[0].byteLength;
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(offset);
    const buf = Buffer.from(obj, "latin1");
    chunks.push(buf);
    offset += buf.byteLength;
  }

  const xrefStart = offset;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i <= objects.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  xrefLines.push(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  );
  chunks.push(Buffer.from(xrefLines.join(""), "latin1"));
  return Buffer.concat(chunks);
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function buildMinimalDocxBuffer(lines?: string[]): Buffer {
  const textLines =
    lines && lines.length > 0
      ? lines
      : [
          "Candidate Resume - Full Stack Software Engineer",
          "Skills: TypeScript, React, Next.js, Node.js, PostgreSQL, AWS",
          "Experience: Built scalable cloud APIs and automated CI/CD pipelines.",
        ];

  const escapeXml = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");

  const paragraphs = textLines
    .map((ln) => `<w:p><w:r><w:t>${escapeXml(ln)}</w:t></w:r></w:p>`)
    .join("");
  const documentXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}</w:body></w:document>`;

  const entryName = Buffer.from("word/document.xml", "utf8");
  const uncompressed = Buffer.from(documentXml, "utf8");
  const compressed = zlib.deflateRawSync(uncompressed);
  const checksum = crc32(uncompressed);

  const localHeader = Buffer.alloc(30 + entryName.length);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(0, 6);
  localHeader.writeUInt16LE(8, 8);
  localHeader.writeUInt16LE(0, 10);
  localHeader.writeUInt16LE(0, 12);
  localHeader.writeUInt32LE(checksum, 14);
  localHeader.writeUInt32LE(compressed.length, 18);
  localHeader.writeUInt32LE(uncompressed.length, 22);
  localHeader.writeUInt16LE(entryName.length, 26);
  localHeader.writeUInt16LE(0, 28);
  entryName.copy(localHeader, 30);

  const cdOffset = localHeader.length + compressed.length;
  const centralDir = Buffer.alloc(46 + entryName.length);
  centralDir.writeUInt32LE(0x02014b50, 0);
  centralDir.writeUInt16LE(20, 4);
  centralDir.writeUInt16LE(20, 6);
  centralDir.writeUInt16LE(0, 8);
  centralDir.writeUInt16LE(8, 10);
  centralDir.writeUInt16LE(0, 12);
  centralDir.writeUInt16LE(0, 14);
  centralDir.writeUInt32LE(checksum, 16);
  centralDir.writeUInt32LE(compressed.length, 20);
  centralDir.writeUInt32LE(uncompressed.length, 24);
  centralDir.writeUInt16LE(entryName.length, 28);
  centralDir.writeUInt16LE(0, 30);
  centralDir.writeUInt16LE(0, 32);
  centralDir.writeUInt16LE(0, 34);
  centralDir.writeUInt16LE(0, 36);
  centralDir.writeUInt32LE(0, 38);
  centralDir.writeUInt32LE(0, 42);
  entryName.copy(centralDir, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([localHeader, compressed, centralDir, eocd]);
}

export interface TestRuntimeOptions {
  useSeedDb?: boolean;
  isServerless?: boolean;
  preserveEnv?: Record<string, string | undefined>;
}

export class PortalTestRuntime {
  public readonly dataDir: string;
  public readonly smtp: SmtpDoubleState;
  public readonly imap: ImapDoubleState;
  public readonly fetchState: FetchDoubleState;
  private jitiLoader: ReturnType<typeof createJiti>;
  private restoreFetch: (() => void) | null = null;
  private prevEnv: Record<string, string | undefined> = {};

  constructor(options: TestRuntimeOptions = {}) {
    clearApcGlobals();
    this.dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "apc-e2e-"));

    const envKeys = [
      "DATA_DIR",
      "VERCEL",
      "AWS_LAMBDA_FUNCTION_NAME",
      "SMTP_HOST",
      "SMTP_PORT",
      "SMTP_USER",
      "SMTP_PASS",
      "SMTP_FROM_NAME",
      "GOOGLE_CLIENT_ID",
      "GOOGLE_CLIENT_SECRET",
    ];
    for (const k of envKeys) {
      this.prevEnv[k] = process.env[k];
    }

    process.env.DATA_DIR = this.dataDir;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.SMTP_FROM_NAME;
    process.env.GOOGLE_CLIENT_ID = "test-google-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";

    if (options.isServerless) {
      process.env.VERCEL = "1";
    } else {
      delete process.env.VERCEL;
      delete process.env.AWS_LAMBDA_FUNCTION_NAME;
    }

    if (options.preserveEnv) {
      for (const [k, v] of Object.entries(options.preserveEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }

    if (options.useSeedDb && fs.existsSync(SEED_DB_PATH)) {
      fs.copyFileSync(SEED_DB_PATH, path.join(this.dataDir, "portal.db"));
    }

    this.smtp = nodemailerShim.resetSmtpDouble();
    this.imap = imapflowShim.resetImapDouble();
    this.fetchState = resetFetchDouble();
    this.restoreFetch = installFetchDouble();

    this.jitiLoader = this.buildJitiLoader();
  }

  private buildJitiLoader() {
    return createJiti(path.join(REPO_ROOT, "package.json"), {
      moduleCache: false,
      interopDefault: true,
      alias: {
        "@": path.join(REPO_ROOT, "src"),
        "next/headers": path.join(REPO_ROOT, "tests", "helpers", "next-headers-shim.cjs"),
        nodemailer: path.join(REPO_ROOT, "tests", "helpers", "nodemailer-shim.cjs"),
        imapflow: path.join(REPO_ROOT, "tests", "helpers", "imapflow-shim.cjs"),
      },
    });
  }

  public async importMod<T>(specifier: string): Promise<T> {
    return (await this.jitiLoader.import(specifier)) as T;
  }

  public async getDb(): Promise<DatabaseSync> {
    const dbMod = await this.importMod<typeof import("@/lib/db")>("@/lib/db");
    return dbMod.getDb();
  }

  public createJar(initial?: Record<string, string>): CookieJar {
    return headersShim.createCookieJar(initial);
  }

  public withJar<T>(jar: CookieJar, fn: () => Promise<T> | T, reqHeaders?: Record<string, string>): Promise<T> {
    return Promise.resolve(
      headersShim.runWithRequestContext(
        {
          cookies: jar,
          headers: reqHeaders,
        },
        fn
      )
    );
  }

  public jsonRequest(
    urlPath: string,
    method: string,
    body?: unknown,
    extraHeaders?: Record<string, string>
  ): Request {
    const fullUrl = urlPath.startsWith("http") ? urlPath : `http://localhost${urlPath}`;
    const hdrs = new Headers(extraHeaders);
    if (!hdrs.has("x-forwarded-for")) {
      hdrs.set("x-forwarded-for", nextTestIp());
    }
    if (body !== undefined && !hdrs.has("content-type")) {
      hdrs.set("content-type", "application/json");
    }
    return new Request(fullUrl, {
      method,
      headers: hdrs,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  public async login(
    jar: CookieJar,
    email: string,
    password: string
  ): Promise<{ status: number; data: Record<string, unknown> }> {
    const loginRoute = await this.importMod<typeof import("@/app/api/auth/login/route")>(
      "@/app/api/auth/login/route"
    );
    const req = this.jsonRequest("/api/auth/login", "POST", { email, password });
    const res = await this.withJar(jar, () => loginRoute.POST(req));
    const data = (await res.json()) as Record<string, unknown>;
    return { status: res.status, data };
  }

  public async registerStudent(
    jar: CookieJar,
    input: {
      email: string;
      password: string;
      full_name: string;
      candidate_track?: "student_passout" | "working_professional";
      phone?: string;
      linkedin_url?: string;
      center?: string;
      college_branch?: string;
      graduation_year?: string;
      years_of_experience?: string;
      current_company?: string;
      current_designation?: string;
    }
  ): Promise<{ status: number; data: Record<string, unknown> }> {
    const registerRoute = await this.importMod<typeof import("@/app/api/auth/register/route")>(
      "@/app/api/auth/register/route"
    );
    const req = this.jsonRequest("/api/auth/register", "POST", input);
    const res = await this.withJar(jar, () => registerRoute.POST(req));
    const data = (await res.json()) as Record<string, unknown>;
    return { status: res.status, data };
  }

  public async uploadResume(
    jar: CookieJar,
    filename: string,
    buffer: Buffer,
    mimeType = "application/pdf"
  ): Promise<{ status: number; data: Record<string, unknown> }> {
    const resumeRoute = await this.importMod<typeof import("@/app/api/student/resume/route")>(
      "@/app/api/student/resume/route"
    );
    const formData = new FormData();
    const bytes = new Uint8Array(buffer.byteLength);
    bytes.set(buffer);
    formData.append("file", new File([bytes], filename, { type: mimeType }));
    const req = new Request("http://localhost/api/student/resume", {
      method: "POST",
      body: formData,
      headers: { "x-forwarded-for": nextTestIp() },
    });
    const res = await this.withJar(jar, () => resumeRoute.POST(req));
    const data = (await res.json()) as Record<string, unknown>;
    return { status: res.status, data };
  }

  public async seedControlledCatalog(opts?: {
    jobCount?: number;
    hrContacts?: Array<{
      company: string;
      primary_email: string;
      careers_url?: string;
      notes?: string;
    }>;
    includeCampusDrive?: boolean;
  }): Promise<{ jobIds: number[]; campusJobId: number | null; hrContactIds: number[] }> {
    const db = await this.getDb();
    db.exec("DELETE FROM applications; DELETE FROM jobs; DELETE FROM hr_contacts;");

    const count = Math.max(26, opts?.jobCount ?? 26);
    const insertJob = db.prepare(
      `INSERT INTO jobs (external_id, source, title, company, location, remote, salary, description, tags_json, apply_url, hr_email)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const jobIds: number[] = [];
    let campusJobId: number | null = null;

    for (let i = 1; i <= count; i++) {
      const isCampus = Boolean(opts?.includeCampusDrive && i === 1);
      const source = isCampus ? "campus_drive" : "greenhouse_live";
      const applyUrl = isCampus
        ? "https://careers.test/campus/drive-1"
        : `https://careers.test/jobs/role-${i}`;
      const res = insertJob.run(
        `test-job-${i}`,
        source,
        isCampus ? "Campus Drive Software Engineer" : `Full Stack Software Engineer ${i}`,
        `TestCorp ${i}`,
        "Bengaluru / Remote",
        1,
        "12 - 20 LPA",
        "TypeScript, React, Next.js, Node.js, PostgreSQL, AWS role",
        JSON.stringify(["TypeScript", "React", "Node.js", "PostgreSQL"]),
        applyUrl,
        ""
      );
      const jid = Number(res.lastInsertRowid);
      jobIds.push(jid);
      if (isCampus) campusJobId = jid;
    }

    const contacts =
      opts?.hrContacts && opts.hrContacts.length > 0
        ? opts.hrContacts
        : [
            {
              company: "Acme Cloud Systems",
              primary_email: "hr@acme-cloud.test",
              careers_url: "https://careers.test/acme",
              notes: "Hiring Full Stack TypeScript & React engineers",
            },
            {
              company: "Beta FinTech",
              primary_email: "talent@beta-fintech.test",
              careers_url: "https://careers.test/beta",
              notes: "Hiring Node.js & PostgreSQL engineers",
            },
          ];

    const insertHr = db.prepare(
      `INSERT INTO hr_contacts (company, company_type, location, primary_email, careers_url, email_type, notes, source)
       VALUES (?, 'Product', 'Bengaluru', ?, ?, 'HR / Careers', ?, 'test')`
    );
    const hrContactIds: number[] = [];
    for (const c of contacts) {
      const res = insertHr.run(
        c.company,
        c.primary_email,
        c.careers_url || "https://careers.test/company",
        c.notes || "Hiring Engineers"
      );
      hrContactIds.push(Number(res.lastInsertRowid));
    }

    return { jobIds, campusJobId, hrContactIds };
  }

  public async connectMockGoogleOAuth(
    userId: number,
    opts?: {
      accessToken?: string;
      refreshToken?: string;
      expiresAt?: number;
    }
  ): Promise<void> {
    const db = await this.getDb();
    const cryptoMod = await this.importMod<typeof import("@/lib/crypto")>("@/lib/crypto");
    const encAccess = cryptoMod.encryptSecret(opts?.accessToken ?? "mock-valid-access-token");
    const encRefresh = cryptoMod.encryptSecret(opts?.refreshToken ?? "mock-valid-refresh-token");
    const expiresAt = opts?.expiresAt ?? Date.now() + 3600_000;
    db.prepare("INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)").run(userId);
    db.prepare(
      `UPDATE student_profiles
       SET google_access_token = ?,
           google_refresh_token = ?,
           google_token_expires_at = ?,
           google_gmail_connected = 1,
           updated_at = datetime('now')
       WHERE user_id = ?`
    ).run(encAccess, encRefresh, expiresAt, userId);
  }

  public async connectMockSmtp(
    userId: number,
    opts?: {
      host?: string;
      port?: number;
      user?: string;
      pass?: string;
      verified?: number;
    }
  ): Promise<void> {
    const db = await this.getDb();
    const cryptoMod = await this.importMod<typeof import("@/lib/crypto")>("@/lib/crypto");
    const encPass = cryptoMod.encryptSecret(opts?.pass ?? "abcdefghijklmnop");
    db.prepare("INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)").run(userId);
    db.prepare(
      `UPDATE student_profiles
       SET smtp_host = ?,
           smtp_port = ?,
           smtp_user = ?,
           smtp_pass = ?,
           smtp_verified = ?,
           updated_at = datetime('now')
       WHERE user_id = ?`
    ).run(
      opts?.host ?? "smtp.gmail.com",
      opts?.port ?? 587,
      opts?.user ?? "student.sender@gmail.com",
      encPass,
      opts?.verified ?? 1,
      userId
    );
  }

  public reloadRuntimeKeepingDb(options?: { isServerless?: boolean }): void {
    clearApcGlobals();
    if (options?.isServerless !== undefined) {
      if (options.isServerless) process.env.VERCEL = "1";
      else delete process.env.VERCEL;
    }
    this.jitiLoader = this.buildJitiLoader();
  }

  public wipeForColdRestart(options?: { useSeedDb?: boolean; isServerless?: boolean }): void {
    clearApcGlobals();

    for (const fileName of ["portal.db", "portal.db-wal", "portal.db-shm"]) {
      const p = path.join(this.dataDir, fileName);
      if (fs.existsSync(p)) {
        fs.rmSync(p, { force: true });
      }
    }
    const resumesDir = path.join(this.dataDir, "resumes");
    if (fs.existsSync(resumesDir)) {
      fs.rmSync(resumesDir, { recursive: true, force: true });
    }

    if (options?.isServerless !== undefined) {
      if (options.isServerless) process.env.VERCEL = "1";
      else delete process.env.VERCEL;
    }

    if (options?.useSeedDb && fs.existsSync(SEED_DB_PATH)) {
      fs.copyFileSync(SEED_DB_PATH, path.join(this.dataDir, "portal.db"));
    }

    this.jitiLoader = this.buildJitiLoader();
  }

  public cleanup(): void {
    clearApcGlobals();
    if (this.restoreFetch) {
      this.restoreFetch();
      this.restoreFetch = null;
    }
    for (const [k, v] of Object.entries(this.prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    try {
      fs.rmSync(this.dataDir, { recursive: true, force: true });
    } catch {
      // Ignore Windows file lock cleanup race if any
    }
  }
}

export function assertNoRealNetworkCalls(runtime: PortalTestRuntime): void {
  if (runtime.smtp.realCalls !== 0) {
    throw new Error(`Expected smtp.realCalls === 0, got ${runtime.smtp.realCalls}`);
  }
  if (runtime.imap.realCalls !== 0) {
    throw new Error(`Expected imap.realCalls === 0, got ${runtime.imap.realCalls}`);
  }
  if (runtime.fetchState.realCalls !== 0) {
    throw new Error(`Expected fetch.realCalls === 0, got ${runtime.fetchState.realCalls}`);
  }
  if (runtime.fetchState.unmockedRequests.length > 0) {
    throw new Error(
      `Unexpected unmocked outbound fetch attempts: ${runtime.fetchState.unmockedRequests.join(", ")}`
    );
  }
}
