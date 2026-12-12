import type { GraphicsQuality } from '../types/game';

export const QUALITY_LADDER: readonly GraphicsQuality[] = [
  'ultra-low',
  'low',
  'medium',
  'high',
];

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
 * Real-Time Intelligent FPS Governor:
 * - Warmup grace period prevents shader compilation or tab-switch spikes from causing false drops.
 * - Severe lag (<22 FPS over 2s) jumps straight down 2 tiers (or Ultra-Low) for immediate rescue.
 * - Sustained lag (<34 FPS over 3s) steps down smoothly one tier at a time with cooldown hysteresis.
 * - Optional one-time gentle recovery if FPS stays >=57 for 18 consecutive seconds (zero flicker!).
 */
export class PerformanceGovernor {
  private enabled: boolean;
  private currentIdx: number;
  private ceilingIdx: number;

  private warmupRemaining = 3.5;
  private cooldownRemaining = 0;
  private windowTime = 0;
  private windowFrames = 0;
  private fpsHistory: number[] = [];
  private highFpsStreakBuckets = 0;
  private autoDroppedOnce = false;
  private recoveryCount = 0;

  constructor(initialQuality: GraphicsQuality, enabled = true) {
    this.currentIdx = qualityToIndex(initialQuality);
    this.ceilingIdx = this.currentIdx;
    this.enabled = enabled;
  }

  public get currentQuality(): GraphicsQuality {
    return QUALITY_LADDER[this.currentIdx];
  }

  public configure(userQuality: GraphicsQuality, enabled: boolean): void {
    const nextIdx = qualityToIndex(userQuality);
    this.enabled = enabled;
    if (nextIdx !== this.currentIdx) {
      this.currentIdx = nextIdx;
      this.ceilingIdx = nextIdx;
      this.autoDroppedOnce = false;
      this.recoveryCount = 0;
      this.resetWarmup(3.0);
    }
  }

  public resetWarmup(seconds = 3.5): void {
    this.warmupRemaining = Math.max(this.warmupRemaining, seconds);
    this.windowTime = 0;
    this.windowFrames = 0;
    this.fpsHistory = [];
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

    if (this.warmupRemaining > 0) {
      this.warmupRemaining -= rawDt;
      return null;
    }
    if (this.cooldownRemaining > 0) {
      this.cooldownRemaining -= rawDt;
      return null;
    }

    this.windowTime += rawDt;
    this.windowFrames += 1;

    // Sample in crisp 0.5-second buckets
    if (this.windowTime < 0.5) return null;
    const bucketFps = this.windowFrames / this.windowTime;
    this.windowTime = 0;
    this.windowFrames = 0;

    this.fpsHistory.push(bucketFps);
    if (this.fpsHistory.length > 8) {
      this.fpsHistory.shift();
    }

    // Track sustained silky-smooth FPS for optional gentle recovery
    if (bucketFps >= 56) {
      this.highFpsStreakBuckets += 1;
    } else {
      this.highFpsStreakBuckets = 0;
    }

    // 1. SEVERE LAG RESCUE: avg FPS < 22 over last 2.0 seconds (4 buckets) -> fast-drop 2 tiers / Ultra-Low!
    if (this.fpsHistory.length >= 4 && this.currentIdx > 0) {
      const recent4 = this.fpsHistory.slice(-4);
      const avg4 = recent4.reduce((a, b) => a + b, 0) / recent4.length;
      if (avg4 < 22) {
        const previous = QUALITY_LADDER[this.currentIdx];
        this.currentIdx = Math.max(0, this.currentIdx - 2);
        const next = QUALITY_LADDER[this.currentIdx];
        this.autoDroppedOnce = true;
        this.cooldownRemaining = 6.0;
        this.fpsHistory = [];
        this.highFpsStreakBuckets = 0;
        return {
          previous,
          next,
          reason: 'severe-lag',
          measuredFps: Math.round(avg4),
        };
      }
    }

    // 2. SUSTAINED LAG STEP-DOWN: avg FPS < 42 over last 3.0 seconds (6 buckets) -> drop 1 tier!
    if (this.fpsHistory.length >= 6 && this.currentIdx > 0) {
      const recent6 = this.fpsHistory.slice(-6);
      const avg6 = recent6.reduce((a, b) => a + b, 0) / recent6.length;
      if (avg6 < 42) {
        const previous = QUALITY_LADDER[this.currentIdx];
        this.currentIdx = Math.max(0, this.currentIdx - 1);
        const next = QUALITY_LADDER[this.currentIdx];
        this.autoDroppedOnce = true;
        this.cooldownRemaining = 7.0;
        this.fpsHistory = [];
        this.highFpsStreakBuckets = 0;
        return {
          previous,
          next,
          reason: 'sustained-lag',
          measuredFps: Math.round(avg6),
        };
      }
    }

    // 3. GENTLE ONE-TIME RECOVERY: only if previously auto-dropped and rock-solid >= 56 FPS for 18s (36 buckets)
    if (
      this.autoDroppedOnce &&
      this.recoveryCount < 1 &&
      this.currentIdx < this.ceilingIdx &&
      this.highFpsStreakBuckets >= 36
    ) {
      const previous = QUALITY_LADDER[this.currentIdx];
      this.currentIdx += 1;
      const next = QUALITY_LADDER[this.currentIdx];
      this.recoveryCount += 1;
      this.cooldownRemaining = 10.0;
      this.fpsHistory = [];
      this.highFpsStreakBuckets = 0;
      return {
        previous,
        next,
        reason: 'recovered',
        measuredFps: Math.round(bucketFps),
      };
    }

    return null;
  }
}
