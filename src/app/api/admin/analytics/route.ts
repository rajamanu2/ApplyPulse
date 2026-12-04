import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getAdminSubscriptionMetrics } from "@/lib/subscriptions";

export const dynamic = "force-dynamic";

function buildDateRange(days: number): string[] {
  const dates: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const url = new URL(request.url);
  const rawDays = Number(url.searchParams.get("days") || "30");
  const days = rawDays === 7 || rawDays === 90 ? rawDays : 30;
  const windowModifier = `-${days} days`;

  const db = getDb();

  // 1. Website Traffic KPIs
  const trafficSummary = db
    .prepare(
      `SELECT
         COUNT(*) as views_all_time,
         COUNT(DISTINCT visitor_id) as unique_all_time,
         SUM(CASE WHEN date(created_at) = date('now') THEN 1 ELSE 0 END) as views_today,
         COUNT(DISTINCT CASE WHEN date(created_at) = date('now') THEN visitor_id END) as unique_today,
         SUM(CASE WHEN created_at >= datetime('now', '-7 days') THEN 1 ELSE 0 END) as views_7d,
         COUNT(DISTINCT CASE WHEN created_at >= datetime('now', '-7 days') THEN visitor_id END) as unique_7d,
         SUM(CASE WHEN created_at >= datetime('now', '-30 days') THEN 1 ELSE 0 END) as views_30d,
         COUNT(DISTINCT CASE WHEN created_at >= datetime('now', '-30 days') THEN visitor_id END) as unique_30d,
         SUM(CASE WHEN created_at >= datetime('now', ?) THEN 1 ELSE 0 END) as views_window,
         COUNT(DISTINCT CASE WHEN created_at >= datetime('now', ?) THEN visitor_id END) as unique_window
       FROM page_views`
    )
    .get(windowModifier, windowModifier) as Record<string, number | null>;

  const topPages = db
    .prepare(
      `SELECT path,
              COUNT(*) as views,
              COUNT(DISTINCT visitor_id) as unique_visitors
       FROM page_views
       WHERE created_at >= datetime('now', ?)
       GROUP BY path
       ORDER BY views DESC
       LIMIT 10`
    )
    .all(windowModifier) as { path: string; views: number; unique_visitors: number }[];

  const topSources = db
    .prepare(
      `SELECT COALESCE(NULLIF(TRIM(utm_source), ''), NULLIF(TRIM(referrer), ''), 'Direct') as source,
              COUNT(*) as views,
              COUNT(DISTINCT visitor_id) as unique_visitors
       FROM page_views
       WHERE created_at >= datetime('now', ?)
       GROUP BY source
       ORDER BY views DESC
       LIMIT 10`
    )
    .all(windowModifier) as { source: string; views: number; unique_visitors: number }[];

  // 2. Students Joined KPIs & Recent Signups
  const signupSummary = db
    .prepare(
      `SELECT
         COUNT(*) as total_students,
         SUM(CASE WHEN date(created_at) = date('now') THEN 1 ELSE 0 END) as joined_today,
         SUM(CASE WHEN created_at >= datetime('now', '-7 days') THEN 1 ELSE 0 END) as joined_7d,
         SUM(CASE WHEN created_at >= datetime('now', '-30 days') THEN 1 ELSE 0 END) as joined_30d,
         SUM(CASE WHEN created_at >= datetime('now', ?) THEN 1 ELSE 0 END) as joined_window
       FROM users
       WHERE role = 'student'`
    )
    .get(windowModifier) as Record<string, number | null>;

  const recentStudents = db
    .prepare(
      `SELECT u.id, u.full_name, u.email,
              COALESCE(NULLIF(TRIM(u.center), ''), 'Remote / Global') as center,
              COALESCE(u.college_branch, '') as college_branch,
              u.created_at,
              COALESCE(s.plan_id, 'free_trial') as plan_id,
              COALESCE(p.candidate_track, 'student_passout') as candidate_track
       FROM users u
       LEFT JOIN (
         SELECT user_id, plan_id
         FROM subscriptions
         WHERE id IN (SELECT MAX(id) FROM subscriptions GROUP BY user_id)
       ) s ON s.user_id = u.id
       LEFT JOIN student_profiles p ON p.user_id = u.id
       WHERE u.role = 'student'
       ORDER BY u.id DESC
       LIMIT 20`
    )
    .all() as {
    id: number;
    full_name: string;
    email: string;
    center: string;
    college_branch: string;
    created_at: string;
    plan_id: string;
    candidate_track: string;
  }[];

  // 3. Revenue & Subscriptions
  const subMetrics = getAdminSubscriptionMetrics();

  const revSummary = db
    .prepare(
      `SELECT
         COALESCE(SUM(amount_inr), 0) as rev_all_time,
         COALESCE(SUM(CASE WHEN date(created_at) = date('now') THEN amount_inr ELSE 0 END), 0) as rev_today,
         COALESCE(SUM(CASE WHEN created_at >= datetime('now', '-7 days') THEN amount_inr ELSE 0 END), 0) as rev_7d,
         COALESCE(SUM(CASE WHEN created_at >= datetime('now', '-30 days') THEN amount_inr ELSE 0 END), 0) as rev_30d,
         COALESCE(SUM(CASE WHEN created_at >= datetime('now', ?) THEN amount_inr ELSE 0 END), 0) as rev_window,
         COUNT(*) as tx_all_time,
         SUM(CASE WHEN created_at >= datetime('now', ?) THEN 1 ELSE 0 END) as tx_window
       FROM payment_transactions
       WHERE status = 'paid'`
    )
    .get(windowModifier, windowModifier) as Record<string, number | null>;

  // 4. Daily Time-Series (Traffic, Signups, Revenue)
  const dailyViewsRows = db
    .prepare(
      `SELECT date(created_at) as d,
              COUNT(*) as views,
              COUNT(DISTINCT visitor_id) as unique_visitors
       FROM page_views
       WHERE created_at >= datetime('now', ?)
       GROUP BY date(created_at)`
    )
    .all(windowModifier) as { d: string; views: number; unique_visitors: number }[];

  const dailySignupsRows = db
    .prepare(
      `SELECT date(created_at) as d, COUNT(*) as signups
       FROM users
       WHERE role = 'student' AND created_at >= datetime('now', ?)
       GROUP BY date(created_at)`
    )
    .all(windowModifier) as { d: string; signups: number }[];

  const dailyRevenueRows = db
    .prepare(
      `SELECT date(created_at) as d,
              COALESCE(SUM(amount_inr), 0) as revenue_inr,
              COUNT(*) as tx_count
       FROM payment_transactions
       WHERE status = 'paid' AND created_at >= datetime('now', ?)
       GROUP BY date(created_at)`
    )
    .all(windowModifier) as { d: string; revenue_inr: number; tx_count: number }[];

  const viewsByDate = new Map(dailyViewsRows.map((r) => [r.d, r]));
  const signupsByDate = new Map(dailySignupsRows.map((r) => [r.d, r.signups]));
  const revByDate = new Map(dailyRevenueRows.map((r) => [r.d, r]));

  const dateKeys = buildDateRange(days);
  const dailySeries = dateKeys.map((date) => {
    const v = viewsByDate.get(date);
    const rev = revByDate.get(date);
    return {
      date,
      views: Number(v?.views || 0),
      uniqueVisitors: Number(v?.unique_visitors || 0),
      signups: Number(signupsByDate.get(date) || 0),
      revenueInr: Number(rev?.revenue_inr || 0),
      txCount: Number(rev?.tx_count || 0),
    };
  });

  const uniqueWindow = Number(trafficSummary?.unique_window || 0);
  const viewsWindow = Number(trafficSummary?.views_window || 0);
  const joinedWindow = Number(signupSummary?.joined_window || 0);
  const revWindow = Number(revSummary?.rev_window || 0);
  const totalStudents = Number(signupSummary?.total_students || subMetrics.totalStudents || 0);

  // Previous-period comparisons (e.g. -60d..-30d vs -30d..now)
  const prevStartModifier = `-${days * 2} days`;
  const prevTraffic = db
    .prepare(
      `SELECT COUNT(*) as views_prev, COUNT(DISTINCT visitor_id) as unique_prev
       FROM page_views
       WHERE created_at >= datetime('now', ?) AND created_at < datetime('now', ?)`
    )
    .get(prevStartModifier, windowModifier) as { views_prev: number; unique_prev: number } | undefined;

  const prevSignups = db
    .prepare(
      `SELECT COUNT(*) as joined_prev
       FROM users
       WHERE role = 'student' AND created_at >= datetime('now', ?) AND created_at < datetime('now', ?)`
    )
    .get(prevStartModifier, windowModifier) as { joined_prev: number } | undefined;

  const prevRev = db
    .prepare(
      `SELECT COALESCE(SUM(amount_inr), 0) as rev_prev
       FROM payment_transactions
       WHERE status = 'paid' AND created_at >= datetime('now', ?) AND created_at < datetime('now', ?)`
    )
    .get(prevStartModifier, windowModifier) as { rev_prev: number } | undefined;

  const calcGrowthPct = (curr: number, prev: number): number => {
    if (prev <= 0) return curr > 0 ? 100 : 0;
    return Math.round(((curr - prev) / prev) * 1000) / 10;
  };

  const viewsGrowthPct = calcGrowthPct(viewsWindow, Number(prevTraffic?.views_prev || 0));
  const uniqueGrowthPct = calcGrowthPct(uniqueWindow, Number(prevTraffic?.unique_prev || 0));
  const signupsGrowthPct = calcGrowthPct(joinedWindow, Number(prevSignups?.joined_prev || 0));
  const revenueGrowthPct = calcGrowthPct(revWindow, Number(prevRev?.rev_prev || 0));

  // Forecasting (30-day & 12-month run-rate + growth-adjusted projection)
  const effectiveDays = Math.max(1, days);
  const dailyViewsAvg = viewsWindow / effectiveDays;
  const dailySignupsAvg = joinedWindow / effectiveDays;
  const dailyRevAvg = revWindow / effectiveDays;
  const growthMultiplier = 1 + Math.max(-0.25, Math.min(0.5, signupsGrowthPct / 400));

  const projectedViews30d = Math.round(dailyViewsAvg * 30 * growthMultiplier);
  const projectedSignups30d = Math.round(dailySignupsAvg * 30 * growthMultiplier);
  const avgRevPerPaid =
    subMetrics.paidSubscribers > 0
      ? Math.round(subMetrics.mrrInr / subMetrics.paidSubscribers)
      : 1499;
  const conversionRate =
    totalStudents > 0 ? subMetrics.paidSubscribers / totalStudents : 0.15;
  const projectedNewPaid30d = Math.round(projectedSignups30d * conversionRate);
  const projectedMrrNextMonthInr =
    subMetrics.mrrInr + projectedNewPaid30d * avgRevPerPaid;
  const projectedRevenue30dInr = Math.max(
    Math.round(dailyRevAvg * 30 * growthMultiplier),
    projectedMrrNextMonthInr
  );
  const projectedArr12mInr = projectedMrrNextMonthInr * 12;

  const forecastSeries: { date: string; projectedViews: number; projectedSignups: number; projectedRevenueInr: number }[] = [];
  const nowDate = new Date();
  for (let i = 1; i <= 14; i++) {
    const fd = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate() + i));
    const stepFactor = 1 + (i / 14) * (growthMultiplier - 1);
    forecastSeries.push({
      date: fd.toISOString().slice(0, 10),
      projectedViews: Math.round(dailyViewsAvg * stepFactor),
      projectedSignups: Math.round(dailySignupsAvg * stepFactor * 10) / 10,
      projectedRevenueInr: Math.round((projectedMrrNextMonthInr / 30) * stepFactor),
    });
  }

  const visitorToSignupPct =
    uniqueWindow > 0 ? Math.min(100, Math.round((joinedWindow / uniqueWindow) * 1000) / 10) : 0;
  const signupToPaidPct =
    totalStudents > 0 ? Math.round((subMetrics.paidSubscribers / totalStudents) * 1000) / 10 : 0;

  return NextResponse.json({
    ok: true,
    days,
    traffic: {
      viewsToday: Number(trafficSummary?.views_today || 0),
      views7d: Number(trafficSummary?.views_7d || 0),
      views30d: Number(trafficSummary?.views_30d || 0),
      viewsWindow,
      viewsAllTime: Number(trafficSummary?.views_all_time || 0),
      uniqueToday: Number(trafficSummary?.unique_today || 0),
      unique7d: Number(trafficSummary?.unique_7d || 0),
      unique30d: Number(trafficSummary?.unique_30d || 0),
      uniqueWindow,
      uniqueAllTime: Number(trafficSummary?.unique_all_time || 0),
      topPages,
      topSources,
    },
    signups: {
      totalStudents,
      joinedToday: Number(signupSummary?.joined_today || 0),
      joined7d: Number(signupSummary?.joined_7d || 0),
      joined30d: Number(signupSummary?.joined_30d || 0),
      joinedWindow,
      passoutStudentsCount: subMetrics.passoutStudentsFullAccess,
      workingProfessionalsCount: subMetrics.workingProfessionalsCount,
      recentStudents,
    },
    revenue: {
      mrrInr: subMetrics.mrrInr,
      arrInr: subMetrics.arrInr,
      totalCollectedRevenueInr: Number(revSummary?.rev_all_time || subMetrics.totalCollectedRevenueInr || 0),
      revenueTodayInr: Number(revSummary?.rev_today || 0),
      revenue7dInr: Number(revSummary?.rev_7d || 0),
      revenue30dInr: Number(revSummary?.rev_30d || 0),
      revenueWindowInr: revWindow,
      txAllTime: Number(revSummary?.tx_all_time || 0),
      txWindow: Number(revSummary?.tx_window || 0),
      paidSubscribers: subMetrics.paidSubscribers,
      trialSubscribers: subMetrics.trialSubscribers,
      studentFullAccessCount: subMetrics.tierBreakdown.student_full_access,
      tierBreakdown: subMetrics.tierBreakdown,
      recentTransactions: subMetrics.recentTransactions,
    },
    growth: {
      viewsGrowthPct,
      uniqueGrowthPct,
      signupsGrowthPct,
      revenueGrowthPct,
    },
    forecast: {
      projectedViews30d,
      projectedSignups30d,
      projectedNewPaid30d,
      projectedRevenue30dInr,
      projectedMrrNextMonthInr,
      projectedArr12mInr,
      forecastSeries,
    },
    subscribers: subMetrics.subscribers,
    funnel: {
      visitorToSignupPct,
      signupToPaidPct,
    },
    dailySeries,
  });
  } catch (err) {
    console.error("[API /api/admin/analytics GET] Error:", err);
    return NextResponse.json(
      { error: "Failed to load admin analytics" },
      { status: 500 }
    );
  }
}
