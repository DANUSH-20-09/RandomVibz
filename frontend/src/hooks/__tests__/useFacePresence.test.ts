import { describe, expect, it } from 'vitest';
import {
  aggregateGenderWindow,
  analyzeFrameIntegrity,
  mapHumanGender,
  type GenderSample,
} from '../useFacePresence';

function makeSolidFrame(r: number, g: number, b: number, pixelCount = 64): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(pixelCount * 4);
  for (let i = 0; i < pixelCount; i += 1) {
    buf[i * 4] = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = 255;
  }
  return buf;
}

function makeTexturedFrame(pixelCount = 64, offset = 0): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(pixelCount * 4);
  for (let i = 0; i < pixelCount; i += 1) {
    const val = ((i * 29 + offset) % 180) + 30;
    buf[i * 4] = val;
    buf[i * 4 + 1] = Math.min(255, val + 15);
    buf[i * 4 + 2] = Math.max(0, val - 10);
    buf[i * 4 + 3] = 255;
  }
  return buf;
}

describe('useFacePresence pixel guard & gender smoothing', () => {
  it('rejects pitch-black covered camera frames', () => {
    const black = makeSolidFrame(2, 2, 2);
    const { result } = analyzeFrameIntegrity(black);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('too_dark');
  });

  it('rejects blown-out pure white frames', () => {
    const white = makeSolidFrame(254, 254, 254);
    const { result } = analyzeFrameIntegrity(white);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('too_bright');
  });

  it('rejects flat uniform card/covered-lens frames even at mid brightness', () => {
    const flatGray = makeSolidFrame(120, 120, 120);
    const { result } = analyzeFrameIntegrity(flatGray);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('covered_or_uniform');
  });

  it('accepts natural well-lit textured frames and tracks frame motion', () => {
    const frame1 = makeTexturedFrame(64, 0);
    const frame2 = makeTexturedFrame(64, 17);
    const first = analyzeFrameIntegrity(frame1);
    expect(first.result.ok).toBe(true);
    expect(first.result.motionDiff).toBeNull();

    const second = analyzeFrameIntegrity(frame2, first.lumaSample);
    expect(second.result.ok).toBe(true);
    expect(second.result.motionDiff).toBeGreaterThan(5);
  });

  it('normalizes FaceRes gender outputs and aggregates rolling windows safely', () => {
    expect(mapHumanGender('female', 0.88)).toEqual({ gender: 'female', confidence: 0.88 });
    expect(mapHumanGender('Male', 0.76)).toEqual({ gender: 'male', confidence: 0.76 });
    expect(mapHumanGender(undefined, 0)).toEqual({ gender: 'unknown', confidence: 0 });

    const stableFemale: GenderSample[] = [
      { gender: 'female', confidence: 0.82 },
      { gender: 'female', confidence: 0.85 },
      { gender: 'female', confidence: 0.79 },
    ];
    const aggFemale = aggregateGenderWindow(stableFemale);
    expect(aggFemale.estimatedGender).toBe('female');
    expect(aggFemale.confidence).toBeGreaterThanOrEqual(0.6);

    const conflicting: GenderSample[] = [
      { gender: 'female', confidence: 0.75 },
      { gender: 'male', confidence: 0.74 },
      { gender: 'female', confidence: 0.72 },
      { gender: 'male', confidence: 0.73 },
    ];
    expect(aggregateGenderWindow(conflicting)).toEqual({
      estimatedGender: 'unknown',
      confidence: 0,
    });
  });
});
