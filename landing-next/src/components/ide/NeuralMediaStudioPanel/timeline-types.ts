// ============================================================================
// TIMELINE MULTI-TRACK & MOTION BRUSH — TYPES
// Neural Media Studio — Fase 2 UX Revolucionaria
// ============================================================================

// ─── Track types ────────────────────────────────────────────────────────────

export type TrackKind = 'video' | 'audio' | 'image' | 'text' | 'effect';

export interface TrackClip {
  /** Unique id within the track */
  id: string;
  /** Display label */
  label: string;
  /** Start position in seconds */
  startSec: number;
  /** Duration in seconds */
  durationSec: number;
  /** Optional base64 thumbnail (image / video clip) */
  thumbnailBase64?: string;
  /** Muted (audio / video tracks only) */
  muted?: boolean;
  /** Volume 0–1 (audio / video tracks) */
  volume?: number;
  /** Opacity 0–1 (image / video / text tracks) */
  opacity?: number;
  /** Motion brush mask applied to this clip */
  motionBrushMask?: MotionRegion[];
}

export interface TimelineTrack {
  id: string;
  label: string;
  kind: TrackKind;
  color: string;        // tailwind bg class, e.g. 'bg-cyan-600'
  locked: boolean;
  visible: boolean;
  clips: TrackClip[];
}

export interface TimelineState {
  /** Total timeline length in seconds */
  durationSec: number;
  /** Current playhead position in seconds */
  playheadSec: number;
  /** Zoom factor: 1 = 1px per second baseline */
  zoom: number;
  /** Tracks ordered from top to bottom */
  tracks: TimelineTrack[];
  /** Currently selected clip id */
  selectedClipId: string | null;
}

// ─── Motion Brush types ──────────────────────────────────────────────────────

export type MotionDirection = 'up' | 'down' | 'left' | 'right' | 'zoom-in' | 'zoom-out' | 'rotate-cw' | 'rotate-ccw';

export interface MotionRegion {
  /** Unique region id */
  id: string;
  /** Normalised [0,1] bounding box */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Motion direction for this region */
  direction: MotionDirection;
  /** Intensity 0–1 */
  intensity: number;
}

export interface MotionBrushState {
  /** Whether the brush is currently active */
  active: boolean;
  /** Brush radius in normalised canvas units (0–1) */
  brushRadius: number;
  /** Currently chosen direction */
  direction: MotionDirection;
  /** Intensity 0–1 */
  intensity: number;
  /** Regions painted so far */
  regions: MotionRegion[];
  /** Source image base64 to paint on */
  sourceBase64: string | null;
}
