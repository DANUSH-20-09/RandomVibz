import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { VisionGender } from '@randomvibz/shared';

export type FaceFrameReason =
  | 'ok'
  | 'camera_off'
  | 'too_dark'
  | 'too_bright'
  | 'covered_or_uniform'
  | 'frozen'
  | 'no_face';

export type VisionModelStatus = 'loading' | 'ready' | 'fallback';

export interface FrameIntegrityResult {
  ok: boolean;
  avgLuma: number;
  lumaStd: number;
  motionDiff: number | null;
  reason: 'ok' | 'too_dark' | 'too_bright' | 'covered_or_uniform';
}

export interface GenderSample {
  gender: VisionGender;
  confidence: number;
}

export interface AggregatedVisionState {
  faceVisible: boolean;
  frameReason: FaceFrameReason;
  modelStatus: VisionModelStatus;
  estimatedGender: VisionGender;
  confidence: number;
  faceMissingMs: number;
  blurLocalPreview: boolean;
  resetGenderHistory: () => void;
}

export interface UseFacePresenceOptions {
  videoRef: RefObject<HTMLVideoElement | null>;
  isCamOn: boolean;
  mediaReady: boolean;
  isInCall: boolean;
  enabled?: boolean;
  faceMissingLimitMs?: number;
  onFaceMissingTimeout?: () => void;
}

const PRE_CALL_POLL_MS = 450;
const IN_CALL_POLL_MS = 1100;
const ANALYSIS_WIDTH = 96;
const ANALYSIS_HEIGHT = 72;
const DETECT_MAX_WIDTH = 320;
const GENDER_WINDOW_SIZE = 10;
const MIN_FACE_SCORE = 0.28;
const MIN_FACE_BOX_FRACTION = 0.065;
const FROZEN_DIFF_THRESHOLD = 0.04;
const FROZEN_CONSECUTIVE_LIMIT = 20;
const PRE_START_MISS_DEBOUNCE = 3;

/**
 * Low-CPU offscreen pixel integrity check.
 * Rejects covered lenses (pitch black), overexposed blank streams (pure white),
 * and flat uniform frames (virtual camera placeholder / thumb covering lens).
 */
export function analyzeFrameIntegrity(
  rgba: Uint8ClampedArray,
  prevLumaSample?: Uint8ClampedArray | null
): { result: FrameIntegrityResult; lumaSample: Uint8ClampedArray } {
  const pixelCount = Math.floor(rgba.length / 4);
  if (pixelCount === 0) {
    return {
      result: { ok: false, avgLuma: 0, lumaStd: 0, motionDiff: null, reason: 'too_dark' },
      lumaSample: new Uint8ClampedArray(0),
    };
  }

  const lumaSample = new Uint8ClampedArray(pixelCount);
  let sum = 0;
  let sumSq = 0;
  let diffSum = 0;
  const hasPrev = Boolean(prevLumaSample && prevLumaSample.length === pixelCount);

  for (let i = 0; i < pixelCount; i += 1) {
    const base = i * 4;
    const y = Math.round(0.299 * rgba[base] + 0.587 * rgba[base + 1] + 0.114 * rgba[base + 2]);
    lumaSample[i] = y;
    sum += y;
    sumSq += y * y;
    if (hasPrev && prevLumaSample) {
      diffSum += Math.abs(y - prevLumaSample[i]);
    }
  }

  const avgLuma = sum / pixelCount;
  const variance = Math.max(0, sumSq / pixelCount - avgLuma * avgLuma);
  const lumaStd = Math.sqrt(variance);
  const motionDiff = hasPrev ? diffSum / pixelCount : null;

  let reason: FrameIntegrityResult['reason'] = 'ok';
  let ok = true;

  if (avgLuma < 14) {
    ok = false;
    reason = 'too_dark';
  } else if (avgLuma > 246) {
    ok = false;
    reason = 'too_bright';
  } else if (lumaStd < 5.5) {
    ok = false;
    reason = 'covered_or_uniform';
  }

  return {
    result: {
      ok,
      avgLuma: Number(avgLuma.toFixed(2)),
      lumaStd: Number(lumaStd.toFixed(2)),
      motionDiff: motionDiff === null ? null : Number(motionDiff.toFixed(3)),
      reason,
    },
    lumaSample,
  };
}

/**
 * Normalizes raw Human FaceRes gender output to canonical schema values.
 */
export function mapHumanGender(
  rawGender?: string | null,
  rawScore?: number | null
): GenderSample {
  const score = typeof rawScore === 'number' && Number.isFinite(rawScore) ? rawScore : 0;
  const normalized = (rawGender ?? '').trim().toLowerCase();
  if (normalized === 'female' || normalized === 'woman') {
    return { gender: 'female', confidence: Math.max(0, Math.min(1, score)) };
  }
  if (normalized === 'male' || normalized === 'man') {
    return { gender: 'male', confidence: Math.max(0, Math.min(1, score)) };
  }
  return { gender: 'unknown', confidence: 0 };
}

/**
 * Smooths per-frame gender classifications across a rolling window so transient
 * single-frame flickers never corrupt queue matching metadata.
 */
export function aggregateGenderWindow(samples: ReadonlyArray<GenderSample>): {
  estimatedGender: VisionGender;
  confidence: number;
} {
  let femaleWeight = 0;
  let maleWeight = 0;
  let femaleCount = 0;
  let maleCount = 0;

  for (const sample of samples) {
    if (sample.confidence < 0.45) continue;
    if (sample.gender === 'female') {
      femaleWeight += sample.confidence;
      femaleCount += 1;
    } else if (sample.gender === 'male') {
      maleWeight += sample.confidence;
      maleCount += 1;
    }
  }

  const totalWeight = femaleWeight + maleWeight;
  if (totalWeight <= 0) {
    return { estimatedGender: 'unknown', confidence: 0 };
  }

  const dominant: 'female' | 'male' = femaleWeight >= maleWeight ? 'female' : 'male';
  const winnerWeight = Math.max(femaleWeight, maleWeight);
  const winnerCount = dominant === 'female' ? femaleCount : maleCount;
  const dominanceRatio = winnerWeight / totalWeight;

  if (dominanceRatio < 0.65 || winnerCount === 0) {
    return { estimatedGender: 'unknown', confidence: 0 };
  }

  const meanWinnerConfidence = winnerWeight / winnerCount;
  const smoothedConfidence = Math.min(0.99, Math.max(0, meanWinnerConfidence * dominanceRatio));
  return {
    estimatedGender: dominant,
    confidence: Number(smoothedConfidence.toFixed(3)),
  };
}

interface HumanDetectorInstance {
  config: {
    face: {
      description: { enabled: boolean };
    };
  };
  models: {
    loaded: () => string[];
    models: Record<string, unknown>;
  };
  load: () => Promise<unknown>;
  detect: (
    input: HTMLCanvasElement | HTMLVideoElement
  ) => Promise<{
    error?: string | null;
    face?: Array<{
      score?: number;
      boxScore?: number;
      boxRaw?: [number, number, number, number];
      gender?: string;
      genderScore?: number;
    }>;
  }>;
}

/**
 * 100% client-side face-presence gate & advisory gender classification hook.
 * Zero video frames or pixel buffers ever leave the user's browser.
 */
export function useFacePresence(options: UseFacePresenceOptions): AggregatedVisionState {
  const {
    videoRef,
    isCamOn,
    mediaReady,
    isInCall,
    enabled = true,
    faceMissingLimitMs = 10000,
    onFaceMissingTimeout,
  } = options;

  const [faceVisible, setFaceVisible] = useState(false);
  const [frameReason, setFrameReason] = useState<FaceFrameReason>('no_face');
  const [modelStatus, setModelStatus] = useState<VisionModelStatus>('loading');
  const [estimatedGender, setEstimatedGender] = useState<VisionGender>('unknown');
  const [confidence, setConfidence] = useState(0);
  const [faceMissingMs, setFaceMissingMs] = useState(0);

  const humanRef = useRef<HumanDetectorInstance | null>(null);
  const modelStatusRef = useRef<VisionModelStatus>('loading');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const detectCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevLumaRef = useRef<Uint8ClampedArray | null>(null);
  const frozenTicksRef = useRef(0);
  const faceVisibleRef = useRef(false);
  const consecutiveMissesRef = useRef(0);
  const missingSinceRef = useRef<number | null>(null);
  const timeoutFiredRef = useRef(false);
  const onFaceMissingTimeoutRef = useRef(onFaceMissingTimeout);
  const genderWindowRef = useRef<GenderSample[]>([]);
  const lockedGenderRef = useRef<{ estimatedGender: VisionGender; confidence: number } | null>(null);
  const analyzingRef = useRef(false);
  const descriptionLoadedRef = useRef(false);
  const upgradingDescRef = useRef(false);

  useEffect(() => {
    onFaceMissingTimeoutRef.current = onFaceMissingTimeout;
  }, [onFaceMissingTimeout]);

  const resetGenderHistory = useCallback(() => {
    genderWindowRef.current = [];
    lockedGenderRef.current = null;
    missingSinceRef.current = null;
    timeoutFiredRef.current = false;
    frozenTicksRef.current = 0;
    consecutiveMissesRef.current = 0;
    setEstimatedGender('unknown');
    setConfidence(0);
    setFaceMissingMs(0);
  }, []);

  // Load self-hosted @vladmandic/human strictly client-side from /models/:
  // Stage 1 loads lightweight BlazeFace (~526KB) + warms up first inference before unlocking 'ready'
  // Stage 2 loads FaceRes (~6.7MB) incrementally in background for advisory gender estimation
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    const initHuman = async () => {
      const { Human } = await import('@vladmandic/human');
      const baseConfig = {
        modelBasePath: '/models/',
        cacheModels: true,
        warmup: 'none' as const,
        async: true,
        debug: false,
        filter: { enabled: true, autoBrightness: true, return: false },
        face: {
          enabled: true,
          detector: {
            maxDetected: 3,
            minConfidence: 0.25,
            iouThreshold: 0.2,
            square: true,
            return: false,
          },
          mesh: { enabled: false },
          iris: { enabled: false },
          description: { enabled: false },
          emotion: { enabled: false },
          antispoof: { enabled: false },
          liveness: { enabled: false },
        },
        body: { enabled: false },
        hand: { enabled: false },
        object: { enabled: false },
        gesture: { enabled: false },
        segmentation: { enabled: false },
      };

      const warmupCanvas =
        typeof document !== 'undefined' ? document.createElement('canvas') : null;
      if (warmupCanvas) {
        warmupCanvas.width = 64;
        warmupCanvas.height = 64;
      }

      const backends: Array<'webgl' | 'cpu'> = ['webgl', 'cpu'];
      for (const backend of backends) {
        if (cancelled) return;
        try {
          const instance = new Human({ ...baseConfig, backend }) as unknown as HumanDetectorInstance;
          await instance.load();
          const hasLoadedDetector =
            Boolean(instance.models?.models && Object.values(instance.models.models).some(Boolean)) ||
            (typeof instance.models?.loaded === 'function' && instance.models.loaded().length > 0);
          if (!hasLoadedDetector) {
            continue;
          }
          if (warmupCanvas) {
            const warmRes = await instance.detect(warmupCanvas);
            if (warmRes?.error) {
              continue;
            }
          }
          if (cancelled) return;
          humanRef.current = instance;
          modelStatusRef.current = 'ready';
          setModelStatus('ready');
          return;
        } catch {
          // Try CPU backend or fall back cleanly to offscreen pixel guard
        }
      }

      if (!cancelled) {
        modelStatusRef.current = 'fallback';
        setModelStatus('fallback');
      }
    };

    void initHuman();

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;

    const pollInterval = isInCall ? IN_CALL_POLL_MS : PRE_CALL_POLL_MS;
    let cancelled = false;

    const ensureCanvas = (): HTMLCanvasElement | null => {
      if (typeof document === 'undefined') return null;
      if (!canvasRef.current) {
        const canvas = document.createElement('canvas');
        canvas.width = ANALYSIS_WIDTH;
        canvas.height = ANALYSIS_HEIGHT;
        canvasRef.current = canvas;
      }
      return canvasRef.current;
    };

    const ensureDetectCanvas = (vw: number, vh: number): HTMLCanvasElement | null => {
      if (typeof document === 'undefined') return null;
      const targetW = Math.min(DETECT_MAX_WIDTH, Math.max(160, vw));
      const targetH = Math.max(120, Math.round((targetW * vh) / Math.max(1, vw)));
      if (!detectCanvasRef.current) {
        detectCanvasRef.current = document.createElement('canvas');
      }
      if (detectCanvasRef.current.width !== targetW || detectCanvasRef.current.height !== targetH) {
        detectCanvasRef.current.width = targetW;
        detectCanvasRef.current.height = targetH;
      }
      return detectCanvasRef.current;
    };

    const runCheck = async () => {
      if (cancelled || analyzingRef.current || upgradingDescRef.current) return;
      analyzingRef.current = true;
      try {
        const now = Date.now();
        const recordMissingFace = (reason: FaceFrameReason, immediate = false) => {
          consecutiveMissesRef.current += 1;
          if (immediate || !faceVisibleRef.current || consecutiveMissesRef.current >= PRE_START_MISS_DEBOUNCE) {
            faceVisibleRef.current = false;
            setFaceVisible(false);
            setFrameReason(reason);
          }
          if (isInCall && (mediaReady || !isCamOn)) {
            if (missingSinceRef.current === null) {
              missingSinceRef.current = now;
              timeoutFiredRef.current = false;
            }
            const elapsed = now - missingSinceRef.current;
            setFaceMissingMs(elapsed);
            if (elapsed >= faceMissingLimitMs && !timeoutFiredRef.current) {
              timeoutFiredRef.current = true;
              onFaceMissingTimeoutRef.current?.();
            }
          } else {
            missingSinceRef.current = null;
            timeoutFiredRef.current = false;
            setFaceMissingMs(0);
          }
        };

        const video = videoRef.current;
        if (
          !isCamOn ||
          !mediaReady ||
          !video ||
          video.readyState < 2 ||
          video.videoWidth === 0 ||
          video.videoHeight === 0
        ) {
          recordMissingFace(!isCamOn ? 'camera_off' : 'no_face', true);
          return;
        }

        const canvas = ensureCanvas();
        const ctx = canvas?.getContext('2d', { willReadFrequently: true });
        if (!canvas || !ctx) return;

        ctx.drawImage(video, 0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
        const imageData = ctx.getImageData(0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
        const { result: integrity, lumaSample } = analyzeFrameIntegrity(
          imageData.data,
          prevLumaRef.current
        );
        prevLumaRef.current = lumaSample;

        if (integrity.motionDiff !== null && integrity.motionDiff < FROZEN_DIFF_THRESHOLD) {
          frozenTicksRef.current += 1;
        } else {
          frozenTicksRef.current = 0;
        }

        if (!integrity.ok) {
          recordMissingFace(integrity.reason, true);
          return;
        }

        if (frozenTicksRef.current >= FROZEN_CONSECUTIVE_LIMIT) {
          recordMissingFace('frozen', true);
          return;
        }

        if (modelStatusRef.current === 'loading') {
          faceVisibleRef.current = false;
          setFaceVisible(false);
          setFrameReason('no_face');
          return;
        }

        if (modelStatusRef.current === 'fallback' || !humanRef.current) {
          // Graceful fallback when WebGL/WASM fails on restricted browsers:
          // rely on live frame-integrity + non-frozen feed check without blocking.
          consecutiveMissesRef.current = 0;
          faceVisibleRef.current = true;
          setFaceVisible(true);
          setFrameReason('ok');
          missingSinceRef.current = null;
          timeoutFiredRef.current = false;
          setFaceMissingMs(0);
          return;
        }

        const detectCanvas = ensureDetectCanvas(video.videoWidth, video.videoHeight);
        const dCtx = detectCanvas?.getContext('2d');
        if (!detectCanvas || !dCtx) return;
        dCtx.drawImage(video, 0, 0, detectCanvas.width, detectCanvas.height);

        const detectRes = await humanRef.current.detect(detectCanvas);
        if (cancelled) return;

        const faces = Array.isArray(detectRes?.face) ? detectRes.face : [];
        const primaryFace = faces.find((face) => {
          const score = Math.max(face.boxScore ?? 0, face.score ?? 0);
          const boxW = face.boxRaw?.[2] ?? 0;
          const boxH = face.boxRaw?.[3] ?? 0;
          return score >= MIN_FACE_SCORE && boxW >= MIN_FACE_BOX_FRACTION && boxH >= MIN_FACE_BOX_FRACTION;
        });

        if (!primaryFace) {
          recordMissingFace('no_face');
          return;
        }

        consecutiveMissesRef.current = 0;
        faceVisibleRef.current = true;
        setFaceVisible(true);
        setFrameReason('ok');
        missingSinceRef.current = null;
        timeoutFiredRef.current = false;
        setFaceMissingMs(0);

        // Background-enable FaceRes (~6.7MB) only AFTER first face detection passes so startup is instant
        if (!descriptionLoadedRef.current && !upgradingDescRef.current && humanRef.current) {
          upgradingDescRef.current = true;
          descriptionLoadedRef.current = true;
          const inst = humanRef.current;
          void (async () => {
            try {
              inst.config.face.description.enabled = true;
              await inst.load();
            } catch {
              // Keep BlazeFace presence working cleanly even if FaceRes fails to load
            } finally {
              upgradingDescRef.current = false;
            }
          })();
        }

        const mapped = mapHumanGender(primaryFace.gender, primaryFace.genderScore);
        if (mapped.gender !== 'unknown') {
          genderWindowRef.current.push(mapped);
          if (genderWindowRef.current.length > GENDER_WINDOW_SIZE) {
            genderWindowRef.current.shift();
          }
        }

        const aggregated = aggregateGenderWindow(genderWindowRef.current);
        if (isInCall && lockedGenderRef.current && lockedGenderRef.current.estimatedGender !== 'unknown') {
          // Keep classification stable mid-call to stay aligned with server-side session policy
          setEstimatedGender(lockedGenderRef.current.estimatedGender);
          setConfidence(lockedGenderRef.current.confidence);
        } else {
          if (aggregated.estimatedGender !== 'unknown') {
            lockedGenderRef.current = aggregated;
          }
          setEstimatedGender(aggregated.estimatedGender);
          setConfidence(aggregated.confidence);
        }
      } catch {
        // Keep inference failures silent; rely on last stable frame evaluation
      } finally {
        analyzingRef.current = false;
      }
    };

    const kickoffTimer = setTimeout(() => {
      void runCheck();
    }, 80);
    const interval = setInterval(() => {
      void runCheck();
    }, pollInterval);

    return () => {
      cancelled = true;
      clearTimeout(kickoffTimer);
      clearInterval(interval);
    };
  }, [enabled, faceMissingLimitMs, isCamOn, isInCall, mediaReady, modelStatus, videoRef]);

  const effectiveFaceVisible = enabled && isCamOn && mediaReady && faceVisible;
  const effectiveMissingMs = enabled && isInCall ? faceMissingMs : 0;
  const blurLocalPreview = isInCall && !effectiveFaceVisible && effectiveMissingMs >= 4000;

  return {
    faceVisible: effectiveFaceVisible,
    frameReason: !isCamOn ? 'camera_off' : frameReason,
    modelStatus,
    estimatedGender,
    confidence,
    faceMissingMs: effectiveMissingMs,
    blurLocalPreview,
    resetGenderHistory,
  };
}
