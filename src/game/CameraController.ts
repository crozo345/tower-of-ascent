import * as THREE from 'three';
import type { Collider, InputState } from '../types/game';
import { inElectricSkyZone, inFireSlapZone, inTowerSkyWindow } from '../social/protocol';
import { TOWER_RADIUS, TOWER_SIDES, VICTORY_Y } from './constants';

const _target = new THREE.Vector3();
const _desiredPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _invQuat = new THREE.Quaternion();
const _localPt = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _arcMid = new THREE.Vector3();
const _p01 = new THREE.Vector3();
const _p12 = new THREE.Vector3();
const _nearbyCamColliders: Collider[] = [];

const CAMERA_SHAFT_LIMIT =
  TOWER_RADIUS * Math.cos(Math.PI / TOWER_SIDES) - 0.65;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Professional Third-Person & First-Person Camera Controller.
 * - Mouse wheel zoom or Mobile pinch/toggle transitions seamlessly into First-Person (distance = 0)
 *   and back out to Third-Person!
 * - Full vertical look pitch (-82° straight UP to +80° DOWN) so players can look straight up
 *   the entire 10-floor parkour shaft from ANY position in both 1P and 3P!
 * - Full-tower Exterior Cinematic Orbit + smooth curved START swoop transition.
 */
export class CameraController {
  public yaw = 0;
  public pitch = 0.34; // Positive looks down, Negative looks UP (-1.44 = straight up!)
  public distance = 8.4;
  public isFirstPerson = false;
  public shiftLock = false;
  private shoulderOffset = 0;

  private readonly minPitch = -1.44; // -82.5° looking almost straight UP the tower!
  private readonly maxPitch = 1.40; // +80° looking sharply down at narrow beams!
  private readonly minDistance = 0.0;
  private readonly maxDistance = 14.0;
  private savedThirdPersonDist = 8.4;

  private readonly currentPos = new THREE.Vector3(0, 6, -9);
  private readonly currentLookAt = new THREE.Vector3(0, 2, 0);

  // Transition state (Cinematic Orbit -> Player Third-Person)
  private readonly transStartPos = new THREE.Vector3();
  private readonly transStartLook = new THREE.Vector3();
  private readonly transEndPos = new THREE.Vector3();
  private readonly transEndLook = new THREE.Vector3();
  private transElapsed = 0;
  private readonly transDuration = 1.55;

  private sensitivity = 1.0;
  private invertY = false;
  private initialized = false;

  public configure(sensitivity: number, invertY: boolean): void {
    this.sensitivity = sensitivity;
    this.invertY = invertY;
  }

  public toggleShiftLock(): boolean {
    this.shiftLock = !this.shiftLock;
    return this.shiftLock;
  }

  public toggleFirstPerson(): boolean {
    if (this.isFirstPerson) {
      this.isFirstPerson = false;
      this.distance = Math.max(4.5, this.savedThirdPersonDist);
    } else {
      this.savedThirdPersonDist = Math.max(4.5, this.distance);
      this.distance = 0;
      this.isFirstPerson = true;
    }
    return this.isFirstPerson;
  }

  public setThirdPersonDefault(): void {
    this.isFirstPerson = false;
    this.distance = 8.4;
  }

  public resetBehind(facingYaw: number, playerPos?: THREE.Vector3): void {
    this.yaw = facingYaw;
    this.pitch = this.isFirstPerson ? 0.05 : 0.34;
    if (playerPos) {
      this.snapTo(playerPos);
    }
  }

  public snapTo(playerPos: THREE.Vector3): void {
    if (this.isFirstPerson) {
      this.currentPos.set(playerPos.x, playerPos.y + 1.56, playerPos.z);
      this.computeFirstPersonLook(this.currentPos, this.currentLookAt);
    } else {
      _target.set(playerPos.x, playerPos.y + 1.55, playerPos.z);
      this.computeDesiredPosition(_target, this.distance, _desiredPos);
      this.currentPos.copy(_desiredPos);
      this.currentLookAt.copy(_target);
    }
    this.initialized = true;
  }

  public startTransitionToPlayer(
    camera: THREE.PerspectiveCamera,
    playerPos: THREE.Vector3,
    playerFacingYaw: number
  ): void {
    this.isFirstPerson = false;
    this.distance = 8.4;
    this.transStartPos.copy(camera.position);
    this.transStartLook.copy(this.currentLookAt);

    this.yaw = playerFacingYaw;
    this.pitch = 0.34;
    this.transEndLook.set(playerPos.x, playerPos.y + 1.55, playerPos.z);
    this.computeDesiredPosition(this.transEndLook, this.distance, this.transEndPos);
    this.transElapsed = 0;
  }

  public updateTransition(dt: number, camera: THREE.PerspectiveCamera): boolean {
    this.transElapsed = Math.min(this.transDuration, this.transElapsed + dt);
    const rawT = this.transElapsed / this.transDuration;
    const t = easeInOutCubic(rawT);

    _arcMid
      .addVectors(this.transStartPos, this.transEndPos)
      .multiplyScalar(0.5);
    _arcMid.y = Math.max(24, _arcMid.y * 0.55 + 14);

    _p01.lerpVectors(this.transStartPos, _arcMid, t);
    _p12.lerpVectors(_arcMid, this.transEndPos, t);
    this.currentPos.lerpVectors(_p01, _p12, t);
    this.currentLookAt.lerpVectors(this.transStartLook, this.transEndLook, t);

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLookAt);
    this.initialized = true;

    return rawT >= 1;
  }

  public updateMenuOrbit(
    orbitTime: number,
    camera: THREE.PerspectiveCamera,
    aspect: number
  ): void {
    const angle = Math.PI / 2 + Math.sin(orbitTime * .086) * .18;
    const narrowFactor = aspect < .9 ? 1.15 : 1;
    // Framed gracefully around the full 320u 10-floor commercial tower from base pedestal to summit!
    const radius = (431 + Math.sin(orbitTime * .16) * 6) * narrowFactor;

    const camY = 216 + Math.sin(orbitTime * .16) * 12;
    const camX = Math.cos(angle) * radius;
    const camZ = Math.sin(angle) * radius;

    const lookY = VICTORY_Y * .585 + (aspect < .9 ? 50 : 0);
    _target.set(0, lookY, 0);

    if (aspect >= .9) {
      _dir.set(-camX, 0, -camZ).normalize();
      _rightVec.set(-_dir.z, 0, _dir.x);
      _target.addScaledVector(_rightVec, -radius * .218 * aspect);
    }

    this.currentPos.set(camX, camY, camZ);
    this.currentLookAt.copy(_target);

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLookAt);
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    playerPos: THREE.Vector3,
    playerFacingYaw: number,
    input: InputState,
    colliders: Collider[]
  ): void {
    if (input.resetCameraJustPressed) {
      this.yaw = playerFacingYaw;
      this.pitch = this.isFirstPerson ? 0.05 : 0.34;
    }

    const yawSpeed = 0.0046 * this.sensitivity;
    const pitchSpeed = 0.0040 * this.sensitivity;

    this.yaw -= input.camDeltaX * yawSpeed;
    const ySign = this.invertY ? -1 : 1;
    this.pitch = Math.max(
      this.minPitch,
      Math.min(this.maxPitch, this.pitch + input.camDeltaY * pitchSpeed * ySign)
    );

    // Seamless Roblox-style Wheel & Pinch Zoom straight into First-Person (distance === 0)!
    if (input.camZoomDelta !== 0) {
      if (this.isFirstPerson && input.camZoomDelta > 0) {
        this.isFirstPerson = false;
        this.distance = Math.min(this.maxDistance, 2.4 + input.camZoomDelta * 0.6);
      } else {
        const nextDist = this.distance + input.camZoomDelta;
        if (nextDist <= 1.35) {
          this.distance = 0;
          this.isFirstPerson = true;
        } else {
          this.distance = Math.max(
            this.minDistance,
            Math.min(this.maxDistance, nextDist)
          );
          this.savedThirdPersonDist = this.distance;
          this.isFirstPerson = false;
        }
      }
    }

    if (this.isFirstPerson) {
      // Crisp, zero-lag First-Person eye camera looking freely up to -82.5° or down to +80°!
      _desiredPos.set(playerPos.x, playerPos.y + 1.56, playerPos.z);
      this.computeFirstPersonLook(_desiredPos, _desiredLook);
      this.currentPos.copy(_desiredPos);
      this.currentLookAt.copy(_desiredLook);
      camera.position.copy(this.currentPos);
      camera.lookAt(this.currentLookAt);
      this.initialized = true;
      return;
    }

    // Third-Person Mode with FULL upward look + smooth Roblox-style Shift Lock right-shoulder offset!
    const targetShoulder = this.shiftLock ? 0.92 : 0;
    this.shoulderOffset += (targetShoulder - this.shoulderOffset) * (1 - Math.exp(-16 * dt));
    const rightX = -Math.cos(this.yaw) * this.shoulderOffset;
    const rightZ = Math.sin(this.yaw) * this.shoulderOffset;

    _target.set(playerPos.x + rightX, playerPos.y + 1.55, playerPos.z + rightZ);
    const safeDist = this.resolveCameraOcclusion(_target, playerPos.y, colliders);
    this.computeDesiredPosition(_target, safeDist, _desiredPos);

    // If looking sharply UP while standing near a floor, keep camera safely above the floor
    // AND tilt the lookAt cleanly upward along the user's true look-up angle so the ENTIRE tower overhead is visible!
    const minFloorCamY = Math.max(0.42, playerPos.y + 0.35);
    _desiredLook.copy(_target);

    if (this.pitch < -0.1 && _desiredPos.y < minFloorCamY) {
      _desiredPos.y = minFloorCamY;
      // Aim straight along the player's true upward pitch ray so looking up NEVER gets blocked!
      const cosP = Math.cos(this.pitch);
      const sinP = -Math.sin(this.pitch); // Positive when pitch < 0 (looking UP!)
      _desiredLook.set(
        _desiredPos.x + Math.sin(this.yaw) * cosP * 14,
        _desiredPos.y + sinP * 14,
        _desiredPos.z + Math.cos(this.yaw) * cosP * 14
      );
    }

    if (!this.initialized) {
      this.currentPos.copy(_desiredPos);
      this.currentLookAt.copy(_desiredLook);
      this.initialized = true;
    } else {
      const posSmooth = 1 - Math.exp(-18 * dt);
      const lookSmooth = 1 - Math.exp(-22 * dt);
      this.currentPos.lerp(_desiredPos, posSmooth);
      this.currentLookAt.lerp(_desiredLook, lookSmooth);
    }

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLookAt);
  }

  private computeFirstPersonLook(eyePos: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    const cosPitch = Math.cos(this.pitch);
    const lookUpY = -Math.sin(this.pitch); // Negative pitch => look UP!
    return out.set(
      eyePos.x + Math.sin(this.yaw) * cosPitch * 12,
      eyePos.y + lookUpY * 12,
      eyePos.z + Math.cos(this.yaw) * cosPitch * 12
    );
  }

  private computeDesiredPosition(
    target: THREE.Vector3,
    dist: number,
    out: THREE.Vector3
  ): THREE.Vector3 {
    const cosPitch = Math.cos(this.pitch);
    const sinPitch = Math.sin(this.pitch);
    const offsetX = -Math.sin(this.yaw) * cosPitch * dist;
    const offsetY = sinPitch * dist;
    const offsetZ = -Math.cos(this.yaw) * cosPitch * dist;
    return out.set(target.x + offsetX, target.y + offsetY, target.z + offsetZ);
  }

  private resolveCameraOcclusion(
    target: THREE.Vector3,
    playerFeetY: number,
    colliders: Collider[]
  ): number {
    this.computeDesiredPosition(target, this.distance, _desiredPos);
    _dir.subVectors(_desiredPos, target);
    const fullDist = _dir.length();
    if (fullDist < 0.01) return 1.5;
    _dir.divideScalar(fullDist);

    let maxSafe = fullDist;
    const steps = 10;

    // Pre-filter solid box colliders along the camera ray's vertical band once per frame (cuts occlusion CPU ~90%)
    const bandMinY = Math.min(target.y, _desiredPos.y) - 4.5;
    const bandMaxY = Math.max(target.y, _desiredPos.y) + 4.5;
    _nearbyCamColliders.length = 0;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (
        c.active &&
        c.kind === 'solid' &&
        c.shape === 'box' &&
        c.halfExtents &&
        c.position.y >= bandMinY &&
        c.position.y <= bandMaxY
      ) {
        _nearbyCamColliders.push(c);
      }
    }

    for (let s = 1; s <= steps; s++) {
      const d = (s / steps) * fullDist;
      const px = target.x + _dir.x * d;
      const py = target.y + _dir.y * d;
      const pz = target.z + _dir.z * d;

      // 1. Keep camera strictly inside tower shaft walls ONLY when player is inside the shaft!
      // Automatically releases when flying outside on a Carpet, passing through Sky Windows, or on Summit Rooftop!
      const targetRadial = Math.hypot(target.x, target.z);
      const outsideOrWindow =
        targetRadial > TOWER_RADIUS - 1.2 ||
        target.y > VICTORY_Y + 29 ||
        inTowerSkyWindow(target.x, target.y, target.z);
      if (
        !outsideOrWindow &&
        target.x > -30 &&
        !inFireSlapZone(target.x, target.y, target.z) &&
        !inElectricSkyZone(target.x, target.y, target.z) &&
        !(target.z <= -15.5 && Math.abs(target.x) <= 4.5 && target.y >= 62.5 && target.y <= 74.0) &&
        py >= -2 &&
        py <= VICTORY_Y + 31.5
      ) {
        const radial = Math.hypot(px, pz);
        if (radial > CAMERA_SHAFT_LIMIT) {
          maxSafe = Math.min(maxSafe, Math.max(1.6, d - 0.55));
          break;
        }
      }

      // 2. Avoid clipping inside solid platforms (skip lobby floor if looking sharply upward; handled cleanly by floor-skim!)
      if (this.pitch < -0.2 && py < playerFeetY + 0.4) {
        continue;
      }

      let occluded = false;
      for (let i = 0; i < _nearbyCamColliders.length; i++) {
        const c = _nearbyCamColliders[i];
        if (Math.abs(c.position.y - py) > 4.5) continue;

        _invQuat.copy(c.quaternion).invert();
        _localPt.set(px - c.position.x, py - c.position.y, pz - c.position.z);
        _localPt.applyQuaternion(_invQuat);

        const hx = c.halfExtents!.x + 0.32;
        const hy = c.halfExtents!.y + 0.32;
        const hz = c.halfExtents!.z + 0.32;
        if (
          Math.abs(_localPt.x) < hx &&
          Math.abs(_localPt.y) < hy &&
          Math.abs(_localPt.z) < hz
        ) {
          maxSafe = Math.min(maxSafe, Math.max(1.8, d - 0.5));
          occluded = true;
          break;
        }
      }
      if (occluded) break;
    }

    return Math.max(1.6, maxSafe);
  }
}
