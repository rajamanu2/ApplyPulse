"use strict";

(function () {
  if (window.__APPLYPULSE_CONTENT_LOADED__) {
    return;
  }
  window.__APPLYPULSE_CONTENT_LOADED__ = true;

  function detectAtsPlatform() {
    const host = (window.location.hostname || "").toLowerCase();
    if (/myworkday(jobs|site)\.com/.test(host)) return "Workday";
    if (/greenhouse\.io/.test(host)) return "Greenhouse";
    if (/lever\.co/.test(host)) return "Lever";
    if (/ashbyhq\.com/.test(host)) return "Ashby";
    if (/smartrecruiters\.com/.test(host)) return "SmartRecruiters";
    if (/linkedin\.com/.test(host)) return "LinkedIn";
    if (/naukri\.com/.test(host)) return "Naukri";
    if (/indeed\./.test(host)) return "Indeed";
    return "Career Form";
  }

  function synthesizeCoverLetter(profile) {
    if (profile.coverLetter && profile.coverLetter.trim().length > 0) {
      return profile.coverLetter.trim();
    }

    const fullName = (profile.fullName || "Candidate").trim();
    const headline = (profile.headline || "Software Engineer").trim();
    const experience = (profile.experience || "").trim();
    const college = (profile.college || "").trim();
    const skills = (profile.skills || "").trim();

    const expPhrase = experience ? ` with ${experience} of experience` : "";
    const eduPhrase = college ? ` and an academic background from ${college}` : "";
    const skillsPhrase = skills
      ? ` My core technical stack includes ${skills}.`
      : "";

    const contactLine = [profile.email, profile.phone, profile.linkedin]
      .map((s) => (s || "").trim())
      .filter(Boolean)
      .join(" | ");

    return [
      "Dear Hiring Team,",
      `I am excited to apply for this role. As a ${headline}${expPhrase}${eduPhrase}, I focus on building reliable, high-impact software and collaborating effectively across engineering and product teams.${skillsPhrase}`,
      "I would welcome the opportunity to discuss how my background and execution velocity can contribute immediately to your team.",
      `Best regards,\n${fullName}${contactLine ? `\n${contactLine}` : ""}`,
    ].join("\n\n");
  }

  function normalizeProfile(raw) {
    const p = raw || {};
    const fullName = (p.fullName || "").trim();
    const nameParts = fullName.split(/\s+/).filter(Boolean);
    const firstName = nameParts[0] || "";
    const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : "";

    return {
      fullName,
      firstName,
      lastName,
      email: (p.email || "").trim(),
      phone: (p.phone || "").trim(),
      location: (p.location || "").trim(),
      linkedin: (p.linkedin || "").trim(),
      github: (p.github || "").trim(),
      portfolio: (p.portfolio || "").trim(),
      college: (p.college || "").trim(),
      graduationYear: (p.graduationYear || "").trim(),
      experience: (p.experience || "").trim(),
      noticePeriod: (p.noticePeriod || "").trim(),
      headline: (p.headline || "").trim(),
      skills: (p.skills || "").trim(),
      coverLetter: synthesizeCoverLetter(p),
    };
  }

  function isElementVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.opacity === "0"
    ) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function collectFormControls(root, results) {
    const selector =
      'input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), textarea, select';

    try {
      const found = root.querySelectorAll(selector);
      found.forEach((node) => results.push(node));

      // Also traverse open Shadow DOM trees (common in modern ATS widgets)
      const all = root.querySelectorAll("*");
      all.forEach((el) => {
        if (el.shadowRoot) {
          collectFormControls(el.shadowRoot, results);
        }
      });
    } catch {
      // Ignore cross-origin or restricted subtree errors
    }
  }

  function getFieldHint(el) {
    let labelText = "";

    if (el.id) {
      try {
        const escaped =
          typeof CSS !== "undefined" && CSS.escape ? CSS.escape(el.id) : el.id;
        const lbl = document.querySelector(`label[for="${escaped}"]`);
        if (lbl) labelText = lbl.innerText || lbl.textContent || "";
      } catch {
        // Ignore invalid selector edge cases
      }
    }

    if (!labelText) {
      const wrappingLabel = el.closest("label");
      if (wrappingLabel) {
        labelText = wrappingLabel.innerText || wrappingLabel.textContent || "";
      }
    }

    if (!labelText) {
      const labelledBy = el.getAttribute("aria-labelledby");
      if (labelledBy) {
        labelText = labelledBy
          .split(/\s+/)
          .map((id) => {
            const ref = document.getElementById(id);
            return ref ? ref.innerText || ref.textContent || "" : "";
          })
          .join(" ");
      }
    }

    // Fallback to nearby container label text (Workday, Ashby, SmartRecruiters, LinkedIn)
    if (!labelText) {
      const container = el.closest(
        '[data-automation-id], .field, .form-group, .application-question, .jobs-easy-apply-form-element, fieldset, li'
      );
      if (container) {
        const nearbyLabel = container.querySelector("label, legend, .label, [data-automation-id='formLabel']");
        if (nearbyLabel) {
          labelText = nearbyLabel.innerText || nearbyLabel.textContent || "";
        }
      }
    }

    return [
      el.name || "",
      el.id || "",
      el.placeholder || "",
      el.getAttribute("aria-label") || "",
      el.getAttribute("autocomplete") || "",
      el.getAttribute("data-automation-id") || "",
      el.getAttribute("data-qa") || "",
      el.getAttribute("data-testid") || "",
      labelText,
    ]
      .join(" ")
      .replace(/\s+/g, " ")
      .toLowerCase();
  }

  function extractNumericValue(val) {
    if (!val) return "";
    if (/fresher|immediate|none|zero/i.test(val)) return "0";
    const match = val.match(/\d+(\.\d+)?/);
    return match ? match[0] : "";
  }

  function setNativeValue(el, value) {
    if (value === undefined || value === null || value === "") return false;
    if (el.disabled || el.readOnly) return false;

    const tag = el.tagName.toLowerCase();
    const inputType = (el.type || "").toLowerCase();
    let finalVal = String(value);

    if (tag === "input" && inputType === "number") {
      finalVal = extractNumericValue(finalVal);
      if (!finalVal) return false;
    }

    el.focus();

    if (tag === "select") {
      const normalizedTarget = finalVal.toLowerCase().trim();
      const targetNum = extractNumericValue(finalVal);
      let matchedOption = null;

      for (const opt of Array.from(el.options)) {
        if (!opt.value && !opt.text) continue;
        const optText = (opt.text || "").toLowerCase().trim();
        const optVal = (opt.value || "").toLowerCase().trim();
        if (optText === normalizedTarget || optVal === normalizedTarget) {
          matchedOption = opt;
          break;
        }
      }

      if (!matchedOption) {
        for (const opt of Array.from(el.options)) {
          const optText = (opt.text || "").toLowerCase().trim();
          const optVal = (opt.value || "").toLowerCase().trim();
          if (
            (normalizedTarget.length >= 2 &&
              (optText.includes(normalizedTarget) ||
                optVal.includes(normalizedTarget))) ||
            (targetNum &&
              (optText.includes(targetNum) || optVal === targetNum))
          ) {
            matchedOption = opt;
            break;
          }
        }
      }

      if (!matchedOption) return false;

      const selectDesc = Object.getOwnPropertyDescriptor(
        window.HTMLSelectElement.prototype,
        "value"
      );
      if (selectDesc && selectDesc.set) {
        selectDesc.set.call(el, matchedOption.value);
      } else {
        el.value = matchedOption.value;
      }
    } else {
      const proto =
        tag === "textarea"
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(proto, "value");

      if (descriptor && descriptor.set) {
        descriptor.set.call(el, finalVal);
      } else {
        el.value = finalVal;
      }
    }

    // Dispatch full event lifecycle for React, Vue, Angular, and Workday controlled inputs
    const inputEvent =
      typeof InputEvent === "function"
        ? new InputEvent("input", {
            bubbles: true,
            composed: true,
            data: finalVal,
            inputType: "insertText",
          })
        : new Event("input", { bubbles: true, composed: true });

    el.dispatchEvent(inputEvent);
    el.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true, composed: true }));

    // Subtle visual highlight confirming autofill
    el.style.boxShadow = "0 0 0 2px rgba(79, 70, 229, 0.36)";
    el.style.backgroundColor = "#f5f3ff";

    return true;
  }

  function resolveValueForControl(el, hint, profile) {
    const tag = el.tagName.toLowerCase();
    const type = (el.type || "text").toLowerCase();

    if (tag === "textarea") {
      if (
        /skill|tech.?stack|keyword|tool/.test(hint) &&
        !/cover|letter|summary|why|note|about|bio|additional|message/.test(hint)
      ) {
        return { key: "skills", value: profile.skills };
      }
      if (
        /cover|letter|summary|why|note|about|bio|additional|message|introduce|pitch|comment/.test(
          hint
        ) ||
        hint.trim().length > 0
      ) {
        return { key: "coverLetter", value: profile.coverLetter };
      }
      return null;
    }

    if (tag === "select") {
      if (/graduat|pass.?out|class.?of|completion.?year|end.?year/.test(hint)) {
        return { key: "graduationYear", value: profile.graduationYear };
      }
      if (/notice|joining|availab|start.?date/.test(hint)) {
        return { key: "noticePeriod", value: profile.noticePeriod };
      }
      if (/experience|years|yoe|work.?exp|total.?exp/.test(hint)) {
        return { key: "experience", value: profile.experience };
      }
      if (/location|city|state|region/.test(hint) && !/country.?code/.test(hint)) {
        return { key: "location", value: profile.location };
      }
      if (/authorized|work.?permit|legally|eligible|sponsorship|visa/.test(hint)) {
        return {
          key: "workAuth",
          value: /sponsor|require.*visa/.test(hint) ? "No" : "Yes",
        };
      }
      if (/relocat|remote|hybrid|onsite/.test(hint)) {
        return { key: "relocate", value: "Yes" };
      }
      if (/hear.?about|source|referral|how.?did.?you/.test(hint)) {
        return { key: "source", value: "Company Career Site" };
      }
      return null;
    }

    // <input> matching
    if (type === "email" || /e-?mail|_systemfield_email/.test(hint)) {
      return { key: "email", value: profile.email };
    }
    if (
      type === "tel" ||
      (/phone|mobile|contact.?number|whatsapp|cell|telephone|_systemfield_phone/.test(hint) &&
        !/country.?code|extension/.test(hint))
    ) {
      return { key: "phone", value: profile.phone };
    }
    if (/linkedin/.test(hint)) {
      return { key: "linkedin", value: profile.linkedin };
    }
    if (/github|git.?hub/.test(hint)) {
      return { key: "github", value: profile.github };
    }
    if (
      /portfolio|website|personal.?url|personal.?site|homepage|web.?url|blog|other.?website/.test(
        hint
      )
    ) {
      return { key: "portfolio", value: profile.portfolio || profile.github };
    }
    if (
      /first.?name|given.?name|fname|legalnamesection_firstname|name_first/.test(
        hint
      )
    ) {
      return { key: "firstName", value: profile.firstName || profile.fullName };
    }
    if (
      /last.?name|family.?name|surname|lname|legalnamesection_lastname|name_last/.test(
        hint
      )
    ) {
      return { key: "lastName", value: profile.lastName };
    }
    if (
      /(full.?name|candidate.?name|applicant.?name|your.?name|_systemfield_name|\bname\b)/.test(
        hint
      ) &&
      !/company|employer|school|university|college|institute|ref|project|user|manager|supervisor|emergency|middle|file/.test(
        hint
      )
    ) {
      return { key: "fullName", value: profile.fullName };
    }
    if (/authorized|work.?permit|legally|eligible/.test(hint) && !/sponsor/.test(hint)) {
      return { key: "workAuth", value: "Yes" };
    }
    if (/hear.?about|how.?did.?you/.test(hint)) {
      return { key: "source", value: "Company Career Site" };
    }
    if (
      /graduat|pass.?out|year.?of.?pass|class.?of|completion.?year|expected.?grad/.test(
        hint
      )
    ) {
      return { key: "graduationYear", value: profile.graduationYear };
    }
    if (
      /college|university|school|institute|institution|education|campus|alma.?mater/.test(
        hint
      )
    ) {
      return { key: "college", value: profile.college };
    }
    if (
      /notice.?period|serving.?notice|days.?to.?join|joining.?time|availability|when.?can.?you.?start/.test(
        hint
      )
    ) {
      return { key: "noticePeriod", value: profile.noticePeriod };
    }
    if (/experience|years.?of.?exp|yoe|work.?exp|total.?exp|relevant.?exp/.test(hint)) {
      return { key: "experience", value: profile.experience };
    }
    if (
      /location|current.?city|\bcity\b|preferred.?location|hometown|residing|where.?are.?you.?located|addresssection_city/.test(
        hint
      ) &&
      !/zip|postal|pin.?code|street|country.?code/.test(hint)
    ) {
      return { key: "location", value: profile.location };
    }
    if (/headline|current.?title|job.?title|designation|current.?role/.test(hint)) {
      return { key: "headline", value: profile.headline };
    }
    if (/skill|tech.?stack|competenc/.test(hint)) {
      return { key: "skills", value: profile.skills };
    }

    return null;
  }

  function showToast(count, platform, fullName) {
    if (!document.body || count <= 0) return;

    const existing = document.getElementById("applypulse-autofill-toast");
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.id = "applypulse-autofill-toast";
    toast.setAttribute("role", "status");
    toast.style.cssText = [
      "position:fixed",
      "bottom:22px",
      "right:22px",
      "z-index:2147483647",
      "background:#ffffff",
      "color:#1d1d1f",
      "border:1px solid rgba(79,70,229,0.28)",
      "border-radius:9999px",
      "padding:10px 18px",
      "font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif",
      "font-size:13px",
      "font-weight:600",
      "box-shadow:0 18px 40px -12px rgba(15,23,42,0.24)",
      "display:flex",
      "align-items:center",
      "gap:10px",
      "transition:opacity 0.25s ease",
    ].join(";");

    const badge = document.createElement("span");
    badge.textContent = "⚡";
    badge.style.cssText =
      "display:inline-flex;width:24px;height:24px;border-radius:9999px;background:#4f46e5;color:#fff;align-items:center;justify-content:center;font-size:13px;flex-shrink:0;";

    const msg = document.createElement("span");
    msg.textContent = `ApplyPulse (${platform}): Filled ${count} field${
      count === 1 ? "" : "s"
    }${fullName ? ` for ${fullName}` : ""}`;

    toast.appendChild(badge);
    toast.appendChild(msg);
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 280);
    }, 4200);
  }

  function attachResumeToFileInputs(rawProfile) {
    if (!rawProfile || !rawProfile.resumeBase64 || !rawProfile.resumeFilename) return 0;
    let attached = 0;
    try {
      const b64 = rawProfile.resumeBase64.includes(",")
        ? rawProfile.resumeBase64.split(",")[1]
        : rawProfile.resumeBase64;
      const binStr = atob(b64);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
      const file = new File(
        [bytes],
        rawProfile.resumeFilename || "Resume.pdf",
        { type: rawProfile.resumeContentType || "application/pdf" }
      );
      const fileInputs = document.querySelectorAll('input[type="file"]');
      for (const input of fileInputs) {
        if (input.disabled) continue;
        const hint = getFieldHint(input);
        if (hint && /cover|photo|avatar|image/i.test(hint) && !/resume|cv/i.test(hint)) continue;
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
        input.dispatchEvent(new Event("input", { bubbles: true }));
        attached += 1;
      }
    } catch {
      // Ignore DataTransfer restriction on locked inputs
    }
    return attached;
  }

  function renderSwarmFloatingBar(rawProfile, jobMeta, filledCount, resumeAttachedCount) {
    if (window.top !== window.self) return;
    const old = document.getElementById("applypulse-swarm-bar");
    if (old && old.parentNode) old.parentNode.removeChild(old);

    const bar = document.createElement("div");
    bar.id = "applypulse-swarm-bar";
    bar.style.cssText = [
      "position:fixed",
      "bottom:18px",
      "right:18px",
      "z-index:2147483647",
      "background:#111827",
      "color:#ffffff",
      "border:1px solid rgba(99,102,241,0.5)",
      "border-radius:16px",
      "padding:12px 14px",
      "font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif",
      "font-size:12px",
      "box-shadow:0 20px 45px -10px rgba(0,0,0,0.45)",
      "display:flex",
      "flex-direction:column",
      "gap:8px",
      "max-width:340px",
    ].join(";");

    const title = document.createElement("div");
    title.style.cssText = "font-weight:700;display:flex;align-items:center;justify-content:space-between;gap:8px;";
    title.textContent = `⚡ ApplyPulse Swarm · ${(jobMeta && jobMeta.company) || detectAtsPlatform()}`;

    const info = document.createElement("div");
    info.style.cssText = "color:#d1d5db;font-size:11px;line-height:1.35;";
    info.textContent = `Auto-filled ${filledCount} field(s)${
      resumeAttachedCount > 0 ? ` + attached ${rawProfile.resumeFilename || "resume"}` : ""
    }. Complete any CAPTCHA/questions & click Submit, then confirm below.`;

    const btnRow = document.createElement("div");
    btnRow.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";

    const refillBtn = document.createElement("button");
    refillBtn.type = "button";
    refillBtn.textContent = "↻ Re-Fill Form";
    refillBtn.style.cssText =
      "background:#374151;color:#fff;border:none;border-radius:8px;padding:6px 10px;font-size:11px;font-weight:600;cursor:pointer;";
    refillBtn.onclick = () => runAutofill(rawProfile, jobMeta, true);

    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.textContent = "✓ Confirm Submitted";
    confirmBtn.style.cssText =
      "background:#10b981;color:#fff;border:none;border-radius:8px;padding:6px 10px;font-size:11px;font-weight:700;cursor:pointer;flex:1;";
    confirmBtn.onclick = () => {
      confirmBtn.disabled = true;
      confirmBtn.textContent = "✓ Confirmed in ApplyPulse";
      chrome.runtime.sendMessage({
        type: "APPLYPULSE_EXT_CONFIRMED",
        jobMeta: jobMeta || {},
      });
    };

    btnRow.appendChild(refillBtn);
    btnRow.appendChild(confirmBtn);
    bar.appendChild(title);
    bar.appendChild(info);
    bar.appendChild(btnRow);
    document.body.appendChild(bar);
  }

  function runAutofill(rawProfile, jobMeta, swarmMode) {
    const profile = normalizeProfile(rawProfile);
    const controls = [];
    collectFormControls(document, controls);

    let filledCount = 0;
    const filledFields = [];

    for (const el of controls) {
      if (!isElementVisible(el)) continue;
      if (el.disabled || el.readOnly) continue;

      const hint = getFieldHint(el);
      const match = resolveValueForControl(el, hint, profile);
      if (!match || !match.value) continue;

      if (setNativeValue(el, match.value)) {
        filledCount += 1;
        filledFields.push(match.key);
      }
    }

    const resumeAttachedCount = attachResumeToFileInputs(rawProfile);
    const detectedPlatform = detectAtsPlatform();
    if (filledCount > 0 || resumeAttachedCount > 0) {
      showToast(filledCount + resumeAttachedCount, detectedPlatform, profile.fullName);
    }
    if (swarmMode || jobMeta) {
      renderSwarmFloatingBar(rawProfile, jobMeta, filledCount, resumeAttachedCount);
    }

    return {
      ok: true,
      filledCount,
      resumeAttachedCount,
      detectedPlatform,
      filledFields,
    };
  }

  function scrapeLinkedInProfile() {
    const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
    const publicUrl = window.location.href.split("?")[0];
    const h1 = document.querySelector("h1");
    const fullName = clean(h1 ? h1.innerText : "");
    const hlEl =
      document.querySelector(".text-body-medium.break-words") ||
      document.querySelector("[data-generated-suggestion-target]") ||
      document.querySelector(".pv-text-details__left-panel .text-body-medium");
    const headline = clean(hlEl ? hlEl.innerText : "");
    const locEl = document.querySelector(".text-body-small.inline.t-black--light.break-words");
    const location = clean(locEl ? locEl.innerText : "");

    const findSection = (id) => {
      const anchor = document.getElementById(id);
      return anchor ? anchor.closest("section") : null;
    };

    const getVisibleLines = (el) => {
      const spans = Array.from(el.querySelectorAll('span[aria-hidden="true"]'));
      const seen = new Set();
      const lines = [];
      for (const sp of spans) {
        const txt = clean(sp.innerText);
        if (txt && !seen.has(txt)) {
          seen.add(txt);
          lines.push(txt);
        }
      }
      if (lines.length === 0) {
        return String(el.innerText || "")
          .split(/\n+/)
          .map(clean)
          .filter(Boolean);
      }
      return lines;
    };

    let about = "";
    const aboutSec = findSection("about");
    if (aboutSec) {
      const aboutSpans = getVisibleLines(aboutSec).filter(
        (t) => t.toLowerCase() !== "about" && t.length > 20
      );
      about = aboutSpans.join(" ").slice(0, 1500);
    }

    const experience = [];
    const expSec = findSection("experience");
    if (expSec) {
      const items = expSec.querySelectorAll(
        'li.artdeco-list__item, div[data-view-name="profile-component-entity"]'
      );
      for (const item of items) {
        if (experience.length >= 10) break;
        const lines = getVisibleLines(item);
        if (lines.length < 2) continue;
        const title = lines[0] || "";
        const rawCompany = (lines[1] || "").split("·")[0].trim();
        const duration = lines.find((l) => /\b(19|20)\d{2}\b|present|yr|mos/i.test(l)) || "";
        const loc =
          lines.find(
            (l) =>
              l !== title &&
              l !== lines[1] &&
              l !== duration &&
              l.length <= 60 &&
              !/•/.test(l)
          ) || "";
        const highlights = lines
          .filter(
            (l) =>
              l !== title &&
              l !== lines[1] &&
              l !== duration &&
              l !== loc &&
              l.length > 20
          )
          .slice(0, 4);
        if (title && rawCompany && !experience.some((e) => e.title === title && e.company === rawCompany)) {
          experience.push({
            title,
            company: rawCompany,
            duration: duration || "Present",
            location: loc,
            highlights,
          });
        }
      }
    }

    const education = [];
    const eduSec = findSection("education");
    if (eduSec) {
      const items = eduSec.querySelectorAll(
        'li.artdeco-list__item, div[data-view-name="profile-component-entity"]'
      );
      for (const item of items) {
        if (education.length >= 5) break;
        const lines = getVisibleLines(item);
        if (lines.length === 0) continue;
        const school = lines[0] || "";
        const degree = lines[1] || "";
        const year = lines.find((l) => /\b(19|20)\d{2}\b/.test(l)) || "";
        if (school) education.push({ school, degree, year });
      }
    }

    const certifications = [];
    const certSec = findSection("licenses_and_certifications");
    if (certSec) {
      const items = certSec.querySelectorAll(
        'li.artdeco-list__item, div[data-view-name="profile-component-entity"]'
      );
      for (const item of items) {
        if (certifications.length >= 10) break;
        const lines = getVisibleLines(item);
        if (lines.length === 0) continue;
        const name = lines[0] || "";
        const issuer = lines[1] || "";
        const date = lines.find((l) => /issued/i.test(l)) || "";
        if (name) certifications.push({ name, issuer, date });
      }
    }

    const topSkills = [];
    const skillsSec = findSection("skills");
    if (skillsSec) {
      const items = skillsSec.querySelectorAll(
        'li.artdeco-list__item, div[data-view-name="profile-component-entity"]'
      );
      for (const item of items) {
        if (topSkills.length >= 25) break;
        const lines = getVisibleLines(item);
        if (lines[0] && lines[0].length <= 60 && !topSkills.includes(lines[0])) {
          topSkills.push(lines[0]);
        }
      }
    }

    const mainEl = document.querySelector("main") || document.body;
    const rawText = String(mainEl ? mainEl.innerText : "").slice(0, 14000);

    return {
      publicUrl,
      rawText,
      livePayload: {
        publicUrl,
        fullName,
        headline,
        location,
        about,
        experience,
        education,
        certifications,
        topSkills,
      },
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== "object") return false;

    if (message.type === "APPLYPULSE_SCRAPE_LINKEDIN_PROFILE") {
      try {
        const data = scrapeLinkedInProfile();
        sendResponse({ ok: true, data });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err && err.message ? err.message : "Failed to scrape LinkedIn profile",
        });
      }
      return true;
    }

    if (message.type === "APPLYPULSE_AUTOFILL") {
      try {
        const result = runAutofill(
          message.profile,
          message.jobMeta || null,
          Boolean(message.swarmMode)
        );
        sendResponse(result);
      } catch (err) {
        sendResponse({
          ok: false,
          error: err && err.message ? err.message : "Autofill failed",
        });
      }
      return true;
    }

    if (message.type === "APPLYPULSE_DETECT_FORM") {
      const controls = [];
      collectFormControls(document, controls);
      const visibleCount = controls.filter(isElementVisible).length;
      sendResponse({
        ok: true,
        detectedPlatform: detectAtsPlatform(),
        visibleControls: visibleCount,
      });
      return true;
    }

    return false;
  });
})();
