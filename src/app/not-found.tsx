"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-[#f5f5f7] flex items-center justify-center p-6">
      <div className="pastel-hero rounded-[32px] max-w-md w-full p-10 text-center space-y-5">
        <div className="h-14 w-14 mx-auto rounded-2xl bg-white shadow-sm flex items-center justify-center text-indigo-600">
          <Compass className="w-7 h-7" />
        </div>
        <div>
          <div className="text-7xl font-extrabold tracking-tighter text-[#1d1d1f]">404</div>
          <h1 className="text-lg font-bold text-[#1d1d1f] mt-1">Page not found</h1>
          <p className="text-xs text-[#6e6e73] mt-2 leading-relaxed">
            The page you requested doesn&apos;t exist on ApplyPulse. Head back to your student
            placement workspace.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full btn-editorial text-xs font-semibold text-decoration-none"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to ApplyPulse
        </Link>
      </div>
    </div>
  );
}
