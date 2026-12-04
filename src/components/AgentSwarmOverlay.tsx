"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useSpring } from "framer-motion";
import { AlertCircle, CheckCircle2, X, Zap } from "lucide-react";

export interface SwarmTargetItem {
  company: string;
  role: string;
  platform?: string;
}

export interface AgentSwarmOverlayProps {
  active?: boolean;
  isOpen?: boolean;
  targets?: SwarmTargetItem[];
  summaryText?: string;
  totalTargetCount?: number;
  completedCount?: number | null;
  queuedExternalCount?: number;
  errorMessage?: string | null;
  planBadge?: string;
  onClose?: () => void;
}

interface SwarmAgentState {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  status: string;
  clicking: boolean;
}

interface ClickRipple {
  id: number;
  x: number;
  y: number;
  color: string;
  label: string;
  createdAt: number;
}

const AGENT_ROSTER = [
  { id: "resume", name: "Direct-ATS", color: "#4f46e5", baseTask: "Matching Resume vs Greenhouse, Lever & Ashby ATS..." },
  { id: "campus", name: "Campus-Drives", color: "#059669", baseTask: "Matching Campus & Entry Drives..." },
  { id: "hrmail", name: "HR-Outreach", color: "#ec4899", baseTask: "Preparing Tailored Resume Cover Letters..." },
  { id: "remote", name: "Remote-120+", color: "#0ea5e9", baseTask: "Scanning RemoteOK, Himalayas & Global Boards..." },
  { id: "upwork", name: "Skill-Matcher", color: "#f59e0b", baseTask: "Ranking Roles by Verified Resume Skills..." },
  { id: "india", name: "India-Portals", color: "#2563eb", baseTask: "Syncing Top Matched India & MNC Portals..." },
  { id: "startup", name: "Global-Hub", color: "#8b5cf6", baseTask: "Scanning International & Direct Career Portals..." },
];

function formatPlanLabel(raw?: string): string {
  if (!raw) return "";
  if (raw === "student_full_access") return "Student · Full Access";
  if (raw === "ultimate_2500") return "Ultimate ₹2,500 · ∞";
  if (raw === "pro_1500") return "Pro ₹1,500 · ∞ Jobs";
  if (raw === "starter_899") return "Starter ₹899 · 500/mo";
  if (raw === "free_trial") return "Starter Trial";
  return raw;
}

function SingleSwarmCursor({ agent }: { agent: SwarmAgentState }) {
  const mvX = useMotionValue(agent.x);
  const mvY = useMotionValue(agent.y);

  const springX = useSpring(mvX, { stiffness: 145, damping: 22, mass: 0.48 });
  const springY = useSpring(mvY, { stiffness: 145, damping: 22, mass: 0.48 });

  useEffect(() => {
    mvX.set(agent.x);
    mvY.set(agent.y);
  }, [agent.x, agent.y, mvX, mvY]);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: agent.clicking ? 0.9 : 1 }}
      exit={{ opacity: 0, scale: 0.5 }}
      style={{ x: springX, y: springY }}
      className="fixed top-0 left-0 pointer-events-none z-[90] select-none"
    >
      {/* Crisp Figma / Linear Multiplayer SVG Pointer */}
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{
          filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.22))",
          transform: agent.clicking ? "scale(0.86)" : "scale(1)",
          transition: "transform 120ms ease",
        }}
      >
        <path
          d="M4.2 2.8L20.4 10.1C21.3 10.5 21.2 11.8 20.3 12.1L13.1 14.3L9.9 21.1C9.5 22.0 8.2 21.9 7.9 20.9L3.1 4.1C2.8 3.2 3.4 2.4 4.2 2.8Z"
          fill={agent.color}
          stroke="#ffffff"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>

      {/* Floating Colored Agent Pill Label */}
      <div
        className="ml-4 -mt-1.5 rounded-2xl px-3 py-1.5 text-white shadow-xl border border-white/25 whitespace-nowrap"
        style={{
          backgroundColor: agent.color,
          boxShadow: `0 10px 25px -6px ${agent.color}88`,
        }}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-tight leading-none">
          <span>{agent.name}</span>
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-80" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
          </span>
        </div>
        <div className="text-[10px] font-medium opacity-95 mt-0.5 max-w-[220px] truncate">
          {agent.status}
        </div>
      </div>
    </motion.div>
  );
}

export function AgentSwarmOverlay({
  active,
  isOpen,
  targets = [],
  summaryText,
  totalTargetCount,
  completedCount,
  queuedExternalCount = 0,
  errorMessage = null,
  planBadge,
  onClose,
}: AgentSwarmOverlayProps) {
  const overlayOpen = Boolean(active ?? isOpen);

  const [agents, setAgents] = useState<SwarmAgentState[]>([]);
  const [ripples, setRipples] = useState<ClickRipple[]>([]);
  const [appliedCounter, setAppliedCounter] = useState(0);
  const [simProgress, setSimProgress] = useState(0);
  const targetsRef = useRef(targets);

  useEffect(() => {
    targetsRef.current = targets;
  }, [targets]);

  const isCompleted = typeof completedCount === "number";
  const hasError = Boolean(errorMessage && errorMessage.trim());
  const verifiedCompletedCount = isCompleted ? Math.max(0, completedCount) : 0;
  const effectiveTotal =
    typeof totalTargetCount === "number" && totalTargetCount > 0
      ? totalTargetCount
      : Math.max(targets.length, 1);

  const progressPct = isCompleted ? 100 : Math.min(94, Math.max(8, simProgress));

  const liveProcessedCount = isCompleted
    ? verifiedCompletedCount
    : Math.min(
        effectiveTotal,
        Math.max(appliedCounter, Math.round((progressPct / 100) * effectiveTotal))
      );

  const displayPlanBadge = formatPlanLabel(planBadge);

  // Smooth progress bar ramp driven purely via React state + parent props (0 extra SSE sockets)
  useEffect(() => {
    if (!overlayOpen) {
      setSimProgress(0);
      return;
    }
    setSimProgress(14);
    const progTimer = setInterval(() => {
      setSimProgress((prev) => {
        if (prev >= 93) return 93;
        const stepInc = prev < 55 ? 11 : prev < 80 ? 6 : 2;
        return Math.min(93, prev + stepInc);
      });
    }, 180);
    return () => clearInterval(progTimer);
  }, [overlayOpen]);

  // Multi-agent spring cursor choreography
  useEffect(() => {
    if (!overlayOpen) {
      setAgents([]);
      setRipples([]);
      setAppliedCounter(0);
      return;
    }

    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const minLeft = vw >= 1024 ? 305 : 24;

    const initial: SwarmAgentState[] = AGENT_ROSTER.map((r, i) => ({
      id: r.id,
      name: r.name,
      color: r.color,
      x: Math.round(minLeft + 30 + ((i * 137) % Math.max(280, vw - minLeft - 240))),
      y: Math.round(vh * 0.18 + ((i * 97) % Math.max(240, vh * 0.6))),
      status: r.baseTask,
      clicking: false,
    }));
    setAgents(initial);

    let step = 0;

    const hopInterval = setInterval(() => {
      step++;
      const now = Date.now();
      const currentTargets = targetsRef.current;
      const pool: SwarmTargetItem[] =
        currentTargets.length > 0
          ? currentTargets
          : [{ company: "Matched Portal Drives", role: "Resume-Tailored Role" }];
      const minX = window.innerWidth >= 1024 ? 295 : 10;
      const domBoxes = Array.from(
        document.querySelectorAll(
          "main [data-swarm-target], main .bento-card, main .pastel-hero, main table tbody tr"
        )
      )
        .map((el) => el.getBoundingClientRect())
        .filter(
          (rect) =>
            rect.width > 80 &&
            rect.height > 32 &&
            rect.top >= 68 &&
            rect.bottom <= window.innerHeight - 20 &&
            rect.left >= minX &&
            rect.right <= window.innerWidth - 20
        );

      const newRipples: ClickRipple[] = [];

      setAgents((prev) =>
        prev.map((ag, idx) => {
          const item = pool[(step * 3 + idx * 2) % pool.length];
          let nextX = ag.x;
          let nextY = ag.y;

          if (domBoxes.length > 0) {
            const box = domBoxes[(step * 2 + idx * 3) % domBoxes.length];
            nextX = Math.round(
              box.left +
                Math.min(
                  box.width - 40,
                  Math.max(24, box.width * (0.2 + ((idx * 19) % 60) / 100))
                )
            );
            nextY = Math.round(
              box.top + Math.min(box.height - 20, Math.max(16, box.height * 0.45))
            );
          } else {
            nextX = Math.round(
              minX + 40 + Math.random() * Math.max(260, window.innerWidth - minX - 280)
            );
            nextY = Math.round(110 + Math.random() * Math.max(250, window.innerHeight - 240));
          }

          const shouldClick = (step + idx) % 2 === 0;
          if (shouldClick) {
            newRipples.push({
              id: now + idx + Math.random(),
              x: nextX,
              y: nextY,
              color: ag.color,
              label: `Matching → ${item.company}`,
              createdAt: now,
            });
          }

          return {
            ...ag,
            x: nextX,
            y: nextY,
            clicking: shouldClick,
            status: shouldClick
              ? `Matched: ${item.company} (${item.role})`
              : `Preparing: ${item.company}...`,
          };
        })
      );

      if (newRipples.length > 0) {
        setAppliedCounter((c) => c + newRipples.length * 2);
      }
      setRipples((prev) => {
        const activeRipples = prev.filter((r) => now - r.createdAt < 950);
        return [...activeRipples.slice(-10), ...newRipples];
      });
    }, 850);

    return () => clearInterval(hopInterval);
  }, [overlayOpen]);

  return (
    <AnimatePresence>
      {overlayOpen && (
        <>
          {/* Subtle Ambient Screen Border Glow While Swarm Works */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 pointer-events-none z-[85]"
            style={{
              boxShadow: "inset 0 0 70px rgba(79, 70, 229, 0.16)",
            }}
          />

          {/* Top-Center Floating Swarm Live Telemetry HUD with 0% -> 100% Progress Bar */}
          <motion.div
            initial={{ opacity: 0, y: -24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 280, damping: 24 }}
            className="fixed top-20 left-1/2 -translate-x-1/2 z-[95] w-[min(600px,calc(100vw-2rem))] bg-white/95 backdrop-blur-xl border border-black/10 rounded-3xl px-5 py-3 shadow-2xl flex items-center gap-3.5"
          >
            <div
              className={`h-9 w-9 rounded-full text-white flex items-center justify-center shrink-0 transition-colors duration-300 ${
                isCompleted
                  ? hasError
                    ? verifiedCompletedCount > 0
                      ? "bg-amber-600"
                      : "bg-rose-600"
                    : verifiedCompletedCount > 0
                      ? "bg-emerald-600"
                      : queuedExternalCount > 0
                        ? "bg-amber-600"
                        : "bg-slate-600"
                  : "bg-indigo-600"
              }`}
            >
              {isCompleted ? (
                hasError ? (
                  <AlertCircle className="w-4.5 h-4.5" />
                ) : (
                  <CheckCircle2 className="w-4.5 h-4.5" />
                )
              ) : (
                <Zap className="w-4 h-4 animate-pulse" />
              )}
            </div>
            <div className="flex-1 min-w-0 pr-1 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#1d1d1f]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="truncate">
                    {isCompleted
                      ? hasError
                        ? verifiedCompletedCount > 0
                          ? `✓ ${verifiedCompletedCount} Sent · Partial Warning`
                          : "Auto-Apply Blocked"
                        : verifiedCompletedCount > 0
                          ? `✓ ${verifiedCompletedCount} Verified Email(s) Sent`
                          : queuedExternalCount > 0
                            ? "External Queue Ready — Action Required"
                            : "Run Complete — 0 Applications Sent"
                      : "Matching Jobs & Preparing HR Outreach..."}
                  </span>
                  {displayPlanBadge && (
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-extrabold shrink-0">
                      {displayPlanBadge}
                    </span>
                  )}
                </div>

                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                    isCompleted
                      ? hasError
                        ? verifiedCompletedCount > 0
                          ? "bg-amber-100 text-amber-900"
                          : "bg-rose-100 text-rose-800"
                        : verifiedCompletedCount > 0
                          ? "bg-emerald-100 text-emerald-800"
                          : queuedExternalCount > 0
                            ? "bg-amber-100 text-amber-900"
                            : "bg-slate-100 text-slate-800"
                      : "bg-indigo-50 text-indigo-700"
                  }`}
                >
                  {isCompleted
                    ? hasError
                      ? verifiedCompletedCount > 0
                        ? `${verifiedCompletedCount} Sent · Partial Blocked${queuedExternalCount > 0 ? ` · ${queuedExternalCount} External Queued` : ""}`
                        : `0 Sent · Blocked`
                      : verifiedCompletedCount > 0
                        ? `✓ 100% (${verifiedCompletedCount} Sent${queuedExternalCount > 0 ? ` · ${queuedExternalCount} External Queued` : ""})`
                        : queuedExternalCount > 0
                          ? `0 Sent · ${queuedExternalCount} External Queued`
                          : "✓ 100% (0 Sent)"
                    : `${progressPct}% · ${liveProcessedCount}/${effectiveTotal}`}
                </span>
              </div>

              {/* Crisp Animated 0% -> 100% Gradient Progress Bar */}
              <div className="w-full h-2 rounded-full bg-[#eef0f5] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ease-out ${
                    isCompleted && hasError
                      ? "bg-gradient-to-r from-rose-500 to-amber-500"
                      : "bg-gradient-to-r from-indigo-600 via-violet-500 to-emerald-500"
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div
                className={`text-[11px] truncate ${
                  isCompleted && hasError ? "text-rose-700 font-semibold" : "text-[#6e6e73]"
                }`}
              >
                {isCompleted && hasError
                  ? errorMessage
                  : summaryText ||
                    "7 AI Agents scanning matched portal jobs, campus drives & HR contacts..."}
              </div>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full hover:bg-black/5 text-[#6e6e73] cursor-pointer shrink-0"
                title="Hide swarm animation"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </motion.div>

          {/* Click Ripple Bursts + Floating Checkmarks at Target Coordinates */}
          {ripples.map((rp) => (
            <motion.div
              key={rp.id}
              initial={{ opacity: 0.95, scale: 0.4 }}
              animate={{ opacity: 0, scale: 2.1, y: -18 }}
              transition={{ duration: 0.9, ease: "easeOut" }}
              style={{ left: rp.x - 14, top: rp.y - 14 }}
              className="fixed pointer-events-none z-[88] flex items-center gap-1.5"
            >
              <span
                className="h-7 w-7 rounded-full border-2 block"
                style={{ borderColor: rp.color }}
              />
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white shadow-sm inline-flex items-center gap-1 whitespace-nowrap"
                style={{ backgroundColor: rp.color }}
              >
                <CheckCircle2 className="w-3 h-3" /> {rp.label}
              </span>
            </motion.div>
          ))}

          {/* 7 Multi-Colored Spring-Physics Agent Cursors */}
          {agents.map((ag) => (
            <SingleSwarmCursor key={ag.id} agent={ag} />
          ))}
        </>
      )}
    </AnimatePresence>
  );
}
