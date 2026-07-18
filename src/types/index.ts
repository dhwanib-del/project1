// ─── App Stages ──────────────────────────────────────────────────────────────

export type AppStage = 'landing' | 'calibration' | 'performance' | 'results';

// ─── Tracking ─────────────────────────────────────────────────────────────────

export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface BlendShape {
  categoryName: string;
  score: number;
  index: number;
  displayName: string;
}

export interface FaceTrackingResult {
  landmarks: NormalizedLandmark[];
  blendShapes: BlendShape[];
  timestamp: number;
}

// ─── Expression State ─────────────────────────────────────────────────────────

export interface ExpressionState {
  eyebrowRaise: number;    // 0–1
  smileIntensity: number;  // 0–1
  mouthOpenness: number;   // 0–1
  headYaw: number;         // −1 (left) … +1 (right)
  headPitch: number;       // −1 (down) … +1 (up)
  headRoll: number;        // −1 … +1
  blink: boolean;          // true for one frame on each blink event
  blinkCount: number;      // running blink total
  faceScale: number;       // relative face width in frame 0–1
  confidence: number;      // 0–1 smoothed tracking confidence
}

// ─── Visual Map ───────────────────────────────────────────────────────────────

export type ExpressionType = 'eyebrow' | 'smile' | 'mouth' | 'tilt' | 'blink' | 'base';

export interface MapPoint {
  x: number; // canvas pixel
  y: number;
}

export interface MapRoute {
  id: string;
  points: MapPoint[];           // sequence of waypoints (transit-style L-path computed from these)
  label: string;
  expressionType: ExpressionType;
  timestamp: number;
  opacity: number;              // 0–1 current draw alpha
  color: string;                // CSS color string
  isPermanent: boolean;
  glowIntensity: number;        // 0–1
  width: number;                // line width in px
}

export interface MapStation {
  id: string;
  x: number;
  y: number;
  label: string;
  size: number;       // radius px
  timestamp: number;
  pulsePhase: number; // 0–1, offset for pulsing animation
}

// ─── Session ──────────────────────────────────────────────────────────────────

export interface SessionData {
  startTime: number;
  endTime: number;
  duration: number;           // seconds
  blinks: number;
  routes: MapRoute[];
  stations: MapStation[];
  dominantExpression: string;
  bpm: number;
  title: string;
  date: string;
  expressionCounts: {
    eyebrow: number;
    smile: number;
    mouth: number;
    tilt: number;
  };
}
