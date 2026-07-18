/**
 * FaceMapCanvas.tsx
 *
 * Full-screen canvas that draws the face map overlay.
 * Uses a stable RAF loop that reads the latest props through a ref,
 * so the animation never restarts mid-frame when expressions update.
 */

import { useEffect, useRef } from 'react';
import type { NormalizedLandmark, ExpressionState, MapRoute, MapStation } from '../types';
import { renderFaceMap } from '../lib/mapRenderer';

interface Props {
  videoRef:        React.RefObject<HTMLVideoElement>;
  landmarks:       NormalizedLandmark[];
  expressions:     ExpressionState;
  permanentRoutes: MapRoute[];
  stations:        MapStation[];
  showVideo:       boolean;
  style?:          React.CSSProperties;
}

export function FaceMapCanvas({
  videoRef,
  landmarks,
  expressions,
  permanentRoutes,
  stations,
  showVideo,
  style,
}: Props) {
  const canvasRef  = useRef<HTMLCanvasElement>(null);
  const startTime  = useRef(performance.now());

  // Keep all mutable render data in a ref so the RAF loop never needs to restart
  const renderData = useRef({
    videoRef,
    landmarks,
    expressions,
    permanentRoutes,
    stations,
    showVideo,
  });
  renderData.current = { videoRef, landmarks, expressions, permanentRoutes, stations, showVideo };

  // Single, stable RAF loop — set up once on mount, torn down on unmount
  useEffect(() => {
    let animId: number;

    const loop = () => {
      const canvas = canvasRef.current;
      if (!canvas) { animId = requestAnimationFrame(loop); return; }

      const ctx = canvas.getContext('2d');
      if (!ctx)   { animId = requestAnimationFrame(loop); return; }

      // Sync canvas buffer size to CSS display size
      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== Math.round(rect.width) || canvas.height !== Math.round(rect.height)) {
        canvas.width  = Math.round(rect.width);
        canvas.height = Math.round(rect.height);
      }

      const d = renderData.current;
      const t = performance.now() - startTime.current;

      renderFaceMap(
        ctx,
        canvas.width,
        canvas.height,
        d.videoRef.current ?? null,
        d.landmarks,
        d.expressions,
        d.permanentRoutes,
        d.stations,
        t,
        d.showVideo,
      );

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, []); // intentionally empty — loop is self-contained via renderData ref

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'absolute',
        inset:    0,
        width:    '100%',
        height:   '100%',
        display:  'block',
        zIndex:   2,
        ...style,
      }}
    />
  );
}
