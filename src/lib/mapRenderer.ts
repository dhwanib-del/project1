/**
 * mapRenderer.ts
 * Pure canvas-drawing library for FACE//TRACE.
 * No React, no state — just ctx calls.
 */

import type { NormalizedLandmark, ExpressionState, MapRoute, MapStation } from '../types';

// ─── Key landmark indices (MediaPipe 478-point model) ──────────────────────

export const LM = {
  NOSE_TIP:        1,
  FOREHEAD:       10,
  LEFT_EYE_OUTER: 33,
  LEFT_EYE_TOP:  159,
  LEFT_EYE_BOT:  145,
  LEFT_EYE_INN:  133,
  RIGHT_EYE_INN: 362,
  RIGHT_EYE_TOP: 386,
  RIGHT_EYE_BOT: 374,
  RIGHT_EYE_OUT: 263,
  L_BROW_OUT:     70,
  L_BROW_MID:     66,
  L_BROW_INN:    107,
  R_BROW_INN:    336,
  R_BROW_MID:    296,
  R_BROW_OUT:    300,
  UPPER_LIP:      13,
  LOWER_LIP:      14,
  MOUTH_LEFT:     61,
  MOUTH_RIGHT:   291,
  JAW:           152,
  CHIN:          175,
  L_CHEEK:       234,
  R_CHEEK:       454,
  UPPER_NOSE:    168,
  L_EAR:         127,
  R_EAR:         356,
} as const;

// ─── Coordinate helpers ────────────────────────────────────────────────────

type Pt = { x: number; y: number };

/** Convert normalised landmark → canvas pixel (with horizontal mirror). */
function lp(lm: NormalizedLandmark, w: number, h: number): Pt {
  return { x: (1 - lm.x) * w, y: lm.y * h };
}

/** Safely get one landmark in canvas coords; null if index out of range. */
function get(lms: NormalizedLandmark[], idx: number, w: number, h: number): Pt | null {
  return lms[idx] ? lp(lms[idx], w, h) : null;
}

/** Average multiple landmarks. */
function avg(lms: NormalizedLandmark[], indices: number[], w: number, h: number): Pt | null {
  const pts = indices.map((i) => lms[i]).filter(Boolean) as NormalizedLandmark[];
  if (!pts.length) return null;
  return {
    x: (1 - pts.reduce((s, p) => s + p.x, 0) / pts.length) * w,
    y:      pts.reduce((s, p) => s + p.y, 0) / pts.length  * h,
  };
}

/** Linear interpolation. */
function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

// ─── Drawing primitives ───────────────────────────────────────────────────

/**
 * Draw an L-shaped "transit route" between two points.
 * Optionally adds a soft glow pass behind the solid line.
 */
function drawTransitLine(
  ctx: CanvasRenderingContext2D,
  from: Pt,
  to: Pt,
  color: string,
  alpha: number,
  lineWidth: number,
  glowIntensity: number,
  curved = false,
) {
  if (alpha <= 0) return;

  // Mid pivot for the L-bend (horizontal-first)
  const pivot: Pt = { x: (from.x + to.x) / 2, y: from.y };

  ctx.save();
  ctx.lineCap  = 'round';
  ctx.lineJoin = 'round';

  if (glowIntensity > 0) {
    // Glow pass
    ctx.globalAlpha  = alpha * glowIntensity * 0.55;
    ctx.shadowColor  = color;
    ctx.shadowBlur   = 12;
    ctx.strokeStyle  = color;
    ctx.lineWidth    = lineWidth * 3;

    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    if (curved) {
      ctx.quadraticCurveTo(pivot.x, pivot.y, to.x, to.y);
    } else {
      ctx.lineTo(pivot.x, pivot.y);
      ctx.lineTo(pivot.x, to.y);
      ctx.lineTo(to.x, to.y);
    }
    ctx.stroke();
  }

  // Solid line
  ctx.globalAlpha = alpha;
  ctx.shadowBlur  = 0;
  ctx.strokeStyle = color;
  ctx.lineWidth   = lineWidth;

  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  if (curved) {
    ctx.quadraticCurveTo(pivot.x, pivot.y, to.x, to.y);
  } else {
    ctx.lineTo(pivot.x, pivot.y);
    ctx.lineTo(pivot.x, to.y);
    ctx.lineTo(to.x, to.y);
  }
  ctx.stroke();
  ctx.restore();
}

/** Draw a station dot with optional pulsing halo. */
function drawStation(
  ctx: CanvasRenderingContext2D,
  pt: Pt,
  radius: number,
  label: string,
  alpha: number,
  time: number,
  color = '#fff9f0',
) {
  if (alpha <= 0) return;
  ctx.save();

  // Pulsing ring
  const pulse = 0.5 + 0.5 * Math.sin(time / 800);
  const ringR = radius + pulse * 4;

  ctx.globalAlpha = alpha * 0.28 * pulse;
  ctx.strokeStyle = color;
  ctx.lineWidth   = 0.8;
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // Station dot
  ctx.globalAlpha = alpha;
  ctx.fillStyle   = color;
  ctx.shadowColor = color;
  ctx.shadowBlur  = 6;
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
  ctx.fill();

  // Label
  ctx.shadowBlur   = 0;
  ctx.globalAlpha  = alpha * 0.62;
  ctx.fillStyle    = color;
  ctx.font         = '600 9px "Poppins", sans-serif';
  ctx.letterSpacing = '0.18em';
  ctx.fillText(label.toUpperCase(), pt.x + radius + 5, pt.y + 3.5);

  ctx.restore();
}

/** Small map label (no dot). */
function drawLabel(
  ctx: CanvasRenderingContext2D,
  pt: Pt,
  text: string,
  alpha: number,
  offsetX = 0,
  offsetY = 0,
) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha  = alpha * 0.44;
  ctx.fillStyle    = 'rgba(232, 224, 208, 1)';
  ctx.font         = '500 9px "Poppins", sans-serif';
  (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0.20em';
  ctx.fillText(text.toUpperCase(), pt.x + offsetX, pt.y + offsetY);
  ctx.restore();
}

// ─── Expanding-ring mouth particles ───────────────────────────────────────

function drawMouthParticles(
  ctx: CanvasRenderingContext2D,
  mouth: Pt,
  openness: number,
  time: number,
) {
  if (openness < 0.15) return;
  const rings = Math.min(3, Math.floor(openness * 4) + 1);
  ctx.save();
  for (let i = 0; i < rings; i++) {
    const phase = ((time / 1400 + i * 0.33) % 1);
    const r     = phase * 65 * openness;
    const a     = (1 - phase) * openness * 0.38;
    ctx.globalAlpha = a;
    ctx.strokeStyle = 'rgba(230, 222, 208, 0.9)';
    ctx.lineWidth   = 0.7;
    ctx.beginPath();
    ctx.arc(mouth.x, mouth.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// ─── Darkened, desaturated video background ───────────────────────────────

export function drawVideoBackground(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  w: number,
  h: number,
) {
  ctx.save();

  // Mirror horizontally to match mirrored CSS display
  ctx.translate(w, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, w, h);
  ctx.restore();

  // Desaturate using a hue-rotate trick + overlay
  ctx.save();
  ctx.globalCompositeOperation = 'saturation';
  ctx.fillStyle = 'hsl(0 0% 0%)';
  ctx.globalAlpha = 0.85;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Darken overlay
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(8, 8, 9, 0.42)';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// ─── Main render function ─────────────────────────────────────────────────

export function renderFaceMap(
  ctx:              CanvasRenderingContext2D,
  w:                number,
  h:                number,
  video:            HTMLVideoElement | null,
  lms:              NormalizedLandmark[],
  expr:             ExpressionState,
  permanentRoutes:  MapRoute[],
  stations:         MapStation[],
  time:             number,
  showVideo:        boolean,
) {
  ctx.clearRect(0, 0, w, h);

  // ── 1. Video background ────────────────────────────────────
  if (showVideo && video && video.readyState >= 2) {
    drawVideoBackground(ctx, video, w, h);
  } else {
    ctx.fillStyle = '#09090a';
    ctx.fillRect(0, 0, w, h);
  }

  if (!lms.length) return;

  // ── 2. Derive key canvas points ────────────────────────────

  const noseTip   = get(lms, LM.NOSE_TIP,    w, h);
  const forehead  = get(lms, LM.FOREHEAD,     w, h);
  const lEyeOut   = get(lms, LM.LEFT_EYE_OUTER,  w, h);
  const lEyeInn   = get(lms, LM.LEFT_EYE_INN,    w, h);
  const rEyeInn   = get(lms, LM.RIGHT_EYE_INN,   w, h);
  const rEyeOut   = get(lms, LM.RIGHT_EYE_OUT,   w, h);
  const lEyeCtr   = avg(lms, [LM.LEFT_EYE_OUTER, LM.LEFT_EYE_INN, LM.LEFT_EYE_TOP, LM.LEFT_EYE_BOT], w, h);
  const rEyeCtr   = avg(lms, [LM.RIGHT_EYE_INN, LM.RIGHT_EYE_OUT, LM.RIGHT_EYE_TOP, LM.RIGHT_EYE_BOT], w, h);
  const lBrow     = avg(lms, [LM.L_BROW_OUT, LM.L_BROW_MID, LM.L_BROW_INN], w, h);
  const rBrow     = avg(lms, [LM.R_BROW_INN, LM.R_BROW_MID, LM.R_BROW_OUT], w, h);
  const mouthL    = get(lms, LM.MOUTH_LEFT,   w, h);
  const mouthR    = get(lms, LM.MOUTH_RIGHT,  w, h);
  const mouthCtr  = avg(lms, [LM.MOUTH_LEFT, LM.MOUTH_RIGHT, LM.UPPER_LIP, LM.LOWER_LIP], w, h);
  const lCheek    = get(lms, LM.L_CHEEK,      w, h);
  const rCheek    = get(lms, LM.R_CHEEK,      w, h);
  const jaw       = get(lms, LM.JAW,          w, h);
  const chin      = get(lms, LM.CHIN,         w, h);

  const baseAlpha  = 0.28 + expr.confidence * 0.18;
  const routeColor = 'rgba(228, 218, 202, 1)';
  const dimColor   = 'rgba(180, 170, 158, 1)';
  const accentColor = 'rgba(200, 169, 110, 1)';

  // ── 3. Base structure routes (always visible) ─────────────

  // Eye line (horizontal connector)
  if (lEyeOut && rEyeOut) {
    drawTransitLine(ctx, lEyeOut, rEyeOut, dimColor, baseAlpha * 0.7, 0.6, 0.1);
  }
  // Brow line
  if (lBrow && rBrow) {
    drawTransitLine(ctx, lBrow, rBrow, dimColor, baseAlpha * 0.55, 0.5, 0.08);
  }
  // Nose spine
  if (forehead && noseTip) {
    drawTransitLine(ctx, forehead, noseTip, dimColor, baseAlpha * 0.5, 0.5, 0.06);
  }
  // Jaw arc (simplified as two lines to chin)
  if (mouthL && chin) {
    drawTransitLine(ctx, mouthL, chin, dimColor, baseAlpha * 0.4, 0.5, 0.05);
  }
  if (mouthR && chin) {
    drawTransitLine(ctx, mouthR, chin, dimColor, baseAlpha * 0.4, 0.5, 0.05);
  }
  // Cheek-to-eye verticals
  if (lCheek && lEyeCtr) {
    drawTransitLine(ctx, lCheek, lEyeCtr, dimColor, baseAlpha * 0.35, 0.5, 0.04);
  }
  if (rCheek && rEyeCtr) {
    drawTransitLine(ctx, rCheek, rEyeCtr, dimColor, baseAlpha * 0.35, 0.5, 0.04);
  }

  // ── 4. Expression-driven active routes ────────────────────

  // Eyebrow raise — brow to forehead
  const browAlpha = Math.max(0, expr.eyebrowRaise - 0.15) / 0.85;
  if (browAlpha > 0 && lBrow && forehead) {
    const target = { x: lBrow.x, y: forehead.y - expr.eyebrowRaise * 30 };
    drawTransitLine(ctx, lBrow, target, accentColor, browAlpha * 0.9, 1.2, browAlpha * 0.8);
  }
  if (browAlpha > 0 && rBrow && forehead) {
    const target = { x: rBrow.x, y: forehead.y - expr.eyebrowRaise * 30 };
    drawTransitLine(ctx, rBrow, target, accentColor, browAlpha * 0.9, 1.2, browAlpha * 0.8);
  }

  // Smile — curved routes from mouth corners toward cheeks
  const smileAlpha = Math.max(0, expr.smileIntensity - 0.15) / 0.85;
  if (smileAlpha > 0) {
    if (mouthL && lCheek) {
      drawTransitLine(ctx, mouthL, lCheek, routeColor, smileAlpha * 0.95, 1.1, smileAlpha * 0.7, true);
    }
    if (mouthR && rCheek) {
      drawTransitLine(ctx, mouthR, rCheek, routeColor, smileAlpha * 0.95, 1.1, smileAlpha * 0.7, true);
    }
    // Smile → eye corners (extended)
    if (smileAlpha > 0.5 && mouthL && lEyeOut) {
      const ext = (smileAlpha - 0.5) / 0.5;
      drawTransitLine(ctx, mouthL, lEyeOut, accentColor, ext * 0.5, 0.8, ext * 0.4);
    }
    if (smileAlpha > 0.5 && mouthR && rEyeOut) {
      const ext = (smileAlpha - 0.5) / 0.5;
      drawTransitLine(ctx, mouthR, rEyeOut, accentColor, ext * 0.5, 0.8, ext * 0.4);
    }
  }

  // Head tilt — lateral extension lines
  const tiltAlpha = Math.abs(expr.headRoll) > 0.08 ? (Math.abs(expr.headRoll) - 0.08) / 0.92 : 0;
  if (tiltAlpha > 0 && lEyeOut && rEyeOut) {
    const ext = tiltAlpha * 60;
    const leftExt  = { x: lEyeOut.x - ext, y: lEyeOut.y + Math.sin(expr.headRoll) * ext };
    const rightExt = { x: rEyeOut.x + ext, y: rEyeOut.y - Math.sin(expr.headRoll) * ext };
    drawTransitLine(ctx, lEyeOut, leftExt,  routeColor, tiltAlpha * 0.7, 0.9, tiltAlpha * 0.5);
    drawTransitLine(ctx, rEyeOut, rightExt, routeColor, tiltAlpha * 0.7, 0.9, tiltAlpha * 0.5);
  }

  // ── 5. Permanent routes (accumulated session history) ──────

  for (const route of permanentRoutes) {
    if (route.points.length < 2) continue;
    ctx.save();
    ctx.globalAlpha = route.opacity;
    ctx.strokeStyle = route.color;
    ctx.lineWidth   = route.width;
    ctx.lineCap     = 'round';
    ctx.shadowColor = route.color;
    ctx.shadowBlur  = route.glowIntensity * 10;

    ctx.beginPath();
    ctx.moveTo(route.points[0].x, route.points[0].y);
    for (let i = 1; i < route.points.length; i++) {
      ctx.lineTo(route.points[i].x, route.points[i].y);
    }
    ctx.stroke();
    ctx.restore();

    // Route label near midpoint
    const mid = route.points[Math.floor(route.points.length / 2)];
    if (mid) drawLabel(ctx, mid, route.label, route.opacity, 6, -6);
  }

  // ── 6. Blink stations ──────────────────────────────────────

  stations.forEach((s, idx) => {
    const age   = (time - s.timestamp) / 1000;
    const alpha = Math.min(1, age < 0.5 ? age / 0.5 : 1) * 0.88;
    drawStation(ctx, { x: s.x, y: s.y }, s.size, s.label, alpha, time + s.pulsePhase * 1000);
    void idx; // suppress unused warning
  });

  // ── 7. Structural landmark labels ─────────────────────────

  if (lEyeCtr) drawLabel(ctx, lEyeCtr, 'Left Eye',   baseAlpha * 0.8, -46, -14);
  if (rEyeCtr) drawLabel(ctx, rEyeCtr, 'Right Eye',  baseAlpha * 0.8,   8, -14);
  if (lBrow)   drawLabel(ctx, lBrow,   'Brow',        browAlpha * 1.1,  -34, -18);
  if (rBrow)   drawLabel(ctx, rBrow,   'Brow',        browAlpha * 1.1,    6, -18);

  if (smileAlpha > 0.1) {
    if (mouthL) drawLabel(ctx, mouthL, 'Smile', smileAlpha, -36, 0);
    if (mouthR) drawLabel(ctx, mouthR, 'Smile', smileAlpha, 6, 0);
  }

  if (jaw && expr.mouthOpenness > 0.15) {
    drawLabel(ctx, jaw, 'Bass', expr.mouthOpenness, 8, 0);
  }

  if (tiltAlpha > 0.2 && lEyeOut) {
    drawLabel(ctx, lEyeOut, 'Tilt', tiltAlpha, -36, -6);
  }

  // ── 8. Mouth-open ring particles ──────────────────────────

  if (mouthCtr) {
    drawMouthParticles(ctx, mouthCtr, expr.mouthOpenness, time);
  }

  // ── 9. Eye glow dots ──────────────────────────────────────

  if (lEyeCtr) {
    ctx.save();
    const bAlpha = expr.confidence * 0.55;
    ctx.globalAlpha = bAlpha;
    ctx.fillStyle   = 'rgba(248, 240, 224, 1)';
    ctx.shadowColor = 'rgba(200, 169, 110, 1)';
    ctx.shadowBlur  = 8;
    ctx.beginPath();
    ctx.arc(lEyeCtr.x, lEyeCtr.y, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (rEyeCtr) {
    ctx.save();
    ctx.globalAlpha = expr.confidence * 0.55;
    ctx.fillStyle   = 'rgba(248, 240, 224, 1)';
    ctx.shadowColor = 'rgba(200, 169, 110, 1)';
    ctx.shadowBlur  = 8;
    ctx.beginPath();
    ctx.arc(rEyeCtr.x, rEyeCtr.y, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ─── Snapshot renderer (for export / result screen) ───────────────────────
// Draws only permanent routes and stations on a dark background

export function renderSnapshot(
  ctx:       CanvasRenderingContext2D,
  w:         number,
  h:         number,
  routes:    MapRoute[],
  stations:  MapStation[],
  time:      number,
) {
  // Dark warm background
  ctx.fillStyle = '#0d0c0b';
  ctx.fillRect(0, 0, w, h);

  // Subtle cross-hatch texture (very faint)
  ctx.save();
  ctx.globalAlpha = 0.03;
  ctx.strokeStyle = 'rgba(230, 220, 200, 1)';
  ctx.lineWidth   = 0.5;
  const step = 32;
  for (let x = 0; x < w; x += step) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y < h; y += step) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }
  ctx.restore();

  // Permanent routes
  for (const route of routes) {
    if (route.points.length < 2) continue;
    ctx.save();
    ctx.globalAlpha = route.opacity * 0.92;
    ctx.strokeStyle = route.color;
    ctx.lineWidth   = route.width;
    ctx.lineCap     = 'round';
    ctx.shadowColor = route.color;
    ctx.shadowBlur  = route.glowIntensity * 14;
    ctx.beginPath();
    ctx.moveTo(route.points[0].x, route.points[0].y);
    for (let i = 1; i < route.points.length; i++) {
      ctx.lineTo(route.points[i].x, route.points[i].y);
    }
    ctx.stroke();
    ctx.restore();

    const mid = route.points[Math.floor(route.points.length / 2)];
    if (mid) drawLabel(ctx, mid, route.label, route.opacity * 1.2, 6, -6);
  }

  // Stations
  stations.forEach((s) => {
    drawStation(ctx, { x: s.x, y: s.y }, s.size, s.label, 0.9, time + s.pulsePhase * 1000);
  });
}

// ─── Helper: build a permanent route from landmark snapshot ───────────────

type ExprKey = 'eyebrow' | 'smile' | 'mouth' | 'tilt';

const ROUTE_COLORS: Record<ExprKey, string> = {
  eyebrow: 'rgba(200, 169, 110, 0.88)',
  smile:   'rgba(228, 218, 202, 0.88)',
  mouth:   'rgba(180, 165, 148, 0.80)',
  tilt:    'rgba(210, 200, 188, 0.82)',
};

let routeSeq = 1;

export function buildPermanentRoute(
  expressionType: ExprKey,
  lms: NormalizedLandmark[],
  w: number,
  h: number,
): MapRoute | null {
  const pts: Array<{ x: number; y: number }> = [];

  switch (expressionType) {
    case 'eyebrow': {
      const lb = avg(lms, [LM.L_BROW_OUT, LM.L_BROW_INN], w, h);
      const fh = get(lms, LM.FOREHEAD, w, h);
      const rb = avg(lms, [LM.R_BROW_INN, LM.R_BROW_OUT], w, h);
      if (lb) pts.push(lb);
      if (fh) pts.push(fh);
      if (rb) pts.push(rb);
      break;
    }
    case 'smile': {
      const ml = get(lms, LM.MOUTH_LEFT, w, h);
      const lc = get(lms, LM.L_CHEEK,   w, h);
      const rc = get(lms, LM.R_CHEEK,   w, h);
      const mr = get(lms, LM.MOUTH_RIGHT, w, h);
      if (ml) pts.push(ml);
      if (lc) pts.push(lc);
      if (rc) pts.push(rc);
      if (mr) pts.push(mr);
      break;
    }
    case 'mouth': {
      const ml = get(lms, LM.MOUTH_LEFT,  w, h);
      const cn = get(lms, LM.CHIN,        w, h);
      const mr = get(lms, LM.MOUTH_RIGHT, w, h);
      const jw = get(lms, LM.JAW,         w, h);
      if (ml) pts.push(ml);
      if (cn) pts.push(cn);
      if (mr) pts.push(mr);
      if (jw) pts.push(jw);
      break;
    }
    case 'tilt': {
      const le = get(lms, LM.LEFT_EYE_OUTER,  w, h);
      const ns = get(lms, LM.NOSE_TIP,        w, h);
      const re = get(lms, LM.RIGHT_EYE_OUT,   w, h);
      if (le) pts.push(le);
      if (ns) pts.push(ns);
      if (re) pts.push(re);
      break;
    }
  }

  if (pts.length < 2) return null;

  const idx = routeSeq++;
  return {
    id:             `route-${idx}`,
    points:         pts,
    label:          `ROUTE ${String(idx).padStart(2, '0')}`,
    expressionType,
    timestamp:      Date.now(),
    opacity:        0.72,
    color:          ROUTE_COLORS[expressionType],
    isPermanent:    true,
    glowIntensity:  0.55,
    width:          1.2,
  };
}

// ─── Helper: build a station from blink position ──────────────────────────

let stationSeq = 1;

export function buildStation(
  lms: NormalizedLandmark[],
  w: number,
  h: number,
): MapStation | null {
  // Place station near nose tip
  const pt = get(lms, LM.NOSE_TIP, w, h);
  if (!pt) return null;

  const idx = stationSeq++;
  const jitter = { x: pt.x + (Math.random() - 0.5) * 30, y: pt.y + (Math.random() - 0.5) * 30 };

  return {
    id:         `station-${idx}`,
    x:          jitter.x,
    y:          jitter.y,
    label:      `STATION ${String(idx).padStart(2, '0')}`,
    size:       3.5,
    timestamp:  Date.now(),
    pulsePhase: Math.random(),
  };
}
