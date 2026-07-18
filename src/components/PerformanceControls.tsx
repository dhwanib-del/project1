import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';

interface Props {
  startTime:   number;
  isOn:        boolean;
  showVideo:   boolean;
  isTracking:  boolean;
  onToggleSound:  () => void;
  onToggleCamera: () => void;
  onStop:      () => void;
}

function useTimer(startTime: number) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startTime) / 1000)), 250);
    return () => clearInterval(id);
  }, [startTime]);
  return elapsed;
}

function fmtTime(s: number) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

/** Small borderless icon button used throughout the performance HUD. */
function HudBtn({
  label,
  title,
  onClick,
  active = true,
}: {
  label: string;
  title: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={title}
      title={title}
      style={{
        display:       'flex',
        flexDirection: 'column',
        alignItems:    'center',
        gap:           '4px',
        background:    'none',
        border:        '1px solid var(--border-mid)',
        borderRadius:  'var(--r-sm)',
        padding:       '8px 10px',
        color:         active ? 'var(--text-primary)' : 'var(--text-tertiary)',
        cursor:        'pointer',
        transition:    'color 200ms, border-color 200ms',
        backdropFilter: 'blur(6px)',
        background:    'rgba(13, 12, 11, 0.55)' as unknown as undefined,
      } as React.CSSProperties}
    >
      <span style={{ fontSize: '14px', lineHeight: 1 }}>{label}</span>
    </button>
  );
}

export function PerformanceControls({
  startTime,
  isOn,
  showVideo,
  isTracking,
  onToggleSound,
  onToggleCamera,
  onStop,
}: Props) {
  const elapsed = useTimer(startTime);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { delay: 0.5, duration: 0.6 } }}
      style={{
        position:     'absolute',
        inset:        0,
        pointerEvents: 'none',
        zIndex:       20,
      }}
    >
      {/* Top bar */}
      <div style={{
        position:   'absolute',
        top:        0,
        left:       0,
        right:      0,
        display:    'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding:    'var(--sp-6) var(--sp-8)',
        pointerEvents: 'auto',
      }}>
        {/* Wordmark */}
        <span style={{
          fontFamily:    'var(--font-sans)',
          fontWeight:    300,
          fontSize:      'var(--text-sm)',
          letterSpacing: '0.20em',
          color:         'var(--text-secondary)',
        }}>
          FACE<span style={{ color: 'var(--accent)' }}>//</span>TRACE
        </span>

        {/* Live indicator + timer */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-4)' }}>
          {/* Blinking dot */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
            <div style={{
              width:        '5px',
              height:       '5px',
              borderRadius: '50%',
              background:   isTracking ? 'var(--accent)' : 'var(--text-tertiary)',
              animation:    isTracking ? 'pulse 2s ease-in-out infinite' : 'none',
              boxShadow:    isTracking ? '0 0 4px var(--accent-glow)' : 'none',
            }} />
            <span style={{
              fontSize:      'var(--text-xs)',
              letterSpacing: '0.18em',
              color:         'var(--text-label)',
            }}>
              {isTracking ? 'LIVE' : 'SEARCHING'}
            </span>
          </div>

          {/* Timer */}
          <span style={{
            fontFamily:    'var(--font-mono)',
            fontSize:      'var(--text-sm)',
            color:         'var(--text-secondary)',
            letterSpacing: '0.06em',
          }}>
            {fmtTime(elapsed)}
          </span>
        </div>
      </div>

      {/* Bottom controls */}
      <div style={{
        position:       'absolute',
        bottom:         0,
        left:           0,
        right:          0,
        display:        'flex',
        alignItems:     'center',
        justifyContent: 'center',
        gap:            'var(--sp-4)',
        padding:        'var(--sp-8)',
        pointerEvents:  'auto',
      }}>
        <HudBtn
          label={isOn ? '♫' : '♪'}
          title={isOn ? 'Mute sound' : 'Enable sound'}
          onClick={onToggleSound}
          active={isOn}
        />
        <HudBtn
          label={showVideo ? '⬤' : '○'}
          title={showVideo ? 'Hide camera' : 'Show camera'}
          onClick={onToggleCamera}
          active={showVideo}
        />
        <button
          onClick={onStop}
          aria-label="Stop session"
          style={{
            fontFamily:    'var(--font-sans)',
            fontWeight:    500,
            fontSize:      'var(--text-xs)',
            letterSpacing: '0.18em',
            color:         'var(--bg)',
            background:    'var(--text-primary)',
            border:        'none',
            borderRadius:  'var(--r-full)',
            padding:       '10px 24px',
            cursor:        'pointer',
            transition:    'transform 150ms var(--ease-out)',
          } as React.CSSProperties}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.transform = 'scale(1.04)'; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = 'scale(1)'; }}
        >
          STOP
        </button>
      </div>

      {/* Privacy micro-label */}
      <div style={{
        position:   'absolute',
        bottom:     'var(--sp-2)',
        right:      'var(--sp-6)',
        pointerEvents: 'none',
      }}>
        <span style={{
          fontSize:      'var(--text-2xs)',
          color:         'var(--text-tertiary)',
          letterSpacing: '0.12em',
        }}>
          LOCAL ONLY · NOT RECORDED
        </span>
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.35; }
        }
      `}</style>
    </motion.div>
  );
}
