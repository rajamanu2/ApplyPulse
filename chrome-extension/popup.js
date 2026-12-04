"use strict";

(function () {
  const STORAGE_KEY = "applypulse_profile_v1";

  const FIELD_IDS = [
    "fullName",
    "email",
    "phone",
    "location",
    "linkedin",
    "github",
    "portfolio",
    "college",
    "graduationYear",
    "experience",
    "noticePeriod",
    "headline",
    "skills",
    "coverLetter",
  ];

  const ATS_HOST_LABELS = [
    { pattern: /myworkday(jobs|site)\.com/i, label: "Workday" },
    { pattern: /greenhouse\.io/i, label: "Greenhouse" },
    { pattern: /lever\.co/i, label: "Lever" },
    { pattern: /ashbyhq\.com/i, label: "Ashby" },
    { pattern: /smartrecruiters\.com/i, label: "SmartRecruiters" },
    { pattern: /linkedin\.com/i, label: "LinkedIn" },
    { pattern: /naukri\.com/i, label: "Naukri" },
    { pattern: /indeed\./i, label: "Indeed" },
  ];

  const formEl = document.getElementById("profileForm");
  const autofillBtn = document.getElementById("autofillBtn");
  const syncLinkedInBtn = document.getElementById("syncLinkedInBtn");
  const statusBanner = document.getElementById("statusBanner");
  const saveIndicator = document.getElementById("saveIndicator");
  const siteBadge = document.getElementById("siteBadge");
  const tabBasicBtn = document.getElementById("tabBasicBtn");
  const tabCareerBtn = document.getElementById("tabCareerBtn");
  const panelBasic = document.getElementById("panelBasic");
  const panelCareer = document.getElementById("panelCareer");

  let saveTimer = null;

  function detectPlatformFromUrl(url) {
    if (!url || !/^https?:/i.test(url)) return null;
    try {
      const host = new URL(url).hostname;
      for (const item of ATS_HOST_LABELS) {
        if (item.pattern.test(host)) return item.label;
      }
      return host.replace(/^www\./i, "");
    } catch {
      return null;
    }
  }

  function isKnownAtsUrl(url) {
    if (!url || !/^https?:/i.test(url)) return false;
    return ATS_HOST_LABELS.some((item) => item.pattern.test(url));
  }

  function setStatus(message, variant) {
    if (!message) {
      statusBanner.hidden = true;
      statusBanner.textContent = "";
      statusBanner.className = "status-banner";
      return;
    }
    statusBanner.hidden = false;
    statusBanner.textContent = message;
    statusBanner.className = `status-banner is-${variant || "success"}`;
  }

  function showSaveIndicator(text) {
    saveIndicator.textContent = text;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveIndicator.textContent = "";
    }, 2400);
  }

  function readFormProfile() {
    const profile = {};
    for (const id of FIELD_IDS) {
      const el = document.getElementById(id);
      profile[id] = el ? el.value.trim() : "";
    }
    return profile;
  }

  function populateForm(profile) {
    if (!profile || typeof profile !== "object") return;
    for (const id of FIELD_IDS) {
      const el = document.getElementById(id);
      if (el && typeof profile[id] === "string") {
        el.value = profile[id];
      }
    }
  }

  function hasMinimumProfile(profile) {
    return Boolean(
      profile.fullName ||
        profile.email ||
        profile.phone ||
        profile.linkedin ||
        profile.github ||
        profile.portfolio ||
        profile.college
    );
  }

  function saveProfile(profile) {
    return new Promise((resolve, reject) => {
      chrome.storage.local.set({ [STORAGE_KEY]: profile }, () => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve();
      });
    });
  }

  function loadProfile() {
    return new Promise((resolve) => {
      chrome.storage.local.get([STORAGE_KEY], (result) => {
        if (chrome.runtime.lastError) {
          resolve({});
          return;
        }
        resolve(result[STORAGE_KEY] || {});
      });
    });
  }

  function queryActiveTab() {
    return new Promise((resolve) => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        resolve(tabs && tabs.length > 0 ? tabs[0] : null);
      });
    });
  }

  function sendAutofillMessage(tabId, profile) {
    return new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(
        tabId,
        { type: "APPLYPULSE_AUTOFILL", profile },
        (response) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          resolve(response);
        }
      );
    });
  }

  async function runAutofillOnActiveTab() {
    const profile = readFormProfile();

    if (!hasMinimumProfile(profile)) {
      setStatus(
        "Add your name, email, or links below first, then click Autofill.",
        "warn"
      );
      return;
    }

    autofillBtn.disabled = true;
    setStatus("Scanning application form...", "success");

    try {
      await saveProfile(profile);
      const tab = await queryActiveTab();

      if (!tab || !tab.id || !tab.url || !/^https?:/i.test(tab.url)) {
        setStatus(
          "Open a job application tab (Workday, Greenhouse, Lever, LinkedIn, etc.) to autofill.",
          "warn"
        );
        return;
      }

      let response = null;
      try {
        response = await sendAutofillMessage(tab.id, profile);
      } catch {
        // Content script not yet injected on this domain — inject via activeTab + scripting
        await chrome.scripting.executeScript({
          target: { tabId: tab.id, allFrames: true },
          files: ["content.js"],
        });
        response = await sendAutofillMessage(tab.id, profile);
      }

      if (response && response.ok) {
        const count = Number(response.filledCount || 0);
        const platform = response.detectedPlatform || detectPlatformFromUrl(tab.url) || "page";
        if (count > 0) {
          setStatus(
            `Populated ${count} field${count === 1 ? "" : "s"} on ${platform}.`,
            "success"
          );
        } else {
          setStatus(
            `No matching empty application inputs found on ${platform}. Open the Apply form step and try again.`,
            "warn"
          );
        }
      } else {
        setStatus(
          "Could not access form fields on this page. Refresh the tab and retry.",
          "error"
        );
      }
    } catch (err) {
      const msg = err && err.message ? err.message : "Unable to autofill this tab.";
      setStatus(msg, "error");
    } finally {
      autofillBtn.disabled = false;
    }
  }

  function switchTab(target) {
    const isBasic = target === "basic";
    tabBasicBtn.classList.toggle("is-active", isBasic);
    tabBasicBtn.setAttribute("aria-selected", String(isBasic));
    panelBasic.classList.toggle("is-active", isBasic);
    panelBasic.hidden = !isBasic;

    tabCareerBtn.classList.toggle("is-active", !isBasic);
    tabCareerBtn.setAttribute("aria-selected", String(!isBasic));
    panelCareer.classList.toggle("is-active", !isBasic);
    panelCareer.hidden = isBasic;
  }

  tabBasicBtn.addEventListener("click", () => switchTab("basic"));
  tabCareerBtn.addEventListener("click", () => switchTab("career"));

  formEl.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await saveProfile(readFormProfile());
      showSaveIndicator("Saved locally ✓");
    } catch {
      showSaveIndicator("Save failed");
    }
  });

  // Auto-save gently on blur so users never lose typed profile fields
  formEl.addEventListener(
    "blur",
    () => {
      saveProfile(readFormProfile())
        .then(() => showSaveIndicator("Auto-saved"))
        .catch(() => {});
    },
    true
  );

  async function runLinkedInProfileSync() {
    if (!syncLinkedInBtn) return;
    syncLinkedInBtn.disabled = true;
    setStatus("Reading LinkedIn profile from this tab...", "success");
    try {
      const tab = await queryActiveTab();
      if (!tab || !tab.id || !/linkedin\.com\/in\//i.test(tab.url || "")) {
        setStatus("Open your LinkedIn profile (linkedin.com/in/...) first.", "warn");
        return;
      }
      let resp = null;
      try {
        resp = await new Promise((resolve, reject) => {
          chrome.tabs.sendMessage(
            tab.id,
            { type: "APPLYPULSE_SCRAPE_LINKEDIN_PROFILE" },
            (r) => {
              if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
              else resolve(r);
            }
          );
        });
      } catch {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["content.js"],
        });
        resp = await new Promise((resolve, reject) => {
          chrome.tabs.sendMessage(
            tab.id,
            { type: "APPLYPULSE_SCRAPE_LINKEDIN_PROFILE" },
            (r) => {
              if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
              else resolve(r);
            }
          );
        });
      }
      if (!resp || !resp.ok || !resp.data) {
        setStatus("Could not read LinkedIn profile DOM. Refresh tab and retry.", "error");
        return;
      }
      const relayResp = await new Promise((resolve) => {
        chrome.runtime.sendMessage(
          { type: "APPLYPULSE_SYNC_LINKEDIN_TO_PORTAL", payload: resp.data },
          resolve
        );
      });
      if (relayResp && relayResp.ok) {
        const expCount = (resp.data.livePayload && resp.data.livePayload.experience && resp.data.livePayload.experience.length) || 0;
        setStatus(`Synced ${expCount} experience role(s) to ApplyPulse!`, "success");
      } else {
        setStatus("Could not send LinkedIn data to ApplyPulse.", "error");
      }
    } catch (err) {
      setStatus(err && err.message ? err.message : "LinkedIn sync failed.", "error");
    } finally {
      syncLinkedInBtn.disabled = false;
    }
  }

  autofillBtn.addEventListener("click", runAutofillOnActiveTab);
  if (syncLinkedInBtn) {
    syncLinkedInBtn.addEventListener("click", runLinkedInProfileSync);
  }

  async function init() {
    const [profile, tab] = await Promise.all([loadProfile(), queryActiveTab()]);
    populateForm(profile);

    if (tab && tab.url) {
      if (syncLinkedInBtn) {
        syncLinkedInBtn.hidden = !/linkedin\.com\/in\//i.test(tab.url);
      }
      const platform = detectPlatformFromUrl(tab.url);
      if (platform) {
        siteBadge.textContent = isKnownAtsUrl(tab.url)
          ? `${platform} detected`
          : platform;
        siteBadge.classList.toggle("is-ats", isKnownAtsUrl(tab.url));
      } else {
        siteBadge.textContent = "Browser tab";
      }
    }
  }

  init();
})();
