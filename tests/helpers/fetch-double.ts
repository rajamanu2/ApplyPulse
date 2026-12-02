export interface ParsedMimeAttachment {
  filename: string;
  contentType: string;
  transferEncoding: string;
  rawBase64Lines: string[];
  content: Buffer;
}

export interface RecordedGmailSendRequest {
  authorization: string;
  rawBase64Url: string;
  rawMime: string;
  headers: Record<string, string>;
  textBody: string;
  textTransferEncoding: string;
  attachments: ParsedMimeAttachment[];
  messageId: string;
}

export interface GmailRestFixtureMessage {
  id: string;
  threadId?: string;
  from: string;
  subject: string;
  date?: string;
  messageIdHeader?: string;
  snippet: string;
}

export interface FetchDoubleState {
  oauthTokenMode: "succeed" | "fail_400" | "fail_401";
  oauthTokenRequests: Array<{ url: string; params: Record<string, string> }>;
  oauthUserInfo: { sub: string; email: string; name: string };
  gmailSendMode: "succeed" | "fail_401" | "fail_403" | "fail_429" | "fail_500";
  gmailSendErrorText: string;
  gmailSentRequests: RecordedGmailSendRequest[];
  gmailRestInbox: GmailRestFixtureMessage[];
  careerPages: Map<string, { status: number; html: string }>;
  unmockedRequests: string[];
  realCalls: number;
  seq: number;
}

interface GlobalWithDoubles {
  __apcTestDoubles?: {
    fetch?: FetchDoubleState;
  };
}

const OFFLINE_JOB_FEED_HOSTS = new Set([
  "remotive.com",
  "www.arbeitnow.com",
  "remoteok.com",
  "jobicy.com",
  "himalayas.app",
  "www.themuse.com",
  "weworkremotely.com",
  "www.workingnomads.com",
  "www.python.org",
  "hacker-news.firebaseio.com",
  "boards-api.greenhouse.io",
  "api.ashbyhq.com",
  "api.lever.co",
  "api.smartrecruiters.com",
  "germantechjobs.de",
  "swissdevjobs.ch",
  "www.linkedin.com",
  "linkedin.com",
  "devpost.com",
  "mlh.io",
  "codeforces.com",
  "hackathons.hackclub.com",
  "clist.by",
  "unstop.com",
]);

function parseMimeHeadersBlock(headerBlock: string): Record<string, string> {
  const headers: Record<string, string> = {};
  const unfolded = headerBlock.replace(/\r?\n[ \t]+/g, " ");
  for (const line of unfolded.split(/\r?\n/)) {
    const colonIdx = line.indexOf(":");
    if (colonIdx > 0) {
      const key = line.slice(0, colonIdx).trim().toLowerCase();
      const val = line.slice(colonIdx + 1).trim();
      headers[key] = val;
    }
  }
  return headers;
}

function decodeQuotedPrintableUtf8(raw: string): string {
  const unfolded = raw.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  let i = 0;
  while (i < unfolded.length) {
    if (
      unfolded[i] === "=" &&
      i + 2 < unfolded.length &&
      /^[0-9A-Fa-f]{2}$/.test(unfolded.slice(i + 1, i + 3))
    ) {
      bytes.push(parseInt(unfolded.slice(i + 1, i + 3), 16));
      i += 3;
    } else {
      const cp = unfolded.codePointAt(i)!;
      const ch = String.fromCodePoint(cp);
      for (const b of Buffer.from(ch, "utf8")) {
        bytes.push(b);
      }
      i += ch.length;
    }
  }
  return Buffer.from(bytes).toString("utf8");
}

function parseRawMimeMessage(rawMime: string): {
  headers: Record<string, string>;
  textBody: string;
  textTransferEncoding: string;
  attachments: ParsedMimeAttachment[];
} {
  const sepIdx = rawMime.indexOf("\r\n\r\n");
  const headerBlock = sepIdx >= 0 ? rawMime.slice(0, sepIdx) : rawMime;
  const bodyBlock = sepIdx >= 0 ? rawMime.slice(sepIdx + 4) : "";
  const headers = parseMimeHeadersBlock(headerBlock);
  const contentType = headers["content-type"] || "";
  const boundaryMatch = contentType.match(/boundary="?([^";\r\n]+)"?/i);

  let textBody = "";
  let textTransferEncoding = headers["content-transfer-encoding"] || "";
  const attachments: ParsedMimeAttachment[] = [];

  if (!boundaryMatch) {
    if (/base64/i.test(textTransferEncoding)) {
      textBody = Buffer.from(bodyBlock.replace(/\s+/g, ""), "base64").toString("utf8");
    } else if (/quoted-printable/i.test(textTransferEncoding)) {
      textBody = decodeQuotedPrintableUtf8(bodyBlock);
    } else {
      textBody = bodyBlock;
    }
    return { headers, textBody, textTransferEncoding, attachments };
  }

  const boundary = boundaryMatch[1];
  const rawParts = bodyBlock.split(`--${boundary}`);
  for (const part of rawParts) {
    const trimmed = part.trim();
    if (!trimmed || trimmed === "--") continue;

    const cleanPart = part.replace(/^\r?\n/, "").replace(/\r?\n$/, "");
    const partSep = cleanPart.indexOf("\r\n\r\n");
    if (partSep < 0) continue;

    const partHeaderBlock = cleanPart.slice(0, partSep);
    const partBody = cleanPart.slice(partSep + 4);
    const partHeaders = parseMimeHeadersBlock(partHeaderBlock);
    const partCt = partHeaders["content-type"] || "";
    const partCd = partHeaders["content-disposition"] || "";
    const partCte = partHeaders["content-transfer-encoding"] || "";

    if (/attachment/i.test(partCd) || /name="/i.test(partCt)) {
      const fnMatch =
        partCd.match(/filename="?([^";\r\n]+)"?/i) ||
        partCt.match(/name="?([^";\r\n]+)"?/i);
      const filename = fnMatch ? fnMatch[1] : "attachment.bin";
      const lines = partBody.split(/\r?\n/).filter((l) => l.length > 0);
      const cleanB64 = partBody.replace(/\s+/g, "");
      const content = /base64/i.test(partCte)
        ? Buffer.from(cleanB64, "base64")
        : Buffer.from(partBody, "utf8");
      attachments.push({
        filename,
        contentType: partCt.split(";")[0].trim(),
        transferEncoding: partCte,
        rawBase64Lines: lines,
        content,
      });
    } else if (/text\/plain/i.test(partCt) || !textBody) {
      textTransferEncoding = partCte;
      if (/base64/i.test(partCte)) {
        textBody = Buffer.from(partBody.replace(/\s+/g, ""), "base64").toString("utf8");
      } else if (/quoted-printable/i.test(partCte)) {
        textBody = decodeQuotedPrintableUtf8(partBody);
      } else {
        textBody = partBody;
      }
    }
  }

  return { headers, textBody, textTransferEncoding, attachments };
}

export function ensureFetchDoubleState(): FetchDoubleState {
  const g = globalThis as unknown as GlobalWithDoubles;
  if (!g.__apcTestDoubles) {
    g.__apcTestDoubles = {};
  }
  if (!g.__apcTestDoubles.fetch) {
    g.__apcTestDoubles.fetch = {
      oauthTokenMode: "succeed",
      oauthTokenRequests: [],
      oauthUserInfo: {
        sub: "google-sub-test-001",
        email: "student.oauth@gmail.com",
        name: "Test Student",
      },
      gmailSendMode: "succeed",
      gmailSendErrorText: "Simulated Gmail API failure",
      gmailSentRequests: [],
      gmailRestInbox: [],
      careerPages: new Map(),
      unmockedRequests: [],
      realCalls: 0,
      seq: 0,
    };
  }
  return g.__apcTestDoubles.fetch;
}

export function resetFetchDouble(): FetchDoubleState {
  const state = ensureFetchDoubleState();
  state.oauthTokenMode = "succeed";
  state.oauthTokenRequests = [];
  state.oauthUserInfo = {
    sub: "google-sub-test-001",
    email: "student.oauth@gmail.com",
    name: "Test Student",
  };
  state.gmailSendMode = "succeed";
  state.gmailSendErrorText = "Simulated Gmail API failure";
  state.gmailSentRequests = [];
  state.gmailRestInbox = [];
  state.careerPages = new Map();
  state.unmockedRequests = [];
  state.realCalls = 0;
  state.seq = 0;
  return state;
}

export function installFetchDouble(): () => void {
  const prevFetch = globalThis.fetch;
  ensureFetchDoubleState();

  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const state = ensureFetchDoubleState();
    const urlStr =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();

    // 1. Google OAuth token exchange / refresh
    if (host === "oauth2.googleapis.com" && parsed.pathname === "/token") {
      const rawBody =
        typeof init?.body === "string"
          ? init.body
          : init?.body instanceof URLSearchParams
            ? init.body.toString()
            : "";
      const paramsObj: Record<string, string> = {};
      for (const [k, v] of new URLSearchParams(rawBody).entries()) {
        paramsObj[k] = v;
      }
      state.oauthTokenRequests.push({ url: urlStr, params: paramsObj });

      if (state.oauthTokenMode === "fail_400") {
        return new Response(JSON.stringify({ error: "invalid_grant" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (state.oauthTokenMode === "fail_401") {
        return new Response(JSON.stringify({ error: "unauthorized_client" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          access_token: `mock-access-token-${state.oauthTokenRequests.length}`,
          expires_in: 3600,
          token_type: "Bearer",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    // 2. Google OAuth userinfo
    if (host === "www.googleapis.com" && parsed.pathname === "/oauth2/v3/userinfo") {
      return new Response(JSON.stringify(state.oauthUserInfo), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // 3. Gmail REST API Send
    if (host === "gmail.googleapis.com" && parsed.pathname === "/gmail/v1/users/me/messages/send") {
      const headerBag = new Headers(init?.headers);
      const authHeader = headerBag.get("authorization") || "";
      if (!authHeader.startsWith("Bearer ") || authHeader.slice(7).trim().length === 0) {
        return new Response(
          JSON.stringify({
            error: {
              code: 401,
              message:
                "Request is missing required authentication credential. Expected OAuth 2 access token.",
              status: "UNAUTHENTICATED",
            },
          }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        );
      }

      if (state.gmailSendMode !== "succeed") {
        const statusCode =
          state.gmailSendMode === "fail_401"
            ? 401
            : state.gmailSendMode === "fail_403"
              ? 403
              : state.gmailSendMode === "fail_429"
                ? 429
                : 500;
        return new Response(
          JSON.stringify({ error: { code: statusCode, message: state.gmailSendErrorText } }),
          { status: statusCode, headers: { "Content-Type": "application/json" } }
        );
      }

      const bodyStr = typeof init?.body === "string" ? init.body : "{}";
      const parsedBody = JSON.parse(bodyStr) as { raw?: string };
      const rawBase64Url = String(parsedBody.raw || "");
      const rawMime = Buffer.from(rawBase64Url, "base64url").toString("utf8");
      const mime = parseRawMimeMessage(rawMime);

      state.seq += 1;
      const messageId = `gmail-msg-mock-${state.seq}`;
      state.gmailSentRequests.push({
        authorization: authHeader,
        rawBase64Url,
        rawMime,
        headers: mime.headers,
        textBody: mime.textBody,
        textTransferEncoding: mime.textTransferEncoding,
        attachments: mime.attachments,
        messageId,
      });

      return new Response(JSON.stringify({ id: messageId, threadId: `thread-${state.seq}` }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // 4. Gmail REST API List / Detail
    if (host === "gmail.googleapis.com" && parsed.pathname.startsWith("/gmail/v1/users/me/messages")) {
      if (parsed.pathname === "/gmail/v1/users/me/messages") {
        return new Response(
          JSON.stringify({
            messages: state.gmailRestInbox.map((m) => ({
              id: m.id,
              threadId: m.threadId || `thr-${m.id}`,
            })),
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      const msgId = parsed.pathname.split("/").pop() || "";
      const found = state.gmailRestInbox.find((m) => m.id === msgId);
      if (!found) {
        return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
      }
      return new Response(
        JSON.stringify({
          id: found.id,
          snippet: found.snippet,
          internalDate: String(Date.now()),
          payload: {
            headers: [
              { name: "From", value: found.from },
              { name: "Subject", value: found.subject },
              { name: "Date", value: found.date || new Date().toUTCString() },
              { name: "Message-ID", value: found.messageIdHeader || `<${found.id}@gmail.test>` },
            ],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    // 5. Controlled Career Pages (https://careers.test/*)
    if (host === "careers.test") {
      const route =
        state.careerPages.get(urlStr) ||
        state.careerPages.get(parsed.pathname) ||
        { status: 200, html: "<html><body><h1>Careers</h1><p>Apply via portal.</p></body></html>" };
      return new Response(route.html, {
        status: route.status,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    // 6. Known offline job-feed / hackathon / LinkedIn public hosts (return harmless empty offline responses)
    if (OFFLINE_JOB_FEED_HOSTS.has(host)) {
      if (host.includes("linkedin.com")) {
        return new Response("", { status: 404 });
      }
      return new Response(JSON.stringify({ jobs: [], results: [], content: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // 7. Fail-closed safety gate for ANY unmocked URL
    state.unmockedRequests.push(urlStr);
    throw new Error(`[TEST SAFETY] Blocked real outbound fetch to: ${urlStr}`);
  };

  return () => {
    globalThis.fetch = prevFetch;
  };
}
