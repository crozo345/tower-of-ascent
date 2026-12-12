import { describe, expect, it } from 'vitest';
import { classifyDeviceProfile, PerformanceGovernor } from '../PerformanceGovernor';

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
});
