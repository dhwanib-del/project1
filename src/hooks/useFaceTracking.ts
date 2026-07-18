import { useState, useRef, useCallback, useEffect } from 'react';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import type { FaceTrackingResult } from '../types';

const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

export interface UseFaceTrackingReturn {
  videoRef: React.RefObject<HTMLVideoElement>;
  result: FaceTrackingResult | null;
  isTracking: boolean;
  isInitializing: boolean;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
}

export function useFaceTracking(): UseFaceTrackingReturn {
  const videoRef = useRef<HTMLVideoElement>(null);
  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const animFrameRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);
  const runningRef = useRef(false);

  const [result, setResult] = useState<FaceTrackingResult | null>(null);
  const [isTracking, setIsTracking] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const processFrame = useCallback(() => {
    if (!runningRef.current) return;

    const video = videoRef.current;
    const landmarker = faceLandmarkerRef.current;

    if (!video || !landmarker || video.readyState < 2) {
      animFrameRef.current = requestAnimationFrame(processFrame);
      return;
    }

    try {
      const detection = landmarker.detectForVideo(video, performance.now());

      if (detection.faceLandmarks.length > 0) {
        // Cast MediaPipe's types to our own interface shape (compatible)
        const lms = detection.faceLandmarks[0] as unknown as FaceTrackingResult['landmarks'];
        const shapes = (detection.faceBlendshapes?.[0]?.categories ?? []) as unknown as FaceTrackingResult['blendShapes'];

        setResult({
          landmarks: lms,
          blendShapes: shapes,
          timestamp: performance.now(),
        });
        setIsTracking(true);
      } else {
        setIsTracking(false);
      }
    } catch {
      // Ignore frame-level errors; keep loop alive
    }

    animFrameRef.current = requestAnimationFrame(processFrame);
  }, []);

  const start = useCallback(async () => {
    if (runningRef.current) return;
    setIsInitializing(true);
    setError(null);

    try {
      // ── Browser support check ───────────────────────────────
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is not supported in this browser. Please use Chrome, Edge, or Firefox.');
      }

      // ── Initialize MediaPipe FaceLandmarker (once) ──────────
      if (!faceLandmarkerRef.current) {
        const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
        faceLandmarkerRef.current = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'GPU',
          },
          outputFaceBlendshapes: true,
          runningMode: 'VIDEO',
          numFaces: 1,
        });
      }

      // ── Open webcam ─────────────────────────────────────────
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;

        // Wait for video metadata so dimensions are known
        await new Promise<void>((resolve, reject) => {
          const vid = videoRef.current!;
          vid.onloadedmetadata = () => {
            vid.play().then(resolve).catch(reject);
          };
          vid.onerror = () => reject(new Error('Video load error'));
        });
      }

      runningRef.current = true;
      setIsInitializing(false);
      animFrameRef.current = requestAnimationFrame(processFrame);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start camera.';
      const friendly =
        msg.includes('Permission denied') || msg.includes('NotAllowedError') || msg.includes('NotAllowed')
          ? 'Camera permission was denied. Please allow camera access in your browser settings and try again.'
          : msg.includes('NotFoundError') || msg.includes('DevicesNotFound')
          ? 'No camera found. Please connect a camera and try again.'
          : msg;
      setError(friendly);
      setIsInitializing(false);
    }
  }, [processFrame]);

  const stop = useCallback(() => {
    runningRef.current = false;
    cancelAnimationFrame(animFrameRef.current);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setIsTracking(false);
    setResult(null);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      runningRef.current = false;
      cancelAnimationFrame(animFrameRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return { videoRef, result, isTracking, isInitializing, error, start, stop };
}
