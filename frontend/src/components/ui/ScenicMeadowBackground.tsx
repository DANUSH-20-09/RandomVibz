import { useEffect, useRef } from 'react';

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
  color: string;
}

interface Flower {
  x: number;
  y: number;
  h: number;
  type: 'poppy' | 'daisy';
  c1: string;
  c2?: string;
  phase: number;
}

const LOGICAL_W = 1920;
const LOGICAL_H = 1080;

const FLOWERS: Flower[] = [
  { x: 1470, y: 1070, h: 210, type: 'poppy', c1: '#e65b6c', c2: '#f28290', phase: 0.2 },
  { x: 1600, y: 1075, h: 255, type: 'poppy', c1: '#de4d5e', c2: '#f17c8b', phase: 0.9 },
  { x: 1675, y: 1075, h: 185, type: 'poppy', c1: '#e65667', c2: '#f38794', phase: 1.5 },
  { x: 1320, y: 1075, h: 135, type: 'daisy', c1: '#ffffff', phase: 0.5 },
  { x: 1425, y: 1075, h: 155, type: 'daisy', c1: '#f59aa7', phase: 1.1 },
  { x: 1535, y: 1075, h: 145, type: 'daisy', c1: '#ffffff', phase: 1.7 },
  { x: 1745, y: 1075, h: 130, type: 'daisy', c1: '#ffffff', phase: 2.2 },
  { x: 1635, y: 1075, h: 115, type: 'daisy', c1: '#ffffff', phase: 2.6 },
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

/**
 * Full-viewport 60fps HTML5 Canvas scenic meadow backdrop with swaying wildflowers,
 * wind gusts, drifting petals, chimney smoke, mountains, cottages, and flying birds.
 */
export function ScenicMeadowBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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

    const birds: Bird[] = Array.from({ length: 12 }, (_, i) => ({
      xFrac: ((i * 0.11 + 0.04) % 1),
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
      color: i > 62 ? '#4d5822' : '#7d5218',
    }));

    let t = 0;
    let lastTime = performance.now();
    let rafId = 0;

    const renderFrame = (dt: number) => {
      t += dt;

      // 1. Airy light sky gradient matching scenic hero canvas
      const sky = ctx.createLinearGradient(0, 0, 0, viewH);
      sky.addColorStop(0, '#f7f8fa');
      sky.addColorStop(0.55, '#eef2f5');
      sky.addColorStop(1, '#dce7ee');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, viewW, viewH);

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
      drawSoftEllipseMist(ctx, 450 + cloudShift, 520, 290, 62, 'rgba(255,255,255,0.68)', 'rgba(255,255,255,0)');
      drawSoftEllipseMist(ctx, 1280 - cloudShift * 0.7, 480, 340, 56, 'rgba(255,255,255,0.62)', 'rgba(255,255,255,0)');

      // 3. Snow-Capped Mountain (Left)
      const mGrad = ctx.createLinearGradient(120, 500, 680, 880);
      mGrad.addColorStop(0, '#ffffff');
      mGrad.addColorStop(0.38, '#b9cdd8');
      mGrad.addColorStop(0.78, '#618695');
      mGrad.addColorStop(1, '#395b66');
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
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.moveTo(520, 540);
      ctx.lineTo(445, 620);
      ctx.lineTo(485, 634);
      ctx.lineTo(512, 606);
      ctx.lineTo(548, 630);
      ctx.lineTo(588, 612);
      ctx.closePath();
      ctx.fill();

      // Mountain Base Mist (gradient blur)
      drawSoftEllipseMist(ctx, 340, 815, 450, 64, 'rgba(218,232,240,0.85)', 'rgba(218,232,240,0)');

      // 4. Pine Trees Silhouette
      ctx.fillStyle = '#1b353a';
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
      ctx.fillStyle = '#d9cbb8';
      ctx.fillRect(295, 865, 66, 30);
      ctx.fillStyle = '#d96732';
      ctx.beginPath();
      ctx.moveTo(286, 867);
      ctx.lineTo(328, 842);
      ctx.lineTo(370, 867);
      ctx.closePath();
      ctx.fill();

      // 6. Center Peeking Cottage
      ctx.fillStyle = '#f3f1ec';
      ctx.fillRect(975, 785, 108, 44);
      ctx.fillStyle = '#de562c';
      ctx.beginPath();
      ctx.moveTo(958, 790);
      ctx.lineTo(1028, 750);
      ctx.lineTo(1102, 790);
      ctx.closePath();
      ctx.fill();

      // 7. Midground Golden Meadow
      const medBack = ctx.createLinearGradient(0, 830, 0, LOGICAL_H);
      medBack.addColorStop(0, '#dfa029');
      medBack.addColorStop(0.6, '#c87a1c');
      medBack.addColorStop(1, '#8a5214');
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
        const alpha = Math.sin(p.progress * Math.PI) * 0.45;
        const r = 16 + p.progress * 24;
        const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, r);
        sg.addColorStop(0, `rgba(255,255,255,${alpha})`);
        sg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Chimney
      ctx.fillStyle = '#e4ddd3';
      ctx.fillRect(158, 0, 22, 44);
      ctx.fillStyle = '#2f2926';
      ctx.fillRect(154, -4, 30, 7);

      // Walls
      ctx.fillStyle = '#f4f2ed';
      ctx.fillRect(24, 92, 148, 112);
      ctx.fillStyle = '#ddd9d0';
      ctx.beginPath();
      ctx.moveTo(172, 92);
      ctx.lineTo(274, 106);
      ctx.lineTo(274, 210);
      ctx.lineTo(172, 204);
      ctx.closePath();
      ctx.fill();

      // Terracotta Roof
      ctx.fillStyle = '#df5127';
      ctx.beginPath();
      ctx.moveTo(0, 96);
      ctx.lineTo(154, 16);
      ctx.lineTo(190, 98);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#c33f1b';
      ctx.beginPath();
      ctx.moveTo(154, 16);
      ctx.lineTo(296, 98);
      ctx.lineTo(190, 98);
      ctx.closePath();
      ctx.fill();

      // Windows & Door
      ctx.fillStyle = '#2a2f33';
      ctx.fillRect(58, 124, 16, 24);
      ctx.fillRect(98, 124, 16, 24);
      ctx.fillRect(212, 132, 14, 20);
      ctx.fillRect(242, 136, 12, 18);
      ctx.fillStyle = '#3a2f2a';
      ctx.fillRect(136, 146, 18, 38);
      ctx.restore();

      // 9. Foreground Hills
      const medFront = ctx.createLinearGradient(0, 880, LOGICAL_W, LOGICAL_H);
      medFront.addColorStop(0, '#e39422');
      medFront.addColorStop(0.5, '#d48924');
      medFront.addColorStop(1, '#9f6a20');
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
      medRight.addColorStop(0, '#c79e3b');
      medRight.addColorStop(1, '#5d5c24');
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
      ctx.fillStyle = '#c92a2a';
      ctx.beginPath();
      ctx.moveTo(8, 50);
      ctx.quadraticCurveTo(14, 24, 30, 26);
      ctx.quadraticCurveTo(38, 34, 36, 56);
      ctx.lineTo(8, 56);
      ctx.fill();
      ctx.fillStyle = '#291f1d';
      ctx.beginPath();
      ctx.arc(23, 15, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1d2226';
      ctx.beginPath();
      ctx.moveTo(39, 52);
      ctx.quadraticCurveTo(45, 20, 64, 22);
      ctx.quadraticCurveTo(73, 30, 72, 58);
      ctx.lineTo(39, 58);
      ctx.fill();
      ctx.fillStyle = '#221c1a';
      ctx.beginPath();
      ctx.arc(56, 11, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 11. Swaying Grass Blades (Staggered Wind Wave)
      ctx.lineCap = 'round';
      grassBlades.forEach((g) => {
        const gust = Math.sin(t * 2.2 - g.x * 0.004 + g.phase) * 16 + 12;
        ctx.strokeStyle = g.color;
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

        ctx.strokeStyle = '#4a5e25';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.quadraticCurveTo(f.x + sway * 0.35, f.y - f.h * 0.5, tipX, tipY);
        ctx.stroke();

        ctx.save();
        ctx.translate(tipX, tipY);
        if (f.type === 'poppy') {
          ctx.fillStyle = f.c1;
          ctx.beginPath(); ctx.arc(-9, -3, 10, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = f.c2 || f.c1;
          ctx.beginPath(); ctx.arc(9, -3, 10, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = f.c1;
          ctx.beginPath(); ctx.arc(0, -10, 10, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#3d171c';
          ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillStyle = f.c1;
          for (let a = 0; a < 5; a++) {
            const ang = (a * Math.PI * 2) / 5;
            ctx.beginPath();
            ctx.arc(Math.cos(ang) * 9, Math.sin(ang) * 9, 6, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#f0b62b';
          ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      });

      // 13. Wind-Swept Drifting Petals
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
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.4, p.size * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      ctx.restore();

      // 14. Full-Viewport Wind Breeze Ribbons & Flying Birds Across Sky
      windStreaks.forEach((s) => {
        if (dt > 0) {
          s.x += s.speed * dt;
          if (s.x > viewW + 80) s.x = -s.len - 40;
        }
        const sy = s.yFrac * viewH;
        const grad = ctx.createLinearGradient(s.x, sy, s.x + s.len, sy);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.5, `rgba(255,255,255,${s.alpha})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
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

        ctx.strokeStyle = `rgba(36, 48, 56, ${b.alpha})`;
        ctx.lineWidth = Math.max(1.5, b.size * 0.16);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx - b.size, by + wingY);
        ctx.quadraticCurveTo(bx - b.size * 0.45, by - Math.abs(wingY) * 0.4 - 2.5, bx, by);
        ctx.quadraticCurveTo(bx + b.size * 0.45, by - Math.abs(wingY) * 0.4 - 2.5, bx + b.size, by + wingY);
        ctx.stroke();
      });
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
