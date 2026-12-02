"use strict";

const fs = require("node:fs");
const path = require("node:path");

function ensureSmtpDoubleState() {
  if (!globalThis.__apcTestDoubles) {
    globalThis.__apcTestDoubles = {};
  }
  if (!globalThis.__apcTestDoubles.smtp) {
    globalThis.__apcTestDoubles.smtp = {
      mode: "succeed", // "succeed" | "auth_error" | "timeout_587_succeed_465" | "timeout_both" | "partial_fail" | "custom"
      failingRecipients: new Set(),
      failureMessages: new Map(),
      customHandler: null,
      sentEmails: [],
      attempts: [],
      realCalls: 0,
      seq: 0,
    };
  }
  return globalThis.__apcTestDoubles.smtp;
}

function resetSmtpDouble() {
  const state = ensureSmtpDoubleState();
  state.mode = "succeed";
  state.failingRecipients = new Set();
  state.failureMessages = new Map();
  state.customHandler = null;
  state.sentEmails = [];
  state.attempts = [];
  state.realCalls = 0;
  state.seq = 0;
  return state;
}

function parseAttachments(rawAttachments) {
  if (!Array.isArray(rawAttachments)) return [];
  return rawAttachments.map((att) => {
    let contentBuffer = Buffer.alloc(0);
    if (Buffer.isBuffer(att && att.content)) {
      contentBuffer = att.content;
    } else if (typeof (att && att.content) === "string") {
      contentBuffer = Buffer.from(att.content, "utf8");
    } else if (att && att.path && fs.existsSync(att.path)) {
      contentBuffer = fs.readFileSync(att.path);
    }
    return {
      filename: String((att && att.filename) || (att && att.path ? path.basename(att.path) : "")),
      contentType: String((att && att.contentType) || "application/octet-stream"),
      path: att && att.path ? String(att.path) : undefined,
      size: contentBuffer.byteLength,
      contentBuffer,
    };
  });
}

function createTransport(transportOpts) {
  const state = ensureSmtpDoubleState();

  return {
    async verify() {
      state.attempts.push({
        type: "verify",
        host: transportOpts && transportOpts.host,
        port: transportOpts && transportOpts.port,
        secure: Boolean(transportOpts && transportOpts.secure),
        user: transportOpts && transportOpts.auth && transportOpts.auth.user,
      });
      if (state.mode === "auth_error") {
        throw new Error("Invalid login: 535-5.7.8 Username and Password not accepted");
      }
      if (state.mode === "timeout_both") {
        throw Object.assign(new Error("connect ETIMEDOUT"), { code: "ETIMEDOUT" });
      }
      return true;
    },

    async sendMail(mailOptions) {
      const port = Number((transportOpts && transportOpts.port) || 587);
      const toAddr = String((mailOptions && mailOptions.to) || "").trim();
      const toLower = toAddr.toLowerCase();

      state.attempts.push({
        type: "sendMail",
        host: transportOpts && transportOpts.host,
        port,
        secure: Boolean(transportOpts && transportOpts.secure),
        user: transportOpts && transportOpts.auth && transportOpts.auth.user,
        to: toAddr,
      });

      if (state.mode === "custom" && typeof state.customHandler === "function") {
        const customRes = await state.customHandler(transportOpts, mailOptions);
        if (customRes && customRes.throwError) {
          throw customRes.throwError;
        }
      } else if (state.mode === "auth_error") {
        throw new Error("Invalid login: 535-5.7.8 Username and Password not accepted");
      } else if (state.mode === "timeout_587_succeed_465" && port === 587) {
        throw Object.assign(new Error("connect ETIMEDOUT smtp.gmail.com:587"), { code: "ETIMEDOUT" });
      } else if (state.mode === "timeout_both") {
        throw Object.assign(new Error(`connect ETIMEDOUT smtp.gmail.com:${port}`), {
          code: "ETIMEDOUT",
        });
      } else if (state.mode === "partial_fail") {
        const failing =
          state.failingRecipients instanceof Set
            ? state.failingRecipients.has(toLower)
            : Array.isArray(state.failingRecipients) &&
              state.failingRecipients.some((r) => String(r).toLowerCase() === toLower);
        if (failing) {
          const msg =
            (state.failureMessages && state.failureMessages.get && state.failureMessages.get(toLower)) ||
            `550 5.1.1 Mailbox unavailable for ${toAddr}`;
          throw new Error(msg);
        }
      }

      state.seq += 1;
      const messageId = `<mock-smtp-${state.seq}@test.applypulse.local>`;
      const parsedAttachments = parseAttachments(mailOptions && mailOptions.attachments);

      state.sentEmails.push({
        transportOpts: {
          host: transportOpts && transportOpts.host,
          port,
          secure: Boolean(transportOpts && transportOpts.secure),
          user: transportOpts && transportOpts.auth && transportOpts.auth.user,
        },
        from: String((mailOptions && mailOptions.from) || ""),
        to: toAddr,
        replyTo: String((mailOptions && mailOptions.replyTo) || ""),
        subject: String((mailOptions && mailOptions.subject) || ""),
        text: String((mailOptions && mailOptions.text) || ""),
        inReplyTo: mailOptions && mailOptions.inReplyTo ? String(mailOptions.inReplyTo) : undefined,
        references: mailOptions && mailOptions.references ? String(mailOptions.references) : undefined,
        attachments: parsedAttachments,
        messageId,
      });

      return {
        messageId,
        accepted: [toAddr],
        rejected: [],
        response: "250 2.0.0 OK mock",
      };
    },
  };
}

module.exports = {
  createTransport,
  ensureSmtpDoubleState,
  resetSmtpDouble,
  default: {
    createTransport,
  },
};
