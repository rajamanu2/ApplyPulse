"use strict";

const PROFILE_KEY = "applypulse_profile_v1";
const RESUME_KEY = "applypulse_resume_v1";
const TAB_JOBS_KEY = "applypulse_tab_jobs_v1";
const PENDING_URL_JOB_KEY = "applypulse_pending_url_job_v1";

async function getTabJobs() {
  const res = await chrome.storage.local.get(TAB_JOBS_KEY);
  return res[TAB_JOBS_KEY] || {};
}

async function setTabJob(tabId, job) {
  const map = await getTabJobs();
  map[String(tabId)] = { ...job, openedAt: Date.now() };
  await chrome.storage.local.set({ [TAB_JOBS_KEY]: map });
}

async function removeTabJob(tabId) {
  const map = await getTabJobs();
  delete map[String(tabId)];
  await chrome.storage.local.set({ [TAB_JOBS_KEY]: map });
}

async function injectAndAutofillTab(tabId, jobOverride) {
  const stored = await chrome.storage.local.get([PROFILE_KEY, RESUME_KEY]);
  const baseProfile = stored[PROFILE_KEY] || {};
  const resume = stored[RESUME_KEY] || null;
  const payloadProfile = {
    ...baseProfile,
    coverLetter: (jobOverride && jobOverride.coverLetter) || baseProfile.coverLetter || "",
    resumeBase64: resume ? resume.base64 : "",
    resumeFilename: resume ? resume.filename : "",
    resumeContentType: resume ? resume.contentType : "",
  };

  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ["content.js"],
    });
  } catch {
    // content.js may already be injected or frame restricted
  }

  try {
    await chrome.tabs.sendMessage(tabId, {
      type: "APPLYPULSE_AUTOFILL",
      profile: payloadProfile,
      jobMeta: jobOverride || null,
      swarmMode: Boolean(jobOverride),
    });
  } catch {
    // Retry once after SPA hydration
    setTimeout(async () => {
      try {
        await chrome.tabs.sendMessage(tabId, {
          type: "APPLYPULSE_AUTOFILL",
          profile: payloadProfile,
          jobMeta: jobOverride || null,
          swarmMode: Boolean(jobOverride),
        });
      } catch {
        // Ignore non-scriptable pages
      }
    }, 1500);
  }
}

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete") return;
  const map = await getTabJobs();
  let job = map[String(tabId)];
  if (!job && tab && tab.url && /^https?:\/\//i.test(tab.url)) {
    const stored = await chrome.storage.local.get(PENDING_URL_JOB_KEY);
    const pending = stored[PENDING_URL_JOB_KEY];
    if (
      pending &&
      Date.now() - Number(pending.savedAt || 0) < 45000 &&
      !/applypulse\.in|[a-z0-9-]+\.vercel\.app|localhost:\d+|127\.0\.0\.1:\d+/i.test(tab.url)
    ) {
      job = pending;
      await setTabJob(tabId, job);
      await chrome.storage.local.remove(PENDING_URL_JOB_KEY);
    }
  }
  if (!job) return;
  await injectAndAutofillTab(tabId, job);
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  await removeTabJob(tabId);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object") return false;

  if (message.type === "APPLYPULSE_SYNC_PROFILE") {
    (async () => {
      const updates = {};
      if (message.profile && typeof message.profile === "object") {
        updates[PROFILE_KEY] = message.profile;
      }
      if (message.resume && message.resume.base64) {
        updates[RESUME_KEY] = message.resume;
      }
      await chrome.storage.local.set(updates);
      sendResponse({ ok: true });
    })();
    return true;
  }

  if (message.type === "APPLYPULSE_SWARM_LAUNCH") {
    (async () => {
      const jobs = Array.isArray(message.jobs) ? message.jobs : [];
      if (message.profile) {
        await chrome.storage.local.set({ [PROFILE_KEY]: message.profile });
      }
      if (message.resume && message.resume.base64) {
        await chrome.storage.local.set({ [RESUME_KEY]: message.resume });
      }
      if (message.skipTabCreate && jobs[0]) {
        await chrome.storage.local.set({
          [PENDING_URL_JOB_KEY]: {
            ...jobs[0],
            portalTabId: sender.tab ? sender.tab.id : null,
            savedAt: Date.now(),
          },
        });
        sendResponse({ ok: true, openedCount: 0, armedDockedPopup: true });
        return;
      }
      const openedTabs = [];
      for (let i = 0; i < Math.min(jobs.length, 5); i++) {
        const job = jobs[i];
        if (!job || !job.applyUrl) continue;
        const tab = await chrome.tabs.create({
          url: job.applyUrl,
          active: i === 0,
        });
        if (tab && tab.id) {
          await setTabJob(tab.id, {
            ...job,
            portalTabId: sender.tab ? sender.tab.id : null,
          });
          openedTabs.push(tab.id);
        }
      }
      sendResponse({ ok: true, openedCount: openedTabs.length });
    })();
    return true;
  }

  if (message.type === "APPLYPULSE_EXT_CONFIRMED") {
    (async () => {
      const jobMeta = message.jobMeta || {};
      const allTabs = await chrome.tabs.query({});
      for (const t of allTabs) {
        if (
          t.id &&
          t.url &&
          /applypulse\.in|[a-z0-9-]+\.vercel\.app|localhost:\d+|127\.0\.0\.1:\d+/i.test(
            t.url
          )
        ) {
          try {
            await chrome.tabs.sendMessage(t.id, {
              type: "APPLYPULSE_RELAY_CONFIRMED",
              jobMeta,
            });
          } catch {
            // ignore
          }
        }
      }
      if (sender.tab && sender.tab.id) {
        await removeTabJob(sender.tab.id);
      }
      sendResponse({ ok: true });
    })();
    return true;
  }

  if (message.type === "APPLYPULSE_SYNC_LINKEDIN_TO_PORTAL") {
    (async () => {
      const payload = message.payload || {};
      const allTabs = await chrome.tabs.query({});
      const portalTabs = allTabs.filter(
        (t) =>
          t.id &&
          t.url &&
          /applypulse\.in|[a-z0-9-]+\.vercel\.app|localhost:\d+|127\.0\.0\.1:\d+/i.test(
            t.url
          )
      );

      if (portalTabs.length > 0) {
        let relayed = false;
        for (const t of portalTabs) {
          try {
            await chrome.tabs.sendMessage(t.id, {
              type: "APPLYPULSE_RELAY_LINKEDIN_SYNC",
              payload,
            });
            relayed = true;
          } catch {
            // ignore unreachable tab
          }
        }
        if (relayed) {
          const targetTab = portalTabs[0];
          if (targetTab && targetTab.id) {
            await chrome.tabs.update(targetTab.id, { active: true });
          }
          sendResponse({ ok: true, mode: "relayed" });
          return;
        }
      }

      const compactPayload = {
        publicUrl: payload.publicUrl || "",
        rawText: String(payload.rawText || "").slice(0, 9000),
        livePayload: payload.livePayload || {},
      };
      const bytes = new TextEncoder().encode(JSON.stringify(compactPayload));
      let bin = "";
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const encoded = encodeURIComponent(btoa(bin));
      await chrome.tabs.create({
        url: `https://applypulse.in/?linkedin_sync=${encoded}`,
        active: true,
      });
      sendResponse({ ok: true, mode: "opened_portal" });
    })();
    return true;
  }

  return false;
});
