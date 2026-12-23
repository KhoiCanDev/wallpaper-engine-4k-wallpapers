import assert from 'node:assert/strict';
import test from 'node:test';
import { createVisualizerEngine } from '../services/audio/visualizer-engine';
import type { AudioVisualizerModeRenderer, AudioVisualizerRuntime } from '../services/audio/visualizer-types';

test('visualizer engine exposes un-normalized rawRms distinguishing quiet vs loud signals', () => {
  let capturedRawRms = -1;
  let capturedBassLevel = -1;
  let rafCallback: FrameRequestCallback | null = null;
  let nowMs = 1000;

  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevPerf = globalThis.performance;

  const fakeCtx = {
    globalAlpha: 1,
    clearRect: () => {}
  } as unknown as CanvasRenderingContext2D;

  const fakeCanvas = {
    width: 1920,
    height: 1080,
    style: { display: 'block' },
    getContext: () => fakeCtx
  } as unknown as HTMLCanvasElement;

  Object.defineProperty(globalThis, 'performance', {
    configurable: true,
    value: { now: () => nowMs }
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      readyState: 'complete',
      getElementById: (id: string) => (id === 'audio-canvas' ? fakeCanvas : null)
    }
  });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      innerWidth: 1920,
      innerHeight: 1080,
      addEventListener: () => {},
      requestAnimationFrame: (cb: FrameRequestCallback) => {
        rafCallback = cb;
        return 1;
      },
      cancelAnimationFrame: () => {
        rafCallback = null;
      },
      setTimeout: globalThis.setTimeout.bind(globalThis)
    }
  });

  try {
    const probeMode: AudioVisualizerModeRenderer = {
      update(rt: AudioVisualizerRuntime): boolean {
        capturedRawRms = rt.rawRms ?? -1;
        capturedBassLevel = rt.bassLevel;
        return true;
      },
      draw(): void {}
    };

    const engine = createVisualizerEngine({ probe: probeMode });
    engine.state.mode = 'probe';
    engine.state.fps = 30;
    engine.state.sensitivity = 1;
    engine.initAudioCanvas();

    // Quiet signal (0.02 across all bins)
    engine.setAudioArray(new Array<number>(128).fill(0.02));
    nowMs += 40;
    assert.ok(rafCallback, 'expected rAF loop scheduled');
    (rafCallback as FrameRequestCallback)(nowMs);
    const quietRms = capturedRawRms;
    assert.ok(quietRms > 0.015 && quietRms < 0.025, `expected quiet rawRms ~0.02, got ${quietRms}`);
    assert.ok(capturedBassLevel > 0.5, 'fast-peak normalized bassLevel still scales up');

    // Loud signal (0.25 across all bins)
    engine.setAudioArray(new Array<number>(128).fill(0.25));
    nowMs += 40;
    (rafCallback as FrameRequestCallback)(nowMs);
    const loudRms = capturedRawRms;
    assert.ok(loudRms > 0.24 && loudRms < 0.26, `expected loud rawRms ~0.25, got ${loudRms}`);
    assert.ok(loudRms > quietRms * 8, 'loud rawRms must be much larger than quiet rawRms');

    // Stale audio (> 0.5s without setAudioArray) resets rawRms to 0.
    // Engine clamps per-frame elapsed to 0.25s, so advance 3 x 200ms frames (600ms total).
    for (let i = 0; i < 3; i++) {
      nowMs += 200;
      (rafCallback as FrameRequestCallback)(nowMs);
    }
    assert.equal(capturedRawRms, 0);
  } finally {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
    Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDocument });
    Object.defineProperty(globalThis, 'performance', { configurable: true, value: prevPerf });
  }
});
