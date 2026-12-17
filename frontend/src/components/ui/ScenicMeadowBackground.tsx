import { useEffect, useRef } from 'react';
import { useTheme, type Theme } from '../../hooks/useTheme';

interface Bird {
  xFrac: number;
  baseYFrac: number;
  speed: number;
  size: number;
  flapOffset: number;
  flapSpeed: number;
  alpha: number;
}

interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  rotSpeed: number;
  color: string;
}

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
}

interface Star {
  xFrac: number;
  yFrac: number;
  radius: number;
  phase: number;
  twinkleSpeed: number;
}

interface WindStreak {
  x: number;
  yFrac: number;
  len: number;
  speed: number;
  alpha: number;
}

interface GrassBlade {
  x: number;
  y: number;
  h: number;
  phase: number;
  dayColor: string;
  nightColor: string;
}

interface Flower {
  x: number;
  y: number;
  h: number;
  type: 'poppy' | 'daisy';
  c1: string;
  c2?: string;
  nightC1: string;
  nightC2?: string;
  phase: number;
}

const LOGICAL_W = 1920;
const LOGICAL_H = 1080;

const FLOWERS: Flower[] = [
  { x: 1470, y: 1070, h: 210, type: 'poppy', c1: '#e65b6c', c2: '#f28290', nightC1: '#9f3a48', nightC2: '#b85360', phase: 0.2 },
  { x: 1600, y: 1075, h: 255, type: 'poppy', c1: '#de4d5e', c2: '#f17c8b', nightC1: '#963442', nightC2: '#ae4c58', phase: 0.9 },
  { x: 1675, y: 1075, h: 185, type: 'poppy', c1: '#e65667', c2: '#f38794', nightC1: '#9b3a47', nightC2: '#b4525e', phase: 1.5 },
  { x: 1320, y: 1075, h: 135, type: 'daisy', c1: '#ffffff', nightC1: '#cbd5e1', phase: 0.5 },
  { x: 1425, y: 1075, h: 155, type: 'daisy', c1: '#f59aa7', nightC1: '#b97280', phase: 1.1 },
  { x: 1535, y: 1075, h: 145, type: 'daisy', c1: '#ffffff', nightC1: '#cbd5e1', phase: 1.7 },
  { x: 1745, y: 1075, h: 130, type: 'daisy', c1: '#ffffff', nightC1: '#cbd5e1', phase: 2.2 },
  { x: 1635, y: 1075, h: 115, type: 'daisy', c1: '#ffffff', nightC1: '#cbd5e1', phase: 2.6 },
];

const PETAL_COLORS = [
  'rgba(244,148,164,0.82)',
  'rgba(255,255,255,0.88)',
  'rgba(248,212,118,0.78)',
];

function drawSoftEllipseMist(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  colorInner: string,
  colorOuter: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
  grad.addColorStop(0, colorInner);
  grad.addColorStop(1, colorOuter);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGlowingWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  isDark: boolean
) {
  if (!isDark) {
    ctx.fillStyle = '#2a2f33';
    ctx.fillRect(x, y, w, h);
    return;
  }
  const cx = x + w / 2;
  const cy = y + h / 2;
  const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, Math.max(w, h) * 1.45);
  halo.addColorStop(0, 'rgba(251, 191, 36, 0.55)');
  halo.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(w, h) * 1.45, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(x, y, w, h);
}

/**
 * Full-viewport 60fps HTML5 Canvas scenic meadow backdrop supporting instant
 * seamless Light (Daytime) and Dark (Moonlit Night) theme transitions via themeRef.
 */
export function ScenicMeadowBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { theme } = useTheme();
  const themeRef = useRef<Theme>(theme);
  const redrawStaticRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    themeRef.current = theme;
    redrawStaticRef.current?.();
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let viewW = window.innerWidth || 1280;
    let viewH = window.innerHeight || 800;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      viewW = window.innerWidth || 1280;
      viewH = window.innerHeight || 800;
      canvas.width = Math.max(1, Math.floor(viewW * dpr));
      canvas.height = Math.max(1, Math.floor(viewH * dpr));
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const stars: Star[] = Array.from({ length: 64 }, (_, i) => ({
      xFrac: ((i * 0.173 + 0.05) % 0.96) + 0.02,
      yFrac: ((i * 0.131 + 0.04) % 0.56) + 0.03,
      radius: 0.9 + (i % 3) * 0.55,
      phase: i * 0.85,
      twinkleSpeed: 1.4 + (i % 5) * 0.45,
    }));

    const birds: Bird[] = Array.from({ length: 12 }, (_, i) => ({
      xFrac: (i * 0.11 + 0.04) % 1,
      baseYFrac: 0.11 + (i % 5) * 0.075 + Math.random() * 0.03,
      speed: 0.035 + Math.random() * 0.03,
      size: 7 + Math.random() * 7,
      flapOffset: Math.random() * Math.PI * 2,
      flapSpeed: 6.5 + Math.random() * 3.5,
      alpha: 0.38 + Math.random() * 0.35,
    }));

    const petals: Petal[] = Array.from({ length: 30 }, (_, idx) => ({
      x: Math.random() * LOGICAL_W,
      y: 520 + Math.random() * 540,
      vx: 110 + Math.random() * 130,
      vy: -28 + Math.random() * 52,
      size: 3 + Math.random() * 3.8,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 3.2,
      color: PETAL_COLORS[idx % PETAL_COLORS.length],
    }));

    const fireflies: Firefly[] = Array.from({ length: 18 }, (_, idx) => ({
      x: 120 + Math.random() * (LOGICAL_W - 240),
      y: 720 + Math.random() * 320,
      vx: 18 + Math.random() * 28,
      vy: -8 + Math.random() * 16,
      radius: 2 + (idx % 3),
      phase: idx * 0.7,
    }));

    const windStreaks: WindStreak[] = Array.from({ length: 8 }, (_, i) => ({
      x: (i / 8) * viewW,
      yFrac: 0.22 + (i % 6) * 0.1,
      len: 140 + Math.random() * 190,
      speed: 220 + Math.random() * 160,
      alpha: 0.12 + Math.random() * 0.14,
    }));

    const smokePuffs = Array.from({ length: 6 }, (_, i) => ({
      progress: i / 6,
    }));

    const grassBlades: GrassBlade[] = Array.from({ length: 95 }, (_, i) => ({
      x: (i / 95) * LOGICAL_W + (Math.random() - 0.5) * 18,
      y: 930 + Math.random() * 155,
      h: 45 + Math.random() * 85,
      phase: i * 0.25,
      dayColor: i > 62 ? '#4d5822' : '#7d5218',
      nightColor: i > 62 ? '#2b3917' : '#4a3513',
    }));

    let t = 0;
    let lastTime = performance.now();
    let rafId = 0;

    const renderFrame = (dt: number) => {
      t += dt;
      const isDark = themeRef.current === 'dark';

      // 1. Sky Gradient (Daytime airy sky <-> Moonlit midnight sky)
      const sky = ctx.createLinearGradient(0, 0, 0, viewH);
      if (isDark) {
        sky.addColorStop(0, '#070b14');
        sky.addColorStop(0.55, '#0f172a');
        sky.addColorStop(1, '#1e293b');
      } else {
        sky.addColorStop(0, '#f7f8fa');
        sky.addColorStop(0.55, '#eef2f5');
        sky.addColorStop(1, '#dce7ee');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, viewW, viewH);

      // Night Stars & Soft Moonlit Glow
      if (isDark) {
        stars.forEach((star) => {
          const twinkle = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(t * star.twinkleSpeed + star.phase));
          ctx.fillStyle = `rgba(226, 232, 240, ${twinkle.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(star.xFrac * viewW, star.yFrac * viewH, star.radius, 0, Math.PI * 2);
          ctx.fill();
        });

        const moonX = viewW * 0.24;
        const moonY = viewH * 0.22;
        const moonGlow = ctx.createRadialGradient(moonX, moonY, 12, moonX, moonY, 175);
        moonGlow.addColorStop(0, 'rgba(203, 213, 225, 0.30)');
        moonGlow.addColorStop(0.4, 'rgba(148, 163, 184, 0.10)');
        moonGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = moonGlow;
        ctx.beginPath();
        ctx.arc(moonX, moonY, 175, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(moonX, moonY, 20, 0, Math.PI * 2);
        ctx.fill();
      }

      // Compute horizon transform keeping meadow/mountain/cottage anchored cleanly
      const scale =
        viewW >= 768
          ? Math.max(viewW / LOGICAL_W, (viewH * 0.96) / LOGICAL_H)
          : Math.max(viewW / 1380, (viewH * 0.56) / LOGICAL_H);
      const offsetX = (viewW - LOGICAL_W * scale) / 2;
      const offsetY = viewH - LOGICAL_H * scale;

      ctx.save();
      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);

      // 2. Drifting Soft Clouds
      const cloudShift = Math.sin(t * 0.22) * 70;
      if (isDark) {
        drawSoftEllipseMist(ctx, 450 + cloudShift, 520, 290, 62, 'rgba(148,163,184,0.16)', 'rgba(15,23,42,0)');
        drawSoftEllipseMist(ctx, 1280 - cloudShift * 0.7, 480, 340, 56, 'rgba(148,163,184,0.13)', 'rgba(15,23,42,0)');
      } else {
        drawSoftEllipseMist(ctx, 450 + cloudShift, 520, 290, 62, 'rgba(255,255,255,0.68)', 'rgba(255,255,255,0)');
        drawSoftEllipseMist(ctx, 1280 - cloudShift * 0.7, 480, 340, 56, 'rgba(255,255,255,0.62)', 'rgba(255,255,255,0)');
      }

      // 3. Snow-Capped Mountain (Left)
      const mGrad = ctx.createLinearGradient(120, 500, 680, 880);
      if (isDark) {
        mGrad.addColorStop(0, '#cbd5e1');
        mGrad.addColorStop(0.32, '#476b80');
        mGrad.addColorStop(0.72, '#1e3a4c');
        mGrad.addColorStop(1, '#0f2430');
      } else {
        mGrad.addColorStop(0, '#ffffff');
        mGrad.addColorStop(0.38, '#b9cdd8');
        mGrad.addColorStop(0.78, '#618695');
        mGrad.addColorStop(1, '#395b66');
      }
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.moveTo(-40, 840);
      ctx.lineTo(170, 645);
      ctx.lineTo(320, 695);
      ctx.lineTo(520, 540);
      ctx.lineTo(750, 735);
      ctx.lineTo(1000, 830);
      ctx.lineTo(-40, 860);
      ctx.closePath();
      ctx.fill();

      // Snow Cap Highlights
      ctx.fillStyle = isDark ? 'rgba(203, 213, 225, 0.78)' : 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.moveTo(520, 540);
      ctx.lineTo(445, 620);
      ctx.lineTo(485, 634);
      ctx.lineTo(512, 606);
      ctx.lineTo(548, 630);
      ctx.lineTo(588, 612);
      ctx.closePath();
      ctx.fill();

      // Mountain Base Mist
      drawSoftEllipseMist(
        ctx,
        340,
        815,
        450,
        64,
        isDark ? 'rgba(30, 58, 76, 0.65)' : 'rgba(218,232,240,0.85)',
        isDark ? 'rgba(15, 23, 42, 0)' : 'rgba(218,232,240,0)'
      );

      // 4. Pine Trees Silhouette
      ctx.fillStyle = isDark ? '#0b1c24' : '#1b353a';
      ctx.beginPath();
      ctx.moveTo(-40, 850);
      for (let x = 0; x < 340; x += 24) {
        const peak = 765 + Math.sin(x * 0.7) * 28;
        ctx.lineTo(x + 12, peak);
        ctx.lineTo(x + 24, 850);
      }
      ctx.closePath();
      ctx.fill();

      // 5. Distant Left Cottage
      ctx.fillStyle = isDark ? '#3b4252' : '#d9cbb8';
      ctx.fillRect(295, 865, 66, 30);
      ctx.fillStyle = isDark ? '#6b2c1a' : '#d96732';
      ctx.beginPath();
      ctx.moveTo(286, 867);
      ctx.lineTo(328, 842);
      ctx.lineTo(370, 867);
      ctx.closePath();
      ctx.fill();
      if (isDark) {
        drawGlowingWindow(ctx, 321, 875, 10, 10, true);
      }

      // 6. Center Peeking Cottage
      ctx.fillStyle = isDark ? '#475569' : '#f3f1ec';
      ctx.fillRect(975, 785, 108, 44);
      ctx.fillStyle = isDark ? '#7c2d12' : '#de562c';
      ctx.beginPath();
      ctx.moveTo(958, 790);
      ctx.lineTo(1028, 750);
      ctx.lineTo(1102, 790);
      ctx.closePath();
      ctx.fill();
      if (isDark) {
        drawGlowingWindow(ctx, 1005, 800, 12, 14, true);
        drawGlowingWindow(ctx, 1036, 800, 12, 14, true);
      }

      // 7. Midground Meadow Hills
      const medBack = ctx.createLinearGradient(0, 830, 0, LOGICAL_H);
      if (isDark) {
        medBack.addColorStop(0, '#5c4318');
        medBack.addColorStop(0.6, '#3d2e14');
        medBack.addColorStop(1, '#261d0c');
      } else {
        medBack.addColorStop(0, '#dfa029');
        medBack.addColorStop(0.6, '#c87a1c');
        medBack.addColorStop(1, '#8a5214');
      }
      ctx.fillStyle = medBack;
      ctx.beginPath();
      ctx.moveTo(-40, 895);
      ctx.quadraticCurveTo(360, 835, 760, 880);
      ctx.quadraticCurveTo(1300, 920, LOGICAL_W + 40, 840);
      ctx.lineTo(LOGICAL_W + 40, LOGICAL_H + 40);
      ctx.lineTo(-40, LOGICAL_H + 40);
      ctx.closePath();
      ctx.fill();

      // 8. Main White Cottage (Right) + Animated Rising Chimney Smoke
      ctx.save();
      ctx.translate(1265, 670);
      smokePuffs.forEach((p) => {
        if (dt > 0) {
          p.progress = (p.progress + dt * 0.18) % 1;
        }
        const sx = 172 + p.progress * 98;
        const sy = -10 - p.progress * 88;
        const alpha = Math.sin(p.progress * Math.PI) * (isDark ? 0.28 : 0.45);
        const r = 16 + p.progress * 24;
        const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, r);
        const smokeRgb = isDark ? '203,213,225' : '255,255,255';
        sg.addColorStop(0, `rgba(${smokeRgb},${alpha})`);
        sg.addColorStop(1, `rgba(${smokeRgb},0)`);
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Chimney
      ctx.fillStyle = isDark ? '#334155' : '#e4ddd3';
      ctx.fillRect(158, 0, 22, 44);
      ctx.fillStyle = isDark ? '#0f172a' : '#2f2926';
      ctx.fillRect(154, -4, 30, 7);

      // Walls
      ctx.fillStyle = isDark ? '#334155' : '#f4f2ed';
      ctx.fillRect(24, 92, 148, 112);
      ctx.fillStyle = isDark ? '#1e293b' : '#ddd9d0';
      ctx.beginPath();
      ctx.moveTo(172, 92);
      ctx.lineTo(274, 106);
      ctx.lineTo(274, 210);
      ctx.lineTo(172, 204);
      ctx.closePath();
      ctx.fill();

      // Terracotta Roof
      ctx.fillStyle = isDark ? '#7c2d12' : '#df5127';
      ctx.beginPath();
      ctx.moveTo(0, 96);
      ctx.lineTo(154, 16);
      ctx.lineTo(190, 98);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = isDark ? '#5a1e0a' : '#c33f1b';
      ctx.beginPath();
      ctx.moveTo(154, 16);
      ctx.lineTo(296, 98);
      ctx.lineTo(190, 98);
      ctx.closePath();
      ctx.fill();

      // Windows (warm glowing amber in Dark Night mode!) & Door
      drawGlowingWindow(ctx, 58, 124, 16, 24, isDark);
      drawGlowingWindow(ctx, 98, 124, 16, 24, isDark);
      drawGlowingWindow(ctx, 212, 132, 14, 20, isDark);
      drawGlowingWindow(ctx, 242, 136, 12, 18, isDark);
      ctx.fillStyle = isDark ? '#1c1917' : '#3a2f2a';
      ctx.fillRect(136, 146, 18, 38);
      ctx.restore();

      // 9. Foreground Hills
      const medFront = ctx.createLinearGradient(0, 880, LOGICAL_W, LOGICAL_H);
      if (isDark) {
        medFront.addColorStop(0, '#5c4318');
        medFront.addColorStop(0.5, '#3d2e14');
        medFront.addColorStop(1, '#261e0c');
      } else {
        medFront.addColorStop(0, '#e39422');
        medFront.addColorStop(0.5, '#d48924');
        medFront.addColorStop(1, '#9f6a20');
      }
      ctx.fillStyle = medFront;
      ctx.beginPath();
      ctx.moveTo(-40, 920);
      ctx.quadraticCurveTo(420, 875, 920, 945);
      ctx.quadraticCurveTo(1420, 995, LOGICAL_W + 40, 930);
      ctx.lineTo(LOGICAL_W + 40, LOGICAL_H + 40);
      ctx.lineTo(-40, LOGICAL_H + 40);
      ctx.closePath();
      ctx.fill();

      const medRight = ctx.createLinearGradient(1000, 850, LOGICAL_W, LOGICAL_H);
      if (isDark) {
        medRight.addColorStop(0, '#3a421e');
        medRight.addColorStop(1, '#1d2610');
      } else {
        medRight.addColorStop(0, '#c79e3b');
        medRight.addColorStop(1, '#5d5c24');
      }
      ctx.fillStyle = medRight;
      ctx.beginPath();
      ctx.moveTo(960, 960);
      ctx.quadraticCurveTo(1440, 830, LOGICAL_W + 40, 905);
      ctx.lineTo(LOGICAL_W + 40, LOGICAL_H + 40);
      ctx.lineTo(920, LOGICAL_H + 40);
      ctx.closePath();
      ctx.fill();

      // 10. Two Seated Figures on Hillside
      ctx.save();
      ctx.translate(480, 832);
      ctx.fillStyle = isDark ? '#7f1d1d' : '#c92a2a';
      ctx.beginPath();
      ctx.moveTo(8, 50);
      ctx.quadraticCurveTo(14, 24, 30, 26);
      ctx.quadraticCurveTo(38, 34, 36, 56);
      ctx.lineTo(8, 56);
      ctx.fill();
      ctx.fillStyle = isDark ? '#0f172a' : '#291f1d';
      ctx.beginPath();
      ctx.arc(23, 15, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isDark ? '#111827' : '#1d2226';
      ctx.beginPath();
      ctx.moveTo(39, 52);
      ctx.quadraticCurveTo(45, 20, 64, 22);
      ctx.quadraticCurveTo(73, 30, 72, 58);
      ctx.lineTo(39, 58);
      ctx.fill();
      ctx.fillStyle = isDark ? '#0f172a' : '#221c1a';
      ctx.beginPath();
      ctx.arc(56, 11, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 11. Swaying Grass Blades (Staggered Wind Wave)
      ctx.lineCap = 'round';
      grassBlades.forEach((g) => {
        const gust = Math.sin(t * 2.2 - g.x * 0.004 + g.phase) * 16 + 12;
        ctx.strokeStyle = isDark ? g.nightColor : g.dayColor;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(g.x, g.y);
        ctx.quadraticCurveTo(g.x + gust * 0.4, g.y - g.h * 0.5, g.x + gust, g.y - g.h);
        ctx.stroke();
      });

      // 12. Swaying Wildflowers (Pink Poppies & Daisies)
      FLOWERS.forEach((f) => {
        const sway = Math.sin(t * 2.4 - f.x * 0.003 + f.phase) * 22 + 14;
        const tipX = f.x + sway;
        const tipY = f.y - f.h;

        ctx.strokeStyle = isDark ? '#283816' : '#4a5e25';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.quadraticCurveTo(f.x + sway * 0.35, f.y - f.h * 0.5, tipX, tipY);
        ctx.stroke();

        ctx.save();
        ctx.translate(tipX, tipY);
        if (f.type === 'poppy') {
          ctx.fillStyle = isDark ? f.nightC1 : f.c1;
          ctx.beginPath(); ctx.arc(-9, -3, 10, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = isDark ? (f.nightC2 || f.nightC1) : (f.c2 || f.c1);
          ctx.beginPath(); ctx.arc(9, -3, 10, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = isDark ? f.nightC1 : f.c1;
          ctx.beginPath(); ctx.arc(0, -10, 10, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = isDark ? '#1e0b0e' : '#3d171c';
          ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillStyle = isDark ? f.nightC1 : f.c1;
          for (let a = 0; a < 5; a++) {
            const ang = (a * Math.PI * 2) / 5;
            ctx.beginPath();
            ctx.arc(Math.cos(ang) * 9, Math.sin(ang) * 9, 6, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = isDark ? '#ca8a04' : '#f0b62b';
          ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      });

      // 13. Wind-Swept Drifting Petals / Night Glowing Fireflies
      petals.forEach((p) => {
        if (dt > 0) {
          p.x += p.vx * dt;
          p.y += (p.vy + Math.sin(t * 3 + p.x * 0.01) * 32) * dt;
          p.rot += p.rotSpeed * dt;
          if (p.x > LOGICAL_W + 30) {
            p.x = -20;
            p.y = 540 + Math.random() * 520;
          }
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = isDark ? 'rgba(203, 213, 225, 0.35)' : p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.4, p.size * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      if (isDark) {
        fireflies.forEach((ff) => {
          if (dt > 0) {
            ff.x += ff.vx * dt;
            ff.y += Math.sin(t * 2.2 + ff.phase) * 18 * dt;
            if (ff.x > LOGICAL_W + 20) ff.x = -20;
          }
          const glowAlpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 3.5 + ff.phase));
          const fg = ctx.createRadialGradient(ff.x, ff.y, 1, ff.x, ff.y, ff.radius * 5);
          fg.addColorStop(0, `rgba(253, 224, 71, ${glowAlpha.toFixed(2)})`);
          fg.addColorStop(1, 'rgba(253, 224, 71, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(ff.x, ff.y, ff.radius * 5, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      ctx.restore();

      // 14. Full-Viewport Wind Breeze Ribbons & Flying Birds Across Sky
      windStreaks.forEach((s) => {
        if (dt > 0) {
          s.x += s.speed * dt;
          if (s.x > viewW + 80) s.x = -s.len - 40;
        }
        const sy = s.yFrac * viewH;
        const grad = ctx.createLinearGradient(s.x, sy, s.x + s.len, sy);
        const streakRgb = isDark ? '226,232,240' : '255,255,255';
        const streakAlpha = isDark ? s.alpha * 0.85 : s.alpha;
        grad.addColorStop(0, `rgba(${streakRgb},0)`);
        grad.addColorStop(0.5, `rgba(${streakRgb},${streakAlpha})`);
        grad.addColorStop(1, `rgba(${streakRgb},0)`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(s.x, sy);
        ctx.bezierCurveTo(
          s.x + s.len * 0.35, sy + Math.sin(t * 2 + sy) * 8,
          s.x + s.len * 0.7, sy - Math.cos(t * 2 + sy) * 8,
          s.x + s.len, sy
        );
        ctx.stroke();
      });

      birds.forEach((b) => {
        if (dt > 0) {
          b.xFrac += b.speed * dt;
          if (b.xFrac > 1.06) b.xFrac = -0.06;
        }
        const bx = b.xFrac * viewW;
        const by = b.baseYFrac * viewH + Math.sin(t * 1.6 + b.flapOffset) * 10;
        const wingY = Math.sin(t * b.flapSpeed + b.flapOffset) * (b.size * 0.65);

        ctx.strokeStyle = isDark
          ? `rgba(203, 213, 225, ${Math.min(0.85, b.alpha + 0.25)})`
          : `rgba(36, 48, 56, ${b.alpha})`;
        ctx.lineWidth = Math.max(1.5, b.size * 0.16);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx - b.size, by + wingY);
        ctx.quadraticCurveTo(bx - b.size * 0.45, by - Math.abs(wingY) * 0.4 - 2.5, bx, by);
        ctx.quadraticCurveTo(bx + b.size * 0.45, by - Math.abs(wingY) * 0.4 - 2.5, bx + b.size, by + wingY);
        ctx.stroke();
      });
    };

    redrawStaticRef.current = () => {
      if (prefersReducedMotion) renderFrame(0);
    };

    if (prefersReducedMotion) {
      renderFrame(0);
    } else {
      const loop = (now: number) => {
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;
        renderFrame(dt);
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      redrawStaticRef.current = null;
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none"
    />
  );
}

export { ScenicMeadowBackground as ScenicBackground };
