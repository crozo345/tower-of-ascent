import { describe, expect, it } from 'vitest';
import {
  classifyDeviceProfile,
  getQualityProfileSpec,
  PerformanceGovernor,
} from '../PerformanceGovernor';

function feedSeconds(
  gov: PerformanceGovernor,
  seconds: number,
  fps: number,
  active = true
) {
  const dt = 1 / fps;
  const steps = Math.ceil(seconds * fps);
  let lastAdj = null;
  for (let i = 0; i < steps; i++) {
    const adj = gov.sample(dt, active);
    if (adj) lastAdj = adj;
  }
  return lastAdj;
}

describe('Smart PerformanceGovernor', () => {
  it('ignores initial warmup spikes so startup never falsely downgrades', () => {
    const gov = new PerformanceGovernor('high', true);
    // 2.5 seconds of low 15 FPS during warmup should NOT downgrade yet
    const adj = feedSeconds(gov, 2.5, 15);
    expect(adj).toBeNull();
    expect(gov.currentQuality).toBe('high');
  });

  it('fast-drops 2 tiers on severe lag (<22 FPS) and drops all the way to ultra-low', () => {
    const gov = new PerformanceGovernor('high', true);
    feedSeconds(gov, 3.6, 60); // finish warmup
    // 2.5 seconds at 14 FPS -> immediate 2-tier severe-lag rescue (high -> low)
    const first = feedSeconds(gov, 2.6, 14);
    expect(first?.reason).toBe('severe-lag');
    expect(first?.next).toBe('low');

    // Wait out 6s cooldown, still lagging at 15 FPS -> drops straight to ultra-low!
    feedSeconds(gov, 6.2, 15);
    const second = feedSeconds(gov, 2.6, 15);
    expect(second?.next).toBe('ultra-low');
    expect(gov.currentQuality).toBe('ultra-low');
  });

  it('steps down gently on sustained moderate lag (<34 FPS) and recovers at most once on sustained 60 FPS', () => {
    const gov = new PerformanceGovernor('high', true);
    feedSeconds(gov, 3.6, 60); // finish warmup
    const down = feedSeconds(gov, 3.6, 28);
    expect(down?.reason).toBe('sustained-lag');
    expect(down?.next).toBe('medium');

    // Cooldown (7s) + 19s of silky 60 FPS -> gentle recovery back to high
    feedSeconds(gov, 7.2, 60);
    const up = feedSeconds(gov, 19.0, 60);
    expect(up?.reason).toBe('recovered');
    expect(up?.next).toBe('high');
  });

  it('never adjusts when Auto-Performance is disabled', () => {
    const gov = new PerformanceGovernor('high', false);
    feedSeconds(gov, 10.0, 12);
    expect(gov.currentQuality).toBe('high');
  });

  it('classifies integrated desktop GPUs (Vega / Intel UHD) as medium instead of high', () => {
    const mockGl = (renderer: string) =>
      ({
        getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }),
        getParameter: () => renderer,
      }) as unknown as WebGL2RenderingContext;

    const vega = classifyDeviceProfile(mockGl('ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics Direct3D11)'));
    expect(vega.deviceClass).toBe('desktop-integrated');
    expect(vega.recommendedQuality).toBe('medium');

    const intel = classifyDeviceProfile(mockGl('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)'));
    expect(intel.deviceClass).toBe('desktop-integrated');
    expect(intel.recommendedQuality).toBe('medium');

    const rtx = classifyDeviceProfile(mockGl('ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Direct3D11)'));
    expect(rtx.deviceClass).toBe('high-end');
    expect(rtx.recommendedQuality).toBe('high');
  });

  it('ignores isolated single-frame spikes without triggering false downgrades', () => {
    const gov = new PerformanceGovernor('high', true);
    feedSeconds(gov, 4.0, 60); // finish warmup
    let downgrades = 0;
    for (let f = 0; f < 600; f++) {
      // Isolated 160ms GC/OS spike once every 90 frames while running smoothly at 60 FPS
      const dt = f > 0 && f % 90 === 0 ? 0.16 : 1 / 60;
      const adj = gov.sample(dt, true);
      if (adj && adj.reason !== 'recovered') downgrades++;
    }
    expect(downgrades).toBe(0);
    expect(gov.currentQuality).toBe('high');
  });

  it('recovers gradually across multiple tiers after temporary throttling without getting stuck in low mode', () => {
    const gov = new PerformanceGovernor('high', true);
    feedSeconds(gov, 4.0, 60); // finish warmup
    // Temporary severe thermal throttle -> drops high -> low
    feedSeconds(gov, 2.5, 16);
    expect(gov.currentQuality).toBe('low');

    // Performance stabilizes back at silky 60 FPS -> recovers low -> medium -> high!
    feedSeconds(gov, 55.0, 60);
    expect(gov.currentQuality).toBe('high');
    expect(gov.getTelemetry().recoveries).toBeGreaterThanOrEqual(2);
  });

  it('dampens oscillation when an upgraded tier immediately struggles again', () => {
    const gov = new PerformanceGovernor('high', true);
    feedSeconds(gov, 4.0, 60);
    feedSeconds(gov, 3.6, 30); // high -> medium
    expect(gov.currentQuality).toBe('medium');

    // Recover medium -> high after cooldown + steady 60 FPS
    feedSeconds(gov, 7.5, 60);
    feedSeconds(gov, 16.0, 60);
    expect(gov.currentQuality).toBe('high');

    // Immediately struggles on high -> drops back to medium and blocks high re-entry for 90s!
    feedSeconds(gov, 8.5, 30);
    feedSeconds(gov, 3.6, 30);
    expect(gov.currentQuality).toBe('medium');

    // Even 30s of 60 FPS won't oscillate back to high during the 90s anti-oscillation window
    feedSeconds(gov, 30.0, 60);
    expect(gov.currentQuality).toBe('medium');
  });

  it('preserves sharp rendering resolution, identical lighting/IBL, and smooth animations across performance profiles', () => {
    const high = getQualityProfileSpec('high');
    const med = getQualityProfileSpec('medium');
    const low = getQualityProfileSpec('low');
    const ultra = getQualityProfileSpec('ultra-low');

    expect(high.profileName).toBe('high');
    expect(med.profileName).toBe('balanced');
    expect(low.profileName).toBe('performance');
    expect(low.maxPixelRatio).toBeGreaterThanOrEqual(1.0);
    expect(ultra.maxPixelRatio).toBeGreaterThanOrEqual(0.9);
    // Identical lighting & IBL across every tier so adaptive switches never dim or shift colors
    expect(low.useEnvironmentIbl).toBe(true);
    expect(ultra.useEnvironmentIbl).toBe(true);
    expect(low.fillLightIntensity).toBe(high.fillLightIntensity);
    expect(low.sunLightIntensity).toBe(high.sunLightIntensity);
    expect(low.playerLightIntensity).toBe(high.playerLightIntensity);
    expect(low.shadowsEnabled).toBe(true);
    expect(low.podiumAnimIntervalSec).toBe(0);
    expect(ultra.podiumAnimIntervalSec).toBe(0);
  });

  it('gently scales render resolution within [0.85..1.00] under load and recovers when FPS stabilizes', () => {
    const gov = new PerformanceGovernor('low', true);
    feedSeconds(gov, 4, 60); // clear warmup
    feedSeconds(gov, 10, 40); // sustained mild load -> trims resolutionScale gently, stays >= 0.85
    const lowered = gov.adaptiveResolutionScale;
    expect(lowered).toBeLessThan(1.0);
    expect(lowered).toBeGreaterThanOrEqual(0.85);

    feedSeconds(gov, 14, 60); // smooth 60 FPS -> recovers resolutionScale back toward 1.0
    expect(gov.adaptiveResolutionScale).toBeGreaterThan(lowered);
    expect(gov.adaptiveResolutionScale).toBeLessThanOrEqual(1.0);
  });

  it('respects steady 30Hz mobile battery-saver lock without thrashing down to ultra-low', () => {
    const gov = new PerformanceGovernor('low', true);
    feedSeconds(gov, 4, 30); // clear warmup
    const adj = feedSeconds(gov, 6, 30); // rock-solid 30 FPS (33.3ms)
    expect(adj).toBeNull();
    expect(gov.currentQuality).toBe('low');
  });
});
