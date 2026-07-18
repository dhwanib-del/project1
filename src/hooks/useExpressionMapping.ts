import { useState, useRef, useEffect } from 'react';
import type { FaceTrackingResult, BlendShape, ExpressionState } from '../types';

// ── Exponential moving average ─────────────────────────────────────────────

function ema(current: number, previous: number, alpha: number): number {
  return alpha * current + (1 - alpha) * previous;
}

function clamp(value: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, value));
}

function getBS(shapes: BlendShape[], name: string): number {
  return shapes.find((b) => b.categoryName === name)?.score ?? 0;
}

// ── Default state ──────────────────────────────────────────────────────────

const DEFAULT: ExpressionState = {
  eyebrowRaise: 0,
  smileIntensity: 0,
  mouthOpenness: 0,
  headYaw: 0,
  headPitch: 0,
  headRoll: 0,
  blink: false,
  blinkCount: 0,
  faceScale: 0.5,
  confidence: 0,
};

const BLINK_THRESHOLD = 0.52;
const BLINK_COOLDOWN_MS = 480;

export function useExpressionMapping(result: FaceTrackingResult | null): ExpressionState {
  const [expressions, setExpressions] = useState<ExpressionState>(DEFAULT);

  // Smoothed values carried between frames
  const smoothRef = useRef<ExpressionState>({ ...DEFAULT });
  const lastBlinkMs = useRef(0);
  const blinkCountRef = useRef(0);

  useEffect(() => {
    const prev = smoothRef.current;

    // ── No face detected — decay everything toward 0 ─────────
    if (!result || result.landmarks.length === 0) {
      const decayed: ExpressionState = {
        eyebrowRaise:  ema(0, prev.eyebrowRaise,  0.04),
        smileIntensity: ema(0, prev.smileIntensity, 0.04),
        mouthOpenness:  ema(0, prev.mouthOpenness,  0.04),
        headYaw:        ema(0, prev.headYaw,        0.04),
        headPitch:      ema(0, prev.headPitch,      0.04),
        headRoll:       ema(0, prev.headRoll,       0.04),
        blink: false,
        blinkCount: blinkCountRef.current,
        faceScale: prev.faceScale,
        confidence: ema(0, prev.confidence, 0.08),
      };
      smoothRef.current = decayed;
      setExpressions(decayed);
      return;
    }

    const { blendShapes: bs, landmarks: lms } = result;

    // ── Eyebrow raise ─────────────────────────────────────────
    const browInnerUp    = getBS(bs, 'browInnerUp');
    const browOuterUpL   = getBS(bs, 'browOuterUpLeft');
    const browOuterUpR   = getBS(bs, 'browOuterUpRight');
    const rawBrow = browInnerUp * 0.55 + browOuterUpL * 0.225 + browOuterUpR * 0.225;
    const eyebrowRaise = ema(clamp(rawBrow), prev.eyebrowRaise, 0.14);

    // ── Smile ─────────────────────────────────────────────────
    const smileL = getBS(bs, 'mouthSmileLeft');
    const smileR = getBS(bs, 'mouthSmileRight');
    const rawSmile = (smileL + smileR) / 2;
    const smileIntensity = ema(clamp(rawSmile), prev.smileIntensity, 0.11);

    // ── Jaw / Mouth open ──────────────────────────────────────
    const rawJaw = getBS(bs, 'jawOpen');
    const mouthOpenness = ema(clamp(rawJaw), prev.mouthOpenness, 0.19);

    // ── Head pose from landmark geometry ─────────────────────
    // Sample every ~10 landmarks for a fast bounding-box estimate
    let minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (let i = 0; i < lms.length; i += 8) {
      const l = lms[i];
      if (!l) continue;
      if (l.x < minX) minX = l.x;
      if (l.x > maxX) maxX = l.x;
      if (l.y < minY) minY = l.y;
      if (l.y > maxY) maxY = l.y;
    }

    const faceW = maxX - minX;
    const faceH = maxY - minY;
    const fcx = (minX + maxX) / 2;
    const fcy = (minY + maxY) / 2;

    const noseTip = lms[1];
    const rawYaw = noseTip
      ? clamp((noseTip.x - fcx) / (faceW * 0.5 + 1e-4) * 2, -1, 1)
      : 0;
    const rawPitch = noseTip
      ? clamp(-(noseTip.y - fcy) / (faceH * 0.5 + 1e-4) * 2, -1, 1)
      : 0;

    // Roll from eye-to-eye slope
    const leftEye  = lms[133];
    const rightEye = lms[362];
    const leftEyeY  = leftEye?.y  ?? fcy;
    const rightEyeY = rightEye?.y ?? fcy;
    const leftEyeX  = leftEye?.x  ?? 0.35;
    const rightEyeX = rightEye?.x ?? 0.65;
    const eyeDX = rightEyeX - leftEyeX;
    const eyeDY = rightEyeY - leftEyeY;
    const rawRoll = clamp(Math.atan2(eyeDY, Math.max(eyeDX, 0.01)) / (Math.PI / 5), -1, 1);

    const headYaw   = ema(rawYaw,   prev.headYaw,   0.10);
    const headPitch = ema(rawPitch, prev.headPitch, 0.10);
    const headRoll  = ema(rawRoll,  prev.headRoll,  0.10);

    // ── Face scale (how large the face is in frame) ───────────
    const faceScale = ema(clamp(faceW * 1.4), prev.faceScale, 0.05);

    // ── Blink detection with cooldown ─────────────────────────
    const blinkL = getBS(bs, 'eyeBlinkLeft');
    const blinkR = getBS(bs, 'eyeBlinkRight');
    const avgBlink = (blinkL + blinkR) / 2;
    const now = performance.now();
    let blink = false;

    if (avgBlink > BLINK_THRESHOLD && now - lastBlinkMs.current > BLINK_COOLDOWN_MS) {
      blink = true;
      lastBlinkMs.current = now;
      blinkCountRef.current += 1;
    }

    const confidence = ema(1, prev.confidence, 0.14);

    const next: ExpressionState = {
      eyebrowRaise,
      smileIntensity,
      mouthOpenness,
      headYaw,
      headPitch,
      headRoll,
      blink,
      blinkCount: blinkCountRef.current,
      faceScale,
      confidence,
    };

    smoothRef.current = next;
    setExpressions(next);
  }, [result]);

  return expressions;
}
