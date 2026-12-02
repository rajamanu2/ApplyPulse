"use client";

import { useEffect } from "react";

type SakugaPalette = {
  primary: string;
  secondary: string;
  accent: string;
  flash: string;
  smokeFill: string;
  smokeStroke: string;
};

type ImpactWedge = {
  kind: "wedge";
  x: number;
  y: number;
  angle: number;
  dist: number;
  speed: number;
  length: number;
  width: number;
  color: string;
  life: number;
  maxLife: number;
};

type CumulusSmoke = {
  kind: "smoke";
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  grow: number;
  lobeAngle: number;
  fill: string;
  stroke: string;
  life: number;
  maxLife: number;
};

type CrystalChip = {
  kind: "chip";
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  color: string;
  life: number;
  maxLife: number;
};

type ShockRing = {
  kind: "ring";
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  lineWidth: number;
  color: string;
  life: number;
  maxLife: number;
};

type SparkStar = {
  kind: "star";
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  color: string;
  life: number;
  maxLife: number;
};

type ImpactCallout = {
  kind: "sfx";
  x: number;
  y: number;
  vy: number;
  rot: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
};

type SakugaParticle =
  | ImpactWedge
  | CumulusSmoke
  | CrystalChip
  | ShockRing
  | SparkStar
  | ImpactCallout;

const INTERACTIVE_SELECTOR = [
  "button",
  "[role='button']",
  "a.btn",
  "a.btn-editorial",
  "a.btn-indigo",
  "a.sakuga-cta-impact",
  "a.sakuga-nav-link",
  "input[type='submit']",
  "input[type='button']",
  "label.btn",
  "label.btn-indigo",
  "label.btn-editorial",
  "[data-sakuga]",
].join(", ");

const MANGA_SFX = ["ドン!", "バシッ!", "ポン!"];

const PALETTES: Record<string, SakugaPalette> = {
  indigo: {
    primary: "#4f46e5",
    secondary: "#8b5cf6",
    accent: "#38bdf8",
    flash: "#ffffff",
    smokeFill: "rgba(238, 242, 255, 0.92)",
    smokeStroke: "rgba(79, 70, 229, 0.48)",
  },
  emerald: {
    primary: "#10b981",
    secondary: "#34d399",
    accent: "#f59e0b",
    flash: "#ffffff",
    smokeFill: "rgba(236, 253, 245, 0.92)",
    smokeStroke: "rgba(5, 150, 105, 0.44)",
  },
  rose: {
    primary: "#f43f5e",
    secondary: "#fb7185",
    accent: "#f59e0b",
    flash: "#ffffff",
    smokeFill: "rgba(255, 241, 242, 0.92)",
    smokeStroke: "rgba(225, 29, 72, 0.44)",
  },
  sky: {
    primary: "#0a66c2",
    secondary: "#38bdf8",
    accent: "#6366f1",
    flash: "#ffffff",
    smokeFill: "rgba(240, 249, 255, 0.92)",
    smokeStroke: "rgba(10, 102, 194, 0.44)",
  },
  editorial: {
    primary: "#1d1d1f",
    secondary: "#6366f1",
    accent: "#f59e0b",
    flash: "#ffffff",
    smokeFill: "rgba(245, 245, 247, 0.94)",
    smokeStroke: "rgba(29, 29, 31, 0.38)",
  },
};

function isElementDisabled(el: HTMLElement): boolean {
  if (el.hasAttribute("disabled")) return true;
  if (el.getAttribute("aria-disabled") === "true") return true;
  if (el.hasAttribute("data-sakuga-off")) return true;
  return false;
}

function detectPalette(el: HTMLElement): SakugaPalette {
  const cls = typeof el.className === "string" ? el.className : "";
  if (
    /btn-indigo|bg-indigo|text-indigo|from-indigo|sakuga-nav-featured/.test(cls)
  ) {
    return PALETTES.indigo;
  }
  if (/btn-success|bg-emerald|bg-green|emerald-600|is-student-active/.test(cls)) {
    return PALETTES.emerald;
  }
  if (/btn-danger|btn-outline-danger|bg-rose|bg-red/.test(cls)) {
    return PALETTES.rose;
  }
  if (/0a66c2|bg-sky|btn-outline-primary|btn-primary/.test(cls)) {
    return PALETTES.sky;
  }
  return PALETTES.editorial;
}

function isPrimaryImpactElement(el: HTMLElement): boolean {
  if (el.dataset.sakuga === "impact") return true;
  if (el.dataset.sakuga === "subtle") return false;
  const cls = typeof el.className === "string" ? el.className : "";
  if (
    /sakuga-cta-impact|btn-indigo|btn-dark|btn-editorial|btn-success|btn-primary|bg-indigo-600|bg-emerald-600|bg-\[#1d1d1f\]/.test(
      cls
    )
  ) {
    return true;
  }
  if (el instanceof HTMLButtonElement && el.type === "submit") return true;
  if (el instanceof HTMLInputElement && el.type === "submit") return true;
  return false;
}

function isSquashEligible(el: HTMLElement): boolean {
  if (typeof el.animate !== "function") return false;
  const rect = el.getBoundingClientRect();
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.width <= window.innerWidth * 0.85 &&
    rect.height <= 180
  );
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, size: number) {
  const inner = size * 0.28;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(inner, -inner);
  ctx.lineTo(size, 0);
  ctx.lineTo(inner, inner);
  ctx.lineTo(0, size);
  ctx.lineTo(-inner, inner);
  ctx.lineTo(-size, 0);
  ctx.lineTo(-inner, -inner);
  ctx.closePath();
  ctx.fill();
}

function drawCumulusCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  lobeAngle: number
) {
  const l1x = x + Math.cos(lobeAngle) * r * 0.58;
  const l1y = y + Math.sin(lobeAngle) * r * 0.58;
  const l2x = x + Math.cos(lobeAngle + 2.2) * r * 0.52;
  const l2y = y + Math.sin(lobeAngle + 2.2) * r * 0.52;

  // Fill all three cumulus lobes cleanly, then stroke outer contour feel
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.arc(l1x, l1y, r * 0.68, 0, Math.PI * 2);
  ctx.arc(l2x, l2y, r * 0.58, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

/**
 * Global Sakuga-VFX inspired shared-canvas button click animation engine.
 * Mount once in RootLayout to add anime squash-and-stretch physics, 1-frame
 * impact inversion flash on primary CTAs, cumulus corner smoke puffs, tapered
 * impact wedges, shockwave rings, crystal chips, 4-point sparks, and manga
 * impact callouts (ドン!) to buttons across the entire app.
 * Automatically respects prefers-reduced-motion and pauses RAF when idle.
 */
export function SakugaClickVfx() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const reducedMotionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.dataset.sakugaCanvas = "true";
    canvas.style.position = "fixed";
    canvas.style.inset = "0";
    canvas.style.width = "100vw";
    canvas.style.height = "100vh";
    canvas.style.pointerEvents = "none";
    canvas.style.zIndex = "9999";
    document.body.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      canvas.remove();
      return;
    }

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let viewW = window.innerWidth;
    let viewH = window.innerHeight;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      viewW = window.innerWidth;
      viewH = window.innerHeight;
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const particles: SakugaParticle[] = [];
    let rafId: number | null = null;
    let lastTime = 0;
    let sfxCursor = 0;

    // Track held pointerdown squash animation so dragging off never leaves a button stuck
    let pressedEl: HTMLElement | null = null;
    let pressedAnim: Animation | null = null;

    const clearHeldPress = (animateBack: boolean) => {
      const el = pressedEl;
      const anim = pressedAnim;
      pressedEl = null;
      pressedAnim = null;

      if (anim) {
        try {
          anim.cancel();
        } catch {
          // Ignore already finished/detached animation
        }
      }

      if (animateBack && el && el.isConnected && isSquashEligible(el)) {
        try {
          el.animate(
            [
              { transform: "scale(1.04, 0.91)" },
              { transform: "scale(1, 1)" },
            ],
            {
              duration: 140,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              composite: "add",
            }
          );
        } catch {
          // Ignore WAAPI edge cases
        }
      }
    };

    const playPressSquash = (el: HTMLElement, impact: boolean) => {
      clearHeldPress(false);
      if (!isSquashEligible(el)) return;
      try {
        const anim = el.animate(
          [
            { transform: "scale(1, 1)" },
            {
              transform: impact
                ? "scale(1.06, 0.88)"
                : "scale(1.035, 0.93)",
            },
          ],
          {
            duration: 85,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "forwards",
            composite: "add",
          }
        );
        pressedEl = el;
        pressedAnim = anim;
      } catch {
        // Ignore WAAPI edge cases on detached or SVG elements
      }
    };

    const playReleaseRebound = (el: HTMLElement, impact: boolean) => {
      clearHeldPress(false);
      if (!isSquashEligible(el)) return;
      try {
        // True squash-and-stretch rebound: flat -> tall overshoot -> settle
        el.animate(
          impact
            ? [
                { transform: "scale(1.06, 0.88)" },
                { transform: "scale(0.95, 1.07)", offset: 0.38 },
                { transform: "scale(1.02, 0.985)", offset: 0.72 },
                { transform: "scale(1, 1)" },
              ]
            : [
                { transform: "scale(1.035, 0.93)" },
                { transform: "scale(0.975, 1.035)", offset: 0.42 },
                { transform: "scale(1, 1)" },
              ],
          {
            duration: impact ? 330 : 230,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            composite: "add",
          }
        );

        // Signature sakuga-vfx 1-frame impact inversion flash on primary CTAs
        if (impact) {
          el.animate(
            [
              { filter: "invert(1) contrast(1.15)" },
              { filter: "invert(1) contrast(1.15)", offset: 0.55 },
              { filter: "none" },
            ],
            {
              duration: 75,
              easing: "steps(2, end)",
            }
          );
        }
      } catch {
        // Ignore WAAPI edge cases
      }
    };

    const spawnBurst = (
      x: number,
      y: number,
      rect: DOMRect,
      palette: SakugaPalette,
      impact: boolean
    ) => {
      if (reducedMotionQuery.matches) return;

      // Cap total concurrent particles for smooth 60fps even on rapid clicking
      if (particles.length > 200) {
        particles.splice(0, particles.length - 150);
      }

      // 1. Primary expanding shockwave ring
      particles.push({
        kind: "ring",
        x,
        y,
        radius: impact ? 8 : 5,
        maxRadius: impact ? 58 : 34,
        lineWidth: impact ? 3.2 : 2.1,
        color: palette.primary,
        life: 0,
        maxLife: impact ? 320 : 240,
      });

      if (impact) {
        // Secondary crisp inner ring
        particles.push({
          kind: "ring",
          x,
          y,
          radius: 4,
          maxRadius: 36,
          lineWidth: 2,
          color: palette.secondary,
          life: 0,
          maxLife: 240,
        });
      }

      // 2. Radial tapered anime impact wedges (shonen burst spikes)
      const wedgeCount = impact ? 8 : 4;
      const baseOffset = Math.random() * Math.PI * 2;
      for (let i = 0; i < wedgeCount; i++) {
        const angle =
          baseOffset +
          (i / wedgeCount) * Math.PI * 2 +
          (Math.random() - 0.5) * 0.24;
        const colors = [palette.primary, palette.secondary, palette.accent];
        particles.push({
          kind: "wedge",
          x,
          y,
          angle,
          dist: impact ? 8 + Math.random() * 6 : 5 + Math.random() * 4,
          speed: impact
            ? 0.145 + Math.random() * 0.1
            : 0.095 + Math.random() * 0.055,
          length: impact ? 18 + Math.random() * 12 : 11 + Math.random() * 7,
          width: impact ? 4.4 + Math.random() * 2.2 : 3.2 + Math.random() * 1.4,
          color: colors[i % colors.length],
          life: 0,
          maxLife: impact ? 300 + Math.random() * 90 : 210 + Math.random() * 60,
        });
      }

      // 3. Cumulus-style cel-shaded smoke clouds rolling off button corners
      const hasValidRect = rect.width > 12 && rect.height > 12;
      const corners = hasValidRect
        ? [
            { cx: rect.left + 6, cy: rect.top + 4, a: -2.45 },
            { cx: rect.right - 6, cy: rect.top + 4, a: -0.68 },
            { cx: rect.left + 6, cy: rect.bottom - 4, a: 2.45 },
            { cx: rect.right - 6, cy: rect.bottom - 4, a: 0.68 },
          ]
        : [];
      const smokeCount = impact ? 4 : 2;
      for (let i = 0; i < smokeCount; i++) {
        const corner = corners.length > 0 ? corners[i % corners.length] : null;
        const angle = corner
          ? corner.a + (Math.random() - 0.5) * 0.45
          : Math.random() * Math.PI * 2;
        const sx = corner ? corner.cx : x + Math.cos(angle) * 5;
        const sy = corner ? corner.cy : y + Math.sin(angle) * 5;
        const speed = impact
          ? 0.048 + Math.random() * 0.045
          : 0.032 + Math.random() * 0.03;
        particles.push({
          kind: "smoke",
          x: sx,
          y: sy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.015,
          radius: impact ? 5.2 + Math.random() * 3.5 : 3.5 + Math.random() * 2.5,
          grow: impact ? 0.02 + Math.random() * 0.01 : 0.014,
          lobeAngle: Math.random() * Math.PI * 2,
          fill: palette.smokeFill,
          stroke: palette.smokeStroke,
          life: 0,
          maxLife: impact ? 370 + Math.random() * 90 : 250 + Math.random() * 60,
        });
      }

      // 4. Crystal chips / angular debris shards
      const chipCount = impact ? 7 : 4;
      for (let i = 0; i < chipCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = impact
          ? 0.1 + Math.random() * 0.12
          : 0.07 + Math.random() * 0.075;
        const colors = [palette.primary, palette.secondary, palette.accent];
        particles.push({
          kind: "chip",
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.03,
          size: impact ? 3.4 + Math.random() * 3 : 2.5 + Math.random() * 1.8,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.022,
          color: colors[i % colors.length],
          life: 0,
          maxLife: impact ? 380 + Math.random() * 110 : 260 + Math.random() * 70,
        });
      }

      // 5. Crisp 4-point sakuga spark stars
      const starCount = impact ? 3 : 2;
      for (let i = 0; i < starCount; i++) {
        const angle = baseOffset + (i / starCount) * Math.PI * 2 + 0.5;
        const speed = impact ? 0.085 : 0.055;
        particles.push({
          kind: "star",
          x: x + Math.cos(angle) * 8,
          y: y + Math.sin(angle) * 8,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: impact ? 6.5 + Math.random() * 3.5 : 4.5 + Math.random() * 2,
          rot: Math.random() * Math.PI * 0.5,
          color: i === 0 ? palette.accent : palette.secondary,
          life: 0,
          maxLife: impact ? 340 : 240,
        });
      }

      // 6. Signature sakuga-vfx manga sound-effect pop (ドン!) on primary CTAs
      if (impact) {
        const label = MANGA_SFX[sfxCursor % MANGA_SFX.length];
        sfxCursor += 1;
        const popY = Math.max(24, (hasValidRect ? rect.top : y) - 8);
        particles.push({
          kind: "sfx",
          x: Math.min(Math.max(x + (Math.random() - 0.5) * 18, 36), viewW - 36),
          y: popY,
          vy: -0.052,
          rot: (Math.random() - 0.5) * 0.24,
          text: label,
          color: palette.primary,
          life: 0,
          maxLife: 380,
        });
      }

      if (rafId === null) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(Math.max(now - lastTime, 4), 34);
      lastTime = now;

      ctx.clearRect(0, 0, viewW, viewH);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        const t = p.life / p.maxLife;
        if (t >= 1) {
          particles.splice(i, 1);
          continue;
        }

        const easeOut = 1 - Math.pow(1 - t, 3);
        const alpha = 1 - Math.pow(t, 1.8);

        if (p.kind === "ring") {
          const r = p.radius + (p.maxRadius - p.radius) * easeOut;
          ctx.save();
          ctx.globalAlpha = Math.max(0, alpha * 0.85);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(0.6, p.lineWidth * (1 - t * 0.75));
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (p.kind === "wedge") {
          const dist = p.dist + p.speed * p.maxLife * easeOut;
          const len = p.length * (1 - t * 0.45);
          const halfW = (p.width * (1 - t * 0.6)) / 2;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.globalAlpha = Math.max(0, alpha * 0.95);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(dist + len, 0);
          ctx.lineTo(dist, -halfW);
          ctx.lineTo(dist + len * 0.22, 0);
          ctx.lineTo(dist, halfW);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (p.kind === "smoke") {
          p.x += p.vx * dt * (1 - t * 0.6);
          p.y += p.vy * dt * (1 - t * 0.6);
          const r = p.radius + p.grow * p.life;
          ctx.save();
          ctx.globalAlpha = Math.max(0, (1 - t) * 0.76);
          ctx.fillStyle = p.fill;
          ctx.strokeStyle = p.stroke;
          ctx.lineWidth = 1.2;
          drawCumulusCloud(ctx, p.x, p.y, r, p.lobeAngle);
          ctx.restore();
        } else if (p.kind === "chip") {
          p.x += p.vx * dt * (1 - t * 0.35);
          p.y += p.vy * dt + 0.00024 * dt * dt;
          p.vy += 0.00022 * dt;
          p.rot += p.vrot * dt;
          const s = p.size * (1 - t * 0.35);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.lineTo(s * 0.85, 0);
          ctx.lineTo(0, s * 0.72);
          ctx.lineTo(-s * 0.7, -s * 0.12);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (p.kind === "star") {
          p.x += p.vx * dt * (1 - t * 0.5);
          p.y += p.vy * dt * (1 - t * 0.5);
          const pulse =
            t < 0.35
              ? 0.5 + (t / 0.35) * 0.75
              : 1.25 * (1 - (t - 0.35) / 0.65);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot + t * 0.7);
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.fillStyle = p.color;
          drawFourPointStar(ctx, Math.max(0.5, p.size * pulse));
          ctx.restore();
        } else if (p.kind === "sfx") {
          p.y += p.vy * dt * (1 - t * 0.65);
          const popScale =
            t < 0.22
              ? 0.55 + (t / 0.22) * 0.62
              : 1.17 - ((t - 0.22) / 0.78) * 0.22;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(popScale, popScale);
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.font = '900 13px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineJoin = "round";
          ctx.lineWidth = 3.6;
          ctx.strokeStyle = "#ffffff";
          ctx.strokeText(p.text, 0, 0);
          ctx.fillStyle = p.color;
          ctx.fillText(p.text, 0, 0);
          ctx.restore();
        }
      }

      if (particles.length > 0) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    const resolveTarget = (rawTarget: EventTarget | null): HTMLElement | null => {
      if (!(rawTarget instanceof Element)) return null;
      const match = rawTarget.closest(INTERACTIVE_SELECTOR);
      if (!(match instanceof HTMLElement)) return null;
      if (isElementDisabled(match)) return null;
      return match;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (reducedMotionQuery.matches || e.button !== 0) return;
      const el = resolveTarget(e.target);
      if (!el) return;
      playPressSquash(el, isPrimaryImpactElement(el));
    };

    const handlePointerCancelOrUp = (e: PointerEvent) => {
      if (!pressedEl) return;
      // If pointer released outside the pressed button or cancelled, spring back cleanly
      const target = e.target instanceof Element ? e.target : null;
      if (e.type === "pointercancel" || !target || !pressedEl.contains(target)) {
        clearHeldPress(true);
      }
    };

    const handleClick = (e: MouseEvent) => {
      if (reducedMotionQuery.matches) {
        clearHeldPress(false);
        return;
      }
      const el = resolveTarget(e.target);
      if (!el) {
        clearHeldPress(true);
        return;
      }

      const impact = isPrimaryImpactElement(el);
      playReleaseRebound(el, impact);

      const rect = el.getBoundingClientRect();
      let x = e.clientX;
      let y = e.clientY;
      if (e.detail === 0 || (x === 0 && y === 0)) {
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      }

      const palette = detectPalette(el);
      spawnBurst(x, y, rect, palette, impact);
    };

    const handleMotionChange = () => {
      if (reducedMotionQuery.matches) {
        clearHeldPress(false);
        particles.length = 0;
        ctx.clearRect(0, 0, viewW, viewH);
      }
    };

    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("pointerup", handlePointerCancelOrUp, true);
    window.addEventListener("pointercancel", handlePointerCancelOrUp, true);
    document.addEventListener("click", handleClick, true);
    reducedMotionQuery.addEventListener?.("change", handleMotionChange);

    return () => {
      clearHeldPress(false);
      window.removeEventListener("resize", resize);
      document.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("pointerup", handlePointerCancelOrUp, true);
      window.removeEventListener("pointercancel", handlePointerCancelOrUp, true);
      document.removeEventListener("click", handleClick, true);
      reducedMotionQuery.removeEventListener?.("change", handleMotionChange);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      canvas.remove();
    };
  }, []);

  return null;
}
