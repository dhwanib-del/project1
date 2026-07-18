/**
 * App.tsx — root orchestrator.
 *
 * The <video> element lives here at the top level and is NEVER unmounted.
 * This keeps the MediaStream alive across the calibration → performance
 * stage transition and ensures tracking.videoRef always resolves.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

import type { AppStage, MapRoute, MapStation, SessionData } from './types';

import { useFaceTracking }      from './hooks/useFaceTracking';
import { useExpressionMapping } from './hooks/useExpressionMapping';
import { useAudioEngine, BPM } from './hooks/useAudioEngine';
import { useSessionRecorder }   from './hooks/useSessionRecorder';

import { buildPermanentRoute, buildStation } from './lib/mapRenderer';

import { LandingScreen }       from './components/LandingScreen';
import { CalibrationFlow }     from './components/CalibrationFlow';
import { FaceMapCanvas }       from './components/FaceMapCanvas';
import { PerformanceControls } from './components/PerformanceControls';
import { ResultsScreen }       from './components/ResultsScreen';

const MAX_DURATION_MS = 30_000; // 30 s hard cap

export default function App() {
  const [stage,     setStage]     = useState<AppStage>('landing');
  const [showVideo, setShowVideo] = useState(true);
  const [finalData, setFinalData] = useState<SessionData | null>(null);

  // Snapshot of routes/stations captured at session end for the results screen
  const [snapRoutes,   setSnapRoutes]   = useState<MapRoute[]>([]);
  const [snapStations, setSnapStations] = useState<MapStation[]>([]);

  const perfStart = useRef(0);

  // ── Core hooks ─────────────────────────────────────────────────────────────
  const tracking = useFaceTracking();
  const expr     = useExpressionMapping(tracking.result);
  const audio    = useAudioEngine();
  const recorder = useSessionRecorder();

  const lms = tracking.result?.landmarks ?? [];

  // ── Hold-timer state for expression → permanent route ─────────────────────
  // Stores the timestamp when each expression first crossed its threshold.
  const holdStart  = useRef<Record<string, number>>({});
  const HOLD_MS    = 1100;
  const HOLD_COOL  = 6_000; // ms before same expression type can fire again

  // ── 1. Landing → Calibration ──────────────────────────────────────────────
  const handleStart = useCallback(async () => {
    setStage('calibration');
    await tracking.start(); // opens camera + loads MediaPipe model
  }, [tracking]);

  // ── 2. Calibration → Performance ──────────────────────────────────────────
  const handleCalibrationComplete = useCallback(async () => {
    setStage('performance');
    perfStart.current = Date.now();
    recorder.startSession();
    await audio.init(); // initialises Tone.js after user gesture
  }, [recorder, audio]);

  // ── 3. Stop performance ───────────────────────────────────────────────────
  const stopPerformance = useCallback(() => {
    const data = recorder.endSession(expr.blinkCount, BPM);

    // Snapshot accumulated routes/stations before state is reset
    const frozenRoutes   = [...recorder.routes];
    const frozenStations = [...recorder.stations];

    setSnapRoutes(frozenRoutes);
    setSnapStations(frozenStations);
    setFinalData({ ...data, routes: frozenRoutes, stations: frozenStations });
    setStage('results');
  }, [recorder, expr.blinkCount]);

  // ── Auto-stop ─────────────────────────────────────────────────────────────
  // Keep a ref so the timeout callback always calls the latest version of
  // stopPerformance without needing to restart the 30 s timer on each render.
  const stopRef = useRef(stopPerformance);
  useEffect(() => { stopRef.current = stopPerformance; }, [stopPerformance]);

  useEffect(() => {
    if (stage !== 'performance') return;
    const id = setTimeout(() => stopRef.current(), MAX_DURATION_MS);
    return () => clearTimeout(id);
  }, [stage]); // only restarts when stage changes, not on every expression update

  // ── Per-frame performance loop ─────────────────────────────────────────────
  useEffect(() => {
    if (stage !== 'performance') return;

    // Continuous audio parameter update
    audio.update(expr);

    // Blink event → station dot + percussion
    if (expr.blink && lms.length) {
      audio.triggerBlink();

      // Canvas dimensions for coordinate mapping
      const canvas = document.querySelector('canvas') as HTMLCanvasElement | null;
      const cw = canvas?.width  ?? window.innerWidth;
      const ch = canvas?.height ?? window.innerHeight;

      const station = buildStation(lms, cw, ch);
      if (station) recorder.addStation(station);
    }

    // Expression hold → permanent route
    const now = Date.now();
    const checks: Array<{
      key: 'eyebrow' | 'smile' | 'mouth' | 'tilt';
      val: number;
      thr: number;
    }> = [
      { key: 'eyebrow', val: expr.eyebrowRaise,       thr: 0.48 },
      { key: 'smile',   val: expr.smileIntensity,     thr: 0.45 },
      { key: 'mouth',   val: expr.mouthOpenness,      thr: 0.42 },
      { key: 'tilt',    val: Math.abs(expr.headRoll), thr: 0.22 },
    ];

    for (const { key, val, thr } of checks) {
      if (val > thr) {
        if (!holdStart.current[key]) {
          holdStart.current[key] = now;
        } else if (now - holdStart.current[key] > HOLD_MS) {
          holdStart.current[key] = now + HOLD_COOL; // enforce cooldown
          if (lms.length) {
            const canvas = document.querySelector('canvas') as HTMLCanvasElement | null;
            const cw = canvas?.width  ?? window.innerWidth;
            const ch = canvas?.height ?? window.innerHeight;
            const route = buildPermanentRoute(key, lms, cw, ch);
            if (route) recorder.addRoute(route);
          }
        }
      } else {
        holdStart.current[key] = 0;
      }
    }
  }, [stage, expr, lms, audio, recorder]);

  // ── Restart ────────────────────────────────────────────────────────────────
  const handleRestart = useCallback(() => {
    tracking.stop();
    setStage('landing');
    setFinalData(null);
    setSnapRoutes([]);
    setSnapStations([]);
  }, [tracking]);

  // ── Video visibility based on stage ───────────────────────────────────────
  // calibration: full-screen live preview behind the calibration overlay
  // performance: opacity 0 — FaceMapCanvas draws its own desaturated copy
  // landing / results: hidden entirely
  const videoVisible = stage === 'calibration' || stage === 'performance';
  const videoOpacity = stage === 'calibration' ? 1 : 0;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'var(--bg)' }}>

      {/* ── Persistent video element ─────────────────────────────────────────
          Stays mounted throughout so the MediaStream is never interrupted.
          The <canvas> in FaceMapCanvas reads from this element directly.    */}
      <video
        ref={tracking.videoRef}
        muted
        playsInline
        aria-hidden="true"
        style={{
          position:      'fixed',
          inset:         0,
          width:         '100%',
          height:        '100%',
          objectFit:     'cover',
          transform:     'scaleX(-1)',   // mirror for natural selfie view
          display:       videoVisible ? 'block' : 'none',
          opacity:       videoOpacity,
          zIndex:        1,
          pointerEvents: 'none',
          transition:    'opacity 0.5s',
        }}
      />

      {/* ── Page transitions ──────────────────────────────────────────────── */}
      <AnimatePresence mode="wait">

        {/* Landing */}
        {stage === 'landing' && (
          <LandingScreen key="landing" onStart={handleStart} />
        )}

        {/* Calibration — overlay sits above the persistent video */}
        {stage === 'calibration' && (
          <CalibrationFlow
            key="calibration"
            isTracking={tracking.isTracking}
            isInitializing={tracking.isInitializing}
            error={tracking.error}
            expressions={expr}
            onComplete={handleCalibrationComplete}
          />
        )}

        {/* Performance */}
        {stage === 'performance' && (
          <motion.div
            key="performance"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.9 } }}
            exit={{ opacity: 0, transition: { duration: 0.4 } }}
            style={{ position: 'fixed', inset: 0, zIndex: 5 }}
          >
            {/* Canvas draws desaturated video + face map on top */}
            <FaceMapCanvas
              videoRef={tracking.videoRef}
              landmarks={lms}
              expressions={expr}
              permanentRoutes={recorder.routes}
              stations={recorder.stations}
              showVideo={showVideo}
            />

            <PerformanceControls
              startTime={perfStart.current}
              isOn={audio.isOn}
              showVideo={showVideo}
              isTracking={tracking.isTracking}
              onToggleSound={audio.toggleSound}
              onToggleCamera={() => setShowVideo((v) => !v)}
              onStop={stopPerformance}
            />
          </motion.div>
        )}

        {/* Results */}
        {stage === 'results' && finalData && (
          <ResultsScreen
            key="results"
            sessionData={finalData}
            routes={snapRoutes}
            stations={snapStations}
            onRestart={handleRestart}
          />
        )}

      </AnimatePresence>
    </div>
  );
}
