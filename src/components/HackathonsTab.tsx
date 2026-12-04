"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Globe,
  Trophy,
  Calendar,
  Clock,
  Users,
  ExternalLink,
  Bookmark,
  CheckCircle2,
  RefreshCw,
  Search,
  Sparkles,
  ShieldCheck,
  Award,
  MapPin,
  Flame,
  Zap,
  Rocket,
  ChevronDown,
  ChevronUp,
  Building2,
  Tag,
  Check,
  AlertCircle,
} from "lucide-react";
import {
  GLOBAL_HACKATHON_PLATFORMS,
  buildPlatformSearchUrl,
} from "@/lib/hackathon-platforms";

export interface HackathonItem {
  id: number;
  external_id: string;
  platform: string;
  title: string;
  organizer: string;
  location: string;
  mode: "Online" | "In-Person" | "Hybrid" | string;
  region: "Global" | "India" | "Americas" | "Europe" | "APAC" | string;
  prize_pool: string;
  start_date: string;
  end_date: string;
  deadline_label: string;
  registrations_count: number;
  themes: string[];
  eligibility: string;
  apply_url: string;
  status: "open" | "upcoming" | "ended" | string;
  featured: boolean;
  synced_at: string;
  match_score: number;
  matched_themes: string[];
  bookmark_status: "none" | "saved" | "registered" | string;
}

export interface HackathonsTabProps {
  profile?: {
    full_name?: string;
    email?: string;
    skills?: string[];
    target_roles?: string[];
    college_branch?: string;
    candidate_track?: "student_passout" | "working_professional" | string;
    [key: string]: any;
  } | null;
  notify?: (msg: string, type?: "success" | "error" | "info") => void;
  initialHackathons?: HackathonItem[];
  onHackathonsUpdated?: (hackathons: HackathonItem[]) => void;
}

type RegionFilter = "All Worldwide" | "Global Online" | "India" | "Americas" | "Europe & UK" | "APAC";
type ModeFilter = "All" | "Online" | "In-Person" | "Hybrid";
type SortOption = "best_match" | "popular" | "prize" | "deadline";
type TrackingFilter = "all" | "saved" | "registered";

export function HackathonsTab({
  profile,
  notify,
  initialHackathons,
  onHackathonsUpdated,
}: HackathonsTabProps) {
  const [hackathons, setHackathons] = useState<HackathonItem[]>(initialHackathons || []);
  const [loading, setLoading] = useState<boolean>(!initialHackathons || initialHackathons.length === 0);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedRegion, setSelectedRegion] = useState<RegionFilter>("All Worldwide");
  const [selectedMode, setSelectedMode] = useState<ModeFilter>("All");
  const [selectedPlatform, setSelectedPlatform] = useState<string>("All");
  const [selectedTracking, setSelectedTracking] = useState<TrackingFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("best_match");
  const [showLaunchpad, setShowLaunchpad] = useState<boolean>(true);
  const [trackingLoadingId, setTrackingLoadingId] = useState<number | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchHackathons = useCallback(async (isSync = false) => {
    try {
      if (isSync) setSyncing(true);
      else setLoading(true);
      setFetchError(null);

      const endpoint = isSync ? "/api/hackathons/sync" : "/api/hackathons";
      const method = isSync ? "POST" : "GET";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Failed to load hackathons (HTTP ${res.status})`);
      }

      if (data.ok && Array.isArray(data.hackathons)) {
        setHackathons(data.hackathons);
        onHackathonsUpdated?.(data.hackathons);
        if (isSync) {
          notify?.(
            `Synchronized ${data.syncedCount ?? data.hackathons.length} live hackathons from Devpost, Unstop, Hack Club & Codeforces!`,
            "success"
          );
        }
      } else {
        const errDetails =
          Array.isArray(data.errors) && data.errors.length > 0
            ? data.errors.slice(0, 2).join(" | ")
            : "";
        throw new Error(data.error || errDetails || "Failed to load hackathon data");
      }
    } catch (err: any) {
      const msg = err?.message || "Failed to load hackathons";
      if (!isSync) {
        setFetchError(msg);
      }
      notify?.(msg, "error");
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [notify, onHackathonsUpdated]);

  useEffect(() => {
    if (!initialHackathons || initialHackathons.length === 0) {
      fetchHackathons(false);
    }
  }, [fetchHackathons, initialHackathons]);

  const handleUpdateStatus = async (hackathonId: number, newStatus: "saved" | "registered" | "none") => {
    try {
      setTrackingLoadingId(hackathonId);
      const res = await fetch("/api/hackathons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hackathonId, participationStatus: newStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to update tracking");
      }

      setHackathons((prev) => {
        const next = prev.map((h) =>
          h.id === hackathonId ? { ...h, bookmark_status: newStatus } : h
        );
        onHackathonsUpdated?.(next);
        return next;
      });

      if (newStatus === "saved") {
        notify?.("Hackathon saved to your tracked list!", "success");
      } else if (newStatus === "registered") {
        notify?.("Marked as Registered! Best of luck in the challenge! 🚀", "success");
      } else {
        notify?.("Removed from your tracked hackathons.", "info");
      }
    } catch (err: any) {
      notify?.(err?.message || "Could not update status", "error");
    } finally {
      setTrackingLoadingId(null);
    }
  };

  const savedCount = useMemo(() => hackathons.filter((h) => h.bookmark_status === "saved").length, [hackathons]);
  const registeredCount = useMemo(() => hackathons.filter((h) => h.bookmark_status === "registered").length, [hackathons]);

  const availablePlatforms = useMemo(() => {
    const set = new Set<string>();
    for (const h of hackathons) {
      if (h.platform) set.add(h.platform);
    }
    return ["All", ...Array.from(set)];
  }, [hackathons]);

  const filteredHackathons = useMemo(() => {
    let list = [...hackathons];

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((h) => {
        const text = `${h.title} ${h.organizer} ${h.location} ${h.platform} ${h.themes.join(" ")} ${h.eligibility}`.toLowerCase();
        return text.includes(q);
      });
    }

    // Region filter
    if (selectedRegion !== "All Worldwide") {
      if (selectedRegion === "Global Online") {
        list = list.filter((h) => h.mode === "Online" || h.region === "Global");
      } else if (selectedRegion === "India") {
        list = list.filter((h) => h.region === "India");
      } else if (selectedRegion === "Americas") {
        list = list.filter((h) => h.region === "Americas");
      } else if (selectedRegion === "Europe & UK") {
        list = list.filter((h) => h.region === "Europe");
      } else if (selectedRegion === "APAC") {
        list = list.filter((h) => h.region === "APAC");
      }
    }

    // Mode filter
    if (selectedMode !== "All") {
      list = list.filter((h) => h.mode === selectedMode);
    }

    // Platform filter
    if (selectedPlatform !== "All") {
      list = list.filter((h) => h.platform === selectedPlatform);
    }

    // Tracking filter
    if (selectedTracking === "saved") {
      list = list.filter((h) => h.bookmark_status === "saved");
    } else if (selectedTracking === "registered") {
      list = list.filter((h) => h.bookmark_status === "registered");
    }

    // Sort
    list.sort((a, b) => {
      if (sortBy === "best_match") {
        if (b.match_score !== a.match_score) return b.match_score - a.match_score;
        if (Number(b.featured) !== Number(a.featured)) return Number(b.featured) - Number(a.featured);
        return b.registrations_count - a.registrations_count;
      }
      if (sortBy === "popular") {
        return b.registrations_count - a.registrations_count;
      }
      if (sortBy === "prize") {
        const parsePrizeUsd = (raw: string): number => {
          const match = (raw || "").match(/([\d,]+(?:\.\d+)?)\s*(k|m)?/i);
          if (!match) return 0;
          let num = parseFloat(match[1].replace(/,/g, "")) || 0;
          const suffix = (match[2] || "").toLowerCase();
          if (suffix === "k") num *= 1000;
          if (suffix === "m") num *= 1000000;
          if (/₹|inr|rs\.?/i.test(raw)) num = num / 83;
          return num;
        };
        return parsePrizeUsd(b.prize_pool) - parsePrizeUsd(a.prize_pool);
      }
      if (sortBy === "deadline") {
        const parseDeadlineRank = (item: HackathonItem): number => {
          const endMs = item.end_date ? Date.parse(item.end_date) : NaN;
          if (Number.isFinite(endMs)) return endMs;
          const lbl = (item.deadline_label || "").toLowerCase();
          const dayMatch = lbl.match(/(\d+)\s*day/);
          if (dayMatch) return Date.now() + Number(dayMatch[1]) * 86400000;
          const hrMatch = lbl.match(/(\d+)\s*hour/);
          if (hrMatch) return Date.now() + Number(hrMatch[1]) * 3600000;
          const startMs = item.start_date ? Date.parse(item.start_date) : NaN;
          if (Number.isFinite(startMs)) return startMs;
          return Number.MAX_SAFE_INTEGER;
        };
        return parseDeadlineRank(a) - parseDeadlineRank(b);
      }
      return 0;
    });

    return list;
  }, [
    hackathons,
    searchQuery,
    selectedRegion,
    selectedMode,
    selectedPlatform,
    selectedTracking,
    sortBy,
  ]);

  const candidateSkills = profile?.skills || ["React", "Python", "Artificial Intelligence"];

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 pb-16 font-sans text-[#1d1d1f] min-w-0">
      {/* 1. Pastel Luxury Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-50/70 via-sky-50/60 to-indigo-50/50 border border-black/[0.06] p-6 sm:p-8 shadow-sm">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/90 border border-emerald-200/80 shadow-xs text-xs font-semibold text-emerald-800">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Strictly Manual Click-to-Participate · Zero Auto-Apply Abuse</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1d1d1f]">
              Worldwide Realtime Hackathons Hub
            </h1>
            <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
              Explore live global hackathons, collegiate challenges, and high-impact buildathons across{" "}
              <strong className="text-gray-900 font-semibold">Devpost, Unstop, Hack Club, Codeforces, and MLH</strong>.
              Ranked dynamically against your resume skills and candidate persona.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-gray-600">
              <span className="inline-flex items-center gap-1.5 bg-white/80 px-2.5 py-1 rounded-full border border-black/[0.04]">
                <Globe className="w-3.5 h-3.5 text-sky-600" />
                <span>{hackathons.length} Live Global Hackathons</span>
              </span>
              <span className="inline-flex items-center gap-1.5 bg-white/80 px-2.5 py-1 rounded-full border border-black/[0.04]">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Tailored for {profile?.candidate_track === "working_professional" ? "Working Professional" : "Student Passout"}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 bg-white/80 px-2.5 py-1 rounded-full border border-black/[0.04]">
                <Trophy className="w-3.5 h-3.5 text-indigo-600" />
                <span>
                  {hackathons.length > 0
                    ? `${hackathons.filter((h) => Boolean(h.prize_pool)).length} Prize-Backed Challenges`
                    : "Cash Prizes, Grants & PPOs"}
                </span>
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row md:flex-col items-start md:items-end gap-3 shrink-0">
            <button
              onClick={() => fetchHackathons(true)}
              disabled={syncing}
              className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-white text-gray-900 font-semibold text-sm border border-black/[0.08] shadow-sm hover:bg-gray-50 active:scale-[0.98] transition-all disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 text-emerald-600 ${syncing ? "animate-spin" : ""}`} />
              <span>{syncing ? "Syncing 4 Global APIs..." : "Sync Live Global Hackathons"}</span>
            </button>
            <div className="text-xs text-gray-500 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>100% Realtime Public APIs · Parallel Latency &lt;4.5s</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. 16-Platform Worldwide Launchpad */}
      <div className="bg-white rounded-2xl border border-black/[0.06] p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
              <Rocket className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#1d1d1f]">
                Worldwide 16-Platform Hackathon Ecosystems
              </h2>
              <p className="text-xs text-gray-500">
                Click any portal to jump straight into hackathons matching your resume skills:{" "}
                <span className="text-gray-700 font-medium">{candidateSkills.slice(0, 3).join(", ")}</span>
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowLaunchpad((prev) => !prev)}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
          >
            <span>{showLaunchpad ? "Collapse" : "Show All 16"}</span>
            {showLaunchpad ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {showLaunchpad && (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2.5 pt-1">
            {GLOBAL_HACKATHON_PLATFORMS.map((platform) => {
              const url = buildPlatformSearchUrl(platform.id, candidateSkills);
              return (
                <a
                  key={platform.id}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group relative flex flex-col items-center text-center p-3 rounded-xl border border-black/[0.05] hover:border-black/[0.12] bg-[#fafafa] hover:bg-white hover:shadow-sm transition-all min-w-0"
                  title={`${platform.name} - ${platform.tagline}`}
                >
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-black shadow-xs mb-1.5 shrink-0"
                    style={{ backgroundColor: platform.color }}
                  >
                    {platform.name.charAt(0)}
                  </div>
                  <span className="text-xs font-semibold text-gray-900 truncate w-full group-hover:text-indigo-600">
                    {platform.name}
                  </span>
                  <span className="text-[10px] text-gray-400 truncate w-full">
                    {platform.badge}
                  </span>
                  <ExternalLink className="w-3 h-3 text-gray-300 absolute top-2 right-2 group-hover:text-indigo-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                </a>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Filter Bar & Controls */}
      <div className="bg-white rounded-2xl border border-black/[0.06] p-4 sm:p-5 shadow-xs space-y-4">
        {/* Top row: Search input + Sort + Saved Tabs */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search hackathons by keyword, theme (AI, Web3, Healthcare), organizer, or country..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-sm rounded-full bg-[#f5f5f7] border border-black/[0.05] focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all placeholder:text-gray-400"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-600"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Tracking Tabs */}
            <div className="inline-flex rounded-full bg-[#f5f5f7] p-1 border border-black/[0.04] text-xs">
              <button
                onClick={() => setSelectedTracking("all")}
                className={`px-3 py-1 rounded-full font-medium transition-all cursor-pointer ${
                  selectedTracking === "all" ? "bg-white text-gray-900 shadow-xs" : "text-gray-600 hover:text-gray-900"
                }`}
              >
                All
              </button>
              <button
                onClick={() => setSelectedTracking("saved")}
                className={`px-3 py-1 rounded-full font-medium transition-all cursor-pointer flex items-center gap-1 ${
                  selectedTracking === "saved" ? "bg-white text-gray-900 shadow-xs" : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <Bookmark className="w-3 h-3 text-amber-500" />
                <span>Saved ({savedCount})</span>
              </button>
              <button
                onClick={() => setSelectedTracking("registered")}
                className={`px-3 py-1 rounded-full font-medium transition-all cursor-pointer flex items-center gap-1 ${
                  selectedTracking === "registered" ? "bg-white text-gray-900 shadow-xs" : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                <span>Registered ({registeredCount})</span>
              </button>
            </div>

            {/* Sort Selector */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="text-xs font-semibold px-3 py-1.5 rounded-full bg-[#f5f5f7] border border-black/[0.06] text-gray-700 hover:bg-gray-100 focus:outline-none cursor-pointer"
            >
              <option value="best_match">🎯 Best Match for Resume</option>
              <option value="popular">🔥 Most Popular (Registrations)</option>
              <option value="prize">💰 Prize Pool Value</option>
              <option value="deadline">📅 Deadline / Dates</option>
            </select>
          </div>
        </div>

        {/* Bottom row: Region tabs + Mode pills + Platform pill */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-black/[0.04]">
          {/* Region Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 text-xs">
            {(
              [
                "All Worldwide",
                "Global Online",
                "India",
                "Americas",
                "Europe & UK",
                "APAC",
              ] as RegionFilter[]
            ).map((reg) => (
              <button
                key={reg}
                onClick={() => setSelectedRegion(reg)}
                className={`px-3 py-1 rounded-full font-medium whitespace-nowrap transition-all cursor-pointer ${
                  selectedRegion === reg
                    ? "bg-[#1d1d1f] text-white shadow-xs"
                    : "bg-[#f5f5f7] text-gray-600 hover:text-gray-900 hover:bg-gray-200"
                }`}
              >
                {reg}
              </button>
            ))}
          </div>

          {/* Mode & Platform selector */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar text-xs">
            <div className="flex items-center gap-1">
              {(["All", "Online", "In-Person", "Hybrid"] as ModeFilter[]).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setSelectedMode(mode)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                    selectedMode === mode
                      ? "bg-indigo-600 text-white"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {availablePlatforms.length > 2 && (
              <select
                value={selectedPlatform}
                onChange={(e) => setSelectedPlatform(e.target.value)}
                className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 border-none focus:outline-none cursor-pointer"
              >
                {availablePlatforms.map((p) => (
                  <option key={p} value={p}>
                    {p === "All" ? "All Platforms" : p}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </div>

      {/* Results Count Banner */}
      <div className="flex items-center justify-between px-1 text-xs text-gray-500">
        <span>
          Showing <strong className="text-gray-900">{filteredHackathons.length}</strong> of {hackathons.length} hackathons
        </span>
        {filteredHackathons.length > 0 && (
          <span className="text-emerald-700 font-medium flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" />
            Ranked with your resume skills &amp; career track
          </span>
        )}
      </div>

      {/* 4. Hackathons Bento Grid */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="bg-white rounded-2xl border border-black/[0.06] p-6 space-y-4 animate-pulse shadow-xs"
            >
              <div className="flex justify-between items-start">
                <div className="h-5 w-24 bg-gray-200 rounded-full" />
                <div className="h-5 w-16 bg-emerald-100 rounded-full" />
              </div>
              <div className="h-6 w-3/4 bg-gray-200 rounded-md" />
              <div className="h-4 w-1/2 bg-gray-100 rounded-md" />
              <div className="h-16 w-full bg-gray-100 rounded-xl" />
              <div className="flex justify-between pt-2">
                <div className="h-8 w-28 bg-gray-100 rounded-full" />
                <div className="h-8 w-32 bg-gray-200 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      ) : fetchError && hackathons.length === 0 ? (
        <div className="bg-red-50/80 rounded-3xl border border-red-200 p-8 sm:p-10 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 mx-auto rounded-full bg-red-100 text-red-600 flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-red-950">Could not load hackathons</h3>
            <p className="text-xs text-red-700 max-w-md mx-auto">{fetchError}</p>
          </div>
          <div className="pt-1 flex justify-center">
            <button
              onClick={() => fetchHackathons(false)}
              disabled={loading}
              className="px-4 py-2 rounded-full text-xs font-semibold bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Retry</span>
            </button>
          </div>
        </div>
      ) : filteredHackathons.length === 0 ? (
        <div className="bg-white rounded-3xl border border-black/[0.06] p-12 text-center space-y-4 shadow-xs">
          <div className="w-14 h-14 mx-auto rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Trophy className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-gray-900">No hackathons found matching your filters</h3>
            <p className="text-xs text-gray-500 max-w-md mx-auto">
              Try adjusting your search query, selecting &quot;All Worldwide&quot;, or sync live APIs to fetch the latest global challenge drops.
            </p>
          </div>
          <div className="pt-2 flex justify-center gap-3">
            <button
              onClick={() => {
                setSearchQuery("");
                setSelectedRegion("All Worldwide");
                setSelectedMode("All");
                setSelectedPlatform("All");
                setSelectedTracking("all");
              }}
              className="px-4 py-2 rounded-full text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-800 transition-colors cursor-pointer"
            >
              Clear Filters
            </button>
            <button
              onClick={() => fetchHackathons(true)}
              disabled={syncing}
              className="px-4 py-2 rounded-full text-xs font-semibold bg-[#1d1d1f] hover:bg-black text-white transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span>{syncing ? "Syncing..." : "Resync APIs"}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredHackathons.map((h) => {
            const isSaved = h.bookmark_status === "saved";
            const isRegistered = h.bookmark_status === "registered";
            const isBusy = trackingLoadingId === h.id;

            return (
              <div
                key={h.id || h.external_id}
                className={`relative flex flex-col justify-between bg-white rounded-2xl border transition-all duration-200 p-5 sm:p-6 shadow-xs hover:shadow-md ${
                  h.featured
                    ? "border-indigo-200/90 ring-1 ring-indigo-500/10"
                    : "border-black/[0.06] hover:border-black/[0.12]"
                }`}
              >
                {/* Header row: Platform badge + Status + Match Score */}
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#f5f5f7] text-gray-800 border border-black/[0.04]">
                      <Building2 className="w-3 h-3 text-indigo-600" />
                      <span>{h.platform}</span>
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        h.mode === "Online"
                          ? "bg-sky-50 text-sky-700 border border-sky-200/60"
                          : h.mode === "Hybrid"
                          ? "bg-purple-50 text-purple-700 border border-purple-200/60"
                          : "bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                      }`}
                    >
                      <MapPin className="w-2.5 h-2.5" />
                      <span>{h.mode}</span>
                    </span>

                    {h.featured && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200/80">
                        <Flame className="w-2.5 h-2.5 text-amber-500" />
                        <span>Featured</span>
                      </span>
                    )}
                  </div>

                  {/* Match Score Badge */}
                  <div
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold shadow-2xs shrink-0 ${
                      h.match_score >= 85
                        ? "bg-gradient-to-r from-emerald-500 to-teal-600 text-white"
                        : h.match_score >= 70
                        ? "bg-gradient-to-r from-indigo-500 to-purple-600 text-white"
                        : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{h.match_score}% Match</span>
                  </div>
                </div>

                {/* Title & Organizer */}
                <div className="space-y-1 mb-3">
                  <h3 className="text-base sm:text-lg font-bold text-[#1d1d1f] tracking-tight leading-snug hover:text-indigo-600 transition-colors">
                    <a href={h.apply_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5">
                      <span>{h.title}</span>
                      <ExternalLink className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                    </a>
                  </h3>
                  <p className="text-xs text-gray-500 flex items-center gap-1.5">
                    <span>Organized by</span>
                    <strong className="text-gray-800 font-semibold">{h.organizer || "Devpost Partner"}</strong>
                    <span>•</span>
                    <span className="text-gray-600">{h.location}</span>
                  </p>
                </div>

                {/* Prize Pool & Participants Bento Strip */}
                <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-[#fbfbfd] border border-black/[0.04] mb-3 text-xs">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <Award className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 block">
                        Prize Pool
                      </span>
                      <span className="font-extrabold text-gray-900 truncate block">
                        {h.prize_pool || "Trophies & Swag"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 block">
                        Participants
                      </span>
                      <span className="font-semibold text-gray-800 truncate block">
                        {h.registrations_count > 0 ? `${h.registrations_count.toLocaleString()} Hackers` : "Open Guild"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Dates & Deadline Info */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600 mb-3 px-0.5">
                  <div className="flex items-center gap-1 text-gray-500">
                    <Calendar className="w-3.5 h-3.5 text-gray-400" />
                    <span>{h.start_date || "Continuous / Rolling"}</span>
                  </div>
                  <div className="flex items-center gap-1 font-semibold text-amber-700 bg-amber-50/80 px-2 py-0.5 rounded-full border border-amber-200/60 text-[11px]">
                    <Clock className="w-3 h-3 text-amber-600" />
                    <span>{h.deadline_label || "Open Registration"}</span>
                  </div>
                </div>

                {/* Themes & Matched Skills */}
                <div className="space-y-1.5 mb-4">
                  {h.matched_themes.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 mr-1">
                        Resume Match:
                      </span>
                      {h.matched_themes.map((theme) => (
                        <span
                          key={theme}
                          className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/70 text-[10px] font-bold flex items-center gap-0.5"
                        >
                          <Check className="w-2.5 h-2.5 text-emerald-600" />
                          <span>{theme}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1">
                    {h.themes.slice(0, 4).map((theme) => (
                      <span
                        key={theme}
                        className="px-2 py-0.5 rounded-full bg-[#f5f5f7] text-gray-600 border border-black/[0.04] text-[10px] font-medium"
                      >
                        {theme}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Eligibility note */}
                <div className="text-[11px] text-gray-500 mb-4 line-clamp-1 italic">
                  Eligibility: {h.eligibility}
                </div>

                {/* Action Buttons: Save / Mark Registered + Click-to-Apply */}
                <div className="flex items-center justify-between gap-3 pt-3 border-t border-black/[0.06] mt-auto">
                  <div className="flex items-center gap-1.5">
                    {/* Bookmark Toggle */}
                    <button
                      onClick={() => handleUpdateStatus(h.id, isSaved ? "none" : "saved")}
                      disabled={isBusy}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        isSaved
                          ? "bg-amber-100 text-amber-900 border border-amber-300"
                          : "bg-gray-100 hover:bg-gray-200 text-gray-700 border border-transparent"
                      }`}
                      title={isSaved ? "Remove bookmark" : "Save hackathon"}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${isSaved ? "fill-amber-600 text-amber-600" : ""}`} />
                      <span>{isSaved ? "Saved" : "Save"}</span>
                    </button>

                    {/* Mark as Registered Toggle */}
                    <button
                      onClick={() => handleUpdateStatus(h.id, isRegistered ? "none" : "registered")}
                      disabled={isBusy}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        isRegistered
                          ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                          : "bg-gray-100 hover:bg-gray-200 text-gray-700 border border-transparent"
                      }`}
                      title={isRegistered ? "Mark as not registered" : "Mark as Registered"}
                    >
                      <CheckCircle2 className={`w-3.5 h-3.5 ${isRegistered ? "text-emerald-700" : "text-gray-400"}`} />
                      <span>{isRegistered ? "Registered" : "Mark Registered"}</span>
                    </button>
                  </div>

                  {/* Primary Participate & Apply Button */}
                  <a
                    href={h.apply_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1d1d1f] hover:bg-black text-white text-xs font-bold shadow-xs hover:shadow-sm active:scale-[0.98] transition-all cursor-pointer shrink-0"
                  >
                    <span>Participate &amp; Apply</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
