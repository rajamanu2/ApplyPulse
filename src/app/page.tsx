"use client";

import React, { useEffect, useState, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AuthView } from "@/components/AuthView";
import {
  StudentPortal,
  type SchedulerStatus,
  type StudentProfile,
  type UserInfo,
} from "@/components/StudentPortal";
import { AdminDashboard } from "@/components/AdminDashboard";
import { CheckCircle2, AlertCircle, Info, Briefcase } from "lucide-react";

interface Toast {
  id: number;
  message: string;
  type: "success" | "error" | "info";
}

export default function HomePage() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserInfo | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [globalSmtpConfigured, setGlobalSmtpConfigured] = useState(false);
  const [scheduler, setScheduler] = useState<SchedulerStatus | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback((message: string, type: "success" | "error" | "info" = "info") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const fetchSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user || null);
        setProfile(data.profile || null);
        setGlobalSmtpConfigured(Boolean(data.globalSmtpConfigured));
        setScheduler(data.scheduler || null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setProfile(null);
    notify("Signed out successfully", "info");
  }

  return (
    <>
      {loading ? (
        <div className="min-h-screen bg-[#f5f5f7] flex flex-col items-center justify-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-[#1d1d1f] flex items-center justify-center text-white animate-pulse">
            <Briefcase className="w-5 h-5" />
          </div>
          <div className="text-xs font-medium text-[#6e6e73]">Loading ApplyPulse...</div>
        </div>
      ) : !user ? (
        <AuthView onSuccess={fetchSession} notify={notify} />
      ) : user.role === "admin" ? (
        <AdminDashboard
          user={user}
          scheduler={scheduler}
          onLogout={handleLogout}
          notify={notify}
        />
      ) : profile ? (
        <StudentPortal
          user={user}
          profile={profile}
          globalSmtpConfigured={globalSmtpConfigured}
          scheduler={scheduler}
          onRefreshSession={fetchSession}
          onLogout={handleLogout}
          notify={notify}
        />
      ) : null}

      {/* Editorial Floating Toast Notifications */}
      <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 320, damping: 26 }}
              className={`pointer-events-auto rounded-2xl px-4 py-3 text-xs font-semibold flex items-center gap-2.5 shadow-lg border bg-white ${
                t.type === "success"
                  ? "border-emerald-200 text-emerald-950"
                  : t.type === "error"
                    ? "border-rose-200 text-rose-950"
                    : "border-black/10 text-[#1d1d1f]"
              }`}
            >
              {t.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : t.type === "error" ? (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : (
                <Info className="w-4 h-4 text-indigo-600 shrink-0" />
              )}
              <span>{t.message}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
