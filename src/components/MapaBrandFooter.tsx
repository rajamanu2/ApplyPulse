"use client";

import React, { useEffect, useState } from "react";

interface MapaBrandFooterProps {
  className?: string;
}

/**
 * Shared MAPA Softec platform attribution, rights notice, and support contact bar.
 */
export function MapaBrandFooter({ className = "" }: MapaBrandFooterProps) {
  const [year, setYear] = useState<number>(2026);

  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);

  return (
    <div
      className={`border-t border-black/5 py-4 px-4 text-center text-xs text-[#6e6e73] flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-3 ${className}`}
    >
      <span>
        © {year} ApplyPulse · A platform from{" "}
        <a
          href="https://mapasoftec.com"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-[#1d1d1f] hover:text-indigo-700 underline decoration-black/20 underline-offset-2"
        >
          mapasoftec.com
        </a>
        . All rights reserved by MAPA Softec.
      </span>
      <span className="hidden sm:inline text-black/20" aria-hidden="true">
        |
      </span>
      <span>
        Need help? Contact{" "}
        <a
          href="mailto:people.info@mapasoftec.com"
          className="font-semibold text-indigo-700 hover:text-indigo-800 underline decoration-indigo-300 underline-offset-2"
        >
          people.info@mapasoftec.com
        </a>
      </span>
    </div>
  );
}
