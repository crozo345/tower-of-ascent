import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Camera,
  Check,
  Footprints,
  RotateCcw,
  RotateCw,
  Save,
  Shirt,
  Shuffle,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type { CharacterId, Language } from '../types/game';
import { CHARACTER_SKINS } from '../game/constants';
import { CharacterMesh } from '../game/CharacterMesh';
import {
  JACKET_STYLES,
  OUTFIT_COLORS,
  OUTFIT_PRESETS,
  PANTS_STYLES,
  SHOE_STYLES,
  SHORTS_STYLES,
  TSHIRT_STYLES,
  getDefaultOutfit,
  randomizeOutfit,
  type CharacterOutfit,
  type JacketStyle,
  type OutfitCategory,
} from '../game/outfit';
import '../styles/customize.css';

interface CharacterCustomizeModalProps {
  characterId: CharacterId;
  outfit: CharacterOutfit;
  skinId: string;
  lang: Language;
  onClose: () => void;
  onSave: (characterId: CharacterId, outfit: CharacterOutfit) => void;
}

type StudioCamView = 'full' | 'upper' | 'shoes';
type StudioPose = 'idle' | 'run' | 'victory';

const CAM_TARGETS: Record<StudioCamView, { y: number; z: number; lookY: number }> = {
  full: { y: 1.32, z: 3.75, lookY: 0.94 },
  upper: { y: 1.44, z: 2.55, lookY: 1.18 },
  shoes: { y: 0.62, z: 2.35, lookY: 0.34 },
};

export const CharacterCustomizeModal: React.FC<CharacterCustomizeModalProps> = ({
  characterId,
  outfit,
  skinId,
  lang,
  onClose,
  onSave,
}) => {
  const ar = lang === 'ar';
  const [draftChar, setDraftChar] = useState<CharacterId>(characterId);
  const [draft, setDraft] = useState<CharacterOutfit>({ ...outfit });
  const [category, setCategory] = useState<OutfitCategory>('tshirt');
  const [camView, setCamView] = useState<StudioCamView>('full');
  const [pose, setPose] = useState<StudioPose>('idle');
  const lastJacketRef = useRef<Exclude<JacketStyle, 'none'>>(
    outfit.jacketStyle !== 'none' ? outfit.jacketStyle : 'bomber'
  );

  const isWearingJacket = draft.jacketStyle !== 'none';
  if (draft.jacketStyle !== 'none') {
    lastJacketRef.current = draft.jacketStyle;
  }

  const toggleJacketWear = () => {
    setDraft((prev) => {
      if (prev.jacketStyle !== 'none') {
        lastJacketRef.current = prev.jacketStyle;
        return { ...prev, jacketStyle: 'none' };
      }
      return { ...prev, jacketStyle: lastJacketRef.current || 'bomber' };
    });
  };

  const hostRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<CharacterMesh | null>(null);
  const yawRef = useRef(0.32);
  const yawVelRef = useRef(0);
  const camViewRef = useRef<StudioCamView>('full');
  const poseRef = useRef<StudioPose>('idle');

  camViewRef.current = camView;
  poseRef.current = pose;

  // Mount live 3D Character Studio using the ACTUAL in-game CharacterMesh!
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let raf = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let rig: CharacterMesh | null = null;

    const w = Math.max(260, host.clientWidth || 380);
    const h = Math.max(230, host.clientHeight || 340);

    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.14;
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      host.innerHTML = '';
      host.appendChild(renderer.domElement);
    } catch {
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 30);
    const curCam = { y: CAM_TARGETS.full.y, z: CAM_TARGETS.full.z, lookY: CAM_TARGETS.full.lookY };
    camera.position.set(0, curCam.y, curCam.z);
    camera.lookAt(0, curCam.lookY, 0);

    // Bright 3-Point Sky Studio Lighting (shows fabric weave, zippers, laces & crisp colors!)
    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x163d73, 1.45);
    const key = new THREE.DirectionalLight(0xffffff, 2.35);
    key.position.set(2.8, 4.4, 3.8);
    const fill = new THREE.DirectionalLight(0x7dd3fc, 1.1);
    fill.position.set(-3.4, 2.4, 2.2);
    const rim = new THREE.DirectionalLight(0xffdf57, 1.05);
    rim.position.set(-1.5, 3.6, -3.5);
    scene.add(hemi, key, fill, rim);

    // Sleek Royal-Blue & Gold Beveled Turntable Podium
    const pedGroup = new THREE.Group();
    const pedGeo = new THREE.CylinderGeometry(0.92, 1.04, 0.12, 36);
    const pedMat = new THREE.MeshStandardMaterial({
      color: '#174d8c',
      roughness: 0.34,
      metalness: 0.55,
    });
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = -0.06;
    pedGroup.add(ped);

    const innerDiscGeo = new THREE.CylinderGeometry(0.78, 0.78, 0.02, 32);
    const innerDiscMat = new THREE.MeshStandardMaterial({
      color: '#0e2d5c',
      roughness: 0.25,
      metalness: 0.4,
    });
    const innerDisc = new THREE.Mesh(innerDiscGeo, innerDiscMat);
    innerDisc.position.y = 0.006;
    pedGroup.add(innerDisc);

    const pedRingGeo = new THREE.TorusGeometry(0.92, 0.026, 10, 48);
    pedRingGeo.rotateX(Math.PI / 2);
    const pedRingMat = new THREE.MeshStandardMaterial({
      color: '#7dd3fc',
      emissive: '#38bdf8',
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.6,
    });
    const pedRing = new THREE.Mesh(pedRingGeo, pedRingMat);
    pedRing.position.y = 0.012;
    pedGroup.add(pedRing);

    const goldRingGeo = new THREE.TorusGeometry(0.76, 0.014, 8, 40);
    goldRingGeo.rotateX(Math.PI / 2);
    const goldRingMat = new THREE.MeshStandardMaterial({
      color: '#ffdf57',
      emissive: '#f59e0b',
      emissiveIntensity: 0.45,
      roughness: 0.24,
      metalness: 0.8,
    });
    const goldRing = new THREE.Mesh(goldRingGeo, goldRingMat);
    goldRing.position.y = 0.018;
    pedGroup.add(goldRing);
    scene.add(pedGroup);

    const holder = new THREE.Group();
    scene.add(holder);

    const skinObj = CHARACTER_SKINS.find((s) => s.id === skinId) ?? CHARACTER_SKINS[0];
    rig = new CharacterMesh(holder, draftChar, skinObj, { podiumMode: true });
    rig.applyOutfit(draft);
    rigRef.current = rig;

    const originVec = new THREE.Vector3(0, 0, 0);
    let dragging = false;
    let lastX = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      yawVelRef.current = 0;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      const deltaYaw = dx * 0.012;
      yawRef.current += deltaYaw;
      yawVelRef.current = deltaYaw * 16;
    };
    const onUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.deltaY < 0) {
        setCamView((v) => (v === 'full' ? 'upper' : v));
      } else {
        setCamView('full');
      }
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);
    dom.addEventListener('pointercancel', onUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      if (!renderer || !host || disposed) return;
      const nw = Math.max(240, host.clientWidth);
      const nh = Math.max(220, host.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
    });
    ro.observe(host);

    let lastTs = performance.now();
    let elapsed = 0;

    const loop = (now: number) => {
      if (disposed || !renderer) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;

      // Smooth inertia spin & subtle turntable polish
      if (!dragging) {
        if (Math.abs(yawVelRef.current) > 0.001) {
          yawRef.current += yawVelRef.current * dt;
          yawVelRef.current *= Math.exp(-5.5 * dt);
        } else {
          yawRef.current += dt * 0.22;
        }
      }
      pedGroup.rotation.y = yawRef.current * 0.5;

      // Smooth exponential camera focus transitions
      const tgt = CAM_TARGETS[camViewRef.current];
      const lerp = 1 - Math.exp(-7.5 * dt);
      curCam.y += (tgt.y - curCam.y) * lerp;
      curCam.z += (tgt.z - curCam.z) * lerp;
      curCam.lookY += (tgt.lookY - curCam.lookY) * lerp;
      camera.position.set(0, curCam.y, curCam.z);
      camera.lookAt(0, curCam.lookY, 0);

      // Drive real in-game animations on the live preview rig!
      const p = poseRef.current;
      if (rig) {
        if (p === 'run') {
          holder.rotation.y = 0;
          rig.update(dt, originVec, yawRef.current, 10.2, 0, true, 0, false, 0, true);
        } else if (p === 'victory') {
          holder.rotation.y = 0;
          rig.updateVictory(dt, originVec, yawRef.current, elapsed);
        } else {
          rig.root.position.set(0, 0, 0);
          rig.root.rotation.y = 0;
          holder.rotation.y = yawRef.current;
          rig.updatePodiumIdle(elapsed, 1);
        }
      }

      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      dom.removeEventListener('pointercancel', onUp);
      dom.removeEventListener('wheel', onWheel);
      rigRef.current = null;
      rig?.dispose();
      [pedGeo, innerDiscGeo, pedRingGeo, goldRingGeo].forEach((g) => g.dispose());
      [pedMat, innerDiscMat, pedRingMat, goldRingMat].forEach((m) => m.dispose());
      renderer?.dispose();
      host.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skinId]);

  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    rig.setCharacter(draftChar);
    rig.applyOutfit(draft);
  }, [draftChar, draft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const selectCategory = (next: OutfitCategory) => {
    setCategory(next);
    if (next === 'shoes') setCamView('shoes');
    else if (next === 'tshirt' || next === 'jacket') setCamView('upper');
    else setCamView('full');
  };

  const activeColor =
    category === 'tshirt'
      ? draft.tshirtColor
      : category === 'jacket'
        ? draft.jacketColor
        : category === 'shorts'
          ? draft.shortsColor
          : category === 'pants'
            ? draft.pantsColor
            : draft.shoeColor;

  const setCategoryColor = (hex: string) => {
    setDraft((prev) => {
      if (category === 'tshirt') return { ...prev, tshirtColor: hex };
      if (category === 'jacket') return { ...prev, jacketColor: hex };
      if (category === 'shorts') return { ...prev, bottomType: 'shorts', shortsColor: hex };
      if (category === 'pants') return { ...prev, bottomType: 'pants', pantsColor: hex };
      return { ...prev, shoeColor: hex };
    });
  };

  const handleReset = () => {
    setDraft(getDefaultOutfit(draftChar));
    setCamView('full');
  };

  const handleRandomize = () => {
    setDraft(randomizeOutfit());
    yawVelRef.current = 4.2;
  };

  const categories: { id: OutfitCategory; labelEn: string; labelAr: string }[] = [
    { id: 'tshirt', labelEn: 'T-Shirts', labelAr: 'تيشيرت' },
    { id: 'jacket', labelEn: 'Jackets', labelAr: 'جاكيت' },
    { id: 'shorts', labelEn: 'Shorts', labelAr: 'شورت' },
    { id: 'pants', labelEn: 'Pants', labelAr: 'بنطلون' },
    { id: 'shoes', labelEn: 'Shoes', labelAr: 'أحذية' },
  ];

  const activeBottomName =
    draft.bottomType === 'shorts'
      ? SHORTS_STYLES.find((s) => s.id === draft.shortsStyle)
      : PANTS_STYLES.find((s) => s.id === draft.pantsStyle);
  const activeTeeName = TSHIRT_STYLES.find((s) => s.id === draft.tshirtStyle);
  const activeJacketName = JACKET_STYLES.find((s) => s.id === draft.jacketStyle);
  const activeShoeName = SHOE_STYLES.find((s) => s.id === draft.shoeStyle);

  return (
    <div className="modal-backdrop cust-backdrop" onClick={onClose}>
      <div className="cust-modal-wrap" onClick={(e) => e.stopPropagation()}>
        <div className="cust-ribbon">
          <Shirt size={20} />
          <h2>{ar ? 'استوديو تخصيص الشخصية' : 'Character Studio'}</h2>
          <span className="cust-free-tag">{ar ? 'مجاني 100%' : '100% FREE'}</span>
        </div>

        <button
          type="button"
          className="cust-close-btn"
          aria-label={ar ? 'إغلاق' : 'Close'}
          onClick={onClose}
        >
          <X size={21} strokeWidth={2.8} />
        </button>

        <div
          role="dialog"
          aria-modal="true"
          aria-label={ar ? 'تخصيص الشخصية' : 'Character Customization'}
          className="modal-card cust-modal"
          dir={ar ? 'rtl' : 'ltr'}
        >
          <div className="cust-layout">
            {/* LEFT CENTERPIECE: Interactive 3D Character Studio */}
            <div className="cust-stage-panel">
              <div className="cust-stage-top">
                <div className="cust-hero-toggle">
                  <button
                    type="button"
                    className={draftChar === 'boy' ? 'active' : ''}
                    onClick={() => setDraftChar('boy')}
                  >
                    {ar ? 'ليو' : 'Leo'}
                  </button>
                  <button
                    type="button"
                    className={draftChar === 'girl' ? 'active' : ''}
                    onClick={() => setDraftChar('girl')}
                  >
                    {ar ? 'مايا' : 'Maya'}
                  </button>
                </div>

                {/* Smart Camera Angle Switcher */}
                <div className="cust-cam-pills" aria-label={ar ? 'زاوية الكاميرا' : 'Camera view'}>
                  <button
                    type="button"
                    className={camView === 'full' ? 'active' : ''}
                    onClick={() => setCamView('full')}
                  >
                    <Camera size={12} />
                    {ar ? 'كامل' : 'Full'}
                  </button>
                  <button
                    type="button"
                    className={camView === 'upper' ? 'active' : ''}
                    onClick={() => setCamView('upper')}
                  >
                    {ar ? 'علوي' : 'Top'}
                  </button>
                  <button
                    type="button"
                    className={camView === 'shoes' ? 'active' : ''}
                    onClick={() => setCamView('shoes')}
                  >
                    {ar ? 'الأحذية' : 'Shoes'}
                  </button>
                </div>
              </div>

              <div className="cust-canvas-box">
                <div ref={hostRef} className="cust-canvas-host" />

                <div className="cust-stage-overlay">
                  {/* Live Pose Switcher */}
                  <div className="cust-pose-bar" aria-label={ar ? 'حركة الشخصية' : 'Preview pose'}>
                    <button
                      type="button"
                      className={pose === 'idle' ? 'active' : ''}
                      onClick={() => setPose('idle')}
                    >
                      {ar ? 'وقوف' : 'Idle'}
                    </button>
                    <button
                      type="button"
                      className={pose === 'run' ? 'active' : ''}
                      onClick={() => setPose('run')}
                    >
                      {ar ? 'جري' : 'Run'}
                    </button>
                    <button
                      type="button"
                      className={pose === 'victory' ? 'active' : ''}
                      onClick={() => setPose('victory')}
                    >
                      {ar ? 'احتفال' : 'Cheer'}
                    </button>
                  </div>

                  {/* Tactile Rotate Controls */}
                  <div className="cust-rot-bar">
                    <button
                      type="button"
                      onClick={() => {
                        yawVelRef.current = -3.6;
                      }}
                      title={ar ? 'تدوير لليسار' : 'Rotate Left'}
                      aria-label={ar ? 'تدوير لليسار' : 'Rotate Left'}
                    >
                      <RotateCcw size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        yawVelRef.current = 3.6;
                      }}
                      title={ar ? 'تدوير لليمين' : 'Rotate Right'}
                      aria-label={ar ? 'تدوير لليمين' : 'Rotate Right'}
                    >
                      <RotateCw size={14} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Currently Equipped Live Summary Pills + 1-Click Wear / Remove Jacket Toggle */}
              <div className="cust-equipped-strip">
                <button
                  type="button"
                  className={`cust-jacket-toggle ${isWearingJacket ? 'is-on' : 'is-off'}`}
                  onClick={toggleJacketWear}
                  title={
                    isWearingJacket
                      ? ar
                        ? 'نزع الجاكيت لإظهار التيشيرت'
                        : 'Take off jacket to show T-shirt'
                      : ar
                        ? 'لبس الجاكيت مرة أخرى'
                        : 'Put jacket back on'
                  }
                >
                  <Shirt size={13} />
                  <span>
                    {isWearingJacket
                      ? ar
                        ? 'نزع الجاكيت'
                        : 'Remove Jacket'
                      : ar
                        ? 'لبس الجاكيت'
                        : 'Wear Jacket'}
                  </span>
                </button>
                <span className="cust-eq-pill">
                  <span className="cust-eq-dot" style={{ background: draft.tshirtColor }} />
                  {ar ? activeTeeName?.nameAr : activeTeeName?.nameEn}
                </span>
                {isWearingJacket && (
                  <span className="cust-eq-pill">
                    <span className="cust-eq-dot" style={{ background: draft.jacketColor }} />
                    {ar ? activeJacketName?.nameAr : activeJacketName?.nameEn}
                  </span>
                )}
                <span className="cust-eq-pill">
                  <span
                    className="cust-eq-dot"
                    style={{
                      background:
                        draft.bottomType === 'shorts' ? draft.shortsColor : draft.pantsColor,
                    }}
                  />
                  {ar ? activeBottomName?.nameAr : activeBottomName?.nameEn}
                </span>
                <span className="cust-eq-pill">
                  <span className="cust-eq-dot" style={{ background: draft.shoeColor }} />
                  {ar ? activeShoeName?.nameAr : activeShoeName?.nameEn}
                </span>
              </div>
            </div>

            {/* RIGHT: Quick Presets, 5 Free Categories, Style Cards & 16 Color Swatches */}
            <div className="cust-controls">
              {/* One-Click Free Presets + Randomize */}
              <div className="cust-presets-row">
                {OUTFIT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="cust-preset-chip"
                    onClick={() => {
                      setDraft({ ...preset.outfit });
                      yawVelRef.current = 2.8;
                    }}
                  >
                    <span className="cust-preset-dots">
                      {preset.dots.map((d, i) => (
                        <i key={i} style={{ background: d }} />
                      ))}
                    </span>
                    {ar ? preset.nameAr : preset.nameEn}
                  </button>
                ))}
                <button
                  type="button"
                  className="cust-preset-chip shuffle"
                  onClick={handleRandomize}
                  title={ar ? 'مظهر عشوائي مجاني' : 'Randomize free look'}
                >
                  <Shuffle size={12} />
                  {ar ? 'عشوائي' : 'Random'}
                </button>
              </div>

              <div className="cust-cats" role="tablist">
                {categories.map((c) => {
                  const Icon =
                    c.id === 'shoes'
                      ? Footprints
                      : c.id === 'tshirt' || c.id === 'jacket'
                        ? Shirt
                        : c.id === 'shorts'
                          ? Sparkles
                          : User;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="tab"
                      aria-selected={category === c.id}
                      className={category === c.id ? 'active' : ''}
                      onClick={() => selectCategory(c.id)}
                    >
                      <Icon size={15} />
                      <span>{ar ? c.labelAr : c.labelEn}</span>
                    </button>
                  );
                })}
              </div>

              {/* Styles Section */}
              <div className="cust-section">
                <div className="cust-section-head">
                  <h3>{ar ? 'اختر التصميم' : 'Choose Style'}</h3>
                  {category === 'tshirt' || category === 'jacket' ? (
                    <button
                      type="button"
                      className={`cust-jacket-toggle inline ${isWearingJacket ? 'is-on' : 'is-off'}`}
                      onClick={toggleJacketWear}
                    >
                      <Shirt size={12} />
                      <span>
                        {isWearingJacket
                          ? ar
                            ? 'نزع الجاكيت'
                            : 'Remove Jacket'
                          : ar
                            ? 'لبس الجاكيت'
                            : 'Wear Jacket'}
                      </span>
                    </button>
                  ) : (
                    <small>{ar ? 'جميع الخيارات مجانية' : 'All styles free'}</small>
                  )}
                </div>

                <div className="cust-style-grid">
                  {category === 'tshirt' &&
                    TSHIRT_STYLES.map((st) => {
                      const active = draft.tshirtStyle === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          className={`cust-style-card ${active ? 'active' : ''}`}
                          onClick={() => setDraft((p) => ({ ...p, tshirtStyle: st.id }))}
                        >
                          {active && (
                            <span className="cust-style-check">
                              <Check size={12} strokeWidth={3} />
                            </span>
                          )}
                          <strong>{ar ? st.nameAr : st.nameEn}</strong>
                          <span>{ar ? st.descAr : st.descEn}</span>
                        </button>
                      );
                    })}

                  {category === 'jacket' &&
                    JACKET_STYLES.map((st) => {
                      const active = draft.jacketStyle === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          className={`cust-style-card ${active ? 'active' : ''}`}
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              jacketStyle:
                                st.id !== 'none' && p.jacketStyle === st.id ? 'none' : st.id,
                            }))
                          }
                        >
                          {active && (
                            <span className="cust-style-check">
                              <Check size={12} strokeWidth={3} />
                            </span>
                          )}
                          <strong>{ar ? st.nameAr : st.nameEn}</strong>
                          <span>{ar ? st.descAr : st.descEn}</span>
                        </button>
                      );
                    })}

                  {category === 'shorts' &&
                    SHORTS_STYLES.map((st) => {
                      const active =
                        draft.bottomType === 'shorts' && draft.shortsStyle === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          className={`cust-style-card ${active ? 'active' : ''}`}
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              bottomType: 'shorts',
                              shortsStyle: st.id,
                            }))
                          }
                        >
                          {active && (
                            <span className="cust-style-check">
                              <Check size={12} strokeWidth={3} />
                            </span>
                          )}
                          <strong>{ar ? st.nameAr : st.nameEn}</strong>
                          <span>{ar ? st.descAr : st.descEn}</span>
                        </button>
                      );
                    })}

                  {category === 'pants' &&
                    PANTS_STYLES.map((st) => {
                      const active =
                        draft.bottomType === 'pants' && draft.pantsStyle === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          className={`cust-style-card ${active ? 'active' : ''}`}
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              bottomType: 'pants',
                              pantsStyle: st.id,
                            }))
                          }
                        >
                          {active && (
                            <span className="cust-style-check">
                              <Check size={12} strokeWidth={3} />
                            </span>
                          )}
                          <strong>{ar ? st.nameAr : st.nameEn}</strong>
                          <span>{ar ? st.descAr : st.descEn}</span>
                        </button>
                      );
                    })}

                  {category === 'shoes' &&
                    SHOE_STYLES.map((st) => {
                      const active = draft.shoeStyle === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          className={`cust-style-card ${active ? 'active' : ''}`}
                          onClick={() => setDraft((p) => ({ ...p, shoeStyle: st.id }))}
                        >
                          {active && (
                            <span className="cust-style-check">
                              <Check size={12} strokeWidth={3} />
                            </span>
                          )}
                          <strong>{ar ? st.nameAr : st.nameEn}</strong>
                          <span>{ar ? st.descAr : st.descEn}</span>
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Expanded 16-Color Palette Section */}
              <div className="cust-section">
                <div className="cust-section-head">
                  <h3>{ar ? 'اختر اللون' : 'Choose Color'}</h3>
                  <small>
                    {
                      OUTFIT_COLORS.find((c) => c.hex.toLowerCase() === activeColor.toLowerCase())?.[
                        ar ? 'nameAr' : 'nameEn'
                      ]
                    }
                  </small>
                </div>

                <div className="cust-swatch-grid">
                  {OUTFIT_COLORS.map((swatch) => {
                    const isSel = swatch.hex.toLowerCase() === activeColor.toLowerCase();
                    const darkTick = swatch.hex === '#f8fafc' || swatch.hex === '#facc15';
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        className={`cust-swatch ${isSel ? 'active' : ''}`}
                        style={{ background: swatch.hex }}
                        title={ar ? swatch.nameAr : swatch.nameEn}
                        aria-label={ar ? swatch.nameAr : swatch.nameEn}
                        aria-pressed={isSel}
                        onClick={() => setCategoryColor(swatch.hex)}
                      >
                        {isSel && (
                          <Check
                            size={16}
                            strokeWidth={3.2}
                            color={darkTick ? '#10305d' : '#ffffff'}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="cust-footer">
            <button type="button" className="cust-btn-reset" onClick={handleReset}>
              <RotateCcw size={15} />
              {ar ? 'إعادة الافتراضي' : 'Reset to Default'}
            </button>
            <button
              type="button"
              className="cust-btn-save"
              onClick={() => onSave(draftChar, draft)}
            >
              <Save size={17} />
              {ar ? 'حفظ المظهر' : 'Save Outfit'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
