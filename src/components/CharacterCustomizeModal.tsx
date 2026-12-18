import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Check,
  Footprints,
  RotateCcw,
  RotateCw,
  Save,
  Shirt,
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
  PANTS_STYLES,
  SHOE_STYLES,
  SHORTS_STYLES,
  TSHIRT_STYLES,
  getDefaultOutfit,
  type CharacterOutfit,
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

  const hostRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<CharacterMesh | null>(null);
  const yawRef = useRef(0.28);

  // Mount live 3D preview using the ACTUAL in-game CharacterMesh!
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let raf = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let rig: CharacterMesh | null = null;

    const w = Math.max(240, host.clientWidth || 340);
    const h = Math.max(220, host.clientHeight || 340);

    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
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
    camera.position.set(0, 1.32, 3.85);
    camera.lookAt(0, 0.96, 0);

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 1.35);
    const key = new THREE.DirectionalLight(0xffffff, 2.25);
    key.position.set(2.8, 4.2, 3.6);
    const rim = new THREE.DirectionalLight(0xfca5a5, 0.85);
    rim.position.set(-2.6, 2.4, -2.5);
    scene.add(hemi, key, rim);

    // Subtle studio floor platform disc beneath character feet
    const floorGeo = new THREE.CylinderGeometry(0.92, 1.0, 0.1, 32);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#1b2036',
      roughness: 0.72,
      metalness: 0.25,
    });
    const floorDisc = new THREE.Mesh(floorGeo, floorMat);
    floorDisc.position.y = -0.05;
    scene.add(floorDisc);

    const resolvedSkin = CHARACTER_SKINS.find((s) => s.id === skinId) ?? CHARACTER_SKINS[0];
    rig = new CharacterMesh(scene, draftChar, resolvedSkin, { podiumMode: true });
    rig.applySkin(resolvedSkin, false);
    rig.applyOutfit(draft);
    rigRef.current = rig;

    let dragging = false;
    let lastX = 0;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      host.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      yawRef.current += (e.clientX - lastX) * 0.013;
      lastX = e.clientX;
    };
    const onUp = () => {
      dragging = false;
    };
    host.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const onResize = () => {
      if (!renderer || !host) return;
      const nw = Math.max(200, host.clientWidth);
      const nh = Math.max(200, host.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
    };
    window.addEventListener('resize', onResize);

    const start = performance.now();
    const loop = (now: number) => {
      if (disposed || !renderer || !rig) return;
      const t = (now - start) * 0.001;
      rig.root.rotation.y = yawRef.current;
      rig.updatePodiumIdle(t, 2);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      host.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', onResize);
      rigRef.current = null;
      rig?.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live instant updates to the 3D character whenever style, color, or hero changes!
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

  const categories: Array<{ id: OutfitCategory; labelEn: string; labelAr: string; icon: typeof Shirt }> = [
    { id: 'tshirt', labelEn: 'T-Shirts', labelAr: 'تيشيرت', icon: Shirt },
    { id: 'jacket', labelEn: 'Jackets', labelAr: 'جاكيت', icon: Sparkles },
    { id: 'shorts', labelEn: 'Shorts', labelAr: 'شورت', icon: User },
    { id: 'pants', labelEn: 'Pants', labelAr: 'بنطلون', icon: User },
    { id: 'shoes', labelEn: 'Shoes', labelAr: 'أحذية', icon: Footprints },
  ];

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

  const pickColor = (hex: string) => {
    setDraft((prev) => {
      if (category === 'tshirt') return { ...prev, tshirtColor: hex };
      if (category === 'jacket') {
        return {
          ...prev,
          jacketColor: hex,
          jacketStyle: prev.jacketStyle === 'none' ? 'bomber' : prev.jacketStyle,
        };
      }
      if (category === 'shorts') return { ...prev, bottomType: 'shorts', shortsColor: hex };
      if (category === 'pants') return { ...prev, bottomType: 'pants', pantsColor: hex };
      return { ...prev, shoeColor: hex };
    });
  };

  const handleReset = () => {
    setDraft(getDefaultOutfit(draftChar));
  };

  const handleSave = () => {
    onSave(draftChar, draft);
    onClose();
  };

  const renderStyleCards = () => {
    if (category === 'tshirt') {
      return TSHIRT_STYLES.map((st) => {
        const active = draft.tshirtStyle === st.id;
        return (
          <button
            key={st.id}
            type="button"
            className={`cust-style-card ${active ? 'active' : ''}`}
            onClick={() => setDraft((p) => ({ ...p, tshirtStyle: st.id }))}
          >
            {active && <span className="cust-style-check"><Check size={12} strokeWidth={3} /></span>}
            <strong>{ar ? st.nameAr : st.nameEn}</strong>
            <small>{ar ? st.descAr : st.descEn}</small>
          </button>
        );
      });
    }
    if (category === 'jacket') {
      return JACKET_STYLES.map((st) => {
        const active = draft.jacketStyle === st.id;
        return (
          <button
            key={st.id}
            type="button"
            className={`cust-style-card ${active ? 'active' : ''}`}
            onClick={() => setDraft((p) => ({ ...p, jacketStyle: st.id }))}
          >
            {active && <span className="cust-style-check"><Check size={12} strokeWidth={3} /></span>}
            <strong>{ar ? st.nameAr : st.nameEn}</strong>
            <small>{ar ? st.descAr : st.descEn}</small>
          </button>
        );
      });
    }
    if (category === 'shorts') {
      return SHORTS_STYLES.map((st) => {
        const active = draft.bottomType === 'shorts' && draft.shortsStyle === st.id;
        return (
          <button
            key={st.id}
            type="button"
            className={`cust-style-card ${active ? 'active' : ''}`}
            onClick={() => setDraft((p) => ({ ...p, bottomType: 'shorts', shortsStyle: st.id }))}
          >
            {active && <span className="cust-style-check"><Check size={12} strokeWidth={3} /></span>}
            <strong>{ar ? st.nameAr : st.nameEn}</strong>
            <small>{ar ? st.descAr : st.descEn}</small>
          </button>
        );
      });
    }
    if (category === 'pants') {
      return PANTS_STYLES.map((st) => {
        const active = draft.bottomType === 'pants' && draft.pantsStyle === st.id;
        return (
          <button
            key={st.id}
            type="button"
            className={`cust-style-card ${active ? 'active' : ''}`}
            onClick={() => setDraft((p) => ({ ...p, bottomType: 'pants', pantsStyle: st.id }))}
          >
            {active && <span className="cust-style-check"><Check size={12} strokeWidth={3} /></span>}
            <strong>{ar ? st.nameAr : st.nameEn}</strong>
            <small>{ar ? st.descAr : st.descEn}</small>
          </button>
        );
      });
    }
    return SHOE_STYLES.map((st) => {
      const active = draft.shoeStyle === st.id;
      return (
        <button
          key={st.id}
          type="button"
          className={`cust-style-card ${active ? 'active' : ''}`}
          onClick={() => setDraft((p) => ({ ...p, shoeStyle: st.id }))}
        >
          {active && <span className="cust-style-check"><Check size={12} strokeWidth={3} /></span>}
          <strong>{ar ? st.nameAr : st.nameEn}</strong>
          <small>{ar ? st.descAr : st.descEn}</small>
        </button>
      );
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="cust-modal-wrap"
        dir={ar ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cust-ribbon">
          <Shirt size={20} strokeWidth={2.6} />
          <h2>{ar ? 'تخصيص الشخصية' : 'Character Customization'}</h2>
        </div>
        <button
          type="button"
          className="cust-close-btn"
          aria-label={ar ? 'إغلاق' : 'Close'}
          onClick={onClose}
        >
          <X size={20} strokeWidth={3} />
        </button>

        <div role="dialog" aria-modal="true" className="modal-card cust-modal">
          <div className="cust-layout">
            {/* Left Visual Centerpiece: Live 3D Character Preview */}
            <div className="cust-stage-col">
              <div className="cust-hero-toggle">
                <button
                  type="button"
                  className={draftChar === 'boy' ? 'active' : ''}
                  onClick={() => setDraftChar('boy')}
                >
                  {ar ? 'ليو (ولد)' : 'Leo'}
                </button>
                <button
                  type="button"
                  className={draftChar === 'girl' ? 'active' : ''}
                  onClick={() => setDraftChar('girl')}
                >
                  {ar ? 'مايا (بنت)' : 'Maya'}
                </button>
              </div>

              <div className="cust-canvas-box">
                <div ref={hostRef} className="cust-canvas-host" />
                <div className="cust-stage-controls">
                  <button
                    type="button"
                    aria-label="Rotate left"
                    onClick={() => { yawRef.current -= 0.55; }}
                  >
                    <RotateCcw size={14} />
                  </button>
                  <span>{ar ? 'اسحب لتدوير الشخصية' : 'Drag to rotate'}</span>
                  <button
                    type="button"
                    aria-label="Rotate right"
                    onClick={() => { yawRef.current += 0.55; }}
                  >
                    <RotateCw size={14} />
                  </button>
                </div>
              </div>

              {/* Equipped Outfit Summary Strip */}
              <div className="cust-equipped-strip">
                <span className="cust-eq-pill">
                  <span className="cust-eq-dot" style={{ background: draft.tshirtColor }} />
                  {ar ? 'تيشيرت' : 'Tee'}
                </span>
                <span className="cust-eq-pill">
                  <span className="cust-eq-dot" style={{ background: draft.jacketStyle === 'none' ? '#334155' : draft.jacketColor }} />
                  {draft.jacketStyle === 'none' ? (ar ? 'بلا جاكيت' : 'No Jacket') : ar ? 'جاكيت' : 'Jacket'}
                </span>
                <span className="cust-eq-pill">
                  <span className="cust-eq-dot" style={{ background: draft.bottomType === 'shorts' ? draft.shortsColor : draft.pantsColor }} />
                  {draft.bottomType === 'shorts' ? (ar ? 'شورت' : 'Shorts') : ar ? 'بنطلون' : 'Pants'}
                </span>
                <span className="cust-eq-pill">
                  <span className="cust-eq-dot" style={{ background: draft.shoeColor }} />
                  {ar ? 'حذاء' : 'Shoes'}
                </span>
              </div>
            </div>

            {/* Right Panel: Category Navigation, Styles, Colors & Actions */}
            <div className="cust-controls-col">
              <div className="cust-cats" role="tablist">
                {categories.map((cat) => {
                  const Icon = cat.icon;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={category === cat.id}
                      className={category === cat.id ? 'active' : ''}
                      onClick={() => setCategory(cat.id)}
                    >
                      <Icon size={16} />
                      <span>{ar ? cat.labelAr : cat.labelEn}</span>
                    </button>
                  );
                })}
              </div>

              <div className="cust-panel-scroll">
                <div className="cust-section-head">
                  <span>{ar ? 'التصميم' : 'Style'}</span>
                  <span className="cust-free-tag">{ar ? 'مجاني ١٠٠٪' : '100% FREE'}</span>
                </div>
                <div className="cust-style-grid">{renderStyleCards()}</div>

                <div className="cust-section-head">
                  <span>{ar ? 'اللون' : 'Color'}</span>
                  <span style={{ color: '#94a3b8', fontSize: '0.72rem', textTransform: 'none' }}>
                    {(() => {
                      const sw = OUTFIT_COLORS.find((c) => c.hex.toLowerCase() === activeColor.toLowerCase());
                      return sw ? (ar ? sw.nameAr : sw.nameEn) : activeColor;
                    })()}
                  </span>
                </div>
                <div className="cust-swatch-grid">
                  {OUTFIT_COLORS.map((sw) => {
                    const isAct = activeColor.toLowerCase() === sw.hex.toLowerCase();
                    const isLight = sw.hex.toLowerCase() === '#f8fafc';
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        className={`cust-swatch ${isAct ? 'active' : ''}`}
                        style={{ background: sw.hex }}
                        title={ar ? sw.nameAr : sw.nameEn}
                        aria-label={ar ? sw.nameAr : sw.nameEn}
                        onClick={() => pickColor(sw.hex)}
                      >
                        {isAct && <Check size={16} strokeWidth={3} color={isLight ? '#0f172a' : '#fff'} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="cust-footer">
                <button type="button" className="cust-btn-reset" onClick={handleReset}>
                  <RotateCcw size={15} /> {ar ? 'إعادة للافتراضي' : 'Reset to Default'}
                </button>
                <button type="button" className="cust-btn-save" onClick={handleSave}>
                  <Save size={16} /> {ar ? 'حفظ الزي' : 'Save Outfit'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
