"use client";

import React from "react";
import Link from "next/link";

/**
 * Crisp 4-point anime star ("sakuga spark") accent used on featured nav links
 * and brand hover states. Pure SVG, zero external dependencies.
 */
export function SakugaSparkIcon({
  className = "sakuga-spark-svg",
  color = "currentColor",
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg
      className={className}
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 0.5L9.75 6.25L15.5 8L9.75 9.75L8 15.5L6.25 9.75L0.5 8L6.25 6.25L8 0.5Z"
        fill={color}
      />
    </svg>
  );
}

/**
 * ApplyPulse brand emblem using the official Briefcase Spark mark and
 * subtle expanding sakuga impact ring on hover. When a custom monochrome `icon`
 * is passed (e.g. AdminDashboard ShieldCheck), keeps the dark container.
 */
export function ApplyPulseEmblem({ icon }: { icon?: React.ReactNode }) {
  return (
    <span
      className={`sakuga-emblem ${icon ? "" : "sakuga-emblem--brand "}d-inline-flex align-items-center justify-content-center rounded-3 position-relative`}
    >
      <span className="sakuga-emblem-ring" aria-hidden="true" />
      {icon ?? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src="/applypulse-icon.png"
          alt=""
          width={30}
          height={30}
          aria-hidden="true"
          className="sakuga-emblem-glyph"
          style={{ width: 30, height: 30, objectFit: "contain" }}
        />
      )}
      <span className="sakuga-emblem-spark" aria-hidden="true">
        <SakugaSparkIcon color="#818cf8" />
      </span>
    </span>
  );
}

interface SakugaActionButtonProps {
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  href?: string;
  onClick?: (e: React.MouseEvent<HTMLElement>) => void;
  title?: string;
  type?: "button" | "submit" | "reset";
  variant?: "dark" | "indigo";
}

/**
 * Bootstrap-compatible primary CTA button/link with sakuga-vfx inspired
 * diagonal speedline sheen on hover, spring squash-and-stretch press,
 * and shared-canvas impact burst on click (handled globally by SakugaClickVfx).
 */
export function SakugaActionButton({
  children,
  className = "",
  disabled = false,
  href,
  onClick,
  title,
  type = "button",
  variant = "dark",
}: SakugaActionButtonProps) {
  const baseClass = [
    "btn",
    "btn-sm",
    variant === "indigo" ? "btn-indigo" : "btn-dark",
    "rounded-pill",
    "sakuga-cta-impact",
    "d-inline-flex",
    "align-items-center",
    "justify-content-center",
    "gap-1.5",
    "fw-semibold",
    "text-nowrap",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const innerContent = (
    <>
      <span className="sakuga-cta-sheen" aria-hidden="true" />
      <span className="sakuga-cta-label d-inline-flex align-items-center gap-1.5">
        {children}
      </span>
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className={baseClass}
        title={title}
        data-sakuga="impact"
        onClick={onClick}
      >
        {innerContent}
      </Link>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled}
      className={baseClass}
      title={title}
      data-sakuga="impact"
      onClick={onClick}
    >
      {innerContent}
    </button>
  );
}
