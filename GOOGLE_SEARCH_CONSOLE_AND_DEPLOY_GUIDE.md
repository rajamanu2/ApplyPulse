# Google Search Console & Production Deploy Guide (ApplyPulse)

This runbook walks through deploying `student-job-portal` with the right SEO environment variables on **Vercel** or **Render**, verifying your domain in **Google Search Console (GSC)**, submitting your sitemap, requesting indexing on priority landing pages, and running a post-deploy verification checklist.

> **Important:** `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` are `NEXT_PUBLIC_*` variables. Next.js embeds them into the build output at build time—**you must trigger a fresh redeploy/rebuild** whenever you add or change them.

---

## 1. Set Environment Variables & Redeploy

Replace `https://applypulse.in` with your actual production domain (no trailing slash). Leave `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` blank until you copy the token in Step 2A (or skip it if you use DNS TXT verification in Step 2B).

### Option A: Vercel (Dashboard or CLI)

This repo includes `vercel.json` targeting the Next.js web service at `.`.

#### Via Vercel Dashboard
1. Open your project in the [Vercel Dashboard](https://vercel.com/dashboard).
2. Go to **Settings → Environment Variables**.
3. Add the following variables for **Production** (and optionally **Preview**):
   - **Key:** `NEXT_PUBLIC_SITE_URL`  
     **Value:** `https://<your-domain>` (e.g. `https://applypulse.in`)
   - **Key:** `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`  
     **Value:** `<your-gsc-verification-token>` (only the `content` value, not the full `<meta>` tag)
4. Go to **Deployments**, click the **`⋯`** menu on the latest production deployment, and click **Redeploy** (leave **Use existing Build Cache** unchecked so the new env vars are baked in).

#### Via Vercel CLI (Copy-Paste)
```bash
# Run from student-job-portal/
vercel env add NEXT_PUBLIC_SITE_URL production
# When prompted, enter: https://<your-domain>

vercel env add NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION production
# When prompted, enter: <your-gsc-verification-token>

# Trigger a fresh production build & deploy
vercel --prod
```

---

### Option B: Render (Dashboard or Blueprint)

This repo includes `render.yaml` defining the Docker web service `applypulse-rn-portal` with health check `/api/health` and persistent disk `/app/data`.

#### Via Render Dashboard
1. Open the [Render Dashboard](https://dashboard.render.com/) and select your **`applypulse-rn-portal`** service.
2. Go to **Environment** in the left sidebar.
3. Click **Add Environment Variable** and add:
   - **Key:** `NEXT_PUBLIC_SITE_URL`  
     **Value:** `https://<your-domain>` (e.g. `https://applypulse.in`)
   - **Key:** `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`  
     **Value:** `<your-gsc-verification-token>`
4. Click **Save Changes**.
5. Click **Manual Deploy → Clear build cache & deploy** so Next.js rebuilds with the updated `NEXT_PUBLIC_*` values.

#### Optional: Add to `render.yaml` (Blueprint Sync)
If you manage Render via Blueprints, you can also declare the keys under `envVars:` in `render.yaml`:
```yaml
      - key: NEXT_PUBLIC_SITE_URL
        value: https://applypulse.in
      - key: NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
        sync: false
```

---

## 2. Verify Your Domain in Google Search Console

Open [Google Search Console](https://search.google.com/search-console) and click **Add property** in the top-left property selector.

### Method A: HTML Meta Tag (URL Prefix Property — Fastest with Next.js)

1. Choose **URL prefix** and enter your canonical production URL:
   ```text
   https://<your-domain>
   ```
   *(Match the exact protocol `https://` and `www` vs non-`www` used in `NEXT_PUBLIC_SITE_URL`.)*
2. Under **Other verification methods**, expand **HTML tag**.
3. Google will show a snippet like:
   ```html
   <meta name="google-site-verification" content="AbCdEf1234567890_exampleToken" />
   ```
4. Copy **only the token inside `content="..."`** (e.g., `AbCdEf1234567890_exampleToken`).
5. Set `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` to that token in Vercel or Render (Step 1) and **redeploy**.
   - `src/app/layout.tsx` automatically injects `<meta name="google-site-verification" content="..." />` via Next.js `metadata.verification.google` whenever `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` is non-empty.
6. Confirm the tag is live (see Step 5), then return to Google Search Console and click **Verify**.

### Method B: DNS TXT Record (Domain Property — Recommended for Full Domain Coverage)

A **Domain** property covers `http://`, `https://`, `www`, apex, and all subdomains automatically and does not require a redeploy.

1. Choose **Domain** and enter your bare domain (no `https://`):
   ```text
   applypulse.in
   ```
2. Copy the TXT record value provided by Google:
   ```text
   google-site-verification=<your-dns-token>
   ```
3. In your DNS provider (Cloudflare, Namecheap, GoDaddy, Route 53, Porkbun, etc.), add a new record:

   | Field | Value |
   |---|---|
   | **Type** | `TXT` |
   | **Name / Host** | `@` (or your root domain, e.g. `applypulse.in`) |
   | **Value / Content** | `google-site-verification=<your-dns-token>` |
   | **TTL** | `Auto` or `3600` (1 hour) |

4. Wait 2–15 minutes for DNS propagation and verify from your terminal:
   ```bash
   # macOS / Linux
   dig +short TXT applypulse.in

   # Windows PowerShell
   Resolve-DnsName -Name applypulse.in -Type TXT
   ```
5. Return to Google Search Console and click **Verify**.

> **Tip:** You can enable **both** methods (DNS TXT for a Domain property + HTML meta tag for the exact `https://` URL-prefix property) so verification never breaks even if DNS or templates change later.

---

## 3. Submit Sitemap & Check `robots.txt`

### Check `robots.txt`
Verify `https://<your-domain>/robots.txt` is publicly reachable and points to your production domain (not `localhost` or a temporary preview URL). Expected output from `src/app/robots.ts`:

```text
User-Agent: *
Allow: /
Allow: /free-ats-resume-checker
Allow: /auto-apply/
Allow: /vs/
Disallow: /api/
Disallow: /admin

Host: https://<your-domain>
Sitemap: https://<your-domain>/sitemap.xml
```

### Submit `sitemap.xml` in Google Search Console
1. In Google Search Console, select your verified property.
2. In the left sidebar, click **Indexing → Sitemaps**.
3. Under **Add a new sitemap**, enter:
   ```text
   sitemap.xml
   ```
   *(Full URL: `https://<your-domain>/sitemap.xml`)*
4. Click **Submit**.
5. Refresh the page after 1–2 minutes and verify **Status** shows **Success** and **Discovered pages** shows **12** (from `src/app/sitemap.ts`: `/`, `/free-ats-resume-checker`, 6 `/auto-apply/*` pages, and 4 `/vs/*` pages).

---

## 4. Request Indexing on Priority URLs

Use the **URL Inspection** bar at the very top of Google Search Console to trigger fast initial crawling for the 7 priority landing pages.

For **each** URL below:
1. Paste the full URL into the top **Inspect any URL** search bar and press **Enter**.
2. Wait for the inspection result, then click **Test Live URL** (optional sanity check that Googlebot sees HTTP 200 and no `noindex`).
3. Click **Request Indexing**.

### Priority URLs to Request Indexing (Copy-Paste List)

Replace `<your-domain>` with your live domain (e.g. `applypulse.in`):

```text
https://<your-domain>/
https://<your-domain>/free-ats-resume-checker
https://<your-domain>/auto-apply/naukri
https://<your-domain>/auto-apply/linkedin
https://<your-domain>/auto-apply/workday
https://<your-domain>/vs/fastapply
https://<your-domain>/vs/simplify
```

*(Note: Google Search Console enforces a daily quota of ~10–12 manual indexing requests per property. Submit these 7 first; Google will discover the remaining 5 sitemap routes—`/auto-apply/indeed`, `/auto-apply/greenhouse`, `/auto-apply/lever`, `/vs/lazyapply`, `/vs/loopcv`—automatically via `sitemap.xml`, or you can request them the next day.)*

---

## 5. Post-Deploy Live Verification Checklist

### A. Terminal `curl` Checks (Bash / macOS / Linux)

```bash
DOMAIN="https://applypulse.in"

# 1. Check health endpoint (Render / uptime monitoring)
curl -fsS -I "$DOMAIN/api/health"

# 2. Check robots.txt and confirm live domain in Sitemap & Host
curl -fsS "$DOMAIN/robots.txt"

# 3. Check sitemap.xml returns XML with all production URLs
curl -fsS "$DOMAIN/sitemap.xml" | grep -o "<loc>[^<]*</loc>"

# 4. Check Google Search Console verification meta tag in <head>
curl -fsS "$DOMAIN/" | grep -i "google-site-verification"

# 5. Check canonical tag, OpenGraph URL, and JSON-LD structured data
curl -fsS "$DOMAIN/" | grep -iE 'rel="canonical"|og:url|application/ld\+json'

# 6. Verify HTTP 200 status on all 7 priority SEO routes
for path in \
  "/" \
  "/free-ats-resume-checker" \
  "/auto-apply/naukri" \
  "/auto-apply/linkedin" \
  "/auto-apply/workday" \
  "/vs/fastapply" \
  "/vs/simplify"; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "$DOMAIN$path")
  echo "$code  $DOMAIN$path"
done
```

### B. Terminal Checks (Windows PowerShell)

```powershell
$domain = "https://applypulse.in"

# 1. Check robots.txt
(Invoke-WebRequest "$domain/robots.txt" -UseBasicParsing).Content

# 2. Check sitemap.xml URLs
[xml]$sm = (Invoke-WebRequest "$domain/sitemap.xml" -UseBasicParsing).Content
$sm.urlset.url.loc

# 3. Check google-site-verification meta tag
$html = (Invoke-WebRequest "$domain/" -UseBasicParsing).Content
[regex]::Matches($html, '<meta[^>]*google-site-verification[^>]*>') | ForEach-Object { $_.Value }

# 4. Verify HTTP 200 on all 7 priority routes
$paths = @(
  "/",
  "/free-ats-resume-checker",
  "/auto-apply/naukri",
  "/auto-apply/linkedin",
  "/auto-apply/workday",
  "/vs/fastapply",
  "/vs/simplify"
)
foreach ($p in $paths) {
  $res = Invoke-WebRequest "$domain$p" -UseBasicParsing
  Write-Host "$($res.StatusCode)  $domain$p"
}
```

### C. Browser & Google Tool Checklist

- [ ] **HTTPS & Canonical Redirect:** Opening `http://<your-domain>` redirects cleanly (`301`/`308`) to `https://<your-domain>`.
- [ ] **View Page Source (`Ctrl+U`):** On `/`, confirm:
  - `<meta name="google-site-verification" content="..." />` is present (if using Method A).
  - `<link rel="canonical" href="https://<your-domain>" />` matches `NEXT_PUBLIC_SITE_URL`.
  - `<meta name="robots" content="index, follow" />` is present (no accidental `noindex`).
  - Two `<script type="application/ld+json">` blocks exist (`Organization` and `SoftwareApplication`).
- [ ] **Rich Results Test:** Run `https://<your-domain>/` and `https://<your-domain>/free-ats-resume-checker` through [Google Rich Results Test](https://search.google.com/test/rich-results) and confirm zero JSON-LD syntax errors.
- [ ] **Mobile & Core Web Vitals:** Run `https://<your-domain>/` through [PageSpeed Insights](https://pagespeed.web.dev/) to verify mobile rendering and SEO score.
- [ ] **Admin & API Disallowed:** Confirm `/robots.txt` includes `Disallow: /api/` and `Disallow: /admin`.
- [ ] **GSC Coverage:** Check back in 24–72 hours under **Indexing → Pages** in Google Search Console to confirm submitted URLs transition to **Indexed**.
