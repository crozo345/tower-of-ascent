import * as THREE from 'three';
import type { Collider, GameMode, InputState } from '../types/game';
import {
  AIR_ACCEL,
  AIR_DRAG,
  CHECKPOINT_FALL_DROP,
  COYOTE_TIME,
  FLOOR_HEIGHT,
  GRAVITY,
  GROUND_ACCEL,
  GROUND_FRICTION,
  JUMP_BUFFER_TIME,
  JUMP_VELOCITY,
  KILL_PLANE_Y,
  MAX_FALL_SPEED,
  SPRINT_SPEED,
  TOTAL_FLOORS,
  WALK_SPEED,
} from './constants';
import {
  applyPlatformCarry,
  findGroundBelow,
  resolvePlayerCollisions,
} from './Physics';

export interface PlayerEvents {
  onJump: (pos: THREE.Vector3) => void;
  onLand: (pos: THREE.Vector3, impactSpeed: number) => void;
  onBounce: (pos: THREE.Vector3) => void;
  onLadderStep: (pos: THREE.Vector3) => void;
  onCollectCoin: (collider: Collider) => void;
  onWallBump: () => void;
  onFallRespawn: (pos: THREE.Vector3, reason: 'fall' | 'hazard' | 'manual') => void;
  onCheckpoint: (checkpointId: number, floorIndex: number, pos: THREE.Vector3) => void;
  onVictory: (pos: THREE.Vector3) => void;
  onZoneEffect?: (zone: 'electric' | 'fire' | 'energy', pos: THREE.Vector3) => void;
}

const _wishDir = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _carryDelta = new THREE.Vector3();

const LADDER_CLIMB_UP_SPEED = 6.2;
const LADDER_CLIMB_DOWN_SPEED = 5.2;

/**
 * High-precision Obby Player Controller.
 * Supports crisp ground/air movement, momentum inheritance from moving platforms,
 * climbable ladders with smooth top-mantle, bounce pads, collectible stars,
 * coyote time, jump buffering, and fair fall/hazard respawn.
 */
export class PlayerController {
  public readonly position = new THREE.Vector3(0, 0.5, 6);
  public readonly velocity = new THREE.Vector3(0, 0, 0);
  public facingYaw = Math.PI;

  public grounded = false;
  public isSprinting = false;
  public isClimbing = false;
  public climbSpeed = 0;
  public speedMultiplier = 1.0;
  public isCarpetFlying = false;
  public devFlyMode = false;
  public usedDevFly = false;
  public groundCollider: Collider | null = null;
  public activeLadder: Collider | null = null;
  public groundBelowY: number | null = 0;

  public currentFloor = 0;
  public highestFloor = 0;
  public checkpointFloor = 0;
  public highestCheckpointId = 0;
  public falls = 0;

  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private jumpLockActive = false;
  private bumpCooldown = 0;
  private respawnInvulnTimer = 0;
  private ladderCooldown = 0;
  private bounceCooldown = 0;
  private ladderSoundAccum = 0;
  private fireStandTimer = 0;
  private electricSurgeTimer = 0;
  private zoneCueCooldown = 0;
  private lastZoneColliderId = '';
  private readonly platformVel = new THREE.Vector3();

  private readonly startSpawn = new THREE.Vector3(0, 0.55, 6.5);
  private startYaw = Math.PI;
  private readonly checkpointSpawn = new THREE.Vector3(0, 0.55, 6.5);
  private checkpointYaw = Math.PI;

  public setInitialSpawn(pos: THREE.Vector3, yaw: number): void {
    this.startSpawn.copy(pos);
    this.startYaw = yaw;
    this.resetRun();
  }

  public resetRun(): void {
    this.position.copy(this.startSpawn);
    this.velocity.set(0, 0, 0);
    this.platformVel.set(0, 0, 0);
    this.facingYaw = this.startYaw;
    this.checkpointSpawn.copy(this.startSpawn);
    this.checkpointYaw = this.startYaw;
    this.grounded = false;
    this.isClimbing = false;
    this.climbSpeed = 0;
    this.groundCollider = null;
    this.activeLadder = null;
    this.currentFloor = 0;
    this.highestFloor = 0;
    this.checkpointFloor = 0;
    this.highestCheckpointId = 0;
    this.falls = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpLockActive = false;
    this.respawnInvulnTimer = 0.25;
    this.ladderCooldown = 0;
    this.bounceCooldown = 0;
    this.fireStandTimer = 0;
    this.electricSurgeTimer = 0;
    this.zoneCueCooldown = 0;
    this.lastZoneColliderId = '';
    this.devFlyMode = false;
    this.usedDevFly = false;
  }

  /**
   * Temporary Developer-Only Fly Mode toggle (strictly disabled in production builds).
   */
  public toggleDevFly(): boolean {
    if (!import.meta.env.DEV) return false;
    this.devFlyMode = !this.devFlyMode;
    this.velocity.set(0, 0, 0);
    if (this.devFlyMode) {
      this.usedDevFly = true;
      this.grounded = false;
      this.groundCollider = null;
      this.isClimbing = false;
      this.activeLadder = null;
      this.climbSpeed = 0;
    }
    return this.devFlyMode;
  }

  public respawnAtCheckpoint(
    mode: GameMode,
    reason: 'fall' | 'hazard' | 'manual',
    events: PlayerEvents
  ): void {
    const deathPos = this.position.clone();
    if (reason !== 'manual') {
      this.falls += 1;
    }

    if (mode === 'classic') {
      this.position.copy(this.startSpawn);
      this.facingYaw = this.startYaw;
    } else {
      this.position.copy(this.checkpointSpawn);
      this.facingYaw = this.checkpointYaw;
    }

    this.velocity.set(0, 0, 0);
    this.platformVel.set(0, 0, 0);
    this.grounded = false;
    this.isClimbing = false;
    this.climbSpeed = 0;
    this.groundCollider = null;
    this.activeLadder = null;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.respawnInvulnTimer = 0.4;
    this.ladderCooldown = 0.25;

    events.onFallRespawn(deathPos, reason);
  }

  public step(
    dt: number,
    input: InputState,
    cameraYaw: number,
    colliders: Collider[],
    mode: GameMode,
    events: PlayerEvents
  ): void {
    if (this.bumpCooldown > 0) this.bumpCooldown -= dt;
    if (this.respawnInvulnTimer > 0) this.respawnInvulnTimer -= dt;
    if (this.ladderCooldown > 0) this.ladderCooldown -= dt;
    if (this.bounceCooldown > 0) this.bounceCooldown -= dt;

    // 1. Carry player with moving/rotating platform & record its velocity for natural jump momentum!
    this.platformVel.set(0, 0, 0);
    if (this.grounded && this.groundCollider && !this.isClimbing) {
      const deltaYaw = applyPlatformCarry(
        this.position,
        this.groundCollider,
        _carryDelta
      );
      if (dt > 1e-6) {
        this.platformVel.copy(_carryDelta).divideScalar(dt);
      }
      if (Math.abs(deltaYaw) > 1e-6) {
        this.facingYaw += deltaYaw;
      }
    }

    // 2. Jump buffering
    if (input.jumpJustPressed) {
      this.jumpBufferTimer = JUMP_BUFFER_TIME;
    } else if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }
    if (!input.jumpPressed) {
      this.jumpLockActive = false;
    }

    // 3. Camera-relative movement basis
    _forward.set(Math.sin(cameraYaw), 0, Math.cos(cameraYaw));
    _right.set(-Math.cos(cameraYaw), 0, Math.sin(cameraYaw));
    _wishDir
      .set(0, 0, 0)
      .addScaledVector(_forward, input.moveZ)
      .addScaledVector(_right, input.moveX);

    let jumpedThisStep = false;

    // =========================================================================
    // TEMPORARY DEVELOPER-ONLY FLY MODE (Stripped in Production Builds)
    // =========================================================================
    if (import.meta.env?.DEV && this.devFlyMode) {
      this.grounded = false;
      this.groundCollider = null;
      this.isClimbing = false;
      this.activeLadder = null;
      this.isSprinting = input.sprint;

      const flySpeed = input.sprint ? 36.0 : 18.0;
      const wishMag = _wishDir.length();
      if (wishMag > 0.01) {
        _wishDir.divideScalar(wishMag);
        const clamped = Math.min(1, wishMag);
        this.velocity.x = _wishDir.x * flySpeed * clamped;
        this.velocity.z = _wishDir.z * flySpeed * clamped;
        const targetYaw = Math.atan2(_wishDir.x, _wishDir.z);
        let yawDiff = targetYaw - this.facingYaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        this.facingYaw += yawDiff * Math.min(1, 14 * dt);
      } else {
        this.velocity.x *= Math.exp(-12 * dt);
        this.velocity.z *= Math.exp(-12 * dt);
      }

      let vy = 0;
      if (input.jumpPressed) vy += flySpeed;
      if (input.flyDownPressed) vy -= flySpeed;
      this.velocity.y = vy;

      this.position.addScaledVector(this.velocity, dt);

      // Keep inside tower shaft horizontally & safe vertical range
      const rSq = this.position.x * this.position.x + this.position.z * this.position.z;
      const maxR = 19.0;
      if (rSq > maxR * maxR) {
        const inv = maxR / Math.sqrt(rSq);
        this.position.x *= inv;
        this.position.z *= inv;
      }
      this.position.y = Math.max(0.2, Math.min(345, this.position.y));

      const computedFloor = Math.max(
        0,
        Math.min(TOTAL_FLOORS, Math.floor((this.position.y + 0.5) / FLOOR_HEIGHT) + 1)
      );
      this.currentFloor = this.position.y < 1.2 ? 0 : computedFloor;
      if (this.currentFloor > this.highestFloor) {
        this.highestFloor = this.currentFloor;
      }
      this.groundBelowY = findGroundBelow(
        this.position.x,
        this.position.y,
        this.position.z,
        colliders,
        24
      );
      return;
    }

    // =========================================================================
    // LADDER CLIMBING MODE
    // =========================================================================
    if (this.isClimbing && this.activeLadder) {
      this.grounded = false;
      this.isSprinting = false;
      const ladder = this.activeLadder;

      // Smoothly turn character to face the ladder rungs
      if (typeof ladder.climbFacingYaw === 'number') {
        let diff = ladder.climbFacingYaw - this.facingYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.facingYaw += diff * Math.min(1, 16 * dt);
      }

      // Pressing Jump dismounts cleanly with an upward+backward hop
      if (this.jumpBufferTimer > 0 && !this.jumpLockActive) {
        this.isClimbing = false;
        this.activeLadder = null;
        this.ladderCooldown = 0.28;
        this.velocity.y = JUMP_VELOCITY * 0.92;
        this.jumpBufferTimer = 0;
        this.jumpLockActive = true;
        jumpedThisStep = true;
        events.onJump(this.position.clone());
      } else {
        // Climb up with W / Joystick Up, climb down with S / Joystick Down
        const climbInput = input.moveZ;
        const speed =
          climbInput >= 0
            ? climbInput * LADDER_CLIMB_UP_SPEED
            : climbInput * LADDER_CLIMB_DOWN_SPEED;
        this.climbSpeed = speed;
        this.velocity.set(
          _right.x * input.moveX * 3.2,
          speed,
          _right.z * input.moveX * 3.2
        );

        // Rhythmic rung sound ticks while climbing
        if (Math.abs(speed) > 0.6) {
          this.ladderSoundAccum += Math.abs(speed) * dt;
          if (this.ladderSoundAccum >= 1.15) {
            this.ladderSoundAccum = 0;
            events.onLadderStep(this.position.clone());
          }
        }

        // Check smooth top-of-ladder mantle boost so player effortlessly steps onto the upper platform!
        const topY =
          ladder.ladderTopY ??
          ladder.position.y + (ladder.halfExtents?.y ?? 2);
        if (this.position.y >= topY - 0.35 && climbInput > 0.1) {
          this.isClimbing = false;
          this.activeLadder = null;
          this.ladderCooldown = 0.32;
          this.climbSpeed = 0;
          // Mantle cleanly up & forward onto upper ledge
          const fYaw = ladder.climbFacingYaw ?? this.facingYaw;
          this.position.y = Math.max(this.position.y, topY + 0.04);
          this.velocity.set(
            Math.sin(fYaw) * 4.6,
            4.8,
            Math.cos(fYaw) * 4.6
          );
          jumpedThisStep = true;
        }
      }
    } else {
      // =======================================================================
      // NORMAL GROUND / AIR LOCOMOTION
      // =======================================================================
      this.climbSpeed = 0;

      if (this.zoneCueCooldown > 0) this.zoneCueCooldown = Math.max(0, this.zoneCueCooldown - dt);
      if (this.electricSurgeTimer > 0) this.electricSurgeTimer = Math.max(0, this.electricSurgeTimer - dt);

      // Special Parkour Zone Effects (Electric surge speed, Fire burning heat-hop, Energy kinetic boost!)
      const activeZone = this.grounded ? this.groundCollider?.zoneEffect : undefined;
      if (activeZone === 'electric') {
        this.electricSurgeTimer = 0.72;
        if (this.groundCollider && this.groundCollider.id !== this.lastZoneColliderId) {
          this.lastZoneColliderId = this.groundCollider.id;
          if (this.zoneCueCooldown <= 0) {
            this.zoneCueCooldown = 0.9;
            events.onZoneEffect?.('electric', this.position.clone());
          }
        }
      } else if (activeZone === 'fire') {
        // Burning Fire Zone platform: standing continuously > 1.65s triggers a fiery heat-hop!
        this.fireStandTimer += dt;
        if (this.fireStandTimer >= 1.65) {
          this.fireStandTimer = 0;
          this.velocity.y = 11.4;
          this.grounded = false;
          this.groundCollider = null;
          this.coyoteTimer = 0;
          events.onZoneEffect?.('fire', this.position.clone());
        }
      } else {
        this.fireStandTimer = Math.max(0, this.fireStandTimer - dt * 2.5);
        if (!activeZone) this.lastZoneColliderId = '';
      }

      if (this.grounded) {
        this.coyoteTimer = COYOTE_TIME;
      } else if (this.coyoteTimer > 0) {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      const wishMag = _wishDir.length();
      if (wishMag > 0.01) {
        _wishDir.divideScalar(wishMag);
        const clampedMag = Math.min(1, wishMag);
        this.isSprinting = input.sprint && clampedMag > 0.2;
        const zoneSpeedMult = this.electricSurgeTimer > 0 ? 1.14 : 1.0;
        const targetSpeed =
          (this.isSprinting ? SPRINT_SPEED : WALK_SPEED) *
          zoneSpeedMult *
          this.speedMultiplier *
          clampedMag;

        const accel = this.grounded ? GROUND_ACCEL : AIR_ACCEL;
        const targetVx = _wishDir.x * targetSpeed;
        const targetVz = _wishDir.z * targetSpeed;

        const dvx = targetVx - this.velocity.x;
        const dvz = targetVz - this.velocity.z;
        const dvLen = Math.hypot(dvx, dvz);
        const maxDelta = accel * dt;

        if (dvLen <= maxDelta) {
          this.velocity.x = targetVx;
          this.velocity.z = targetVz;
        } else if (dvLen > 1e-6) {
          this.velocity.x += (dvx / dvLen) * maxDelta;
          this.velocity.z += (dvz / dvLen) * maxDelta;
        }

        const targetYaw = Math.atan2(_wishDir.x, _wishDir.z);
        let yawDiff = targetYaw - this.facingYaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        const turnRate = this.grounded ? 16 : 9;
        this.facingYaw += yawDiff * Math.min(1, turnRate * dt);
      } else {
        this.isSprinting = false;
        const damping = this.grounded ? GROUND_FRICTION : AIR_DRAG;
        const factor = Math.exp(-damping * dt);
        this.velocity.x *= factor;
        this.velocity.z *= factor;
        if (Math.hypot(this.velocity.x, this.velocity.z) < 0.04) {
          this.velocity.x = 0;
          this.velocity.z = 0;
        }
      }

      // Execute jump (strictly no double-jump or mid-air jump; Energy Zone grants +16% kinetic jump boost!)
      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && !this.jumpLockActive) {
        const isEnergyPad = this.groundCollider?.zoneEffect === 'energy';
        this.velocity.y = isEnergyPad ? JUMP_VELOCITY * 1.16 : JUMP_VELOCITY;
        // Inherit smooth fraction of moving platform momentum when jumping off
        this.velocity.x += this.platformVel.x * 0.45;
        this.velocity.z += this.platformVel.z * 0.45;
        this.grounded = false;
        this.groundCollider = null;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.jumpLockActive = true;
        jumpedThisStep = true;
        events.onJump(this.position.clone());
        if (isEnergyPad) {
          events.onZoneEffect?.('energy', this.position.clone());
        }
      }

      // Gravity
      if (!this.grounded) {
        this.velocity.y = Math.max(
          -MAX_FALL_SPEED,
          this.velocity.y - GRAVITY * dt
        );
      }
    }

    // Integrate position
    const prevGrounded = this.grounded;
    const preImpactVy = this.velocity.y;
    this.position.addScaledVector(this.velocity, dt);

    // Resolve all collisions
    const collision = resolvePlayerCollisions(
      this.position,
      this.velocity,
      colliders,
      jumpedThisStep || this.velocity.y > 0.2,
      this.isClimbing,
      this.isCarpetFlying
    );

    // Update Ladder Attachment / Detachment
    if (this.isClimbing) {
      if (!collision.hitLadder || (collision.grounded && input.moveZ < -0.1)) {
        this.isClimbing = false;
        this.activeLadder = null;
        this.climbSpeed = 0;
      } else {
        this.activeLadder = collision.hitLadder;
      }
    } else if (
      collision.hitLadder &&
      this.ladderCooldown <= 0 &&
      (input.moveZ > 0.15 || !this.grounded)
    ) {
      // Grab the ladder cleanly!
      const topY =
        collision.hitLadder.ladderTopY ??
        collision.hitLadder.position.y + (collision.hitLadder.halfExtents?.y ?? 2);
      if (this.position.y < topY - 0.4) {
        this.isClimbing = true;
        this.activeLadder = collision.hitLadder;
        this.grounded = false;
        this.groundCollider = null;
        this.velocity.set(0, 0, 0);
        this.ladderSoundAccum = 0.6;
      }
    }

    if (!this.isClimbing) {
      this.grounded = collision.grounded;
      this.groundCollider = collision.groundCollider;

      if (!prevGrounded && this.grounded && preImpactVy < -4.0 && !collision.hitBounce) {
        events.onLand(this.position.clone(), Math.abs(preImpactVy));
      }

      if (collision.wallHit && this.bumpCooldown <= 0 && !this.grounded) {
        this.bumpCooldown = 0.28;
        events.onWallBump();
      }
    }

    // Bounce Pad Super-Launch!
    if (collision.hitBounce && this.bounceCooldown <= 0) {
      const launchVel = collision.hitBounce.bounceVelocity ?? 20.5;
      this.velocity.y = launchVel;
      this.grounded = false;
      this.groundCollider = null;
      this.coyoteTimer = 0;
      this.bounceCooldown = 0.22;
      events.onBounce(this.position.clone());
    }

    // Collectible 3D Golden Coin Pickup (strict single-collection per run!)
    if (collision.hitCollectible && !collision.hitCollectible.collected) {
      collision.hitCollectible.collected = true;
      collision.hitCollectible.active = false;
      if (collision.hitCollectible.mesh) {
        collision.hitCollectible.mesh.visible = false;
      }
      events.onCollectCoin(collision.hitCollectible);
    }

    // Victory Trigger
    if (collision.hitVictory) {
      events.onVictory(this.position.clone());
      return;
    }

    // Hazard Trigger
    if (collision.hitHazard && this.respawnInvulnTimer <= 0) {
      this.respawnAtCheckpoint(mode, 'hazard', events);
      return;
    }

    // Checkpoint Trigger (monotonic checkpointId so mid-floor & entry checkpoints save cleanly without resetting timer!)
    if (mode === 'checkpoint' && collision.hitCheckpoint) {
      const cp = collision.hitCheckpoint;
      const cpId = cp.checkpointId ?? cp.floorIndex;
      if (cpId > this.highestCheckpointId) {
        this.highestCheckpointId = cpId;
        this.checkpointFloor = Math.max(this.checkpointFloor, cp.floorIndex);
        if (cp.spawnPoint) {
          this.checkpointSpawn.copy(cp.spawnPoint);
        } else {
          this.checkpointSpawn.set(cp.position.x, cp.position.y + 0.65, cp.position.z);
        }
        if (typeof cp.spawnYaw === 'number') {
          this.checkpointYaw = cp.spawnYaw;
        }
        events.onCheckpoint(cpId, cp.floorIndex, this.checkpointSpawn.clone());
      }
    }

    // Track current & highest floor
    const computedFloor = Math.max(
      0,
      Math.min(TOTAL_FLOORS, Math.floor((this.position.y + 0.5) / FLOOR_HEIGHT) + 1)
    );
    this.currentFloor = this.position.y < 1.2 ? 0 : computedFloor;
    if (this.currentFloor > this.highestFloor) {
      this.highestFloor = this.currentFloor;
    }

    // Fall Detection
    const fellIntoVoid = this.position.y < KILL_PLANE_Y;
    const fellBelowCheckpoint =
      mode === 'checkpoint' &&
      this.checkpointFloor > 0 &&
      this.position.y < this.checkpointSpawn.y - CHECKPOINT_FALL_DROP;

    if ((fellIntoVoid || fellBelowCheckpoint) && this.respawnInvulnTimer <= 0) {
      this.respawnAtCheckpoint(mode, 'fall', events);
      return;
    }

    // Landing shadow below feet
    this.groundBelowY = this.grounded
      ? this.position.y
      : findGroundBelow(
          this.position.x,
          this.position.y,
          this.position.z,
          colliders,
          16
        );
  }
}
