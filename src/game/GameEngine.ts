import * as THREE from 'three';
import type {
  GamePhase,
  GameSettings,
  GraphicsQuality,
  HudSnapshot,
  LeaderboardEntry,
  LeaderboardSourceStatus,
  RunStats,
} from '../types/game';
import {
  CHARACTER_SKINS,
  MAX_FRAME_DT,
  PHYSICS_STEP,
  VICTORY_Y,
} from './constants';
import { addCoinsToWallet, loadWallet } from '../storage/persistence';
import { AudioManager } from './AudioManager';
import { CameraController } from './CameraController';
import { CharacterMesh } from './CharacterMesh';
import { InputManager } from './InputManager';
import { ParticleSystem } from './ParticleSystem';
import { PlayerController, type PlayerEvents } from './PlayerController';
import { buildTower, type BuiltTower } from './TowerBuilder';
import {
  classifyDeviceProfile,
  getQualityProfileSpec,
  PerformanceGovernor,
  QUALITY_LADDER,
} from './PerformanceGovernor';
import {World,type View} from '../social/World';
import {arena,type JoinRequest} from '../social/protocol';

const MENU_SPARK_COLORS = ['#ff1e56', '#a855f7', '#38bdf8', '#fbbf24'] as const;

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onToast: (
    type: 'fall' | 'hazard' | 'checkpoint' | 'respawn',
    floorIndex?: number
  ) => void;
  onVictory: (stats: Omit<RunStats, 'isNewBest'>) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onRunStarted?: () => void;
  onFallRecorded?: () => void;
  onFloorReached?: (floor: number) => void;
  onCheckpointActivated?: (checkpointId: number, floorIndex: number) => void;
  onCoinCollected?: (runCoins: number, walletCoins: number) => void;
  onAutoQualityChange?: (
    nextQuality: GraphicsQuality,
    reason: 'severe-lag' | 'sustained-lag' | 'recovered',
    measuredFps: number
  ) => void;
}

/**
 * Core WebGL 3D Game Engine for Tower of Ascent.
 * - Reuses the exact same 320u 3D tower for both Cinematic Menu Orbit & Gameplay.
 * - Uses Vertical Floor Visibility Culling (LOD) during active gameplay for mobile 60 FPS.
 * - Integrates 3D Lobby Hall of Fame podium, 3D Coins wallet, 3D Checkpoint Pads, and 120Hz Physics.
 */
export class GameEngine {
  public world?:World;
  public join(url:string,name:string,publish:(state:View)=>void,request?:JoinRequest){
    this.audio.unlock();
    if(this.world){this.world.dispose();this.world=undefined;}
    this.input.setOnlineMode(true);
    this.prepareFreshRun();this.walletCoins=0;
    this.world=new World(url,this.scene,this.tower,name,this.settings.characterId,publish,s=>{
      if(s==='coin'){
        this.audio.playCoin();
        this.particles.emitBurst(this.player.position,'#ffc61a',12,4.2,3.4,0.52,1.0,6.0);
      }
      else if(s==='jump')this.audio.playJump();
      else if(s==='land')this.audio.playLand();
      else if(s==='ladder')this.audio.playLadderStep();
      else if(s==='bounce')this.audio.playBounce();
      else if(s==='checkpoint')this.audio.playCheckpoint();
      else if(s==='bought')this.audio.playBuy();
      else if(s==='declined'||s==='miss'||s==='wait'||s==='closer'||s==='nameTaken'||s==='nameInvalid'||s==='taserFar')this.audio.playCue('error');
      else if(s==='taserAim')this.audio.playSlapSwing();
      else if(s==='nameChanged')this.audio.playCue('confirm');
      else if(s==='slapSwing')this.audio.playSlapSwing();
      else if(s.startsWith('slapFx:')){
        const [,slapType,coords]=s.split(':');
        const [fx,fy,fz]=(coords??'').split(',').map(Number);
        const burstPos=Number.isFinite(fx)?this._scratchMenuBurst.set(fx,fy,fz):this.player.position;
        if(slapType==='slap_electric'){
          this.audio.playSlap('thunder');
          this.particles.emitBurst(burstPos,'#38bdf8',20,5.5,4.2,0.55,1.1,6.0);
          this.particles.emitBurst(burstPos,'#fef08a',12,4.8,3.8,0.45,0.9,5.0);
        }else if(slapType==='slap_fire'){
          this.audio.playSlap('fire');
          this.particles.emitBurst(burstPos,'#f97316',22,6.2,5.6,0.62,1.2,7.0);
          this.particles.emitBurst(burstPos,'#fde047',12,4.5,4.8,0.5,0.95,5.0);
        }else if(slapType==='slap_heavy'){
          this.audio.playSlap('classic');
          this.audio.playLand(18);
          this.particles.emitBurst(burstPos,'#f59e0b',26,7.4,4.2,0.65,1.35,12.0);
        }else if(slapType==='slap_rainbow'){
          this.audio.playSlap('rainbow');
          for(const col of ['#f43f5e','#facc15','#34d399','#38bdf8','#e879f9']){
            this.particles.emitBurst(burstPos,col,6,6.0,5.2,0.68,1.15,7.0);
          }
        }else{
          this.audio.playSlap('classic');
          this.particles.emitBurst(burstPos,'#ff6e4a',18,5.8,3.8,0.52,1.15,10.0);
        }
      }
      else if(s==='hit'||s==='slap'||s.startsWith('hit:')||s.startsWith('slap:')){
        const sub=s.includes(':')?s.split(':')[1]:'slap';
        if(sub==='slap_electric')this.audio.playSlap('thunder');
        else if(sub==='slap_fire')this.audio.playSlap('fire');
        else if(sub==='slap_rainbow')this.audio.playSlap('rainbow');
        else this.audio.playSlap('classic');
        this.particles.emitBurst(this.player.position,sub==='slap_fire'?'#f97316':sub==='slap_electric'?'#38bdf8':sub==='slap_rainbow'?'#e879f9':'#ff6e4a',18,5.8,3.8,0.52,1.15,10.0);
      }
      else if(s==='taserZap'||s==='shocked'){
        this.audio.playSlap('thunder');
        this.particles.emitBurst(this.player.position,'#38bdf8',16,4.8,4.0,0.48,1.05,5.0);
      }
      else if(s==='unlockedElectric'){
        this.audio.playVictory();
        this.particles.emitBurst(this.player.position,'#facc15',26,6.0,5.2,0.85,1.25,7.0);
      }
      else if(s==='hook')this.audio.playHook('launch');
      else if(s==='carpet')this.audio.playCarpet('takeoff');
      else if(s==='enterArena'||s==='leaveArena'||s==='returnTower')this.audio.playPortal();
      else if(s==='summit')this.audio.playVictory();
      else if(s==='hazard')this.audio.playHazard();
      else if(s==='fall')this.audio.playFall();
    },request,this.settings.skinId,this.settings.showHalo,this.settings.outfit);
    this.fog.density=.0024;this.cameraCtrl.resetBehind(this.player.facingYaw,this.player.position);this.setPhase('playing');
  }
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly fog: THREE.FogExp2;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.HemisphereLight;
  private readonly playerLight: THREE.PointLight;
  private readonly showcaseRimLight: THREE.PointLight;

  private readonly tower: BuiltTower;
  private readonly cachedEnvironment: THREE.Texture | null;
  private readonly perfGovernor: PerformanceGovernor;
  private readonly character: CharacterMesh;
  private readonly player: PlayerController;
  private readonly cameraCtrl: CameraController;
  public readonly input: InputManager;
  public readonly audio: AudioManager;
  private readonly particles: ParticleSystem;

  private settings: GameSettings;
  private phase: GamePhase = 'menu';

  private rafId: number | null = null;
  private lastFrameTime = 0;
  private physicsAccumulator = 0;
  private jumpPending = false;
  private appliedQuality?: GameSettings['quality'];
  private readonly cameraCandidates: BuiltTower['colliders'] = [];
  private simTime = 0;
  private runElapsedMs = 0;
  private menuOrbitTime = 0;
  private menuMotionScale = 1.0;
  private menuParticleTimer = 0;
  private hudEmitTimer = 0;
  private shadowFrameCounter = 0;
  private shadowUpdateStride = 2;
  private appliedShadowMapSize = 0;
  private appliedPixelRatio = 0;
  private readonly _prevPlayerPos = new THREE.Vector3();
  private readonly _renderPlayerPos = new THREE.Vector3();
  private readonly _scratchMenuBurst = new THREE.Vector3();
  private readonly _scratchCelebratePos = new THREE.Vector3();
  private readonly _scratchVictoryCam = new THREE.Vector3();
  private readonly _scratchVictoryBurst = new THREE.Vector3();
  private readonly _scratchFireworkPos = new THREE.Vector3();
  private readonly isMobileDevice: boolean;
  private appliedResScale = 1.0;
  private fpsSamples = 0;
  private fpsTimer = 0;
  private currentFps = 60;
  private webglLost = false;
  private runCompleted = false;
  private victoryTime = 0;
  private victoryBurstsRemaining = 0;
  private victoryFireworkTimer = 0;
  private lastReportedFloor = 0;
  private lastCulledFloor: number | null = null;
  private lastExteriorView = false;
  private stepDistAccum = 0;
  private shopOpenForAudio = false;
  private tapDownInfo: { x: number; y: number; time: number; id: number } | null = null;

  private coinsCollected = 0;
  private walletCoins = 0;
  private readonly collectedCoinIds = new Set<string>();

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;
    this.walletCoins = loadWallet().totalCoins;

    // 1. Renderer
    const isLikelyMobile =
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent ?? '') ||
      (('ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0) && window.innerWidth < 1024);
    this.isMobileDevice = isLikelyMobile;
    this.renderer = new THREE.WebGLRenderer({
      antialias: initialSettings.quality !== 'ultra-low' && !isLikelyMobile,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = initialSettings.quality !== 'ultra-low';
    this.renderer.shadowMap.type =
      isLikelyMobile || initialSettings.quality !== 'high'
        ? THREE.PCFShadowMap
        : THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    // 2. Scene & Atmospheric Fog (balanced clarity inside the 320u vertical shaft)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c0a26');
    this.fog = new THREE.FogExp2('#151b36', 0.00065);
    this.scene.fog = this.fog;

    // 3. Camera (far = 1600 covers entire 320u tower + 780u sky dome smoothly)
    const aspect =
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.15, 1600);

    // 4. Calibrated Studio Lighting (bright bounce light + RoomEnvironment IBL keeps tower interior vibrant!)
    this.fillLight = new THREE.HemisphereLight('#e2f0ff', '#3d4b7a', 0.78);
    this.scene.add(this.fillLight);

    this.sunLight = new THREE.DirectionalLight('#fff4e4', 1.14);
    this.sunLight.position.set(28, 160, 34);
    this.sunLight.castShadow = initialSettings.quality !== 'ultra-low';
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 95;
    const shadowBound = 24;
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.showcaseRimLight = new THREE.PointLight('#ff1e56', 3.4, 260, 0.8);
    this.showcaseRimLight.position.set(-48, 140, 48);
    this.scene.add(this.showcaseRimLight);

    this.playerLight = new THREE.PointLight('#eef6ff', 0.26, 11, 1.6);
    this.scene.add(this.playerLight);

    // 5. World, Characters, Physics, Audio, Particles, Input
    this.tower = buildTower(this.scene, this.renderer);
    this.cachedEnvironment = this.scene.environment;
    const hwProfile = classifyDeviceProfile(this.renderer.getContext());
    let startupQuality = initialSettings.quality;
    if (
      initialSettings.autoOptimize &&
      QUALITY_LADDER.indexOf(hwProfile.recommendedQuality) < QUALITY_LADDER.indexOf(startupQuality)
    ) {
      // Immediately match real GPU capability on boot so integrated GPUs (Vega/Intel UHD) & mobile run locked 60 FPS!
      startupQuality = hwProfile.recommendedQuality;
      this.settings.quality = startupQuality;
    }
    this.perfGovernor = new PerformanceGovernor(startupQuality, initialSettings.autoOptimize);
    for (const c of this.tower.colliders) {
      if (c.kind === 'solid' && c.shape === 'box') this.cameraCandidates.push(c);
    }
    const skin =
      CHARACTER_SKINS.find((s) => s.id === initialSettings.skinId) ??
      CHARACTER_SKINS[0];
    this.character = new CharacterMesh(
      this.scene,
      initialSettings.characterId,
      skin
    );
    this.character.makePortraits(this.renderer);
    if (initialSettings.outfit) {
      this.character.applyOutfit(initialSettings.outfit);
    }
    this.player = new PlayerController();
    // Spawn cleanly in the spacious Lobby facing the Starter Ladder (-Z) with Hall of Fame behind (+Z)!
    this.player.setInitialSpawn(new THREE.Vector3(0, 0.55, 2.5), Math.PI);
    this.cameraCtrl = new CameraController();
    this.cameraCtrl.updateMenuOrbit(0, this.camera, aspect);

    this.audio = new AudioManager();
    this.particles = new ParticleSystem(this.scene);
    this.input = new InputManager();
    this.input.attach(this.renderer.domElement, {
      onPauseToggle: () => {
        if (this.phase === 'playing') this.pause();
        else if (this.phase === 'paused') this.resume();
      },
      onPointerLockChange: () => {
        this.emitHud();
      },
      onUserInteract: () => {
        this.audio.unlock();
      },
      onTogglePov: () => {
        this.toggleFirstPerson();
      },
      onToggleShiftLock: () => {
        this.toggleShiftLock();
      },
    });

    this.applySettings(this.settings);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.addEventListener('pointerdown', this.handleCanvasPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handleCanvasPointerUp);

    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
    this.emitHud();
  }

  public updateHallOfFame(
    weeklyEntries: LeaderboardEntry[],
    status: LeaderboardSourceStatus,
    allTimeEntries?: LeaderboardEntry[]
  ): void {
    this.tower.updateHallOfFame(weeklyEntries, status, allTimeEntries);
  }

  public setMenuOverlayOpen(open: boolean): void {
    this.menuMotionScale = open ? 0.18 : 1.0;
  }

  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    this.perfGovernor.configure(next.quality, next.autoOptimize);

    const dpr = window.devicePixelRatio || 1;
    const spec = getQualityProfileSpec(next.quality);
    const resScale = next.autoOptimize ? this.perfGovernor.adaptiveResolutionScale : 1.0;
    const targetPixelRatio = Math.max(0.75, Math.min(spec.maxPixelRatio, dpr) * resScale);
    const pixelRatioChanged = Math.abs(targetPixelRatio - this.appliedPixelRatio) > 0.015;
    if (pixelRatioChanged) {
      this.appliedPixelRatio = targetPixelRatio;
      this.appliedResScale = resScale;
      this.renderer.setPixelRatio(targetPixelRatio);
    }
    if (next.quality !== this.appliedQuality) {
      this.appliedQuality = next.quality;
      const desiredShadowType =
        this.isMobileDevice || next.quality !== 'high'
          ? THREE.PCFShadowMap
          : THREE.PCFSoftShadowMap;
      if (this.renderer.shadowMap.type !== desiredShadowType) {
        this.renderer.shadowMap.type = desiredShadowType;
      }

      if (this.renderer.shadowMap.enabled !== spec.shadowsEnabled) {
        this.renderer.shadowMap.enabled = spec.shadowsEnabled;
        this.sunLight.castShadow = spec.shadowsEnabled;
      }
      this.shadowUpdateStride = this.isMobileDevice
        ? Math.max(spec.shadowUpdateStride, 4)
        : spec.shadowUpdateStride;
      if (spec.shadowsEnabled) {
        this.renderer.shadowMap.autoUpdate = false;
        this.renderer.shadowMap.needsUpdate = true;
        this.sunLight.shadow.camera.left = -spec.shadowFrustumBound;
        this.sunLight.shadow.camera.right = spec.shadowFrustumBound;
        this.sunLight.shadow.camera.top = spec.shadowFrustumBound;
        this.sunLight.shadow.camera.bottom = -spec.shadowFrustumBound;
        this.sunLight.shadow.camera.updateProjectionMatrix();
        if (this.appliedShadowMapSize !== spec.shadowMapSize) {
          this.appliedShadowMapSize = spec.shadowMapSize;
          this.sunLight.shadow.mapSize.set(spec.shadowMapSize, spec.shadowMapSize);
          this.sunLight.shadow.map?.dispose();
          this.sunLight.shadow.map = null;
        }
      }
      if (spec.useEnvironmentIbl && this.scene.environment !== this.cachedEnvironment) {
        this.scene.environment = this.cachedEnvironment;
      }
      this.fillLight.intensity = spec.fillLightIntensity;
      this.sunLight.intensity = spec.sunLightIntensity;
      this.particles.setDensityScale(spec.particleDensity);
      this.playerLight.intensity = spec.playerLightIntensity;
      this.showcaseRimLight.intensity = spec.rimLightIntensity;
      this.tower.setAdaptiveProfile({
        floorLodRadius: spec.floorLodRadius,
        decorativeLevel: spec.decorativeLevel,
        podiumAnimIntervalSec: spec.podiumAnimIntervalSec,
      });
    }
    if (pixelRatioChanged) {
      this.handleResize();
    }

    this.audio.configure(
      next.sfxEnabled,
      next.sfxVolume,
      next.musicEnabled,
      next.musicVolume,
      {
        masterVolume: next.masterVolume,
        muteAll: next.muteAll,
        ambientVolume: next.ambientVolume,
        audioQuality: next.audioQuality,
      }
    );

    this.cameraCtrl.configure(next.cameraSensitivity, next.invertY);

    const skin =
      CHARACTER_SKINS.find((s) => s.id === next.skinId) ?? CHARACTER_SKINS[0];
    this.character.setCharacter(next.characterId);
    this.character.applySkin(skin, next.showHalo);
    if (next.outfit) {
      this.character.applyOutfit(next.outfit);
      this.world?.send({ type: 'setOutfit', skin: next.characterId, outfit: next.outfit });
    }
    this.playerLight.color.set('#eef6ff');
  }

  public startRun(): void {
    this.audio.unlock();
    this.input.setOnlineMode(false);
    this.prepareFreshRun();
    this.perfGovernor.resetWarmup(3.5);
    this.callbacks.onRunStarted?.();

    if (this.phase === 'menu') {
      this.tower.setVisibleFloorRange(null);
      this.cameraCtrl.startTransitionToPlayer(
        this.camera,
        this.player.position,
        this.player.facingYaw
      );
      this.setPhase('transitioning');
    } else {
      this.fog.density = 0.0024;
      this.cameraCtrl.resetBehind(this.player.facingYaw, this.player.position);
      this.setPhase('playing');
    }
  }

  public restartRun(): void {
    if(this.world){
      this.world.localFlying=false;
      this.player.resetRun();
      this.tower.resetCheckpoints();
      this.cameraCtrl.resetBehind(this.player.facingYaw,this.player.position);
      this.world.send({type:'restart'});
      this.resume();
      return;
    }
    this.audio.unlock();
    this.prepareFreshRun();
    this.perfGovernor.resetWarmup(3.5);
    this.callbacks.onRunStarted?.();
    this.fog.density = 0.0024;
    this.cameraCtrl.resetBehind(this.player.facingYaw, this.player.position);
    this.setPhase('playing');
  }

  private prepareFreshRun(): void {
    this.simTime = 0;
    this.runElapsedMs = 0;
    this.jumpPending = false;
    this.physicsAccumulator = 0;
    this.runCompleted = false;
    this.victoryTime = 0;
    this.victoryBurstsRemaining = 0;
    this.victoryFireworkTimer = 0;
    this.lastReportedFloor = 0;
    this.lastCulledFloor = null;
    this.coinsCollected = 0;
    this.collectedCoinIds.clear();
    this.tower.resetDynamic();
    this.tower.resetCheckpoints();
    this.tower.resetCollectibles();
    this.player.resetRun();
    this._prevPlayerPos.copy(this.player.position);
    this._renderPlayerPos.copy(this.player.position);
    this.input.clearTransient();
    this.character.update(
      0.016,
      this.player.position,
      this.player.facingYaw,
      0,
      0,
      true,
      0,
      false,
      0
    );
  }

  public setShopOpenForAudio(open: boolean): void {
    if (this.shopOpenForAudio === open) return;
    this.shopOpenForAudio = open;
    this.updateAdaptiveMusic();
  }

  private updateAdaptiveMusic(): void {
    if (this.phase === 'menu' || this.phase === 'transitioning') {
      this.audio.setMusicState('menu');
      return;
    }
    if (this.phase === 'victory') {
      this.audio.setMusicState('victory');
      return;
    }
    if (this.shopOpenForAudio) {
      this.audio.setMusicState('shop');
      return;
    }
    if (arena([this.player.position.x, this.player.position.y, this.player.position.z])) {
      this.audio.setMusicState('slapZone');
      return;
    }
    if (this.player.currentFloor >= 9) {
      this.audio.setMusicState('finalFloor');
      return;
    }
    if (this.player.currentFloor === 0) {
      this.audio.setMusicState('lobby');
      return;
    }
    this.audio.setMusicState('gameplay');
  }

  public pause(): void {
    if (this.phase !== 'playing') return;
    this.world?.send({type:'input',paused:true});
    this.jumpPending = false;
    this.input.exitPointerLock();
    this.input.clearTransient();
    this.audio.playCue('pause');
    this.audio.setMusicPaused(true);
    this.setPhase('paused');
  }

  public resume(): void {
    if (this.phase !== 'paused') return;
    this.audio.unlock();
    this.audio.playCue('resume');
    this.audio.setMusicPaused(false);
    this.lastFrameTime = performance.now();
    this.perfGovernor.resetWarmup(2.5);
    this.setPhase('playing');
  }

  public returnToMenu(): void {
    this.input.setOnlineMode(false);
    if(this.world){this.world.dispose();this.world=undefined;this.prepareFreshRun();this.walletCoins=loadWallet().totalCoins;}
    this.shopOpenForAudio = false;
    this.audio.setMusicPaused(false);
    this.input.exitPointerLock();
    this.input.clearTransient();
    this.cameraCtrl.setThirdPersonDefault();
    this.character.setFirstPersonHidden(false);
    this.tower.setVisibleFloorRange(null);
    this.lastCulledFloor = null;
    this.fog.density = 0.00065;
    this.setPhase('menu');
    this.updateAdaptiveMusic();
  }

  public triggerRespawn(): void {
    if (this.phase !== 'playing') return;
    this.input.triggerRespawn();
  }

  public triggerResetCamera(): void {
    if (this.phase !== 'playing') return;
    this.input.triggerResetCamera();
  }

  public toggleFirstPerson(): void {
    if (this.phase !== 'playing') return;
    const fp = this.cameraCtrl.toggleFirstPerson();
    this.character.setFirstPersonHidden(fp);
    this.emitHud();
  }

  public toggleShiftLock(): void {
    if (this.phase !== 'playing') return;
    const locked = this.cameraCtrl.toggleShiftLock();
    this.audio.playShiftLock(locked);
    if (locked) {
      this.input.requestPointerLock();
    } else if (this.input.pointerLocked) {
      this.input.exitPointerLock();
    }
    this.emitHud();
  }

  public toggleDevFly(): void {
    if(this.world)return;
    if (!import.meta.env.DEV || this.phase !== 'playing') return;
    this.player.toggleDevFly();
    this.emitHud();
  }

  private setPhase(next: GamePhase): void {
    this.phase = next;
    this.callbacks.onPhaseChange(next);
    this.emitHud();
  }

  private readonly playerEvents: PlayerEvents = {
    onJump: (pos) => {
      this.audio.playJump();
      this.character.triggerJumpStretch();
      this.particles.emitJump(pos, '#bae6fd');
    },
    onLand: (pos, speed) => {
      this.audio.playLand(speed);
      this.character.triggerLandingSquash(speed);
      this.particles.emitLand(pos, '#e2e8f0');
    },
    onBounce: (pos) => {
      this.audio.playBounce();
      this.character.triggerJumpStretch();
      this.particles.emitBurst(pos, '#34d399', 18, 5.2, 5.5, 0.55, 1.1, 8.0);
    },
    onZoneEffect: (zone, pos) => {
      if (zone === 'electric') {
        this.audio.playSlap('thunder');
        this.particles.emitBurst(pos, '#38bdf8', 14, 4.6, 3.2, 0.45, 0.95, 5.0);
      } else if (zone === 'fire') {
        this.audio.playSlap('fire');
        this.character.triggerJumpStretch();
        this.particles.emitBurst(pos, '#f97316', 18, 5.0, 5.4, 0.58, 1.15, 6.0);
      } else if (zone === 'energy') {
        this.audio.playBounce();
        this.character.triggerJumpStretch();
        this.particles.emitBurst(pos, '#c084fc', 16, 4.8, 4.6, 0.55, 1.05, 5.0);
      }
    },
    onLadderStep: (pos) => {
      this.audio.playLadderStep();
      this.particles.emitBurst(pos, '#67e8f9', 3, 1.4, 0.6, 0.22, 0.55, 4.0);
    },
    onCollectCoin: (collider) => {
      // Strict duplicate prevention per run
      if (this.collectedCoinIds.has(collider.id)) return;
      this.collectedCoinIds.add(collider.id);
      this.coinsCollected += 1;
      const updatedWallet = addCoinsToWallet(1);
      this.walletCoins = updatedWallet.totalCoins;
      this.audio.playCoin(this.coinsCollected);
      this.particles.emitBurst(collider.position, '#ffc61a', 14, 4.6, 3.6, 0.58, 1.1, 6.0);
      this.callbacks.onCoinCollected?.(this.coinsCollected, this.walletCoins);
      this.emitHud();
    },
    onWallBump: () => {
      this.audio.playBump();
    },
    onFallRespawn: (deathPos, reason) => {
      this.particles.emitFall(deathPos);
      this.character.triggerHurtFlash();
      if (reason !== 'manual') {
        this.callbacks.onFallRecorded?.();
      }
      if (reason === 'hazard') {
        this.audio.playHazard();
        this.callbacks.onToast('hazard');
      } else if (reason === 'fall') {
        this.audio.playFall();
        this.callbacks.onToast('fall');
      } else {
        this.audio.playRespawn();
        this.callbacks.onToast('respawn');
      }
      this.cameraCtrl.resetBehind(this.player.facingYaw, this.player.position);
      this.emitHud();
    },
    onCheckpoint: (checkpointId, floorIndex, pos) => {
      this.audio.playCheckpoint();
      this.tower.markCheckpointActivated(checkpointId, floorIndex);
      this.particles.emitCheckpoint(pos, '#34d399');
      this.callbacks.onToast('checkpoint', floorIndex);
      this.callbacks.onCheckpointActivated?.(checkpointId, floorIndex);
      this.emitHud();
    },
    onVictory: (pos) => {
      // Strict single-completion guard so crossing the finish gate records once & only once per run
      if (this.runCompleted || this.phase === 'victory') return;
      this.runCompleted = true;
      this.victoryTime = 0;
      this.victoryBurstsRemaining = 2;
      this.victoryFireworkTimer = 0;

      this.input.exitPointerLock();
      this.audio.setMusicState('victory');
      this.audio.playVictory();
      this.particles.emitVictory(this._scratchVictoryBurst.set(0, VICTORY_Y + 3.2, 9.6));
      this.particles.emitBurst(pos, '#fde047', 24, 6.0, 5.2, 0.9, 1.35, 9.0);
      this.setPhase('victory');
      this.callbacks.onVictory({
        elapsedMs: this.runElapsedMs,
        falls: this.player.falls,
        coinsCollected: this.coinsCollected,
        totalCoinsInTower: this.tower.totalCoins,
        walletCoins: this.walletCoins,
        currentFloor: 10,
        highestFloor: 10,
        checkpointFloor: this.player.checkpointFloor,
        altitudeProgress: 1,
        mode: this.settings.gameMode,
        usedDevFly: this.player.usedDevFly,
      });
    },
  };

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    if (this.webglLost || document.hidden) return;

    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(MAX_FRAME_DT, Math.max(0.0001, rawDt));

    this.fpsSamples++;
    this.fpsTimer += rawDt;
    if (this.fpsTimer >= 0.5) {
      this.currentFps = Math.round(this.fpsSamples / this.fpsTimer);
      this.fpsSamples = 0;
      this.fpsTimer = 0;
    }

    // Intelligent Real-Time FPS Governor: auto-optimizes quality & bounded dynamic resolution!
    const perfAdj = this.perfGovernor.sample(rawDt, this.phase === 'playing');
    if (perfAdj && perfAdj.next !== this.settings.quality) {
      this.applySettings({ ...this.settings, quality: perfAdj.next });
      this.callbacks.onAutoQualityChange?.(
        perfAdj.next,
        perfAdj.reason,
        perfAdj.measuredFps
      );
    } else if (
      this.settings.autoOptimize &&
      Math.abs(this.perfGovernor.adaptiveResolutionScale - this.appliedResScale) >= 0.04
    ) {
      // Smoothly apply bounded dynamic resolution scaling (0.85..1.0) without touching models/lighting!
      const spec = getQualityProfileSpec(this.settings.quality);
      const dpr = window.devicePixelRatio || 1;
      const nextRes = this.perfGovernor.adaptiveResolutionScale;
      this.appliedResScale = nextRes;
      this.appliedPixelRatio = Math.max(0.75, Math.min(spec.maxPixelRatio, dpr) * nextRes);
      this.renderer.setPixelRatio(this.appliedPixelRatio);
      this.handleResize();
    }

    if (this.phase === 'menu') {
      const scaledDt = dt * this.menuMotionScale;
      this.menuOrbitTime += scaledDt;
      this.simTime += scaledDt;

      this.tower.updateDynamic(scaledDt, this.simTime);
      this.cameraCtrl.updateMenuOrbit(
        this.menuOrbitTime,
        this.camera,
        this.camera.aspect
      );

      this.character.update(
        dt,
        this.player.position,
        this.player.facingYaw,
        0,
        0,
        true,
        0
      );

      const rimA = this.menuOrbitTime * 0.35;
      this.showcaseRimLight.intensity = 3.2;
      this.showcaseRimLight.position.set(
        Math.cos(rimA) * 58,
        150 + Math.sin(this.menuOrbitTime * 0.45) * 60,
        Math.sin(rimA) * 58
      );
      this.showcaseRimLight.color.setHSL(
        (0.88 + Math.sin(this.menuOrbitTime * 0.25) * 0.08) % 1,
        0.9,
        0.58
      );

      this.sunLight.position.set(42, 240, 52);
      this.sunLight.target.position.set(0, 150, 0);
      this.sunLight.target.updateMatrixWorld();

      if (
        this.settings.quality !== 'low' &&
        this.settings.quality !== 'ultra-low' &&
        this.menuMotionScale > 0.5
      ) {
        this.menuParticleTimer += dt;
        if (this.menuParticleTimer > 0.48) {
          this.menuParticleTimer = 0;
          const a = Math.random() * Math.PI * 2;
          const r = 24 + Math.random() * 18;
          const py = 20 + Math.random() * (VICTORY_Y - 20);
          this._scratchMenuBurst.set(Math.cos(a) * r, py, Math.sin(a) * r);
          this.particles.emitBurst(
            this._scratchMenuBurst,
            MENU_SPARK_COLORS[Math.floor(Math.random() * MENU_SPARK_COLORS.length)],
            3,
            2.4,
            2.8,
            1.6,
            1.6,
            -0.5
          );
        }
      }

      this.fog.density += (0.00065 - this.fog.density) * Math.min(1, dt * 4);
      this.particles.update(dt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.phase === 'transitioning') {
      this.simTime += dt;
      this.tower.updateDynamic(dt, this.simTime);
      this.character.update(
        dt,
        this.player.position,
        this.player.facingYaw,
        0,
        0,
        true,
        0
      );

      this.fog.density += (0.0024 - this.fog.density) * Math.min(1, dt * 3.5);
      this.showcaseRimLight.intensity = Math.max(0, this.showcaseRimLight.intensity - dt * 3.2);

      const done = this.cameraCtrl.updateTransition(dt, this.camera);
      this.particles.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (done) {
        this.showcaseRimLight.intensity = 0;
        this.fog.density = 0.0024;
        this.input.clearTransient();
        this.lastFrameTime = performance.now();
        this.setPhase('playing');
      }
      return;
    }

    if (this.phase === 'playing') {
      this.showcaseRimLight.intensity = 0;
      const frameInput = this.input.consumeFrameState(dt);

      if(this.world){
        const wasInArena = arena([this.player.position.x, this.player.position.y, this.player.position.z]);
        this.world.tick(dt,this.player,frameInput,this.cameraCtrl.yaw,this.camera,this.cameraCtrl.shiftLock,this.playerEvents);
        const nowInArena = arena([this.player.position.x, this.player.position.y, this.player.position.z]);
        if(wasInArena!==nowInArena)this.cameraCtrl.resetBehind(nowInArena?-Math.PI/2:Math.PI/2,this.player.position);
        this.walletCoins=this.world.view.account?.coins??0;
        this.coinsCollected=this.world.view.account?.picked.length??0;
      }else{
      if (frameInput.respawnJustPressed) {
        this.player.respawnAtCheckpoint(
          this.settings.gameMode,
          'manual',
          this.playerEvents
        );
      }

      this.runElapsedMs += dt * 1000;
      this.physicsAccumulator += dt;

      let substeps = 0;
      this.jumpPending ||= frameInput.jumpJustPressed;
      while (this.physicsAccumulator >= PHYSICS_STEP && substeps < 8) {
        this._prevPlayerPos.copy(this.player.position);
        this.simTime += PHYSICS_STEP;
        this.tower.stepObstacles(this.simTime);
        // A render frame may contain zero physics steps on high refresh displays.
        frameInput.jumpJustPressed = this.jumpPending;
        this.jumpPending = false;

        this.player.step(
          PHYSICS_STEP,
          frameInput,
          this.cameraCtrl.yaw,
          this.tower.colliders,
          this.settings.gameMode,
          this.playerEvents
        );

        this.physicsAccumulator -= PHYSICS_STEP;
        substeps++;

        if ((this.phase as GamePhase) !== 'playing') break;
      }
      // Smooth sub-step visual interpolation prevents 120Hz/60Hz character & camera micro-judder!
      const interpAlpha = Math.max(0, Math.min(1, this.physicsAccumulator / PHYSICS_STEP));
      if (substeps > 0 && this._prevPlayerPos.distanceToSquared(this.player.position) < 9) {
        this._renderPlayerPos.lerpVectors(this._prevPlayerPos, this.player.position, interpAlpha);
      } else {
        this._renderPlayerPos.copy(this.player.position);
      }

      }
      const visualPos = this.world ? this.world.renderPosition : this._renderPlayerPos;
      // Vertical Floor Visibility Culling + Panoramic Exterior Sky Realm when flying outside the Tower!
      const exteriorView =
        Math.hypot(this.player.position.x, this.player.position.z) > 19.2 ||
        this.player.position.y > VICTORY_Y + 24;
      if (this.lastCulledFloor !== this.player.currentFloor || this.lastExteriorView !== exteriorView) {
        this.lastCulledFloor = this.player.currentFloor;
        this.lastExteriorView = exteriorView;
        this.tower.setVisibleFloorRange(this.player.currentFloor, exteriorView);
      }

      if (!this.world) this.tower.updateEffects(dt,this.simTime);
      if (!this.world && this.player.highestFloor > this.lastReportedFloor) {
        this.lastReportedFloor = this.player.highestFloor;
        this.callbacks.onFloorReached?.(this.player.highestFloor);
      }

      this.cameraCtrl.update(
        dt,
        this.camera,
        visualPos,
        this.player.facingYaw,
        frameInput,
        this.cameraCandidates
      );

      this.character.setFirstPersonHidden(this.cameraCtrl.isFirstPerson);
      if ((this.cameraCtrl.isFirstPerson || this.cameraCtrl.shiftLock) && !this.player.isClimbing) {
        this.player.facingYaw = this.cameraCtrl.yaw;
      }

      const localOnlineAvatar = this.world?.view.frame?.players.find(
        (p) => p.id === this.world?.view.frame?.id
      );
      const isRidingCarpet = this.world
        ? this.world.localFlying
        : false;
      const localShocked = Math.max(this.world?.localShocked ?? 0, localOnlineAvatar?.shocked ?? 0);
      const localRagdoll = Math.max(this.world?.localRagdoll ?? 0, localOnlineAvatar?.ragdoll ?? 0);

      const horizSpeed = Math.hypot(this.player.velocity.x, this.player.velocity.z);
      // Natural walking & running footsteps synced to real player ground stride!
      if (
        this.player.grounded &&
        !this.player.isClimbing &&
        !this.player.devFlyMode &&
        !isRidingCarpet &&
        horizSpeed > 1.4
      ) {
        this.stepDistAccum += horizSpeed * dt;
        const strideLen = this.player.isSprinting ? 2.65 : 2.2;
        if (this.stepDistAccum >= strideLen) {
          this.stepDistAccum = 0;
          this.audio.playFootstep(this.player.isSprinting);
        }
      } else {
        this.stepDistAccum = 0;
      }

      // Smoothly transition 7-state adaptive soundtrack (Menu -> Lobby -> Gameplay -> Final Floor -> Slap Zone -> Shop -> Victory)
      this.updateAdaptiveMusic();

      this.character.update(
        dt,
        visualPos,
        this.player.facingYaw,
        horizSpeed,
        this.player.velocity.y,
        this.player.grounded,
        this.player.groundBelowY,
        this.player.isClimbing,
        this.player.climbSpeed,
        this.player.isSprinting,
        this.player.devFlyMode,
        isRidingCarpet,
        localShocked,
        localRagdoll
      );

      this.world?.draw(dt,this.character,this.camera);
      const py = this.player.position.y;
      const snappedPy = Math.round(py / 1.5) * 1.5;
      const inSlapRoom = arena([this.player.position.x, py, this.player.position.z]);
      const lightX = inSlapRoom ? -62 : this.player.position.x;
      const lightZ = inSlapRoom ? 0 : this.player.position.z;
      this.sunLight.position.set(lightX + 16, snappedPy + 32, lightZ + 14);
      this.sunLight.target.position.set(lightX, snappedPy, lightZ);
      this.sunLight.target.updateMatrixWorld();
      this.playerLight.position.set(
        this.player.position.x,
        py + 2.4,
        this.player.position.z
      );
    } else if (this.phase === 'victory') {
      this.simTime += dt;
      this.victoryTime += dt;
      this.tower.updateDynamic(dt, this.simTime);

      // Stand heroically right in front of the golden Finish Gate Arch & play Victory Celebration!
      this._scratchCelebratePos.set(
        Math.max(-2.2, Math.min(2.2, this.player.position.x)),
        VICTORY_Y + 0.3,
        8.2
      );
      this.character.updateVictory(dt, this._scratchCelebratePos, Math.PI, this.victoryTime);

      // Smooth front-facing victory hero shot framing character + Finish Gate Arch + Star + Flags!
      const sway = Math.sin(this.victoryTime * 0.55) * 2.4;
      this._scratchVictoryCam.set(sway, VICTORY_Y + 3.65, 1.8);
      this.camera.position.lerp(this._scratchVictoryCam, Math.min(1, dt * 3.2));
      this.camera.lookAt(0, VICTORY_Y + 3.0, 10.2);

      // Keep sunlight centered over the Victory Sanctuary for clean shadows
      this.sunLight.position.set(14, VICTORY_Y + 28, -8);
      this.sunLight.target.position.set(0, VICTORY_Y + 2, 10);
      this.sunLight.target.updateMatrixWorld();

      // Short, tasteful celebratory bursts (2 additional bursts, never endless spam)
      if (this.victoryBurstsRemaining > 0) {
        this.victoryFireworkTimer += dt;
        if (this.victoryFireworkTimer >= 0.85) {
          this.victoryFireworkTimer = 0;
          this.victoryBurstsRemaining--;
          const sideX = this.victoryBurstsRemaining === 1 ? -3.2 : 3.2;
          this._scratchFireworkPos.set(sideX, VICTORY_Y + 4.4, 9.8);
          this.particles.emitVictory(this._scratchFireworkPos);
        }
      }
    }

    this.particles.update(dt);
    // Refresh shadow map at profile cadence (30Hz High / 20Hz Balanced) — cuts GPU shadow cost 50-67%!
    if (this.renderer.shadowMap.enabled && !this.renderer.shadowMap.autoUpdate) {
      this.shadowFrameCounter = (this.shadowFrameCounter + 1) % Math.max(1, this.shadowUpdateStride);
      if (this.shadowFrameCounter === 0) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
    this.renderer.render(this.scene, this.camera);

    // Throttle React HUD updates (8Hz Solo / 4Hz Online) to eliminate main-thread reconciliation spikes!
    this.hudEmitTimer += dt;
    const hudInterval = this.world ? 0.25 : 0.125;
    if (this.hudEmitTimer >= hudInterval) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  };

  private emitHud(): void {
    const progress = Math.max(
      0,
      Math.min(1, this.player.position.y / VICTORY_Y)
    );
    this.callbacks.onHudUpdate({
      phase: this.phase,
      elapsedMs: this.runElapsedMs,
      falls: this.player.falls,
      coinsCollected: this.coinsCollected,
      totalCoinsInTower: this.tower.totalCoins,
      walletCoins: this.walletCoins,
      currentFloor: this.player.currentFloor,
      highestFloor: this.player.highestFloor,
      checkpointFloor: this.player.checkpointFloor,
      altitudeProgress: progress,
      fps: this.currentFps,
      isSprinting: this.player.isSprinting,
      isGrounded: this.player.grounded,
      isClimbing: this.player.isClimbing,
      isFirstPerson: this.cameraCtrl.isFirstPerson,
      shiftLock: this.cameraCtrl.shiftLock,
      pointerLocked: this.input.pointerLocked,
      webglLost: this.webglLost,
      devFlyActive: false,
    });
  }

  private handleResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleVisibilityChange = (): void => {
    if (!document.hidden) {
      this.lastFrameTime = performance.now();
      this.physicsAccumulator = 0;
      this.perfGovernor.resetWarmup(3.0);
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.webglLost = true;
    this.emitHud();
  };

  private handleContextRestored = (): void => {
    this.webglLost = false;
    this.lastFrameTime = performance.now();
    this.emitHud();
  };

  private handleCanvasPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing' || !this.world || this.world.blocked) return;
    if (this.world.localEquipped !== 'taser') return;
    this.tapDownInfo = { x: e.clientX, y: e.clientY, time: performance.now(), id: e.pointerId };
  };

  private handleCanvasPointerUp = (e: PointerEvent): void => {
    const start = this.tapDownInfo;
    this.tapDownInfo = null;
    if (!start || start.id !== e.pointerId) return;
    if (this.phase !== 'playing' || !this.world || this.world.blocked) return;
    if (this.world.localEquipped !== 'taser') return;
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    const elapsed = performance.now() - start.time;
    // Short tap/click on a player's 3D body zaps them directly (mobile touch & desktop!)
    if (moved < 20 && elapsed < 360) {
      const hitId = this.world.pickRemotePlayer(
        e.clientX,
        e.clientY,
        this.camera,
        this.renderer.domElement
      );
      if (hitId) {
        this.world.use(hitId);
      }
    }
  };

  public dispose(): void {
    this.world?.dispose();
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handleCanvasPointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.input.detach();
    this.audio.dispose();
    this.sunLight.shadow.map?.dispose();
    this.cachedEnvironment?.dispose();
    this.particles.dispose();
    this.character.dispose();
    this.tower.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
