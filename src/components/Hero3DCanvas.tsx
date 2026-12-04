"use client";

import React, { useEffect, useRef } from "react";

interface Hero3DCanvasProps {
  height?: number;
  highlightLabel?: string;
}

interface SpherePoint {
  x: number;
  y: number;
  z: number;
  isBeacon?: boolean;
  label?: string;
  pillarHeight?: number;
}

const RN_BEACONS = [
  { label: "Paderu", pillar: 36 },
  { label: "Visakhapatnam", pillar: 46 },
  { label: "Vijayawada", pillar: 40 },
  { label: "Hyderabad", pillar: 54 },
  { label: "Bengaluru", pillar: 48 },
  { label: "Tirupati", pillar: 32 },
];

export function Hero3DCanvas({ height = 300, highlightLabel }: Hero3DCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let rotY = 0;
    let rotX = 0.28;
    let isVisible = true;
    const motionQuery =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let prefersReducedMotion = Boolean(motionQuery?.matches);

    const points: SpherePoint[] = [];
    const totalDots = 460;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < totalDots; i++) {
      const y = 1 - (i / (totalDots - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;
      points.push({
        x: Math.cos(theta) * radiusAtY,
        y,
        z: Math.sin(theta) * radiusAtY,
      });
    }

    RN_BEACONS.forEach((b, idx) => {
      const phi = (idx / RN_BEACONS.length) * Math.PI * 2;
      const latRad = ((idx % 3) - 1) * 0.42;
      points.push({
        x: Math.cos(latRad) * Math.cos(phi),
        y: Math.sin(latRad),
        z: Math.cos(latRad) * Math.sin(phi),
        isBeacon: true,
        label: b.label,
        pillarHeight: b.pillar,
      });
    });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const render = (time: number) => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = height;
      ctx.clearRect(0, 0, w, h);

      const theme = document.documentElement.getAttribute("data-theme") || "obsidian-gold";
      const isLight = theme === "arctic-pearl";
      const primaryRgb =
        theme === "emerald-studio"
          ? "16, 185, 129"
          : theme === "arctic-pearl"
            ? "79, 70, 229"
            : "245, 158, 11";
      const secondaryRgb =
        theme === "emerald-studio"
          ? "45, 212, 191"
          : theme === "arctic-pearl"
            ? "124, 58, 237"
            : "244, 63, 94";

      const cx = w / 2;
      const cy = h / 2 + 6;
      const globeR = Math.min(w, h) * 0.36;

      const glow = ctx.createRadialGradient(cx, cy, globeR * 0.08, cx, cy, globeR * 1.45);
      glow.addColorStop(0, `rgba(${primaryRgb}, ${isLight ? 0.16 : 0.24})`);
      glow.addColorStop(0.55, `rgba(${secondaryRgb}, ${isLight ? 0.06 : 0.09})`);
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      rotY += 0.004;
      const targetRotX = 0.28 + pointerRef.current.y * 0.35;
      rotX += (targetRotX - rotX) * 0.06;
      const effectiveRotY = rotY + pointerRef.current.x * 0.6;

      const cosY = Math.cos(effectiveRotY);
      const sinY = Math.sin(effectiveRotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      const projected = points.map((p) => {
        const x1 = p.x * cosY - p.z * sinY;
        const z1 = p.z * cosY + p.x * sinY;
        const y2 = p.y * cosX - z1 * sinX;
        const z2 = z1 * cosX + p.y * sinX;
        const scale = 3.2 / (3.2 - z2);
        return {
          ...p,
          rx: x1,
          ry: y2,
          rz: z2,
          sx: cx + x1 * globeR * scale,
          sy: cy + y2 * globeR * scale,
          scale,
        };
      });

      projected.sort((a, b) => a.rz - b.rz);

      ctx.save();
      ctx.strokeStyle = `rgba(${primaryRgb}, 0.22)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, globeR * 1.28, globeR * 0.42, -0.18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const pulse = (Math.sin(time * 0.003) + 1) * 0.5;

      for (const pt of projected) {
        const alpha = Math.max(0.1, Math.min(1, (pt.rz + 1.15) / 2.1));

        if (pt.isBeacon && pt.rz > -0.15) {
          const isHighlighted =
            highlightLabel &&
            pt.label &&
            pt.label.toLowerCase() === highlightLabel.toLowerCase();
          const ph = (pt.pillarHeight || 34) * (0.78 + pulse * 0.22) * (isHighlighted ? 1.35 : 1);
          const tipX = cx + pt.rx * (globeR + ph) * pt.scale;
          const tipY = cy + pt.ry * (globeR + ph) * pt.scale;

          const grad = ctx.createLinearGradient(pt.sx, pt.sy, tipX, tipY);
          grad.addColorStop(0, `rgba(${primaryRgb}, 0.92)`);
          grad.addColorStop(1, `rgba(${secondaryRgb}, 1)`);
          ctx.strokeStyle = grad;
          ctx.lineWidth = isHighlighted ? 3.2 : 2.2;
          ctx.beginPath();
          ctx.moveTo(pt.sx, pt.sy);
          ctx.lineTo(tipX, tipY);
          ctx.stroke();

          ctx.fillStyle = `rgb(${isHighlighted ? secondaryRgb : primaryRgb})`;
          ctx.beginPath();
          ctx.arc(tipX, tipY, isHighlighted ? 4.4 : 3.1, 0, Math.PI * 2);
          ctx.fill();

          if (pt.label && pt.rz > 0.15) {
            ctx.font = "600 10px Inter, system-ui, sans-serif";
            ctx.fillStyle = isLight ? "#0f172a" : "#fafafa";
            ctx.fillText(pt.label, tipX + 7, tipY + 3);
          }
        } else {
          const r = pt.rz > 0 ? 1.55 * pt.scale : 1.0;
          ctx.fillStyle = isLight
            ? `rgba(71, 85, 105, ${alpha * 0.45})`
            : pt.rz > 0.25
              ? `rgba(${primaryRgb}, ${alpha * 0.55})`
              : `rgba(161, 161, 170, ${alpha * 0.35})`;
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!prefersReducedMotion && isVisible) {
        animId = requestAnimationFrame(render);
      } else {
        animId = 0;
      }
    };

    const startLoop = () => {
      if (prefersReducedMotion || !isVisible) {
        if (!animId) render(0);
        return;
      }
      if (!animId) {
        animId = requestAnimationFrame(render);
      }
    };

    const stopLoop = () => {
      if (animId) {
        cancelAnimationFrame(animId);
        animId = 0;
      }
    };

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              isVisible = entry ? entry.isIntersecting : true;
              if (isVisible && !prefersReducedMotion) {
                startLoop();
              } else {
                stopLoop();
              }
            },
            { threshold: 0.01 }
          )
        : null;
    observer?.observe(canvas);

    const handleMotionChange = (e: MediaQueryListEvent) => {
      prefersReducedMotion = e.matches;
      if (prefersReducedMotion) {
        stopLoop();
        render(0);
      } else if (isVisible) {
        startLoop();
      }
    };
    motionQuery?.addEventListener?.("change", handleMotionChange);

    startLoop();

    return () => {
      stopLoop();
      observer?.disconnect();
      motionQuery?.removeEventListener?.("change", handleMotionChange);
      window.removeEventListener("resize", resize);
    };
  }, [height, highlightLabel]);

  return (
    <div
      className="relative w-full overflow-hidden rounded-3xl obsidian-card"
      style={{ height }}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerRef.current = {
          x: ((e.clientX - rect.left) / rect.width - 0.5) * 2,
          y: ((e.clientY - rect.top) / rect.height - 0.5) * 2,
        };
      }}
      onMouseLeave={() => {
        pointerRef.current = { x: 0, y: 0 };
      }}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
      <div className="pointer-events-none absolute top-4 left-4 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/30 border border-white/15 text-[11px] font-semibold text-amber-300">
        <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
        LIVE 3D RN PLACEMENT NETWORK
      </div>
      <div className="pointer-events-none absolute bottom-3.5 right-4 text-[10px] font-medium text-slate-400">
        Move cursor to orbit 3D globe
      </div>
    </div>
  );
}
