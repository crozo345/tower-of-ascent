import React, { useRef, useState } from 'react';
import { ArrowUp, Crosshair, Zap } from 'lucide-react';
import type { InputManager } from '../game/InputManager';
import type { Language } from '../types/game';
import { t } from '../i18n/translations';

interface TouchControlsProps {
  inputManager: InputManager | null;
  language: Language;
  shiftLock: boolean;
  onToggleShiftLock: () => void;
}

const JOYSTICK_MAX_RADIUS = 46;

export const TouchControls: React.FC<TouchControlsProps> = React.memo(({
  inputManager,
  language,
  shiftLock,
  onToggleShiftLock,
}) => {
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const camPointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const prevPinchDist = useRef<number | null>(null);
  const jumpPointerId = useRef<number | null>(null);

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [joyActive, setJoyActive] = useState(false);
  const [jumpActive, setJumpActive] = useState(false);
  const [sprintActive, setSprintActive] = useState(false);

  const updateJoystickFromClient = (clientX: number, clientY: number) => {
    const base = joyBaseRef.current;
    if (!base || !inputManager) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > JOYSTICK_MAX_RADIUS) {
      dx = (dx / dist) * JOYSTICK_MAX_RADIUS;
      dy = (dy / dist) * JOYSTICK_MAX_RADIUS;
    }
    setKnobOffset({ x: dx, y: dy });
    // Normalize: right = +moveX, up (-dy) = +moveZ
    inputManager.setTouchJoystick(
      dx / JOYSTICK_MAX_RADIUS,
      -dy / JOYSTICK_MAX_RADIUS
    );
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerId.current !== null) return;
    joyPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setJoyActive(true);
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerId.current) return;
    e.stopPropagation();
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerId.current) return;
    e.stopPropagation();
    joyPointerId.current = null;
    setJoyActive(false);
    setKnobOffset({ x: 0, y: 0 });
    inputManager?.setTouchJoystick(0, 0);
  };

  // --- Camera Touch Drag + 2-Finger Pinch-to-Zoom (First-Person <-> Third-Person!) ---
  const handleCamDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    camPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (camPointers.current.size === 2) {
      const pts = Array.from(camPointers.current.values());
      prevPinchDist.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  };

  const handleCamMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!inputManager || !camPointers.current.has(e.pointerId)) return;
    const prev = camPointers.current.get(e.pointerId)!;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    camPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (camPointers.current.size === 2) {
      const pts = Array.from(camPointers.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (prevPinchDist.current !== null) {
        const delta = prevPinchDist.current - dist; // Spread fingers => negative delta => zoom IN to 1st Person!
        inputManager.addTouchZoomDelta(delta * 0.045);
      }
      prevPinchDist.current = dist;
    } else if (camPointers.current.size === 1) {
      inputManager.addTouchCameraDelta(dx * 1.45, dy * 1.35);
    }
  };

  const handleCamUp = (e: React.PointerEvent<HTMLDivElement>) => {
    camPointers.current.delete(e.pointerId);
    if (camPointers.current.size < 2) {
      prevPinchDist.current = null;
    }
  };

  // --- Jump Button (Multi-touch independent) ---
  const handleJumpDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (jumpPointerId.current !== null) return;
    jumpPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setJumpActive(true);
    inputManager?.setTouchJump(true);
  };

  const handleJumpUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerId !== jumpPointerId.current) return;
    e.stopPropagation();
    jumpPointerId.current = null;
    setJumpActive(false);
    inputManager?.setTouchJump(false);
  };

  // --- Sprint Toggle Button ---
  const handleSprintToggle = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const next = !sprintActive;
    setSprintActive(next);
    inputManager?.setTouchSprint(next);
  };

  return (
    <div className="touch-layer" dir="ltr" aria-label="Touch Controls">
      {/* Right-side invisible camera look touch surface */}
      <div
        className="touch-camera-zone"
        onPointerDown={handleCamDown}
        onPointerMove={handleCamMove}
        onPointerUp={handleCamUp}
        onPointerCancel={handleCamUp}
        aria-label="Camera Look Area"
      />

      {/* Left-bottom Virtual Joystick */}
      <div
        ref={joyBaseRef}
        className={`touch-joystick-base ${joyActive ? 'active' : ''}`}
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyUp}
        onPointerCancel={handleJoyUp}
        role="application"
        aria-label="Movement Joystick"
      >
        <div className="touch-joystick-ring" />
        <div
          className="touch-joystick-knob"
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
        />
      </div>

      {/* Right-bottom Action Cluster (Shift Lock + Sprint + Large Jump) */}
      <div className="touch-action-cluster">
        <button
          type="button"
          className={`touch-btn touch-shiftlock-btn ${shiftLock ? 'active' : ''}`}
          onPointerDown={(e) => {
            e.stopPropagation();
            onToggleShiftLock();
          }}
          aria-pressed={shiftLock}
          aria-label="Shift Lock"
        >
          <Crosshair size={20} />
          <span>{language === 'ar' ? 'قفل' : 'LOCK'}</span>
        </button>

        <button
          type="button"
          className={`touch-btn touch-sprint-btn ${sprintActive ? 'active' : ''}`}
          onPointerDown={handleSprintToggle}
          aria-pressed={sprintActive}
          aria-label={t(language, 'sprintBtn')}
        >
          <Zap size={22} />
          <span>{t(language, 'sprintBtn')}</span>
        </button>

        <button
          type="button"
          className={`touch-btn touch-jump-btn ${jumpActive ? 'active' : ''}`}
          onPointerDown={handleJumpDown}
          onPointerUp={handleJumpUp}
          onPointerCancel={handleJumpUp}
          aria-label={t(language, 'jumpBtn')}
        >
          <ArrowUp size={32} strokeWidth={2.75} />
          <span>{t(language, 'jumpBtn')}</span>
        </button>
      </div>
    </div>
  );
});
