import { motion } from 'framer-motion';

interface Props {
  onStart: () => void;
}

const FADE_UP = {
  hidden:  { opacity: 0, y: 18 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, delay: i * 0.14, ease: [0.16, 1, 0.3, 1] },
  }),
};

export function LandingScreen({ onStart }: Props) {
  return (
    <motion.div
      key="landing"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4 } }}
      style={{
        position:        'fixed',
        inset:           0,
        display:         'flex',
        flexDirection:   'column',
        alignItems:      'center',
        justifyContent:  'center',
        background:      'var(--bg)',
        padding:         'var(--sp-8)',
        textAlign:       'center',
        zIndex:          10,
      }}
    >
      {/* Wordmark */}
      <motion.div custom={0} variants={FADE_UP} initial="hidden" animate="visible">
        <h1
          style={{
            fontFamily:    'var(--font-sans)',
            fontWeight:    300,
            fontSize:      'clamp(2.5rem, 8vw, 5.5rem)',
            letterSpacing: '0.18em',
            color:         'var(--text-primary)',
            lineHeight:    1,
            marginBottom:  'var(--sp-8)',
          }}
        >
          FACE<span style={{ color: 'var(--accent)', fontWeight: 400 }}>//</span>TRACE
        </h1>
      </motion.div>

      {/* Script accent word */}
      <motion.p
        custom={1}
        variants={FADE_UP}
        initial="hidden"
        animate="visible"
        style={{
          fontFamily:    'var(--font-script)',
          fontSize:      'clamp(1.6rem, 4vw, 2.4rem)',
          color:         'var(--accent)',
          opacity:       0.8,
          marginBottom:  'var(--sp-4)',
          letterSpacing: '0.02em',
        }}
      >
        noise
      </motion.p>

      {/* Primary copy */}
      <motion.p
        custom={2}
        variants={FADE_UP}
        initial="hidden"
        animate="visible"
        style={{
          fontFamily:    'var(--font-sans)',
          fontWeight:    300,
          fontSize:      'clamp(1.1rem, 2.5vw, 1.5rem)',
          color:         'var(--text-secondary)',
          letterSpacing: '0.06em',
          marginBottom:  'var(--sp-2)',
        }}
      >
        Make some
      </motion.p>
      <motion.p
        custom={3}
        variants={FADE_UP}
        initial="hidden"
        animate="visible"
        style={{
          fontFamily:    'var(--font-sans)',
          fontWeight:    500,
          fontSize:      'clamp(1.1rem, 2.5vw, 1.5rem)',
          color:         'var(--text-primary)',
          letterSpacing: '0.06em',
          marginBottom:  'var(--sp-12)',
        }}
      >
        Your face is the instrument.
      </motion.p>

      {/* CTA */}
      <motion.div custom={4} variants={FADE_UP} initial="hidden" animate="visible">
        <button
          onClick={onStart}
          style={{
            fontFamily:    'var(--font-sans)',
            fontWeight:    500,
            fontSize:      'var(--text-md)',
            letterSpacing: '0.16em',
            color:         'var(--bg)',
            background:    'var(--text-primary)',
            border:        'none',
            borderRadius:  'var(--r-full)',
            padding:       'var(--sp-4) var(--sp-12)',
            cursor:        'pointer',
            transition:    'transform 200ms var(--ease-out), opacity 180ms',
            marginBottom:  'var(--sp-8)',
          }}
          onMouseEnter={(e) => { (e.target as HTMLElement).style.transform = 'scale(1.04)'; }}
          onMouseLeave={(e) => { (e.target as HTMLElement).style.transform = 'scale(1)'; }}
        >
          START THE EXPERIMENT
        </button>
      </motion.div>

      {/* Privacy */}
      <motion.p
        custom={5}
        variants={FADE_UP}
        initial="hidden"
        animate="visible"
        style={{
          fontFamily:    'var(--font-sans)',
          fontWeight:    300,
          fontSize:      'var(--text-xs)',
          color:         'var(--text-tertiary)',
          letterSpacing: '0.10em',
          maxWidth:      '360px',
          lineHeight:    1.7,
        }}
      >
        Your camera is processed locally.
        Nothing is recorded or uploaded.
      </motion.p>

      {/* Subtle decoration lines */}
      <div
        style={{
          position:  'absolute',
          top:       '50%',
          left:      0,
          right:     0,
          height:    '1px',
          background: 'linear-gradient(to right, transparent, var(--border-mid) 30%, var(--border-mid) 70%, transparent)',
          transform: 'translateY(-180px)',
          pointerEvents: 'none',
        }}
      />
    </motion.div>
  );
}
