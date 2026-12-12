import type { InputState } from '../types/game';

/**
 * Unified input aggregator supporting Desktop (WASD, Space, Shift, Mouse Drag / PointerLock,
 * Wheel Zoom, R camera reset, Backspace/F respawn, Esc pause) and Mobile Multi-Touch
 * (virtual joystick, jump button, sprint toggle, camera touch drag).
 */
export class InputManager {
  private readonly keys = new Set<string>();
  private jumpQueued = false;
  private resetCamQueued = false;
  private respawnQueued = false;

  // Touch inputs written by TouchControls component
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchJumpHeld = false;
  private touchSprint = false;

  // Camera deltas accumulated between frames
  private camDeltaX = 0;
  private camDeltaY = 0;
  private camZoomDelta = 0;

  // Mouse drag state
  private isDraggingMouse = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  public pointerLocked = false;
  private pointerLockSettleUntil = 0;
  private onlineMode = false;

  private canvas: HTMLCanvasElement | null = null;
  private onPauseToggle?: () => void;
  private onPointerLockChange?: (locked: boolean) => void;
  private onUserInteract?: () => void;
  private onTogglePov?: () => void;
  private onToggleDevFly?: () => void;
  private onToggleShiftLock?: () => void;

  public attach(
    canvas: HTMLCanvasElement,
    callbacks: {
      onPauseToggle: () => void;
      onPointerLockChange: (locked: boolean) => void;
      onUserInteract: () => void;
      onTogglePov?: () => void;
      onToggleDevFly?: () => void;
      onToggleShiftLock?: () => void;
    }
  ): void {
    this.canvas = canvas;
    this.onPauseToggle = callbacks.onPauseToggle;
    this.onPointerLockChange = callbacks.onPointerLockChange;
    this.onUserInteract = callbacks.onUserInteract;
    this.onTogglePov = callbacks.onTogglePov;
    this.onToggleDevFly = callbacks.onToggleDevFly;
    this.onToggleShiftLock = callbacks.onToggleShiftLock;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    canvas.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.handleContextMenu);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    if (this.canvas) {
      this.canvas.removeEventListener('mousedown', this.handleMouseDown);
      this.canvas.removeEventListener('wheel', this.handleWheel);
      this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    }
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
  }

  public requestPointerLock(): void {
    if (this.canvas && document.pointerLockElement !== this.canvas) {
      try {
        this.canvas.requestPointerLock();
      } catch {
        // Ignore on unsupported mobile browsers
      }
    }
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
  }

  // --- Touch API called by React TouchControls ---
  public setTouchJoystick(x: number, z: number): void {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveZ = Math.max(-1, Math.min(1, z));
  }

  public setTouchJump(pressed: boolean): void {
    if (pressed && !this.touchJumpHeld) {
      this.jumpQueued = true;
    }
    this.touchJumpHeld = pressed;
    this.onUserInteract?.();
  }

  public setTouchSprint(active: boolean): void {
    this.touchSprint = active;
    this.onUserInteract?.();
  }

  public addTouchCameraDelta(dx: number, dy: number): void {
    this.camDeltaX += dx;
    this.camDeltaY += dy;
  }

  public addTouchZoomDelta(delta: number): void {
    this.camZoomDelta += delta;
  }

  public setOnlineMode(active: boolean): void {
    this.onlineMode = active;
  }

  public triggerResetCamera(): void {
    this.resetCamQueued = true;
  }

  public triggerRespawn(): void {
    this.respawnQueued = true;
  }

  public clearTransient(): void {
    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.touchJumpHeld = false;
    this.jumpQueued = false;
    this.camDeltaX = 0;
    this.camDeltaY = 0;
    this.camZoomDelta = 0;
    this.resetCamQueued = false;
    this.respawnQueued = false;
    this.isDraggingMouse = false;
  }

  public consumeFrameState(dt: number): InputState {
    // Keyboard movement axes
    let kx = 0;
    let kz = 0;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kz += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kz -= 1;

    // Q/E optional smooth camera orbit keys (disabled in Online mode where E triggers Tools!)
    if (!this.onlineMode) {
      if (this.keys.has('KeyQ')) this.camDeltaX -= 220 * dt;
      if (this.keys.has('KeyE')) this.camDeltaX += 220 * dt;
    }

    let moveX = Math.abs(this.touchMoveX) > 0.02 ? this.touchMoveX : kx;
    let moveZ = Math.abs(this.touchMoveZ) > 0.02 ? this.touchMoveZ : kz;
    const mag = Math.hypot(moveX, moveZ);
    if (mag > 1) {
      moveX /= mag;
      moveZ /= mag;
    }

    const sprint =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.touchSprint;
    const jumpPressed = this.keys.has('Space') || this.touchJumpHeld;

    const state: InputState = {
      moveX,
      moveZ,
      jumpPressed,
      jumpJustPressed: this.jumpQueued,
      sprint,
      camDeltaX: this.camDeltaX,
      camDeltaY: this.camDeltaY,
      camZoomDelta: this.camZoomDelta,
      resetCameraJustPressed: this.resetCamQueued,
      respawnJustPressed: this.respawnQueued,
      // Descend with C or Q (Control is dedicated to Shift Lock!)
      flyDownPressed: this.keys.has('KeyC'),
    };

    this.jumpQueued = false;
    this.camDeltaX = 0;
    this.camDeltaY = 0;
    this.camZoomDelta = 0;
    this.resetCamQueued = false;
    this.respawnQueued = false;

    return state;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    // Ignore typing in inputs
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return;
    }

    this.onUserInteract?.();

    if (e.code === 'Escape') {
      if (this.pointerLocked) {
        this.exitPointerLock();
      } else {
        this.onPauseToggle?.();
      }
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      if (!this.keys.has('Space')) {
        this.jumpQueued = true;
      }
    }

    if (e.code === 'KeyR' && !e.repeat) {
      this.resetCamQueued = true;
    }

    // Dedicated Shift Lock via Control (Ctrl) key (plus Alt / Right Shift / Mobile LOCK button!)
    if (
      (e.code === 'ControlLeft' ||
        e.code === 'ControlRight' ||
        e.code === 'ShiftRight' ||
        e.code === 'AltLeft' ||
        e.code === 'AltRight') &&
      !e.repeat
    ) {
      e.preventDefault();
      this.onToggleShiftLock?.();
    }

    if (e.code === 'KeyV' && !e.repeat) {
      this.onTogglePov?.();
    }

    // Temporary Developer-Only Fly Mode toggle (strictly DEV builds only!)
    if (import.meta.env.DEV && e.code === 'KeyF' && !e.repeat) {
      this.onToggleDevFly?.();
    }

    if (e.code === 'KeyL' && !e.repeat) {
      if (this.pointerLocked) {
        this.exitPointerLock();
      } else {
        this.requestPointerLock();
      }
    }

    if (e.code === 'Backspace' && !e.repeat) {
      this.respawnQueued = true;
    }

    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.isDraggingMouse = false;
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.isDraggingMouse = false;
    }
  };

  private handleMouseDown = (e: MouseEvent): void => {
    this.onUserInteract?.();
    if (e.button === 0 || e.button === 2) {
      this.isDraggingMouse = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.pointerLocked) {
      // Guard against Chromium iframe Pointer Lock single-frame movementX/Y spike glitches
      if (performance.now() < this.pointerLockSettleUntil) return;
      const mx = Math.max(-120, Math.min(120, e.movementX));
      const my = Math.max(-120, Math.min(120, e.movementY));
      this.camDeltaX += mx;
      this.camDeltaY += my;
    } else if (this.isDraggingMouse) {
      const dx = Math.max(-140, Math.min(140, e.clientX - this.lastMouseX));
      const dy = Math.max(-140, Math.min(140, e.clientY - this.lastMouseY));
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.camDeltaX += dx;
      this.camDeltaY += dy;
    }
  };

  private handleMouseUp = (): void => {
    this.isDraggingMouse = false;
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.camZoomDelta += Math.sign(e.deltaY) * 1.15;
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    if (this.pointerLocked) {
      this.pointerLockSettleUntil = performance.now() + 45;
    }
    this.onPointerLockChange?.(this.pointerLocked);
  };
}
