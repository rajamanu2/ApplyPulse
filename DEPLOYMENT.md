# Deploying ApplyPulse for ~350 RN Students (Production Guide)

ApplyPulse is **already a complete, production-ready full-stack web app** built with:
- **Next.js 15 + TypeScript** (App Router + 24 backend API routes)
- **SQLite in WAL Mode (`node:sqlite`)** with concurrency indexes (`busy_timeout = 5000`) — easily handles **350–1,000+ students** on a single node
- **Local Persistent Storage (`/app/data`)** for `portal.db` + 350+ student PDF resumes (`resumes/`)
- **AES-256-GCM Encryption** (`AUTH_SECRET`) for student Gmail App Passwords & HTTP-only session cookies
- **Pre-bundled 182 HR Contacts (`seed/`)** + Hourly Auto-Apply & Gmail IMAP Inbox Sync

> **Important Hosting Rule:** Host **ApplyPulse (`applypulse.in`)** on **Hostinger** (Hostinger Node.js Web Hosting or Hostinger Ubuntu VPS) — **NOT** on Vercel or Netlify serverless functions, because serverless wipes local files (`portal.db` & uploaded PDFs) on restart and blocks SMTP/IMAP sockets.

---

## Option A (Primary Production Target — `applypulse.in`): Hostinger Node.js Web Hosting

`applypulse.in` is configured on **Hostinger** (`u447634323`, Node.js 22 + Next.js 15).

1. **Set Environment Variables in Hostinger hPanel → Websites → `applypulse.in` → Node.js / Environment Variables:**
   - `NODE_ENV` = `production`
   - `NEXT_PUBLIC_SITE_URL` = `https://applypulse.in`
   - `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` = *(from Google Search Console)*
   - `NEXT_PUBLIC_GA_MEASUREMENT_ID` = *(from Google Analytics 4, e.g. `G-XXXXXXXXXX`)*
   - `NEXT_PUBLIC_GOOGLE_ADS_ID` = *(from Google Ads, e.g. `AW-XXXXXXXXXX`)*
   - `NEXT_PUBLIC_GOOGLE_ADS_SIGNUP_LABEL` = *(Google Ads sign-up conversion label)*
   - `NEXT_PUBLIC_GOOGLE_ADS_ATS_LABEL` = *(Google Ads ATS scan conversion label)*
   - `DATA_DIR` = `./data` (or persistent path)
   - `COOKIE_SECURE` = `true`
   - `AUTH_SECRET` = *(64-character random hex secret)*
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD` = *(your admin credentials)*
2. **Deploy from Local or GitHub:**
   - Deploy `student-job-portal/` directly to Hostinger (`hosting_deploy` with `type: "nodejs"`, `appType: "next"`, `nodeVersion: 22`, `packageManager: "npm"`).
   - Hostinger automatically runs `npm install`, `npm run build`, and starts the Next.js server behind HTTPS for `https://applypulse.in`.

---

## Option B (Alternative Persistent Volume Host): Railway.app

Railway supports Docker + Persistent Volumes + outbound Gmail IMAP/SMTP SSL (ports `465` / `993`):

1. **Push `student-job-portal` to GitHub:**
   ```bash
   cd student-job-portal
   git init
   git add .
   git commit -m "ApplyPulse production portal for 350 RN students"
   git branch -M main
   git remote add origin https://github.com/<your-username>/applypulse-portal.git
   git push -u origin main
   ```
2. Go to **https://railway.app** → **New Project** → **Deploy from GitHub Repo** → select `applypulse-portal`.
3. **Attach a Persistent Volume** (critical so student accounts & resumes are saved permanently):
   - Right-click your service in Railway → **Attach Volume** → set Mount Path to **`/app/data`**.
4. Go to **Variables** tab and set:
   - `NODE_ENV` = `production`
   - `DATA_DIR` = `/app/data`
   - `COOKIE_SECURE` = `true`
   - `AUTH_SECRET` = *(any 64-character random string)*
   - `ADMIN_EMAIL` = `admin@apc.edu` *(or your official admin email)*
   - `ADMIN_PASSWORD` = *(your strong admin password)*
5. Go to **Settings → Networking → Generate Domain** (or attach your custom domain like `placements.rncenters.org`).

---

## Option B (1-Click Blueprint, ~$7/mo + $1.25 Disk): Render.com

*(Note: Use Render **Starter ($7/mo)** or higher — Render's $0 Free tier has no persistent disk and blocks outbound SMTP emails).*

1. Push `student-job-portal` to GitHub (same steps above).
2. Open **https://dashboard.render.com** → **New +** → **Blueprint** → select your GitHub repo.
3. Render automatically reads `render.yaml`, builds the `Dockerfile`, and attaches a **5 GB Persistent Disk** at `/app/data` (plenty of room for 350+ student PDF resumes + SQLite DB).
4. Enter your `ADMIN_PASSWORD` when prompted and click **Apply**.

---

## Option C (Best Control for 350+ Students, ~$6–$12/mo): Ubuntu VPS (Hostinger / DigitalOcean / Hetzner / AWS Lightsail)

A **2 vCPU / 4 GB RAM / 50 GB SSD** Ubuntu 24.04 VPS easily serves all 350 students simultaneously with sub-10ms database latency and unrestricted Gmail SMTP/IMAP:

```bash
# 1. SSH into your Ubuntu VPS and install Docker + Caddy (auto-HTTPS)
curl -fsSL https://get.docker.com | sh
sudo apt update && sudo apt install -y caddy

# 2. Clone your repo
git clone https://github.com/<your-username>/applypulse-portal.git
cd applypulse-portal

# 3. Create production .env
cp .env.example .env
nano .env
# Set:
#   AUTH_SECRET=<long-64-char-random-secret>
#   COOKIE_SECURE=true
#   ADMIN_EMAIL=admin@apc.edu
#   ADMIN_PASSWORD=<strong-password>

# 4. Launch ApplyPulse container (auto-restarts on reboot)
sudo docker compose up -d --build

# 5. Point your domain (e.g. placements.yourdomain.com) A-record to VPS IP, then enable automatic HTTPS:
sudo tee /etc/caddy/Caddyfile << 'EOF'
placements.yourdomain.com {
    reverse_proxy 127.0.0.1:3000
}
EOF
sudo systemctl reload caddy
```

---

## Onboarding All 350 RN Students in 2 Minutes

Once your live HTTPS URL is up:
1. Sign in as Admin (`ADMIN_EMAIL` / `ADMIN_PASSWORD`).
2. In **Registered RN Students**, click **Download Sample CSV** → paste all **350 students** (`Full Name, Email, Phone, Center [Koyyuru/Chintapalli/Araku/Pedabayalu/Paderu], Branch, Graduation Year, Password`) into Excel/CSV → click **Bulk Import 300+ Students**!
3. Share the portal URL with all 5 RN Centres (`Koyyuru`, `Chintapalli`, `Araku`, `Pedabayalu`, `Paderu`).
4. Each student logs in, uploads their PDF resume, links their LinkedIn URL, adds their 16-character Google App Password (`myaccount.google.com/apppasswords`) for live HR emails + Gmail Reply/Interview Sync, and clicks **Auto-Apply All Jobs**!
