# FACE//TRACE

> Your face is the instrument.

A camera-based creative experience where facial expressions and head movement control generative music and build a live transit-map-style visual around your face — resulting in a unique **Face Map** artifact.

---

## Quick start

```bash
cd face-trace
npm install
npm run dev
```

Open `http://localhost:5173` in Chrome or Edge (recommended — best WebGL/WASM support).

> **First run takes ~10–20 s** to download the MediaPipe face landmarker model (~5 MB) from Google Storage. It is cached after the first load.

---

## Stack

| Concern | Library |
|---|---|
| UI framework | React 18 + TypeScript |
| Bundler | Vite 5 |
| Face tracking | `@mediapipe/tasks-vision` (WASM, GPU delegate) |
| Audio engine | Tone.js 14 |
| Transitions | Framer Motion 11 |
| Rendering | HTML Canvas 2D |

All processing is local — no data leaves the browser.

---

## Project structure

```
face-trace/
├── index.html
├── vite.config.ts          ← COOP/COEP headers for MediaPipe SharedArrayBuffer
├── src/
│   ├── main.tsx
│   ├── App.tsx             ← Stage orchestrator; persistent <video> element lives here
│   ├── types/
│   │   └── index.ts
│   ├── styles/
│   │   └── globals.css     ← Design-token CSS custom properties
│   ├── hooks/
│   │   ├── useFaceTracking.ts      ← MediaPipe init, webcam stream, RAF loop
│   │   ├── useExpressionMapping.ts ← EMA smoothing, blink detection
│   │   ├── useAudioEngine.ts       ← Tone.js synths, D-minor pad/bass/perc
│   │   └── useSessionRecorder.ts   ← Route/station accumulation, session metadata
│   ├── lib/
│   │   └── mapRenderer.ts  ← Pure canvas drawing (video bg, routes, stations, labels)
│   └── components/
│       ├── LandingScreen.tsx
│       ├── CalibrationFlow.tsx     ← Overlay above persistent video; stable-frame detector
│       ├── FaceMapCanvas.tsx       ← Stable RAF loop via renderData ref
│       ├── PerformanceControls.tsx ← HUD (timer, sound, camera, stop)
│       └── ResultsScreen.tsx       ← Snapshot canvas, session stats, PNG export
```

---

## Face → sound/visual mappings

| Input | Audio | Visual |
|---|---|---|
| Head yaw (L/R) | Stereo panning | Map pulls sideways |
| Eyebrow raise | Filter opens (300 → 9 000 Hz) | Brow-to-forehead glow routes |
| Smile | D-minor pad chord (Dm → Dm7 → Dm9) | Mouth-corner-to-cheek arcs |
| Mouth open | Bass synth volume | Expanding rings from mouth |
| Blink | MetalSynth click (32n) | New station dot added to map |
| Hold expression 1 s | — | Permanent route locked into map |

All notes are in **D minor pentatonic** at 120 BPM.

---

## Browser requirements

- **Chrome 111+ / Edge 111+** — required for `SharedArrayBuffer` (needed by MediaPipe GPU delegate)
- **Safari 16.4+** — works but GPU delegate falls back to CPU; slower model loading
- **Firefox** — limited `SharedArrayBuffer` support; may require extra security headers

The Vite dev server already sends the required `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers.

For production deployment (Netlify, Vercel, etc.) add these headers to your host config:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

---

## Build for production

```bash
npm run build
npm run preview   # local preview of the built output
```

---

## Architecture notes

**Video element persistence** — The `<video>` element lives at the App root and is never unmounted. This keeps the `MediaStream` alive across the calibration → performance stage transition without interrupting the face-tracking loop.

**Stable RAF loops** — `FaceMapCanvas` and `ResultsScreen` run a single `requestAnimationFrame` loop that reads from a `useRef` mirror of props. This avoids restarting the loop on every expression update.

**Audio initialisation** — Tone.js audio context is created only after the user clicks "Start the experiment", satisfying browser autoplay policies.

**Expression smoothing** — All expression values use exponential moving average (EMA) with per-expression alpha values (0.10–0.19) so the face map responds smoothly rather than snapping.
