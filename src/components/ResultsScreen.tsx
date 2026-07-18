import { useEffect, useRef, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import type { SessionData, MapRoute, MapStation } from '../types';
import { renderSnapshot } from '../lib/mapRenderer';

interface Props {
  sessionData: SessionData;
  routes:      MapRoute[];
  stations:    MapStation[];
  onRestart:   () => void;
}

function StatBlock({ label, value }: { label: string; value: string | number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: '80px' }}>
      <span style={{
        fontFamily:    'var(--font-sans)',
        fontSize:      'var(--text-2xs)',
        letterSpacing: '0.20em',
        color:         'var(--text-tertiary)',
      }}>
        {String(label).toUpperCase()}
      </span>
      <span style={{
        fontFamily:    'var(--font-sans)',
        fontWeight:    500,
        fontSize:      'var(--text-md)',
        color:         'var(--text-primary)',
        letterSpacing: '0.04em',
      }}>
        {value}
      </span>
    </div>
  );
}

export function ResultsScreen({ sessionData, routes, stations, onRestart }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [exported, setExported] = useState(false);

  // Keep latest snapshot data in a ref so the loop never restarts on prop changes
  const snapData = useRef({ routes, stations });
  snapData.current = { routes, stations };

  // Stable animated snapshot render — set up once
  useEffect(() => {
    let animId: number;
    const loop = () => {
      const canvas = canvasRef.current;
      if (!canvas) { animId = requestAnimationFrame(loop); return; }
      const ctx = canvas.getContext('2d');
      if (!ctx)   { animId = requestAnimationFrame(loop); return; }
      const r = canvas.getBoundingClientRect();
      if (canvas.width !== Math.round(r.width) || canvas.height !== Math.round(r.height)) {
        canvas.width = Math.round(r.width);
        canvas.height = Math.round(r.height);
      }
      const { routes: r2, stations: s } = snapData.current;
      renderSnapshot(ctx, canvas.width, canvas.height, r2, s, performance.now());
      animId = requestAnimationFrame(loop);
    };
    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, []); // intentionally empty — stable loop reads from snapData ref

  // Export PNG
  const handleExport = useCallback(() => {
    const src = canvasRef.current;
    if (!src) return;

    const exp = document.createElement('canvas');
    exp.width  = src.width;
    exp.height = src.height;
    const ctx  = exp.getContext('2d')!;

    // Re-render snapshot
    renderSnapshot(ctx, exp.width, exp.height, routes, stations, performance.now());

    // Overlay title + date
    ctx.save();
    ctx.fillStyle = 'rgba(232, 224, 208, 0.92)';
    ctx.font      = '300 18px "Poppins", sans-serif';
    ctx.letterSpacing = '0.06em';
    ctx.fillText(sessionData.title, 24, exp.height - 52);
    ctx.fillStyle = 'rgba(232, 224, 208, 0.40)';
    ctx.font      = '400 10px "Poppins", sans-serif';
    ctx.letterSpacing = '0.14em';
    ctx.fillText(
      `${sessionData.duration}s · ${sessionData.bpm} BPM · ${stations.length} STATIONS · ${sessionData.date}`.toUpperCase(),
      24,
      exp.height - 28
    );
    ctx.restore();

    const link = document.createElement('a');
    link.download = `face-trace-${Date.now()}.png`;
    link.href     = exp.toDataURL('image/png');
    link.click();
    setExported(true);
    setTimeout(() => setExported(false), 2000);
  }, [routes, stations, sessionData]);

  const dur = sessionData.duration;
  const durStr = dur < 60 ? `${dur}s` : `${Math.floor(dur / 60)}m ${dur % 60}s`;

  const FADE = {
    hidden:  { opacity: 0, y: 14 },
    visible: (i: number) => ({ opacity: 1, y: 0, transition: { duration: 0.55, delay: i * 0.1 } }),
  };

  return (
    <motion.div
      key="results"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4 } }}
      style={{
        position:       'fixed',
        inset:          0,
        display:        'flex',
        flexDirection:  'column',
        alignItems:     'center',
        justifyContent: 'center',
        background:     'var(--bg)',
        padding:        'var(--sp-6)',
        overflowY:      'auto',
        zIndex:         10,
      }}
    >
      {/* Header */}
      <motion.div custom={0} variants={FADE} initial="hidden" animate="visible">
        <p style={{
          fontFamily:    'var(--font-sans)',
          fontSize:      'var(--text-xs)',
          letterSpacing: '0.24em',
          color:         'var(--text-tertiary)',
          textAlign:     'center',
          marginBottom:  'var(--sp-3)',
        }}>
          YOUR FACE MAP
        </p>
      </motion.div>

      {/* Playful map title */}
      <motion.div custom={1} variants={FADE} initial="hidden" animate="visible">
        <h2 style={{
          fontFamily:    'var(--font-sans)',
          fontWeight:    300,
          fontSize:      'clamp(1.4rem, 4vw, 2.2rem)',
          letterSpacing: '0.04em',
          color:         'var(--text-primary)',
          textAlign:     'center',
          marginBottom:  'var(--sp-2)',
        }}>
          {sessionData.title}
        </h2>
      </motion.div>

      {/* Session subtitle */}
      <motion.div custom={2} variants={FADE} initial="hidden" animate="visible">
        <p style={{
          fontFamily:    'var(--font-sans)',
          fontSize:      'var(--text-sm)',
          color:         'var(--text-secondary)',
          letterSpacing: '0.10em',
          textAlign:     'center',
          marginBottom:  'var(--sp-8)',
        }}>
          {durStr} · {sessionData.bpm} BPM · {stations.length} station{stations.length !== 1 ? 's' : ''}
        </p>
      </motion.div>

      {/* Map canvas */}
      <motion.div
        custom={3}
        variants={FADE}
        initial="hidden"
        animate="visible"
        style={{
          position:     'relative',
          width:        'min(500px, 90vw)',
          aspectRatio:  '4/3',
          borderRadius: 'var(--r-md)',
          overflow:     'hidden',
          border:       '1px solid var(--border-mid)',
          marginBottom: 'var(--sp-8)',
        }}
      >
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '100%', display: 'block' }}
        />
      </motion.div>

      {/* Stats grid */}
      <motion.div
        custom={4}
        variants={FADE}
        initial="hidden"
        animate="visible"
        style={{
          display:       'flex',
          flexWrap:      'wrap',
          gap:           'var(--sp-6)',
          justifyContent: 'center',
          marginBottom:  'var(--sp-8)',
          padding:       'var(--sp-6)',
          border:        '1px solid var(--border)',
          borderRadius:  'var(--r-md)',
          background:    'var(--surface)',
          width:         'min(500px, 90vw)',
        }}
      >
        <StatBlock label="Date"         value={sessionData.date} />
        <StatBlock label="Duration"     value={durStr} />
        <StatBlock label="BPM"          value={sessionData.bpm} />
        <StatBlock label="Blinks"       value={sessionData.blinks} />
        <StatBlock label="Routes"       value={routes.length} />
        <StatBlock label="Dominant"     value={sessionData.dominantExpression} />
      </motion.div>

      {/* Action buttons */}
      <motion.div
        custom={5}
        variants={FADE}
        initial="hidden"
        animate="visible"
        style={{
          display:        'flex',
          gap:            'var(--sp-3)',
          flexWrap:       'wrap',
          justifyContent: 'center',
        }}
      >
        <button
          onClick={handleExport}
          style={{
            fontFamily:    'var(--font-sans)',
            fontWeight:    500,
            fontSize:      'var(--text-xs)',
            letterSpacing: '0.16em',
            color:         'var(--bg)',
            background:    'var(--text-primary)',
            border:        'none',
            borderRadius:  'var(--r-full)',
            padding:       '12px 28px',
            cursor:        'pointer',
            transition:    'transform 150ms var(--ease-out)',
          }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.transform = 'scale(1.04)'; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = 'scale(1)'; }}
        >
          {exported ? '✓ EXPORTED' : 'EXPORT PNG'}
        </button>

        <button
          onClick={onRestart}
          style={{
            fontFamily:    'var(--font-sans)',
            fontWeight:    400,
            fontSize:      'var(--text-xs)',
            letterSpacing: '0.16em',
            color:         'var(--text-secondary)',
            background:    'none',
            border:        '1px solid var(--border-mid)',
            borderRadius:  'var(--r-full)',
            padding:       '12px 28px',
            cursor:        'pointer',
            transition:    'color 200ms, border-color 200ms',
          }}
          onMouseEnter={(e) => {
            const el = e.currentTarget as HTMLElement;
            el.style.color = 'var(--text-primary)';
            el.style.borderColor = 'var(--border-bright)';
          }}
          onMouseLeave={(e) => {
            const el = e.currentTarget as HTMLElement;
            el.style.color = 'var(--text-secondary)';
            el.style.borderColor = 'var(--border-mid)';
          }}
        >
          START AGAIN
        </button>
      </motion.div>

    </motion.div>
  );
}
