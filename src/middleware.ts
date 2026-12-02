import { NextResponse, type NextRequest } from "next/server";

const BLOCKED_USER_AGENT_PATTERN =
  /httrack|cyotek|webcopier|sitesucker|teleport|offline\s*explorer|webstripper|websucker|\bwget\b|\bcurl\/|libwww-perl|python-requests|python-urllib|aiohttp|httpx|scrapy|go-http-client|\baxios\/|node-fetch|\bundici\b|playwright|puppeteer|headlesschrome|phantomjs|selenium|nikto|sqlmap|\bnmap\b|masscan|dirbuster|gobuster|feroxbuster|wpscan|nuclei|zgrab|ia_archiver|archive\.org_bot|ccbot|gptbot|bytespider/i;

const BLOCKED_PATH_PATTERN =
  /(?:\.map$|^\/\.git|^\/\.env|^\/package(?:-lock)?\.json$|^\/tsconfig\.json$|^\/next\.config|^\/__nextjs)/i;

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (BLOCKED_PATH_PATTERN.test(pathname)) {
    return new NextResponse("Access denied", {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const isVercelCron = request.headers.get("x-vercel-cron") === "1";
  const ua = request.headers.get("user-agent") || "";
  if (!isVercelCron && (!ua.trim() || BLOCKED_USER_AGENT_PATTERN.test(ua))) {
    return new NextResponse("Access denied", {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const response = NextResponse.next();
  response.headers.delete("x-powered-by");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Robots-Tag", "noarchive, nosnippet");
  return response;
}

export const config = {
  matcher: ["/((?!_next/image|favicon.ico|icon.svg).*)"],
};
