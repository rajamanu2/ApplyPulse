# ApplyPulse — Chrome Web Store Listing & Packaging Guide

Complete, ready-to-paste Chrome Web Store Developer Dashboard listing for **ApplyPulse — AI Auto Apply & ATS Autofill Copilot**, including SEO metadata, privacy policy, permission justifications, and PowerShell packaging commands.

---

## 1. Store Listing Metadata

- **Extension Name (49 / 75 chars):**
  ```text
  ApplyPulse — AI Auto Apply & ATS Autofill Copilot
  ```

- **Short Description / Summary (131 / 132 chars):**
  ```text
  1-click AI autofill for Workday, Greenhouse, Lever, Ashby, SmartRecruiters, LinkedIn, Naukri & Indeed. Local privacy-first storage.
  ```

- **Category:** `Productivity` (or `Workflow & Planning`)
- **Language:** `English`
- **Homepage URL:** `https://applypulse.in`
- **Support URL:** `https://applypulse.in`
- **Free ATS Resume Checker URL:** `https://applypulse.in/free-ats-resume-checker`

---

## 2. Full Chrome Web Store Description (SEO-Optimized)

```text
Stop re-typing your resume on every job portal. ApplyPulse is your 1-click AI Auto Apply & Universal ATS Autofill Copilot built for students, freshers, and software/tech professionals applying across global and Indian career sites.

Whether you want to auto apply for jobs faster on Workday, Greenhouse, Lever, Ashby, SmartRecruiters, LinkedIn, Naukri, or Indeed, ApplyPulse fills out repetitive application forms in under 1 second—while keeping 100% of your personal data stored locally in your browser.

⚡ KEY FEATURES
• 1-Click Universal ATS Autofill: Instantly populate Full Name, First/Last Name, Email, Phone, Location, LinkedIn, GitHub, Portfolio, College/University, Graduation Year, Years of Experience, Notice Period, Skills, and Cover Letter.
• Works Across 8+ Major ATS & Job Portals: Native support for Workday (myworkdayjobs.com), Greenhouse, Lever, Ashby, SmartRecruiters, LinkedIn, Naukri, Indeed, plus custom company career sites via activeTab on-demand injection.
• React, Vue & Shadow DOM Ready: Dispatches native property setters and full input/change/blur event lifecycles so modern single-page ATS forms (including Workday and Greenhouse) register every field cleanly.
• Smart Cover Letter Synthesis: Leave the cover letter blank and ApplyPulse automatically drafts a clean, tailored multi-paragraph summary from your saved profile—or paste your own custom pitch.
• 100% Local, Privacy-First Storage: Your candidate profile lives strictly inside chrome.storage.local on your device. No third-party tracking, no background data harvesting, and no risky automated spam bots.

🚀 PAIR WITH THE FULL APPLYPULSE CAREER OS (FREE FOR STUDENTS)
• Free ATS Resume Checker (No Login): Get an instant 100-point ATS score and missing keyword radar at https://applypulse.in/free-ats-resume-checker
• 125+ Global & India Job Feeds: Match roles across LinkedIn, Naukri, Indeed, Instahyre, Hirist, Workday, Greenhouse, and Lever at https://applypulse.in
• Built for Accessibility: ₹0 (100% Free) for graduating students and campus candidates; affordable plans starting at ₹899/mo for working professionals.

🛠️ HOW TO USE
1. Click the ApplyPulse icon in your Chrome toolbar.
2. Enter your candidate profile once (Name, Email, Phone, LinkedIn, GitHub, Portfolio, College, Graduation Year, Experience, Notice Period, Location) and click "Save Profile Locally".
3. Open any job application on Workday, Greenhouse, Lever, Ashby, SmartRecruiters, LinkedIn, Naukri, Indeed, or a company career page.
4. Click "⚡ Autofill This Application" — review your pre-filled form and submit!
```

---

## 3. Single-Purpose Statement & Permission Justifications

Paste these directly into the **Privacy practices** tab of the Chrome Web Store Developer Dashboard:

### Single Purpose Description
> ApplyPulse is a single-purpose job application autofill copilot that saves a candidate's profile locally in Chrome and populates job application form fields on ATS and career websites when the user clicks "Autofill This Application".

### Permission Justifications

| Permission | Exact Justification for Chrome Web Store Review |
| :--- | :--- |
| `storage` | Used exclusively via `chrome.storage.local` to store the user's own candidate profile (name, email, phone, URLs, education, experience, notice period, location, skills, cover letter) locally on their device so they do not have to re-type it on every job application. |
| `activeTab` | Grants temporary, user-initiated access to the currently active tab only when the user opens the extension popup and clicks "Autofill This Application", enabling autofill on custom company career pages without requesting broad `<all_urls>` host permissions. |
| `scripting` | Used strictly on user click (`chrome.scripting.executeScript`) to inject the local `content.js` form-filler into the active tab when the user triggers autofill on a company career site outside the default ATS match list. No remote code is ever fetched or executed. |
| `content_scripts` (Host Matches) | Scoped specifically to major ATS and job-application domains (`myworkdayjobs.com`, `myworkdaysite.com`, `greenhouse.io`, `lever.co`, `ashbyhq.com`, `smartrecruiters.com`, `linkedin.com`, `naukri.com`, `indeed.com`) so the extension can detect and autofill application forms cleanly across embedded ATS iframes (`all_frames: true`). |

### Remote Code Declaration
- **Are you using remote code?** **No.** All JavaScript, HTML, CSS, and icon assets are bundled locally inside the extension package.

### Data Usage & Privacy Disclosures
- **Does this extension collect or transmit user data?** **No.**
- All user-entered profile fields are stored strictly in `chrome.storage.local` on the user's browser and are never transmitted to ApplyPulse servers or any third party.
- We do not sell user data, do not use user data for advertising, and do not track browsing history.

---

## 4. Privacy Policy (Ready for Website / Store Listing)

> **ApplyPulse Chrome Extension Privacy Policy**
>
> ApplyPulse ("we", "our") respects your privacy. The ApplyPulse — AI Auto Apply & ATS Autofill Copilot Chrome Extension operates entirely locally inside your browser:
> 1. **Local Storage Only:** Profile details you enter in the extension popup (name, email, phone, location, LinkedIn, GitHub, portfolio, college, graduation year, experience, notice period, skills, and cover letter) are stored exclusively in `chrome.storage.local` on your device.
> 2. **Zero External Transmission:** The extension does not transmit, upload, sell, or share your profile data or browsing activity to any external server, analytics service, or third party.
> 3. **User-Triggered Autofill:** Form filling only executes on the active tab when you explicitly click "Autofill This Application".
> 4. **Data Deletion:** You can clear or delete your stored profile at any time by clearing the form fields in the popup or uninstalling the extension.
> 5. **Contact:** For privacy questions, visit `https://applypulse.in`.

---

## 5. Package & Upload Commands (PowerShell)

Run the following PowerShell command from `c:\Users\LIKKI\Documents\APC\student-job-portal` to create a clean Chrome Web Store `.zip` package containing **only** the extension files (`manifest.json`, `popup.html`, `popup.css`, `popup.js`, `content.js`, and `icons/`), excluding this documentation file:

```powershell
$extDir = "c:\Users\LIKKI\Documents\APC\student-job-portal\chrome-extension"
$outZip = "c:\Users\LIKKI\Documents\APC\student-job-portal\applypulse-chrome-extension-v1.0.0.zip"
if (Test-Path $outZip) { Remove-Item $outZip -Force }
Compress-Archive -Path @(
  "$extDir\manifest.json",
  "$extDir\popup.html",
  "$extDir\popup.css",
  "$extDir\popup.js",
  "$extDir\content.js",
  "$extDir\icons"
) -DestinationPath $outZip -Force
Write-Host "Created Chrome Web Store package: $outZip"
```

### Local Smoke Test Before Uploading
1. Open Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select `c:\Users\LIKKI\Documents\APC\student-job-portal\chrome-extension`.
4. Pin **ApplyPulse** to your toolbar, save a test profile, open any Greenhouse/Workday/Lever/LinkedIn/Naukri/Indeed application form, and click **⚡ Autofill This Application**.
5. Upload `applypulse-chrome-extension-v1.0.0.zip` to the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
