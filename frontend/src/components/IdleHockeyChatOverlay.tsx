import { useEffect, useRef, useState } from 'react';
import { cn } from './ui';

export interface IdleHockeyChatOverlayProps {
  /** Whether the chat input is eligible for idle animation (e.g., unfocused & empty). */
  eligible: boolean;
  /** Incrementing signal on user activity or new chat messages to reset the 5.5s inactivity timer. */
  activityTick?: number;
  /** Called when user clicks or activates the overlay to wake up cleanly and focus the input. */
  onDismissAndFocus: () => void;
  /** Optional extra classes to match parent container border-radius or spacing. */
  className?: string;
}

type TeamSide = 'red' | 'teal';

interface SkaterTrail {
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
}

interface GoalParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface PlayerPose {
  id: string;
  team: TeamSide;
  role: 'goalie' | 'defender' | 'center';
  x: number;
  y: number;
  facing: 1 | -1;
  hasPuck: boolean;
  diving: number;
  stride: number;
}

const VIRTUAL_HEIGHT = 28;
const LOOP_DURATION_SEC = 12.0;
const IDLE_ACTIVATION_DELAY_MS = 5500;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function easeInOut(t: number): number {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function sampleKeyframes(
  points: ReadonlyArray<{ t: number; x: number; y: number; diving?: number }>,
  cycleT: number
): { x: number; y: number; diving: number } {
  if (cycleT <= points[0].t) {
    return { x: points[0].x, y: points[0].y, diving: points[0].diving ?? 0 };
  }
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    if (cycleT >= p0.t && cycleT <= p1.t) {
      const span = Math.max(0.0001, p1.t - p0.t);
      const u = easeInOut((cycleT - p0.t) / span);
      return {
        x: lerp(p0.x, p1.x, u),
        y: lerp(p0.y, p1.y, u),
        diving: lerp(p0.diving ?? 0, p1.diving ?? 0, u),
      };
    }
  }
  const last = points[points.length - 1];
  return { x: last.x, y: last.y, diving: last.diving ?? 0 };
}

/**
 * Computes normalized X/Y (0..1 across rink) and puck position along a smooth 12-second loop:
 * Face-off -> pass to Red defender -> breakaway shot + Teal goalie dive save ->
 * Teal counter-attack -> wrist shot + goal flash / reset to center ice.
 */
function computeHockeyFrame(elapsedSec: number, cycleIndex: number, vWidth: number) {
  const cycleT = (elapsedSec % LOOP_DURATION_SEC) / LOOP_DURATION_SEC;
  const rx = (normX: number) => normX * vWidth;
  const ry = (normY: number) => normY * VIRTUAL_HEIGHT;

  // Red Center (attacks rightward, then tracks back)
  const redCenterKfs = [
    { t: 0.0, x: 0.45, y: 0.56 },
    { t: 0.1, x: 0.47, y: 0.56 }, // face-off win
    { t: 0.24, x: 0.34, y: 0.42 }, // drop pass to defender
    { t: 0.42, x: 0.68, y: 0.44 }, // cut into Teal zone
    { t: 0.5, x: 0.74, y: 0.54 }, // wrist shot!
    { t: 0.66, x: 0.55, y: 0.66 }, // backcheck
    { t: 0.85, x: 0.38, y: 0.56 }, // defend slot
    { t: 1.0, x: 0.45, y: 0.56 },
  ];

  // Red Defender
  const redDefKfs = [
    { t: 0.0, x: 0.24, y: 0.66 },
    { t: 0.14, x: 0.28, y: 0.54 },
    { t: 0.26, x: 0.31, y: 0.68 }, // collect pass & outlet forward
    { t: 0.48, x: 0.46, y: 0.68 }, // support blue line
    { t: 0.72, x: 0.23, y: 0.48 }, // step up on Teal counter
    { t: 0.9, x: 0.22, y: 0.64 },
    { t: 1.0, x: 0.24, y: 0.66 },
  ];

  // Teal Center (counter-attacks leftward after save)
  const tealCenterKfs = [
    { t: 0.0, x: 0.55, y: 0.56 },
    { t: 0.14, x: 0.58, y: 0.64 },
    { t: 0.38, x: 0.64, y: 0.52 }, // defend center slot
    { t: 0.56, x: 0.78, y: 0.62 }, // pick up rebound from goalie
    { t: 0.74, x: 0.42, y: 0.44 }, // glide & weave center
    { t: 0.83, x: 0.25, y: 0.5 }, // wrist shot on left net!
    { t: 0.94, x: 0.48, y: 0.56 },
    { t: 1.0, x: 0.55, y: 0.56 },
  ];

  // Teal Defender
  const tealDefKfs = [
    { t: 0.0, x: 0.76, y: 0.46 },
    { t: 0.28, x: 0.74, y: 0.6 },
    { t: 0.48, x: 0.77, y: 0.44 }, // guard right slot
    { t: 0.68, x: 0.62, y: 0.68 }, // push breakout pass
    { t: 0.88, x: 0.72, y: 0.5 },
    { t: 1.0, x: 0.76, y: 0.46 },
  ];

  // Goalies track puck vertically + dive during saves
  const isRightDive = cycleT >= 0.49 && cycleT <= 0.58;
  const isLeftGoal = cycleIndex % 2 === 1;
  const isLeftDive = cycleT >= 0.82 && cycleT <= 0.91 && !isLeftGoal;

  const redGoalie = {
    x: isLeftDive ? rx(0.115) : rx(0.105),
    y: ry(lerp(0.52, 0.58, Math.sin(cycleT * Math.PI * 2) * 0.5 + 0.5)),
    diving: isLeftDive ? 1 : 0,
  };
  const tealGoalie = {
    x: isRightDive ? rx(0.885) : rx(0.895),
    y: ry(lerp(0.52, 0.58, Math.cos(cycleT * Math.PI * 2) * 0.5 + 0.5)),
    diving: isRightDive ? 1 : 0,
  };

  const rc = sampleKeyframes(redCenterKfs, cycleT);
  const rd = sampleKeyframes(redDefKfs, cycleT);
  const tc = sampleKeyframes(tealCenterKfs, cycleT);
  const td = sampleKeyframes(tealDefKfs, cycleT);

  const players: PlayerPose[] = [
    {
      id: 'red-goalie',
      team: 'red',
      role: 'goalie',
      x: redGoalie.x,
      y: redGoalie.y,
      facing: 1,
      hasPuck: false,
      diving: redGoalie.diving,
      stride: 0,
    },
    {
      id: 'red-def',
      team: 'red',
      role: 'defender',
      x: rx(rd.x),
      y: ry(rd.y),
      facing: cycleT > 0.55 ? -1 : 1,
      hasPuck: cycleT >= 0.25 && cycleT < 0.34,
      diving: 0,
      stride: Math.floor(elapsedSec * 7) % 2,
    },
    {
      id: 'red-center',
      team: 'red',
      role: 'center',
      x: rx(rc.x),
      y: ry(rc.y),
      facing: cycleT > 0.55 && cycleT < 0.9 ? -1 : 1,
      hasPuck: (cycleT >= 0.1 && cycleT < 0.22) || (cycleT >= 0.38 && cycleT < 0.49),
      diving: 0,
      stride: Math.floor(elapsedSec * 8 + 1) % 2,
    },
    {
      id: 'teal-goalie',
      team: 'teal',
      role: 'goalie',
      x: tealGoalie.x,
      y: tealGoalie.y,
      facing: -1,
      hasPuck: false,
      diving: tealGoalie.diving,
      stride: 0,
    },
    {
      id: 'teal-def',
      team: 'teal',
      role: 'defender',
      x: rx(td.x),
      y: ry(td.y),
      facing: -1,
      hasPuck: cycleT >= 0.56 && cycleT < 0.65,
      diving: 0,
      stride: Math.floor(elapsedSec * 6) % 2,
    },
    {
      id: 'teal-center',
      team: 'teal',
      role: 'center',
      x: rx(tc.x),
      y: ry(tc.y),
      facing: cycleT > 0.9 ? 1 : -1,
      hasPuck: cycleT >= 0.69 && cycleT < 0.82,
      diving: 0,
      stride: Math.floor(elapsedSec * 8) % 2,
    },
  ];

  // Puck choreography
  let puckX: number;
  let puckY: number;
  let goalFlash = false;
  const goalSide: TeamSide = 'red' as TeamSide;

  if (cycleT < 0.09) {
    // Center face-off drop
    puckX = rx(0.5);
    puckY = ry(lerp(0.32, 0.59, easeInOut(cycleT / 0.09)));
  } else if (cycleT < 0.22) {
    puckX = rx(rc.x) + 3;
    puckY = ry(rc.y) + 3;
  } else if (cycleT < 0.26) {
    // Red center passes back to Red defender
    const u = easeInOut((cycleT - 0.22) / 0.04);
    puckX = lerp(rx(rc.x) + 3, rx(rd.x) + 3, u);
    puckY = lerp(ry(rc.y) + 3, ry(rd.y) + 3, u);
  } else if (cycleT < 0.34) {
    puckX = rx(rd.x) + 3;
    puckY = ry(rd.y) + 3;
  } else if (cycleT < 0.39) {
    // Crisp cross-ice pass forward to Red center
    const u = easeInOut((cycleT - 0.34) / 0.05);
    puckX = lerp(rx(rd.x) + 3, rx(rc.x) + 3, u);
    puckY = lerp(ry(rd.y) + 3, ry(rc.y) + 3, u);
  } else if (cycleT < 0.49) {
    puckX = rx(rc.x) + 3;
    puckY = ry(rc.y) + 3;
  } else if (cycleT < 0.54) {
    // Wrist shot toward right goal -> Teal goalie pad save!
    const u = easeInOut((cycleT - 0.49) / 0.05);
    puckX = lerp(rx(rc.x) + 3, tealGoalie.x - 2, u);
    puckY = lerp(ry(rc.y) + 3, tealGoalie.y + 2, u);
  } else if (cycleT < 0.58) {
    // Rebound out to Teal defender
    const u = easeInOut((cycleT - 0.54) / 0.04);
    puckX = lerp(tealGoalie.x - 2, rx(td.x) - 3, u);
    puckY = lerp(tealGoalie.y + 2, ry(td.y) + 3, u);
  } else if (cycleT < 0.65) {
    puckX = rx(td.x) - 3;
    puckY = ry(td.y) + 3;
  } else if (cycleT < 0.7) {
    // Breakout pass to Teal center
    const u = easeInOut((cycleT - 0.65) / 0.05);
    puckX = lerp(rx(td.x) - 3, rx(tc.x) - 3, u);
    puckY = lerp(ry(td.y) + 3, ry(tc.y) + 3, u);
  } else if (cycleT < 0.82) {
    puckX = rx(tc.x) - 3;
    puckY = ry(tc.y) + 3;
  } else if (cycleT < 0.88) {
    // Counter wrist shot on left net (alternates save vs goal flash across loops)
    const u = easeInOut((cycleT - 0.82) / 0.06);
    const targetX = isLeftGoal ? rx(0.065) : redGoalie.x + 2;
    const targetY = isLeftGoal ? ry(0.56) : redGoalie.y + 2;
    puckX = lerp(rx(tc.x) - 3, targetX, u);
    puckY = lerp(ry(tc.y) + 3, targetY, u);
  } else if (cycleT < 0.94) {
    if (isLeftGoal) {
      goalFlash = true;
      puckX = rx(0.062);
      puckY = ry(0.57);
    } else {
      const u = easeInOut((cycleT - 0.88) / 0.06);
      puckX = lerp(redGoalie.x + 2, rx(0.5), u);
      puckY = lerp(redGoalie.y + 2, ry(0.58), u);
    }
  } else {
    const u = easeInOut((cycleT - 0.94) / 0.06);
    puckX = lerp(isLeftGoal ? rx(0.062) : rx(0.45), rx(0.5), u);
    puckY = ry(0.58);
  }

  return { players, puckX, puckY, goalFlash, goalSide, cycleT };
}

function drawPixelGoalNet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: 'left' | 'right',
  lampLit: boolean
) {
  const gx = Math.round(x);
  const gy = Math.round(y);
  const dir = side === 'left' ? 1 : -1;

  // Soft angled ice shadow
  ctx.fillStyle = 'rgba(7, 20, 40, 0.36)';
  ctx.fillRect(gx - 3, gy + 5, 7, 2);

  // Ice mirror reflection underneath net
  ctx.fillStyle = 'rgba(224, 242, 254, 0.14)';
  ctx.fillRect(gx - 2, gy + 6, 4, 2);

  // Mesh interior (white/translucent pixel crosshatch)
  ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
  ctx.fillRect(side === 'left' ? gx - 3 : gx + 1, gy - 3, 3, 7);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.fillRect(side === 'left' ? gx - 2 : gx + 2, gy - 2, 1, 5);

  // Crisp red pixel posts & crossbar
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(gx, gy - 4, 1, 9);
  ctx.fillRect(side === 'left' ? gx - 3 : gx, gy - 4, 4, 1);
  ctx.fillRect(side === 'left' ? gx - 3 : gx, gy + 4, 4, 1);

  // Tiny goal lamp pixel behind net when goal flashes
  if (lampLit) {
    ctx.fillStyle = '#fde047';
    ctx.fillRect(gx - dir * 4, gy - 5, 2, 2);
  }
}

function drawPixelPlayer(ctx: CanvasRenderingContext2D, player: PlayerPose) {
  const px = Math.round(player.x);
  const py = Math.round(player.y);
  const isGoalie = player.role === 'goalie';
  const jerseyMain = player.team === 'red' ? '#dc2626' : '#0f766e';
  const jerseyStripe = player.team === 'red' ? '#f8fafc' : '#99f6e4';
  const helmetColor = player.team === 'red' ? '#7f1d1d' : '#134e4a';
  const padColor = player.team === 'red' ? '#f8fafc' : '#ecfeff';

  // Angled drop shadow under skates
  ctx.fillStyle = 'rgba(6, 17, 36, 0.42)';
  const shadowY = py + (player.diving > 0.35 ? 3 : 4);
  ctx.fillRect(px - (isGoalie ? 3 : 2), shadowY, isGoalie ? 7 : 5, 2);

  // Subtle ice reflection beneath skates
  ctx.fillStyle = player.team === 'red' ? 'rgba(248, 113, 113, 0.16)' : 'rgba(94, 234, 212, 0.16)';
  ctx.fillRect(px - 1, shadowY + 1, 3, 2);

  if (isGoalie && player.diving > 0.35) {
    // Diving horizontal pad-save pixel silhouette
    ctx.fillStyle = padColor;
    ctx.fillRect(px - 3, py + 1, 6, 2);
    ctx.fillStyle = jerseyMain;
    ctx.fillRect(px - 2, py - 1, 4, 2);
    ctx.fillStyle = helmetColor;
    ctx.fillRect(px + (player.facing > 0 ? 1 : -2), py - 2, 2, 2);
    return;
  }

  // Skates & leg stride
  const strideOffset = player.stride === 1 ? 1 : 0;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(px - 1, py + 2, 1, 2);
  ctx.fillRect(px + 1, py + 2 + strideOffset, 1, 2 - strideOffset);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(px - 1, py + 4, 1, 1);
  ctx.fillRect(px + 1, py + 4, 1, 1);

  // Leg pads for goalies
  if (isGoalie) {
    ctx.fillStyle = padColor;
    ctx.fillRect(px - 2, py + 1, 2, 3);
    ctx.fillRect(px + 1, py + 1, 2, 3);
  }

  // Jersey torso + crisp chest stripe
  ctx.fillStyle = jerseyMain;
  ctx.fillRect(px - 2, py - 2, isGoalie ? 5 : 4, 3);
  ctx.fillStyle = jerseyStripe;
  ctx.fillRect(px - 2, py - 1, isGoalie ? 5 : 4, 1);

  // Helmet + face pixel
  ctx.fillStyle = helmetColor;
  ctx.fillRect(px - 1, py - 4, 3, 1);
  ctx.fillStyle = '#fed7aa';
  ctx.fillRect(px - 1, py - 3, 3, 1);

  // Hockey stick + blade
  const reachX = px + player.facing * (isGoalie ? 3 : 2);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(reachX, py - 1, 1, 4);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(reachX + (player.facing > 0 ? 0 : -2), py + 3, 3, 1);
}

/**
 * Retro pixel-art translucent frosted-glass ice hockey overlay rendered inside chat message inputs
 * after 5.5 seconds of inactivity, slowly freezing in with frost crystals creeping from corners.
 */
export function IdleHockeyChatOverlay({
  eligible,
  activityTick = 0,
  onDismissAndFocus,
  className,
}: IdleHockeyChatOverlayProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);

  const [frozenActive, setFrozenActive] = useState(false);
  const isShowing = eligible && frozenActive;
  const isShowingRef = useRef(isShowing);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    isShowingRef.current = isShowing;
  }, [isShowing]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Manage 5.5-second inactivity delay and instant timer reset on user interactions / new messages
  useEffect(() => {
    const clearIdleTimer = () => {
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };

    const scheduleIdleCountdown = () => {
      clearIdleTimer();
      idleTimerRef.current = setTimeout(() => {
        setFrozenActive(true);
      }, IDLE_ACTIVATION_DELAY_MS);
    };

    const resetTimerFromInteraction = (e: Event) => {
      if (e.target && containerRef.current?.contains(e.target as Node)) {
        return;
      }
      setFrozenActive(false);
      scheduleIdleCountdown();
    };

    if (!eligible) {
      clearIdleTimer();
      const resetId = setTimeout(() => setFrozenActive(false), 0);
      return () => clearTimeout(resetId);
    }

    const wakeResetId = setTimeout(() => {
      setFrozenActive(false);
      scheduleIdleCountdown();
    }, 0);

    window.addEventListener('pointerdown', resetTimerFromInteraction, { passive: true });
    window.addEventListener('keydown', resetTimerFromInteraction);

    return () => {
      clearTimeout(wakeResetId);
      clearIdleTimer();
      window.removeEventListener('pointerdown', resetTimerFromInteraction);
      window.removeEventListener('keydown', resetTimerFromInteraction);
    };
  }, [eligible, activityTick]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    if (!offscreenRef.current) {
      offscreenRef.current = document.createElement('canvas');
    }
    const offscreen = offscreenRef.current;
    const offCtx = offscreen.getContext('2d');
    const displayCtx = canvas.getContext('2d');
    if (!offCtx || !displayCtx) return;

    let cssW = Math.max(220, container.clientWidth);
    let cssH = Math.max(38, container.clientHeight);
    let vWidth = Math.max(120, Math.round(VIRTUAL_HEIGHT * (cssW / cssH)));

    const syncDimensions = () => {
      cssW = Math.max(160, container.clientWidth);
      cssH = Math.max(36, container.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));
      vWidth = Math.max(110, Math.round(VIRTUAL_HEIGHT * (cssW / cssH)));
      offscreen.width = vWidth;
      offscreen.height = VIRTUAL_HEIGHT;
    };

    syncDimensions();

    const trails: SkaterTrail[] = [];
    const goalParticles: GoalParticle[] = [];
    const sparkles: SparkleParticle[] = Array.from({ length: 15 }, (_, idx) => ({
      x: ((idx * 17) % 100) / 100,
      y: ((idx * 31 + 11) % 100) / 100,
      vx: 0.008 + (idx % 4) * 0.004,
      vy: 0.003 + (idx % 3) * 0.002,
      phase: idx * 0.9,
    }));

    const prevPosMap = new Map<string, { x: number; y: number }>();
    let lastTimeMs = performance.now();
    let elapsedSec = 2.4;
    let prevGoalFlash = false;
    let rafId: number | null = null;

    const renderFrame = (dtSec: number, advanceClock: boolean) => {
      if (advanceClock) {
        elapsedSec += dtSec;
      }

      const cycleIndex = Math.floor(elapsedSec / LOOP_DURATION_SEC);
      const { players, puckX, puckY, goalFlash, goalSide } = computeHockeyFrame(
        elapsedSec,
        cycleIndex,
        vWidth
      );

      // Update dynamic white pixelated skate-carve trails
      if (advanceClock) {
        for (let i = trails.length - 1; i >= 0; i -= 1) {
          trails[i].life -= dtSec;
          if (trails[i].life <= 0) {
            trails.splice(i, 1);
          }
        }
        for (const player of players) {
          if (player.role === 'goalie') continue;
          const prev = prevPosMap.get(player.id);
          if (prev) {
            const dist = Math.hypot(player.x - prev.x, player.y - prev.y);
            if (dist >= 0.45 && trails.length < 140) {
              trails.push({
                x: Math.round(player.x),
                y: Math.round(player.y + 4),
                life: 1.5,
                maxLife: 1.5,
              });
            }
          }
          prevPosMap.set(player.id, { x: player.x, y: player.y });
        }

        if (goalFlash && !prevGoalFlash) {
          const originX = goalSide === 'red' ? vWidth * 0.075 : vWidth * 0.925;
          const originY = VIRTUAL_HEIGHT * 0.52;
          for (let i = 0; i < 14; i += 1) {
            const angle = (Math.PI * 2 * i) / 14;
            const speed = 10 + (i % 3) * 6;
            goalParticles.push({
              x: originX,
              y: originY,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed * 0.65,
              life: 0.75,
              color: i % 2 === 0 ? '#7dd3fc' : '#fde047',
            });
          }
        }
        prevGoalFlash = goalFlash;

        for (let i = goalParticles.length - 1; i >= 0; i -= 1) {
          const gp = goalParticles[i];
          gp.x += gp.vx * dtSec;
          gp.y += gp.vy * dtSec;
          gp.life -= dtSec;
          if (gp.life <= 0) goalParticles.splice(i, 1);
        }

        for (const sp of sparkles) {
          sp.x = (sp.x + sp.vx * dtSec) % 1;
          sp.y = (sp.y + sp.vy * dtSec) % 1;
        }
      }

      // Draw pixel scene onto offscreen virtual buffer
      offCtx.clearRect(0, 0, vWidth, VIRTUAL_HEIGHT);

      // Ice surface tint & subtle glossy sheen band (kept ultra-translucent so input text shines through)
      offCtx.fillStyle = 'rgba(186, 230, 253, 0.08)';
      offCtx.fillRect(0, 3, vWidth, VIRTUAL_HEIGHT - 5);

      const sheenX = ((elapsedSec * 14) % (vWidth + 40)) - 20;
      offCtx.fillStyle = 'rgba(240, 249, 255, 0.11)';
      for (let row = 4; row < VIRTUAL_HEIGHT - 3; row += 1) {
        offCtx.fillRect(Math.round(sheenX - row * 0.6), row, 10, 1);
      }

      // Rink markings: goal lines, center red line & face-off circle
      const centerX = Math.round(vWidth * 0.5);
      const centerY = Math.round(VIRTUAL_HEIGHT * 0.57);
      offCtx.fillStyle = 'rgba(248, 113, 113, 0.28)';
      offCtx.fillRect(centerX, 3, 1, VIRTUAL_HEIGHT - 5);
      offCtx.fillRect(Math.round(vWidth * 0.075), 4, 1, VIRTUAL_HEIGHT - 7);
      offCtx.fillRect(Math.round(vWidth * 0.925), 4, 1, VIRTUAL_HEIGHT - 7);

      // Blue offensive zone lines
      offCtx.fillStyle = 'rgba(56, 189, 248, 0.28)';
      offCtx.fillRect(Math.round(vWidth * 0.34), 3, 1, VIRTUAL_HEIGHT - 5);
      offCtx.fillRect(Math.round(vWidth * 0.66), 3, 1, VIRTUAL_HEIGHT - 5);

      // Center ice face-off ring pixels
      offCtx.fillStyle = 'rgba(125, 211, 252, 0.34)';
      offCtx.fillRect(centerX - 3, centerY - 3, 7, 1);
      offCtx.fillRect(centerX - 3, centerY + 3, 7, 1);
      offCtx.fillRect(centerX - 4, centerY - 2, 1, 5);
      offCtx.fillRect(centerX + 4, centerY - 2, 1, 5);

      // Goal creases
      offCtx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      offCtx.fillRect(Math.round(vWidth * 0.075) + 1, Math.round(VIRTUAL_HEIGHT * 0.45), 3, 7);
      offCtx.fillRect(Math.round(vWidth * 0.925) - 3, Math.round(VIRTUAL_HEIGHT * 0.45), 3, 7);

      // Dynamic white pixelated skate-carve trails
      for (const tr of trails) {
        const alpha = clamp(tr.life / tr.maxLife, 0, 1) * 0.72;
        offCtx.fillStyle = `rgba(240, 249, 255, ${alpha.toFixed(2)})`;
        offCtx.fillRect(tr.x, tr.y, 1, 1);
      }

      // Draw pixel goal nets
      drawPixelGoalNet(offCtx, vWidth * 0.075, VIRTUAL_HEIGHT * 0.56, 'left', goalFlash && goalSide === 'red');
      drawPixelGoalNet(offCtx, vWidth * 0.925, VIRTUAL_HEIGHT * 0.56, 'right', goalFlash && goalSide === 'teal');

      // Depth-sort players by vertical Y for authentic overlap
      const sortedPlayers = [...players].sort((a, b) => a.y - b.y);
      for (const player of sortedPlayers) {
        drawPixelPlayer(offCtx, player);
      }

      // Tiny black puck + micro shadow
      const px = Math.round(puckX);
      const py = Math.round(puckY);
      offCtx.fillStyle = 'rgba(8, 22, 42, 0.45)';
      offCtx.fillRect(px, py + 1, 2, 1);
      offCtx.fillStyle = '#020617';
      offCtx.fillRect(px, py, 2, 1);

      // Subtle goal burst pixels
      for (const gp of goalParticles) {
        offCtx.fillStyle = gp.color;
        offCtx.fillRect(Math.round(gp.x), Math.round(gp.y), 1, 1);
      }

      // Delicate drifting snow & ice sparkle pixels
      for (const sp of sparkles) {
        const twinkle = 0.25 + 0.5 * (Math.sin(elapsedSec * 2.4 + sp.phase) * 0.5 + 0.5);
        offCtx.fillStyle = `rgba(224, 242, 254, ${twinkle.toFixed(2)})`;
        offCtx.fillRect(Math.round(sp.x * vWidth), Math.round(sp.y * VIRTUAL_HEIGHT), 1, 1);
      }

      // Blit offscreen pixel buffer to Retina display canvas with zero smoothing blur
      displayCtx.clearRect(0, 0, canvas.width, canvas.height);
      displayCtx.imageSmoothingEnabled = false;
      displayCtx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (nowMs: number) => {
      if (!isShowingRef.current || document.hidden || reducedMotion) {
        rafId = null;
        return;
      }
      const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastTimeMs) / 1000));
      lastTimeMs = nowMs;
      renderFrame(dtSec, true);
      rafId = requestAnimationFrame(tick);
    };

    const startOrPauseLoop = () => {
      if (!isShowingRef.current || document.hidden) {
        stopLoop();
        return;
      }
      if (reducedMotion) {
        stopLoop();
        renderFrame(0, false);
        return;
      }
      if (rafId === null) {
        lastTimeMs = performance.now();
        renderFrame(0, false);
        rafId = requestAnimationFrame(tick);
      }
    };

    const onVisibilityChange = () => {
      startOrPauseLoop();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncDimensions();
            if (isShowingRef.current) {
              renderFrame(0, false);
            }
          })
        : null;
    resizeObserver?.observe(container);

    startOrPauseLoop();

    return () => {
      stopLoop();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      resizeObserver?.disconnect();
    };
  }, [isShowing, reducedMotion]);

  const handleWake = () => {
    setFrozenActive(false);
    onDismissAndFocus();
  };

  return (
    <div
      ref={containerRef}
      role="button"
      tabIndex={isShowing ? 0 : -1}
      aria-hidden={!isShowing}
      aria-label="Interactive translucent frosted hockey animation — click to dismiss and type"
      onClick={handleWake}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleWake();
        }
      }}
      style={{
        background:
          'linear-gradient(135deg, rgba(22, 48, 72, 0.32) 0%, rgba(28, 58, 88, 0.28) 50%, rgba(18, 42, 66, 0.34) 100%)',
        boxShadow:
          'inset 0 0 18px rgba(125, 211, 252, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.26)',
      }}
      className={cn(
        'absolute inset-0 z-10 overflow-hidden rounded-2xl backdrop-blur-[5px] border border-sky-200/40 select-none',
        isShowing
          ? 'opacity-100 scale-100 pointer-events-auto cursor-pointer transition-all duration-[2000ms] ease-out'
          : 'opacity-0 scale-[1.01] pointer-events-none transition-all duration-200 ease-in',
        className
      )}
    >
      {/* Translucent frost mist creeping gently inward from corners */}
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0 transition-all',
          isShowing ? 'opacity-100 scale-100 duration-[2000ms] ease-out' : 'opacity-0 scale-110 duration-200'
        )}
        style={{
          background:
            'radial-gradient(circle at 96% 10%, rgba(224, 242, 254, 0.28) 0%, transparent 48%), radial-gradient(circle at 4% 90%, rgba(186, 230, 253, 0.22) 0%, transparent 44%)',
        }}
      />

      {/* Crisp pixelated HTML5 hockey canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none block w-full h-full"
        style={{ imageRendering: 'pixelated' }}
      />

      {/* Top-right delicate crystalline frost creeping inward from corner */}
      <svg
        aria-hidden="true"
        viewBox="0 0 48 48"
        className={cn(
          'pointer-events-none absolute top-0.5 right-1 w-8 h-8 text-sky-100/80 transition-all',
          isShowing
            ? 'opacity-100 translate-x-0 translate-y-0 scale-100 duration-[2000ms] ease-out'
            : 'opacity-0 translate-x-2 -translate-y-2 scale-75 duration-200'
        )}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      >
        <path d="M24 6v36M6 24h36M11 11l26 26M37 11L11 37" />
        <path d="M20 10l4 4 4-4M20 38l4-4 4 4M10 20l4 4-4 4M38 20l-4 4 4 4" />
      </svg>

      {/* Bottom-left subtle ice crystal accent creeping inward */}
      <svg
        aria-hidden="true"
        viewBox="0 0 32 32"
        className={cn(
          'pointer-events-none absolute bottom-0.5 left-1.5 w-5 h-5 text-sky-200/65 transition-all',
          isShowing
            ? 'opacity-100 translate-x-0 translate-y-0 scale-100 duration-[2000ms] ease-out'
            : 'opacity-0 -translate-x-2 translate-y-2 scale-75 duration-200'
        )}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      >
        <path d="M16 4v24M4 16h24M8 8l16 16M24 8L8 24" />
      </svg>
    </div>
  );
}
