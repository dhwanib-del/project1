/**
 * CalibrationFlow.tsx
 *
 * Overlay that sits above the persistent full-screen video feed (rendered in App).
 * No <video> element here — the stream lives at the top level to survive
 * the calibration → performance stage transition without interruption.
 */

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { ExpressionState } from '../types';

const HINTS = [
  { icon: '◎', text: 'Centre your face' },
  { icon: '◉', text: 'Look at the camera' },
  { icon: '↑', text: 'Try raising your brows' },
  { icon: '◡', text: 'Try smiling' },
  { icon: '─', text: 'Try blinking once' },
];

// How many consecutive stable frames before we consider the face "mapped".
// At ~30 fps this is roughly 3 seconds.
const STABLE_FRAMES = 90;

interface Props {
  isTracking:    boolean;
  isInitializing: boolean;
  error:         string | null;
  expressions:   ExpressionState;
  onComplete:    () => void;
}

export function CalibrationFlow({
  isTracking,
  isInitializing,
  error,
  expressions,
  onComplete,
}: Props) {
  const [hintIdx,      setHintIdx]      = useState(0);
  const [mapped,       setMapped]       = useState(false);
  const [stableCount,  setStableCount]  = useState(0);

  // Cycle hint text every 1.8 s
  useEffect(() => {
    const id = setInterval(() => setHintIdx((i) => (i + 1) % HINTS.length), 1800);
    return () => clearInterval(id);
  }, []);

  // Accumulate stable frames — runs whenever tracking state changes (each RAF frame)
  useEffect(() => {
    setStableCount((prev) => {
      if (isTracking && expressions.confidence > 0.72) {
        return Math.min(prev + 1, STABLE_FRAMES);
      }
      return Math.max(0, prev - 2);
    });
  }, [isTracking, expressions.confidence]);

  // Trigger "mapped" once threshold is reached
  useEffect(() => {
    if (stableCount >= STABLE_FRAMES && !mapped && !error) {
      setMapped(true);
      setTimeout(onComplete, 1500);
    }
  }, [stableCount, mapped, error, onComplete]);

  const progress = Math.min(1, stableCount / STABLE_FRAMES);

  // Ellipse circumference for the SVG progress arc
  const rx = 108, ry = 145;
  const circ = Math.round(2 * Math.PI * Math.sqrt((rx * rx + ry * ry) / 2));

  return (
    <motion.div
      key="calibration"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.35 } }}
      style={{
        position:       'fixed',
        inset:          0,
        display:        'flex',
        flexDirection:  'column',
        alignItems:     'center',
        justifyContent: 'center',
        zIndex:         10,
      }}
    >
      {/* Dark scrim over the live video */}
      <div
        aria-hidden="true"
        style={{
          position:       'absolute',
          inset:          0,
          background:     'rgba(9, 9, 10, 0.48)',
          backdropFilter: 'blur(1.5px)',
        }}
      />

      {/* Loading state */}
      {isInitializing && (
        <div style={{
          position:       'relative',
          display:        'flex',
          flexDirection:  'column',
          alignItems:     'center',
          gap:            'var(--sp-4)',
          color:          'var(--text-secondary)',
        }}>
          <div style={{
            width:        '28px',
            height:       '28px',
            border:       '1.5px solid var(--border-mid)',
            borderTop:    '1.5px solid var(--accent)',
            borderRadius: '50%',
            animation:    'calSpin 0.9s linear infinite',
          }} />
          <span style={{
            fontFamily:    'var(--font-sans)',
            fontSize:      'var(--text-xs)',
            letterSpacing: '0.20em',
          }}>
            LOADING MODEL
          </span>
        </div>
      )}

      {/* Error state */}
      {error && !isInitializing && (
        <div style={{
          position:    'relative',
          maxWidth:    '360px',
          padding:     'var(--sp-8)',
          textAlign:   'center',
          color:       'var(--text-primary)',
          lineHeight:  1.6,
          border:      '1px solid var(--border-mid)',
          borderRadius: 'var(--r-md)',
          background:  'var(--surface)',
        }}>
          <p style={{ fontSize: 'var(--text-md)', marginBottom: 'var(--sp-4)' }}>{error}</p>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
            Check your browser's camera permissions and reload the page.
          </p>
        </div>
      )}

      {/* Main calibration UI — face guide + hint */}
      {!isInitializing && !error && (
        <>
          {/* Face oval guide */}
          <div style={{
            position:     'relative',
            width:        'min(260px, 55vw)',
            aspectRatio:  '3/4',
            marginBottom: 'var(--sp-8)',
          }}>
            <svg
              viewBox="0 0 280 373"
              style={{ width: '100%', height: '100%', overflow: 'visible' }}
            >
              {/* Static dashed guide */}
              <ellipse
                cx="140" cy="186"
                rx={rx} ry={ry}
                fill="none"
                stroke="rgba(232, 224, 208, 0.18)"
                strokeWidth="1"
                strokeDasharray="5 7"
              />
              {/* Progress arc */}
              {progress > 0 && (
                <ellipse
                  cx="140" cy="186"
                  rx={rx} ry={ry}
                  fill="none"
                  stroke="rgba(200, 169, 110, 0.80)"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeDasharray={`${progress * circ} ${circ}`}
                  style={{ transition: 'stroke-dasharray 0.3s linear' }}
                />
              )}
              {/* Corner tick marks */}
              {[
                [32,  50,  32,  38],
                [248, 50,  248, 38],
                [32,  322, 32,  334],
                [248, 322, 248, 334],
              ].map(([x1, y1, x2, y2], i) => (
                <line
                  key={i}
                  x1={x1} y1={y1} x2={x2} y2={y2}
                  stroke="rgba(232, 224, 208, 0.28)"
                  strokeWidth="1"
                />
              ))}
            </svg>

            {/* "You're mapped." reveal */}
            <AnimatePresence>
              {mapped && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1, transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] } }}
                  style={{
                    position:       'absolute',
                    inset:          0,
                    display:        'flex',
                    alignItems:     'center',
                    justifyContent: 'center',
                    flexDirection:  'column',
                    gap:            'var(--sp-2)',
                  }}
                >
                  <p style={{
                    fontFamily:    'var(--font-sans)',
                    fontWeight:    300,
                    fontSize:      'clamp(1.1rem, 3vw, 1.5rem)',
                    color:         'var(--text-primary)',
                    letterSpacing: '0.04em',
                  }}>
                    You're{' '}
                    <span style={{
                      fontFamily: 'var(--font-script)',
                      fontSize:   'clamp(1.4rem, 4vw, 2rem)',
                      color:      'var(--accent)',
                    }}>
                      mapped.
                    </span>
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Rotating hint text */}
          {!mapped && (
            <div style={{ height: '40px', display: 'flex', alignItems: 'center' }}>
              <AnimatePresence mode="wait">
                <motion.p
                  key={hintIdx}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.38 } }}
                  exit={{ opacity: 0, y: -8, transition: { duration: 0.25 } }}
                  style={{
                    fontFamily:    'var(--font-sans)',
                    fontWeight:    300,
                    fontSize:      'var(--text-md)',
                    color:         'var(--text-secondary)',
                    letterSpacing: '0.05em',
                    textAlign:     'center',
                  }}
                >
                  <span style={{ marginRight: 'var(--sp-3)', opacity: 0.5 }}>
                    {HINTS[hintIdx].icon}
                  </span>
                  {HINTS[hintIdx].text}
                </motion.p>
              </AnimatePresence>
            </div>
          )}

          {/* Tracking status dot */}
          <div style={{
            display:    'flex',
            alignItems: 'center',
            gap:        'var(--sp-2)',
            marginTop:  'var(--sp-6)',
            opacity:    isTracking ? 1 : 0.38,
            transition: 'opacity 0.4s',
          }}>
            <div style={{
              width:        '5px',
              height:       '5px',
              borderRadius: '50%',
              background:   isTracking ? 'var(--accent)' : 'var(--text-tertiary)',
              boxShadow:    isTracking ? '0 0 5px var(--accent-glow)' : 'none',
              transition:   'background 0.3s, box-shadow 0.3s',
            }} />
            <span style={{
              fontFamily:    'var(--font-sans)',
              fontSize:      'var(--text-xs)',
              color:         'var(--text-label)',
              letterSpacing: '0.18em',
            }}>
              {isTracking ? 'TRACKING' : 'SEARCHING'}
            </span>
          </div>
        </>
      )}

      {/* Wordmark */}
      <div style={{
        position:      'absolute',
        top:           'var(--sp-6)',
        left:          'var(--sp-8)',
      }}>
        <span style={{
          fontFamily:    'var(--font-sans)',
          fontWeight:    300,
          fontSize:      'var(--text-sm)',
          letterSpacing: '0.20em',
          color:         'var(--text-tertiary)',
        }}>
          FACE<span style={{ color: 'var(--accent)' }}>//</span>TRACE
        </span>
      </div>

      <style>{`
        @keyframes calSpin { to { transform: rotate(360deg); } }
      `}</style>
    </motion.div>
  );
}
