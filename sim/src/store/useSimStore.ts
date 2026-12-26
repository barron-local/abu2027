import { create } from 'zustand';
import type { CameraPreset, MatchSnapshot, RulePreset, StrategyId } from '../sim/types.ts';

export interface OverlayFlags {
  labels: boolean;
  paths: boolean;
  cgVectors: boolean;
  grid: boolean;
  startBounds: boolean;
}

interface SimStoreState {
  ready: boolean;
  error: string | null;
  snapshot: MatchSnapshot | null;
  cameraPreset: CameraPreset;
  cameraNonce: number;
  overlays: OverlayFlags;
  leftOpen: boolean;
  rightOpen: boolean;
  rightTab: 'events' | 'violations' | 'towers';
  setReady: (ready: boolean) => void;
  setError: (error: string | null) => void;
  setSnapshot: (snap: MatchSnapshot) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  toggleOverlay: (key: keyof OverlayFlags) => void;
  setLeftOpen: (open: boolean) => void;
  setRightOpen: (open: boolean) => void;
  setRightTab: (tab: 'events' | 'violations' | 'towers') => void;
}

export const useSimStore = create<SimStoreState>((set) => ({
  ready: false,
  error: null,
  snapshot: null,
  cameraPreset: 'iso',
  cameraNonce: 0,
  overlays: {
    labels: true,
    paths: true,
    cgVectors: true,
    grid: true,
    startBounds: false,
  },
  leftOpen: true,
  rightOpen: true,
  rightTab: 'events',
  setReady: (ready) => set({ ready }),
  setError: (error) => set({ error }),
  setSnapshot: (snapshot) => set({ snapshot }),
  setCameraPreset: (cameraPreset) =>
    set((s) => ({ cameraPreset, cameraNonce: s.cameraNonce + 1 })),
  toggleOverlay: (key) =>
    set((s) => ({ overlays: { ...s.overlays, [key]: !s.overlays[key] } })),
  setLeftOpen: (leftOpen) => set({ leftOpen }),
  setRightOpen: (rightOpen) => set({ rightOpen }),
  setRightTab: (rightTab) => set({ rightTab }),
}));

// Action bridge wired once by SimScene to the singleton SimEngine instance
export const simActions: {
  start: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  restart: () => void;
  setSpeed: (s: number) => void;
  setStrategies: (red: StrategyId, blue: StrategyId) => void;
  setRulePreset: (preset: RulePreset) => void;
} = {
  start: () => {},
  pause: () => {},
  resume: () => {},
  reset: () => {},
  restart: () => {},
  setSpeed: () => {},
  setStrategies: () => {},
  setRulePreset: () => {},
};
