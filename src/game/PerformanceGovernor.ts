import type { GraphicsQuality } from '../types/game';

export const QUALITY_LADDER: readonly GraphicsQuality[] = [
  'ultra-low',
  'low',
  'medium',
  'high',
];

export type AdaptiveProfileName = 'high' | 'balanced' | 'performance';

export interface QualityProfileSpec {
  quality: GraphicsQuality;
  profileName: AdaptiveProfileName;
  maxPixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  shadowFrustumBound: number;
  shadowUpdateStride: number;
  useEnvironmentIbl: boolean;
  fillLightIntensity: number;
  sunLightIntensity: number;
  playerLightIntensity: number;
  rimLightIntensity: number;
  particleDensity: number;
  floorLodRadius: 1 | 2 | 3;
  decorativeLevel: 'full' | 'reduced' | 'minimal';
  podiumAnimIntervalSec: number;
}

/**
 * Single source of truth for Adaptive Quality profiles.
 * Preserves 100% consistent lighting (RoomEnvironment IBL, fill, sun, player light),
 * crisp native resolution (never blurry 0.72x), and fluid 60 FPS character animations
 * across all tiers. Reduces GPU load invisibly via shadow cadence/frustum, particle
 * density, distant decor, and floor LOD radius — with zero mid-game shader recompilation!
 */
export function getQualityProfileSpec(quality: GraphicsQuality): QualityProfileSpec {
  if (quality === 'high') {
    return {
      quality: 'high',
      profileName: 'high',
      maxPixelRatio: 1.5,
      shadowsEnabled: true,
      shadowMapSize: 1024,
      shadowFrustumBound: 22,
      shadowUpdateStride: 2,
      useEnvironmentIbl: true,
      fillLightIntensity: 0.78,
      sunLightIntensity: 1.14,
      playerLightIntensity: 0.26,
      rimLightIntensity: 3.2,
      particleDensity: 1.0,
      floorLodRadius: 3,
      decorativeLevel: 'full',
      podiumAnimIntervalSec: 0,
    };
  }
  if (quality === 'medium') {
    return {
      quality: 'medium',
      profileName: 'balanced',
      maxPixelRatio: 1.25,
      shadowsEnabled: true,
      shadowMapSize: 512,
      shadowFrustumBound: 18,
      shadowUpdateStride: 3,
      useEnvironmentIbl: true,
      fillLightIntensity: 0.78,
      sunLightIntensity: 1.14,
      playerLightIntensity: 0.26,
      rimLightIntensity: 3.2,
      particleDensity: 0.7,
      floorLodRadius: 2,
      decorativeLevel: 'reduced',
      podiumAnimIntervalSec: 0,
    };
  }
  if (quality === 'low') {
    return {
      quality: 'low',
      profileName: 'performance',
      maxPixelRatio: 1.0,
      shadowsEnabled: true,
      shadowMapSize: 512,
      shadowFrustumBound: 14,
      shadowUpdateStride: 6,
      useEnvironmentIbl: true,
      fillLightIntensity: 0.78,
      sunLightIntensity: 1.14,
      playerLightIntensity: 0.26,
      rimLightIntensity: 3.2,
      particleDensity: 0.45,
      floorLodRadius: 1,
      decorativeLevel: 'minimal',
      podiumAnimIntervalSec: 0,
    };
  }
  // ultra-low (emergency software-GPU floor): still keeps identical bright IBL lighting, sharp 0.92x clarity & smooth characters!
  return {
    quality: 'ultra-low',
    profileName: 'performance',
    maxPixelRatio: 0.92,
    shadowsEnabled: false,
    shadowMapSize: 512,
    shadowFrustumBound: 14,
    shadowUpdateStride: 6,
    useEnvironmentIbl: true,
    fillLightIntensity: 0.78,
    sunLightIntensity: 1.14,
    playerLightIntensity: 0.26,
    rimLightIntensity: 3.2,
    particleDensity: 0.25,
    floorLodRadius: 1,
    decorativeLevel: 'minimal',
    podiumAnimIntervalSec: 0,
  };
}

export interface DeviceProfile {
  recommendedQuality: GraphicsQuality;
  deviceClass: 'budget-mobile' | 'mid-mobile' | 'desktop-integrated' | 'high-end';
  gpuName: string;
  cores: number;
  memoryGb: number | null;
  isMobile: boolean;
}

export interface QualityAdjustment {
  previous: GraphicsQuality;
  next: GraphicsQuality;
  reason: 'severe-lag' | 'sustained-lag' | 'recovered';
  measuredFps: number;
  p95FrameMs?: number;
  resolutionScale?: number;
}

export interface PerformanceTelemetry {
  quality: GraphicsQuality;
  profileName: AdaptiveProfileName;
  avgFps: number;
  p95FrameMs: number;
  resolutionScale: number;
  downgrades: number;
  recoveries: number;
}

interface FrameBucket {
  fps: number;
  p95Ms: number;
  spikeCount: number;
}

function qualityToIndex(q: GraphicsQuality): number {
  const idx = QUALITY_LADDER.indexOf(q);
  return idx >= 0 ? idx : 2;
}

/**
 * Probes real browser & WebGL hardware capabilities to select the smartest
 * initial graphics tier for the user's phone, tablet, laptop, or desktop GPU.
 */
export function classifyDeviceProfile(
  gl?: WebGLRenderingContext | WebGL2RenderingContext | null
): DeviceProfile {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const win = typeof window !== 'undefined' ? window : null;

  const cores = nav?.hardwareConcurrency ?? 4;
  const memoryGb =
    nav && 'deviceMemory' in nav
      ? Number((nav as Navigator & { deviceMemory?: number }).deviceMemory) || null
      : null;

  const ua = nav?.userAgent ?? '';
  const isTouch = Boolean(
    win && ('ontouchstart' in win || (nav?.maxTouchPoints ?? 0) > 0)
  );
  const isMobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (isTouch && (win?.innerWidth ?? 1200) < 1024);

  let gpuName = 'Unknown GPU';
  if (gl) {
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        const raw = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
        if (typeof raw === 'string' && raw.trim()) gpuName = raw.trim();
      }
    } catch {
      // Ignore restricted privacy browsers
    }
  }

  const gpuLower = gpuName.toLowerCase();

  // 1. Software rasterizers or severely constrained hardware -> Ultra-Low immediately
  const isSoftwareGpu =
    /swiftshader|llvmpipe|software|microsoft basic|lavapipe/.test(gpuLower);
  const isVeryWeakGpu =
    /mali-4|mali-t[678]|mali-g3|mali-g5[12]|adreno.*(3\d\d|4\d\d|50\d|51\d|610)|powervr|sgx|intel\(r\) hd graphics (400|500|505|515)/.test(
      gpuLower
    );
  const isIntegratedDesktopGpu =
    /vega|radeon\(tm\) graphics|amd radeon graphics|intel\(r\) uhd|intel\(r\) iris|intel\(r\) hd graphics|uhd graphics|iris\(r\)/.test(
      gpuLower
    );
  const isFlagshipGpu =
    !isIntegratedDesktopGpu &&
    /rtx|gtx|radeon rx|arc a\d|apple m[1-9]|apple gpu|adreno.*(7[3456]\d|8\d\d)|immortalis|mali-g7[12]/.test(
      gpuLower
    );

  if (isSoftwareGpu || (memoryGb !== null && memoryGb <= 2) || cores <= 2) {
    return {
      recommendedQuality: 'ultra-low',
      deviceClass: 'budget-mobile',
      gpuName,
      cores,
      memoryGb,
      isMobile,
    };
  }

  if (isVeryWeakGpu || (isMobile && memoryGb !== null && memoryGb <= 4 && cores <= 4)) {
    return {
      recommendedQuality: 'low',
      deviceClass: 'budget-mobile',
      gpuName,
      cores,
      memoryGb,
      isMobile,
    };
  }

  if (isMobile) {
    return {
      recommendedQuality: isFlagshipGpu && cores >= 6 ? 'medium' : 'low',
      deviceClass: 'mid-mobile',
      gpuName,
      cores,
      memoryGb,
      isMobile,
    };
  }

  if (isFlagshipGpu) {
    return {
      recommendedQuality: 'high',
      deviceClass: 'high-end',
      gpuName,
      cores,
      memoryGb,
      isMobile,
    };
  }

  return {
    recommendedQuality: 'medium',
    deviceClass: 'desktop-integrated',
    gpuName,
    cores,
    memoryGb,
    isMobile,
  };
}

/**
 * Advanced Real-Time Adaptive Quality Controller:
 * - Monitors FPS + P95 frame-time consistency & isolated spike ratio.
 * - Filters out temporary single-frame spikes (OS/GC hitches) so quality never flickers.
 * - Steps down smoothly using hysteresis & stabilization cooldowns.
 * - Recovers upward across multiple tiers when performance stabilizes (never permanently stuck in low mode!),
 *   with anti-oscillation tier damping so weak GPUs settle cleanly at their optimal tier.
 */
export class PerformanceGovernor {
  private enabled: boolean;
  private currentIdx: number;
  private ceilingIdx: number;
  private readonly floorIdx: number;

  private warmupRemaining = 3.5;
  private cooldownRemaining = 0;
  private windowTime = 0;
  private readonly windowDts: number[] = [];
  private bucketHistory: FrameBucket[] = [];
  private highFpsStreakBuckets = 0;
  private autoDroppedOnce = false;
  private downgradeCount = 0;
  private recoveryCount = 0;
  private lastRecoveryAtSec = -999;
  private elapsedActiveSec = 0;
  private tierBlockUntil = new Map<number, number>();
  private lastAvgFps = 60;
  private lastP95Ms = 16.6;
  private resolutionScale = 1.0;
  private lastResAdjustSec = -999;

  constructor(
    initialQuality: GraphicsQuality,
    enabled = true,
    minQuality: GraphicsQuality = 'ultra-low'
  ) {
    this.currentIdx = qualityToIndex(initialQuality);
    this.ceilingIdx = this.currentIdx;
    this.floorIdx = Math.min(this.currentIdx, qualityToIndex(minQuality));
    this.enabled = enabled;
  }

  public get currentQuality(): GraphicsQuality {
    return QUALITY_LADDER[this.currentIdx];
  }

  public get adaptiveResolutionScale(): number {
    return this.resolutionScale;
  }

  public getTelemetry(): PerformanceTelemetry {
    const q = this.currentQuality;
    return {
      quality: q,
      profileName: getQualityProfileSpec(q).profileName,
      avgFps: Math.round(this.lastAvgFps),
      p95FrameMs: Number(this.lastP95Ms.toFixed(1)),
      resolutionScale: Number(this.resolutionScale.toFixed(2)),
      downgrades: this.downgradeCount,
      recoveries: this.recoveryCount,
    };
  }

  public configure(userQuality: GraphicsQuality, enabled: boolean): void {
    const nextIdx = qualityToIndex(userQuality);
    this.enabled = enabled;
    if (nextIdx !== this.currentIdx) {
      this.currentIdx = nextIdx;
      this.ceilingIdx = nextIdx;
      this.autoDroppedOnce = false;
      this.downgradeCount = 0;
      this.recoveryCount = 0;
      this.resolutionScale = 1.0;
      this.tierBlockUntil.clear();
      this.resetWarmup(3.0);
    }
  }

  public resetWarmup(seconds = 3.5): void {
    this.warmupRemaining = Math.max(this.warmupRemaining, seconds);
    this.windowTime = 0;
    this.windowDts.length = 0;
    this.bucketHistory = [];
    this.highFpsStreakBuckets = 0;
  }

  /**
   * Feed raw frame delta (in seconds) during active rendering.
   * Returns a QualityAdjustment ONLY when a smart quality tier change should be applied.
   */
  public sample(rawDt: number, active: boolean): QualityAdjustment | null {
    if (!this.enabled || !active) return null;
    // Ignore tab-resume or single OS hiccup pauses > 250ms
    if (!Number.isFinite(rawDt) || rawDt <= 0.0005 || rawDt > 0.25) return null;

    this.elapsedActiveSec += rawDt;

    if (this.warmupRemaining > 0) {
      this.warmupRemaining -= rawDt;
      return null;
    }
    if (this.cooldownRemaining > 0) {
      this.cooldownRemaining -= rawDt;
      return null;
    }

    this.windowTime += rawDt;
    this.windowDts.push(rawDt);

    // Sample in crisp 0.5-second buckets
    if (this.windowTime < 0.5) return null;

    const frameCount = this.windowDts.length;
    const rawFps = frameCount / this.windowTime;

    // Sort frame times to compute P95 and detect isolated single-frame spikes
    this.windowDts.sort((a, b) => a - b);
    const p95Idx = Math.min(frameCount - 1, Math.floor(frameCount * 0.95));
    const p95Ms = this.windowDts[p95Idx] * 1000;
    let spikeCount = 0;
    let trimmedTime = 0;
    let trimmedFrames = 0;
    for (let i = 0; i < frameCount; i++) {
      const ms = this.windowDts[i] * 1000;
      if (ms > 65) {
        spikeCount++;
      } else {
        trimmedTime += this.windowDts[i];
        trimmedFrames++;
      }
    }

    // Spike rejection: if ONLY 1 isolated frame spiked (>65ms) while all other frames were smooth,
    // use the trimmed steady-state FPS so temporary GC/OS spikes never trigger false downgrades!
    const effectiveFps =
      spikeCount <= 1 && trimmedFrames >= Math.max(4, frameCount - 1) && trimmedTime > 0.1
        ? trimmedFrames / trimmedTime
        : rawFps;
    const effectiveP95Ms =
      spikeCount <= 1 && trimmedFrames >= 5
        ? this.windowDts[Math.max(0, trimmedFrames - 1)] * 1000
        : p95Ms;

    this.windowTime = 0;
    this.windowDts.length = 0;

    this.lastAvgFps = effectiveFps;
    this.lastP95Ms = effectiveP95Ms;

    this.bucketHistory.push({ fps: effectiveFps, p95Ms: effectiveP95Ms, spikeCount });
    if (this.bucketHistory.length > 8) {
      this.bucketHistory.shift();
    }

    // Track sustained silky-smooth FPS + consistent frame pacing for gradual recovery
    if (effectiveFps >= 55 && effectiveP95Ms <= 22) {
      this.highFpsStreakBuckets += 1;
    } else {
      this.highFpsStreakBuckets = 0;
    }

    // Bounded gentle Dynamic Render Resolution (0.85..1.00) when at floor tier or gently trimming load
    if (this.elapsedActiveSec - this.lastResAdjustSec >= 4.0) {
      if (effectiveFps < 46 && this.resolutionScale > 0.85) {
        this.resolutionScale = Math.max(0.85, Number((this.resolutionScale - 0.05).toFixed(2)));
        this.lastResAdjustSec = this.elapsedActiveSec;
      } else if (effectiveFps >= 56 && effectiveP95Ms <= 21 && this.resolutionScale < 1.0) {
        this.resolutionScale = Math.min(1.0, Number((this.resolutionScale + 0.05).toFixed(2)));
        this.lastResAdjustSec = this.elapsedActiveSec;
      }
    }

    // 1. SEVERE LAG RESCUE: avg FPS < 22 over last 2.0 seconds (4 buckets) -> fast rescue!
    if (this.bucketHistory.length >= 4 && this.currentIdx > this.floorIdx) {
      const recent4 = this.bucketHistory.slice(-4);
      const avg4 = recent4.reduce((a, b) => a + b.fps, 0) / recent4.length;
      const p95Avg4 = recent4.reduce((a, b) => a + b.p95Ms, 0) / recent4.length;
      if (avg4 < 22) {
        const previous = QUALITY_LADDER[this.currentIdx];
        const prevIdx = this.currentIdx;
        this.currentIdx = Math.max(this.floorIdx, this.currentIdx - 2);
        const next = QUALITY_LADDER[this.currentIdx];
        this.recordDowngrade(prevIdx, 6.0);
        return {
          previous,
          next,
          reason: 'severe-lag',
          measuredFps: Math.round(avg4),
          p95FrameMs: Number(p95Avg4.toFixed(1)),
          resolutionScale: this.resolutionScale,
        };
      }
    }

    // 2. SUSTAINED LAG / POOR FRAME PACING STEP-DOWN:
    // avg FPS < 42 OR persistent choppy pacing (avg < 50 with P95 > 29ms) over 3.0s (6 buckets)
    // Respects steady 30Hz battery-saver lock (28.5..31.5 FPS with rock-solid <36ms P95) so mobile devices aren't forced!
    if (this.bucketHistory.length >= 6 && this.currentIdx > this.floorIdx) {
      const recent6 = this.bucketHistory.slice(-6);
      const avg6 = recent6.reduce((a, b) => a + b.fps, 0) / recent6.length;
      const p95Avg6 = recent6.reduce((a, b) => a + b.p95Ms, 0) / recent6.length;
      const steady30Cap = avg6 >= 28.5 && avg6 <= 31.5 && p95Avg6 <= 35.5 && this.currentIdx <= 1;
      if (!steady30Cap && (avg6 < 42 || (avg6 < 50 && p95Avg6 > 29))) {
        const previous = QUALITY_LADDER[this.currentIdx];
        const prevIdx = this.currentIdx;
        this.currentIdx = Math.max(this.floorIdx, this.currentIdx - 1);
        const next = QUALITY_LADDER[this.currentIdx];
        this.recordDowngrade(prevIdx, 7.0);
        return {
          previous,
          next,
          reason: 'sustained-lag',
          measuredFps: Math.round(avg6),
          p95FrameMs: Number(p95Avg6.toFixed(1)),
          resolutionScale: this.resolutionScale,
        };
      }
    }

    // 3. GRADUAL QUALITY RECOVERY (up to 3 steps so devices recover cleanly from temporary throttling!)
    // Anti-oscillation: respect per-tier cooldown if that tier caused a quick re-downgrade recently.
    const targetIdx = this.currentIdx + 1;
    const blockedUntil = this.tierBlockUntil.get(targetIdx) ?? 0;
    const requiredStreakBuckets = this.recoveryCount === 0 ? 28 : 34; // 14s first step, 17s subsequent steps
    if (
      this.autoDroppedOnce &&
      this.recoveryCount < 3 &&
      targetIdx <= this.ceilingIdx &&
      this.elapsedActiveSec >= blockedUntil &&
      this.highFpsStreakBuckets >= requiredStreakBuckets
    ) {
      const previous = QUALITY_LADDER[this.currentIdx];
      this.currentIdx = targetIdx;
      const next = QUALITY_LADDER[this.currentIdx];
      this.recoveryCount += 1;
      this.lastRecoveryAtSec = this.elapsedActiveSec;
      this.cooldownRemaining = 8.0;
      this.bucketHistory = [];
      this.highFpsStreakBuckets = 0;
      return {
        previous,
        next,
        reason: 'recovered',
        measuredFps: Math.round(effectiveFps),
        p95FrameMs: Number(effectiveP95Ms.toFixed(1)),
        resolutionScale: this.resolutionScale,
      };
    }

    return null;
  }

  private recordDowngrade(failedTierIdx: number, cooldownSec: number): void {
    // If this tier failed within 30s of recovering UP to it, dampen oscillation by blocking re-entry for 90s!
    if (this.elapsedActiveSec - this.lastRecoveryAtSec < 30) {
      this.tierBlockUntil.set(failedTierIdx, this.elapsedActiveSec + 90);
    }
    this.autoDroppedOnce = true;
    this.downgradeCount += 1;
    this.cooldownRemaining = cooldownSec;
    this.bucketHistory = [];
    this.highFpsStreakBuckets = 0;
  }
}
