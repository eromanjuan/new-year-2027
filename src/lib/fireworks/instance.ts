import type { FireworksEngine } from './engine';

let current: FireworksEngine | null = null;

export function setFireworksEngine(engine: FireworksEngine | null) {
  current = engine;
}

export function getFireworksEngine(): FireworksEngine | null {
  return current;
}
