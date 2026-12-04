"use client";

import React, { useState, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AuthView } from "@/components/AuthView";
import {
  StudentPortal,
  type SchedulerStatus,
  type StudentProfile,
  type UserInfo,
} from "@/components/StudentPortal";
import { AdminDashboard } from "@/components/AdminDashboard";
import { CheckCircle2, AlertCircle, Info } from "lucide-react";

interface Toast {
  id: number;
  message: string;
  type: "success" | "error" | "info";
}

interface HomeAppShellProps {
  initialUser: UserInfo | null;
  initialProfile: StudentProfile | null;
  initialGlobalSmtpConfigured: boolean;
  initialScheduler: SchedulerStatus | null;
}

export function HomeAppShell({
  initialUser,
  initialProfile,
  initialGlobalSmtpConfigured,
  initialScheduler,
}: HomeAppShellProps) {
  const [user, setUser] = useState<UserInfo | null>(initialUser);
  const [profile, setProfile] = useState<StudentProfile | null>(initialProfile);
  const [globalSmtpConfigured, setGlobalSmtpConfigured] = useState(
    initialGlobalSmtpConfigured
  );
  const [scheduler, setScheduler] = useState<SchedulerStatus | null>(
    initialScheduler
  );
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback(
    (message: string, type: "success" | "error" | "info" = "info") => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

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
    } catch {
      // keep current state on transient network errors
    }
  }, []);

  async function handleLogout() {
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        notify("Failed to sign out. Please try again.", "error");
        return;
      }
      setUser(null);
      setProfile(null);
      notify("Signed out successfully", "info");
    } catch {
      notify("Network error while signing out. Please try again.", "error");
    }
  }

  return (
    <>
      {!user ? (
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
      ) : (
        <div className="min-h-screen bg-[#f5f5f7] flex items-center justify-center p-6">
          <div className="bento-card rounded-[28px] max-w-md w-full p-7 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6 text-rose-600" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-[#1d1d1f]">
                Unable to load your student profile
              </h2>
              <p className="text-xs text-[#6e6e73]">
                You are signed in as <strong>{user.email}</strong>, but your profile record could not be loaded.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void fetchSession()}
                className="px-5 py-2.5 rounded-full btn-indigo text-xs font-semibold cursor-pointer"
              >
                Retry Loading Profile
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="px-4 py-2.5 rounded-full bg-[#f5f5f7] hover:bg-black/10 text-xs font-semibold text-[#1d1d1f] cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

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
