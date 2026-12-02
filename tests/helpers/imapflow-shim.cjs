"use strict";

function ensureImapDoubleState() {
  if (!globalThis.__apcTestDoubles) {
    globalThis.__apcTestDoubles = {};
  }
  if (!globalThis.__apcTestDoubles.imap) {
    globalThis.__apcTestDoubles.imap = {
      mode: "succeed", // "succeed" | "auth_error" | "timeout" | "imap_disabled"
      uidNext: 20,
      mailboxes: ["INBOX", "[Gmail]/All Mail"],
      messages: [],
      connections: [],
      realCalls: 0,
    };
  }
  return globalThis.__apcTestDoubles.imap;
}

function resetImapDouble() {
  const state = ensureImapDoubleState();
  state.mode = "succeed";
  state.uidNext = 20;
  state.mailboxes = ["INBOX", "[Gmail]/All Mail"];
  state.messages = [];
  state.connections = [];
  state.realCalls = 0;
  return state;
}

function matchUidRange(uid, range) {
  if (Array.isArray(range)) {
    return range.includes(uid);
  }
  if (typeof range === "string" && range.includes(":")) {
    const [startStr, endStr] = range.split(":");
    const start = Number(startStr) || 1;
    const end = endStr === "*" ? Number.POSITIVE_INFINITY : Number(endStr) || Number.POSITIVE_INFINITY;
    return uid >= start && uid <= end;
  }
  return true;
}

class ImapFlow {
  constructor(opts) {
    this.opts = opts || {};
    this._listeners = new Map();
    const state = ensureImapDoubleState();
    this.mailbox = { path: "INBOX", uidNext: state.uidNext };
  }

  on(event, listener) {
    if (!this._listeners.has(event)) {
      this._listeners.set(event, []);
    }
    this._listeners.get(event).push(listener);
    return this;
  }

  async connect() {
    const state = ensureImapDoubleState();
    state.connections.push({
      host: this.opts.host,
      port: this.opts.port,
      user: this.opts.auth && this.opts.auth.user,
    });
    if (state.mode === "auth_error") {
      throw Object.assign(new Error("AUTHENTICATIONFAILED Invalid credentials (Failure)"), {
        authenticationFailed: true,
        responseText: "Invalid credentials (Failure)",
      });
    }
    if (state.mode === "imap_disabled") {
      throw new Error("IMAP access is disabled for your account");
    }
    if (state.mode === "timeout") {
      throw Object.assign(new Error("connect ETIMEDOUT imap.gmail.com:993"), { code: "ETIMEDOUT" });
    }
  }

  async getMailboxLock(mailboxPath) {
    const state = ensureImapDoubleState();
    if (Array.isArray(state.mailboxes) && !state.mailboxes.includes(mailboxPath)) {
      throw new Error(`Mailbox doesn't exist: ${mailboxPath}`);
    }
    this.mailbox = { path: mailboxPath, uidNext: state.uidNext };
    return {
      release() {},
    };
  }

  async search(_query, _opts) {
    const state = ensureImapDoubleState();
    return state.messages.map((m) => Number(m.uid));
  }

  async *fetch(uidsOrRange, _query, _opts) {
    const state = ensureImapDoubleState();
    for (const msg of state.messages) {
      const uid = Number(msg.uid);
      if (!matchUidRange(uid, uidsOrRange)) continue;
      const source = Buffer.isBuffer(msg.source)
        ? msg.source
        : Buffer.from(String(msg.source || ""), "utf8");
      yield {
        uid,
        envelope: msg.envelope,
        source,
      };
    }
  }

  async logout() {
    return;
  }
}

module.exports = {
  ImapFlow,
  ensureImapDoubleState,
  resetImapDouble,
  default: {
    ImapFlow,
  },
};
