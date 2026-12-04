# Google Ads (AdWords) Launch Playbook — ApplyPulse

This playbook is tailored directly to `student-job-portal` and its built-in conversion tracking (`src/components/GoogleTag.tsx` + `src/lib/analytics.ts`). Follow these steps to appear in the **#1 Sponsored spot** on Google Search without wasting budget.

---

## 1. Enable Google Ads & GA4 Conversion Tracking (5 Minutes)

The codebase already loads `gtag.js` and fires conversion events on **Account Registration** (`sign_up`) and **Free ATS Resume Scan** (`ats_check`).

1. In **Google Ads** → **Goals** → **Conversions** → **New conversion action** → **Website**:
   - Create **Conversion 1**: `Student/Pro Sign Up` (Goal: *Sign-up*). Copy the Conversion ID (`AW-XXXXXXXXXX`) and Conversion Label.
   - Create **Conversion 2**: `Free ATS Resume Scan` (Goal: *Submit lead form* or *Page view / Engagement*). Copy its Conversion Label.
2. Add these environment variables in Vercel / Render (and redeploy):
   ```env
   NEXT_PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX
   NEXT_PUBLIC_GOOGLE_ADS_ID=AW-XXXXXXXXXX
   NEXT_PUBLIC_GOOGLE_ADS_SIGNUP_LABEL=your_signup_label
   NEXT_PUBLIC_GOOGLE_ADS_ATS_LABEL=your_ats_label
   ```

---

## 2. Campaign Settings (To Avoid Wasting Budget)

| Setting | Recommended Value | Why |
|---|---|---|
| **Campaign Objective** | Leads (or Website Traffic) | Optimizes for sign-ups & ATS scans |
| **Campaign Type** | **Search** (Do NOT pick Performance Max initially) | Puts you directly at #1 on Google Search |
| **Networks** | **Uncheck** Display Network & Search Partners | Prevents low-quality clicks from random apps/sites |
| **Locations** | **India** (or target cities: Bengaluru, Hyderabad, Pune, Delhi NCR, Chennai, Mumbai) | Matches your `₹0` student & `₹899/mo` INR pricing |
| **Location Options** | **Presence**: *People in or regularly in your targeted locations* | Avoids out-of-country clicks |
| **Languages** | English | Matches site & ad copy |
| **Bidding (Week 1–2)** | **Maximize Clicks** with a **Max CPC cap** (e.g. ₹15–₹35) | Gathers initial click data safely |
| **Bidding (To Force #1)** | **Target Impression Share** → *Absolute top of results page* (80–90%) | Use on high-intent brand/ATS terms |
| **Bidding (After 15–30 conversions)** | Switch to **Maximize Conversions** | Lets Google bid automatically for sign-ups |

---

## 3. Ad Groups, Keywords & Landing Pages

Match each Ad Group 1:1 to its dedicated landing page so your **Quality Score stays 7–10/10** (lower CPC for the #1 slot).

### Ad Group A: Free ATS Resume Checker *(Best ROI / Lowest CPC)*
- **Final URL:** `https://applypulse.in/free-ats-resume-checker`
- **Keywords (Exact & Phrase Match):**
  - `[free ats resume checker]`
  - `[ats resume score checker]`
  - `"free ats resume scanner"`
  - `"check resume ats score free"`
  - `"ats resume checker for freshers"`
- **Responsive Search Ad Headlines (≤ 30 chars):**
  1. `Free ATS Resume Checker`
  2. `Instant 100-Point ATS Score`
  3. `No Login Required — 100% Free`
  4. `Pass Workday & Naukri ATS`
  5. `Find Missing Resume Keywords`
  6. `5-Pillar ATS Resume Audit`
  7. `Free Harvard ATS PDF Builder`
  8. `Check Your Resume in 5 Sec`
- **Descriptions (≤ 90 chars):**
  1. `Check your resume ATS score free with zero signup. Fix missing keywords in seconds.`
  2. `Built for Workday, Greenhouse, LinkedIn & Naukri. Get instant fixes & Harvard PDF.`

---

### Ad Group B: AI Auto Apply for Jobs *(Core Product)*
- **Final URL:** `https://applypulse.in/`
- **Keywords (Exact & Phrase Match):**
  - `[auto apply for jobs]`
  - `[ai job application tool]`
  - `"auto apply jobs india"`
  - `"auto apply job portal"`
  - `"ai career copilot"`
- **Responsive Search Ad Headlines (≤ 30 chars):**
  1. `Auto Apply to 125+ Job Portals`
  2. `AI Job Application Copilot`
  3. `₹0 Free for College Students`
  4. `Apply on LinkedIn & Naukri`
  5. `Direct HR Email Outreach`
  6. `Gmail Interview Reply Tracker`
  7. `6-Level AI Mock Interviews`
  8. `Stop Applying Manually Daily`
- **Descriptions (≤ 90 chars):**
  1. `Auto apply across LinkedIn, Naukri, Workday & 125+ portals with AI ATS tailoring.`
  2. `100% Free (₹0) for graduating students. Includes direct HR outreach & mock interviews.`

---

### Ad Group C: Platform-Specific Auto Apply *(High Intent)*
Create separate ad groups (or split by URL) for your `/auto-apply/[slug]` pages:
- **Naukri URL:** `https://applypulse.in/auto-apply/naukri`
  - Keywords: `[auto apply naukri]`, `"naukri auto apply tool"`, `"auto apply jobs naukri"`
- **LinkedIn URL:** `https://applypulse.in/auto-apply/linkedin`
  - Keywords: `[auto apply linkedin]`, `"linkedin easy apply bot"`, `"ai linkedin job applier"`
- **Workday URL:** `https://applypulse.in/auto-apply/workday`
  - Keywords: `[workday autofill extension]`, `"workday job application autofill"`, `"auto fill workday forms"`

---

### Ad Group D: Competitor Comparison *(High Conversion)*
- **Simplify URL:** `https://applypulse.in/vs/simplify`
  - Keywords: `[simplify copilot alternative]`, `"simplify jobs alternative india"`
- **FastApply URL:** `https://applypulse.in/vs/fastapply`
  - Keywords: `[fastapply alternative]`, `"fastapply pricing alternative"`
- **LazyApply URL:** `https://applypulse.in/vs/lazyapply`
  - Keywords: `[lazyapply alternative]`, `"cheaper lazyapply alternative"`

---

## 4. Negative Keywords (Add at Campaign Level Immediately)

Add these so you don't pay for job-seeker queries looking for government/offline jobs or recruiters trying to hire:
```text
government jobs
sarkari
sarkari naukri
govt job
work from home data entry
part time typing
free job posting
hire employees
recruiter login
employer login
post a job
resume writing service near me
```

---

## 5. Ad Assets (Extensions) — Boost Click-Through Rate

Add these at the **Campaign** level so your ad takes up more vertical space at #1:

- **Sitelink Assets:**
  - `Free ATS Resume Checker` → `https://applypulse.in/free-ats-resume-checker`
  - `Auto Apply on Naukri` → `https://applypulse.in/auto-apply/naukri`
  - `Auto Apply on LinkedIn` → `https://applypulse.in/auto-apply/linkedin`
  - `Compare vs Simplify` → `https://applypulse.in/vs/simplify`
- **Callout Assets:**
  - `₹0 Full Access for Students`
  - `No Credit Card Needed`
  - `125+ Global & India Portals`
  - `Harvard ATS PDF Builder`
- **Structured Snippets (Header: Features):**
  - `5-Pillar ATS Checker`, `Universal ATS Autofill`, `Direct HR Outreach`, `Gmail Reply Tracker`, `AI Mock Interviews`
