import { useRef, useState, useCallback, useEffect } from 'react';
import * as Tone from 'tone';
import type { ExpressionState } from '../types';

// ── Musical constants — D minor pentatonic ─────────────────────────────────

export const BPM = 120;

const CHORD_BASE  = ['D3', 'F3', 'A3']         as const;
const CHORD_MID   = ['D3', 'F3', 'A3', 'C4']   as const;
const CHORD_FULL  = ['D3', 'F3', 'G3', 'A3', 'C4'] as const;
const BASS_NOTE   = 'D2';

// ── Internal node refs ─────────────────────────────────────────────────────

interface Nodes {
  pad:      Tone.PolySynth;
  bass:     Tone.MonoSynth;
  perc:     Tone.MetalSynth;
  filter:   Tone.Filter;
  panner:   Tone.Panner;
  reverb:   Tone.Reverb;
  delay:    Tone.FeedbackDelay;
  bassGain: Tone.Gain;
  limiter:  Tone.Limiter;
}

// ── State tracked between expression updates ───────────────────────────────

interface AudioState {
  chordPlaying: boolean;
  currentChord: string[];
  bassPlaying:  boolean;
}

// ── Hook ───────────────────────────────────────────────────────────────────

export function useAudioEngine() {
  const nodesRef = useRef<Nodes | null>(null);
  const stateRef = useRef<AudioState>({
    chordPlaying: false,
    currentChord: [],
    bassPlaying:  false,
  });
  const [isReady, setIsReady] = useState(false);
  const [isOn, setIsOn] = useState(true);

  // ── Initialise all Tone.js objects ──────────────────────────
  const init = useCallback(async () => {
    if (nodesRef.current) return; // already initialised

    await Tone.start();
    Tone.getTransport().bpm.value = BPM;

    // Signal chain:
    // pad/bass/perc  →  filter  →  panner  →  reverb  →  delay  →  limiter  →  out

    const limiter = new Tone.Limiter(-3).toDestination();

    const reverb = new Tone.Reverb({ decay: 5, wet: 0.30, preDelay: 0.03 });
    await reverb.generate();
    reverb.connect(limiter);

    const delay = new Tone.FeedbackDelay({ delayTime: '8n', feedback: 0.26, wet: 0.16 });
    delay.connect(reverb);

    const filter = new Tone.Filter({ frequency: 500, type: 'lowpass', rolloff: -24, Q: 1.1 });
    filter.connect(delay);

    const panner = new Tone.Panner(0);
    panner.connect(filter);

    // ── Pad synth — sustained chord ─────────────────────────
    const pad = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sine' },
      envelope: { attack: 1.6, decay: 0.6, sustain: 0.72, release: 5 },
      volume: -22,
    });
    pad.connect(panner);

    // ── Bass synth — triangle, controlled by mouth ──────────
    const bassGain = new Tone.Gain(0);
    bassGain.connect(limiter);

    const bass = new Tone.MonoSynth({
      oscillator: { type: 'triangle' },
      filter: { frequency: 180, type: 'lowpass', rolloff: -48, Q: 1.8 },
      envelope: { attack: 0.22, decay: 0.9, sustain: 0.22, release: 2 },
      volume: -6,
    });
    bass.connect(bassGain);

    // ── Perc synth — blink clicks ───────────────────────────
    const perc = new Tone.MetalSynth({
      frequency: 280,
      envelope: { attack: 0.001, decay: 0.13, release: 0.02 },
      harmonicity: 3.1,
      modulationIndex: 14,
      resonance: 2400,
      octaves: 1.1,
      volume: -28,
    });
    perc.connect(reverb);

    nodesRef.current = { pad, bass, perc, filter, panner, reverb, delay, bassGain, limiter };
    setIsReady(true);
  }, []);

  // ── Per-frame audio update driven by expressions ────────────
  const update = useCallback((expr: ExpressionState) => {
    const nodes = nodesRef.current;
    if (!nodes || !isOn) return;

    const s = stateRef.current;
    const now = Tone.now();

    // Head yaw → stereo pan (mirror: head right = sound right)
    nodes.panner.pan.rampTo(-expr.headYaw * 0.72, 0.15);

    // Eyebrow raise → filter frequency (300 → 9 000 Hz)
    const ff = 300 + Math.pow(Math.max(0, expr.eyebrowRaise), 1.6) * 8700;
    nodes.filter.frequency.rampTo(ff, 0.22);

    // ── Smile → pad chord ────────────────────────────────────
    const smTh = 0.22;
    const smMid = 0.52;
    const smFull = 0.76;

    if (expr.smileIntensity > smTh && !s.chordPlaying) {
      const chord =
        expr.smileIntensity < smMid  ? [...CHORD_BASE]  :
        expr.smileIntensity < smFull ? [...CHORD_MID]   : [...CHORD_FULL];
      nodes.pad.triggerAttack(chord, now);
      s.chordPlaying  = true;
      s.currentChord  = chord;
    } else if (s.chordPlaying && expr.smileIntensity > smFull) {
      // Upgrade to full voicing
      if (s.currentChord.length < CHORD_FULL.length) {
        nodes.pad.triggerRelease(s.currentChord, now);
        // Small overlap for smooth chord morphing
        setTimeout(() => {
          if (nodesRef.current && stateRef.current.chordPlaying) {
            nodesRef.current.pad.triggerAttack([...CHORD_FULL], Tone.now());
            stateRef.current.currentChord = [...CHORD_FULL];
          }
        }, 160);
      }
    } else if (s.chordPlaying && expr.smileIntensity < smTh * 0.65) {
      nodes.pad.triggerRelease(s.currentChord, now + 0.05);
      s.chordPlaying = false;
      s.currentChord = [];
    }

    // ── Mouth open → bass ────────────────────────────────────
    const bassLevel = Math.max(0, expr.mouthOpenness - 0.12) / 0.88;
    nodes.bassGain.gain.rampTo(bassLevel * 0.85, 0.12);

    if (expr.mouthOpenness > 0.18 && !s.bassPlaying) {
      nodes.bass.triggerAttack(BASS_NOTE, now);
      s.bassPlaying = true;
    } else if (expr.mouthOpenness < 0.08 && s.bassPlaying) {
      nodes.bass.triggerRelease(now + 0.08);
      s.bassPlaying = false;
    }
  }, [isOn]);

  // ── Blink → quantised percussion hit ────────────────────────
  const triggerBlink = useCallback(() => {
    const nodes = nodesRef.current;
    if (!nodes || !isOn) return;
    // Immediate hit plus a quantised echo on next beat
    nodes.perc.triggerAttackRelease('32n', Tone.now());
  }, [isOn]);

  // ── Sound toggle ─────────────────────────────────────────────
  const toggleSound = useCallback(() => {
    setIsOn((prev) => {
      if (prev && nodesRef.current) {
        const { pad, bass } = nodesRef.current;
        const s = stateRef.current;
        if (s.chordPlaying) {
          pad.triggerRelease(s.currentChord);
          s.chordPlaying = false;
        }
        if (s.bassPlaying) {
          bass.triggerRelease();
          s.bassPlaying = false;
        }
      }
      return !prev;
    });
  }, []);

  // ── Cleanup ───────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (nodesRef.current) {
        const n = nodesRef.current;
        n.pad.dispose();
        n.bass.dispose();
        n.perc.dispose();
        n.filter.dispose();
        n.panner.dispose();
        n.reverb.dispose();
        n.delay.dispose();
        n.bassGain.dispose();
        n.limiter.dispose();
        nodesRef.current = null;
      }
    };
  }, []);

  return { init, update, triggerBlink, isReady, isOn, toggleSound, bpm: BPM };
}
