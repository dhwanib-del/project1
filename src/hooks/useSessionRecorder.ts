import { useState, useRef, useCallback } from 'react';
import type { MapRoute, MapStation, SessionData } from '../types';

// ── Playful title bank ─────────────────────────────────────────────────────

const TITLES = [
  'The Soft Chaos Line',
  'Quiet Frequency',
  'The Still Migration',
  'Nervous Geometry',
  'A Portrait in Routes',
  'The Listening Map',
  'Orbital Pattern',
  'Slow Oscillation',
  'The Wandering Station',
  'Transient Architecture',
  'Breath Circuit',
  'The Compound Eye',
  'Residue of Attention',
  'Distributed Stillness',
  'The Inner Transit',
];

function pickTitle(): string {
  return TITLES[Math.floor(Math.random() * TITLES.length)];
}

function dominant(counts: SessionData['expressionCounts']): string {
  const map: Record<string, string> = {
    eyebrow: 'Brow Activity',
    smile:   'Smile',
    mouth:   'Breath & Bass',
    tilt:    'Head Movement',
  };
  const top = (Object.entries(counts) as [string, number][]).sort((a, b) => b[1] - a[1])[0];
  return map[top?.[0] ?? 'smile'] ?? 'Mixed';
}

// ── Hook ───────────────────────────────────────────────────────────────────

export function useSessionRecorder() {
  const startTimeRef  = useRef(0);
  const exprCountsRef = useRef({ eyebrow: 0, smile: 0, mouth: 0, tilt: 0 });

  const [routes,      setRoutes]      = useState<MapRoute[]>([]);
  const [stations,    setStations]    = useState<MapStation[]>([]);
  const [sessionData, setSessionData] = useState<SessionData | null>(null);

  const startSession = useCallback(() => {
    startTimeRef.current  = Date.now();
    exprCountsRef.current = { eyebrow: 0, smile: 0, mouth: 0, tilt: 0 };
    setRoutes([]);
    setStations([]);
    setSessionData(null);
  }, []);

  const addRoute = useCallback((route: MapRoute) => {
    setRoutes((prev) => [...prev, route]);
    const c = exprCountsRef.current;
    if (route.expressionType === 'eyebrow') c.eyebrow++;
    else if (route.expressionType === 'smile') c.smile++;
    else if (route.expressionType === 'mouth') c.mouth++;
    else if (route.expressionType === 'tilt')  c.tilt++;
  }, []);

  const addStation = useCallback((station: MapStation) => {
    setStations((prev) => [...prev, station]);
  }, []);

  const endSession = useCallback(
    (blinkCount: number, bpm: number): SessionData => {
      const endTime  = Date.now();
      const duration = Math.max(1, Math.round((endTime - startTimeRef.current) / 1000));

      const data: SessionData = {
        startTime:          startTimeRef.current,
        endTime,
        duration,
        blinks:             blinkCount,
        routes:             [], // snapshot captured by caller who has access to latest state
        stations:           [],
        dominantExpression: dominant(exprCountsRef.current),
        bpm,
        title:              pickTitle(),
        date:               new Date().toLocaleDateString('en-US', {
          month: 'long',
          day:   'numeric',
          year:  'numeric',
        }),
        expressionCounts: { ...exprCountsRef.current },
      };

      setSessionData(data);
      return data;
    },
    []
  );

  return {
    routes,
    stations,
    sessionData,
    startSession,
    addRoute,
    addStation,
    endSession,
  };
}
