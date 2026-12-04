"use client";

import React, { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
}

export function TiltCard({
  children,
  className = "",
  spotlightColor = "rgba(59, 130, 246, 0.18)",
}: TiltCardProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, mx: 50, my: 50, hovered: false });
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { type: "spring", stiffness: 260, damping: 24 }
      }
      onMouseMove={(e) => {
        if (prefersReducedMotion) return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const px = (e.clientX - rect.left) / rect.width;
        const py = (e.clientY - rect.top) / rect.height;
        setTilt({
          rx: (0.5 - py) * 7,
          ry: (px - 0.5) * 7,
          mx: px * 100,
          my: py * 100,
          hovered: true,
        });
      }}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0, mx: 50, my: 50, hovered: false })}
      style={
        prefersReducedMotion
          ? undefined
          : {
              transformStyle: "preserve-3d",
              transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              transition: tilt.hovered ? "transform 80ms ease-out" : "transform 350ms ease",
            }
      }
      className={`relative overflow-hidden obsidian-card rounded-2xl ${className}`}
    >
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: tilt.hovered ? 1 : 0,
          background: `radial-gradient(320px circle at ${tilt.mx}% ${tilt.my}%, ${spotlightColor}, transparent 70%)`,
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  );
}
