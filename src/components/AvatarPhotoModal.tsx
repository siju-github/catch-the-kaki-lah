/**
 * Interactive 3D Character Creator Studio & Custom Photo Upload Modal.
 * Replaces static avatar option picking with a live Three.js 3D Character Builder
 * where players sculpt their own 3D Kopitiam character (Skin Tone, 3D Hair/Hat,
 * Eyewear/Mask, Outfit Collar, Facial Hair, and 3D Kopitiam Prop), rotate it
 * on a 3D turntable, and capture it directly as their live in-game portrait.
 * Also supports uploading a personal photo via FileReader.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Camera,
  Dices,
  ImagePlus,
  RefreshCw,
  RotateCw,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';

export type HeadwearStyle3D =
  | 'kaki_beret'
  | 'inspector_fedora'
  | 'towkay_slick'
  | 'taitai_bun'
  | 'fixer_spiky'
  | 'hawker_cap';

export type EyewearStyle3D =
  | 'none'
  | 'gold_specs'
  | 'night_shades'
  | 'kaki_mask'
  | 'vip_monocle';

export type FacialStyle3D = 'smile' | 'mustache' | 'goatee';

export type PropStyle3D = 'kopi_cup' | 'magnifier' | 'gold_coin' | 'none';

export interface Custom3DCharacterConfig {
  skinHex: string;
  hairHex: string;
  outfitHex: string;
  accentHex: string;
  headwear: HeadwearStyle3D;
  eyewear: EyewearStyle3D;
  facial: FacialStyle3D;
  prop: PropStyle3D;
}

const SKIN_TONES = [
  { label: 'Warm Peranakan', hex: '#E8B48B' },
  { label: 'Fair Ivory', hex: '#F5CBA7' },
  { label: 'Golden Tan', hex: '#D4956A' },
  { label: 'Bronze Hawker', hex: '#B8764E' },
  { label: 'Rich Cocoa', hex: '#8D5534' },
  { label: 'Deep Espresso', hex: '#5C3520' },
];

const HAIR_COLORS = [
  { label: 'Kopi Charcoal', hex: '#1F242D' },
  { label: 'Dragonfruit Pink', hex: '#F43F5E' },
  { label: 'Electric Cyan', hex: '#06B6D4' },
  { label: 'Mango Gold', hex: '#F59E0B' },
  { label: 'Pandan Mint', hex: '#10B981' },
  { label: 'Neon Violet', hex: '#8B5CF6' },
];

const OUTFIT_COLORS = [
  { label: 'Pandan Mint Pop', outfit: '#059669', accent: '#34D399' },
  { label: 'Electric Cyan Wave', outfit: '#0284C7', accent: '#22D3EE' },
  { label: 'Mango Sunrise', outfit: '#D97706', accent: '#FDE047' },
  { label: 'Dragonfruit Rose', outfit: '#E11D48', accent: '#FB7185' },
  { label: 'Night-Market Violet', outfit: '#6D28D9', accent: '#C084FC' },
  { label: 'Coral Sunset', outfit: '#EA580C', accent: '#FDBA74' },
];

const HEADWEAR_LIST: { id: HeadwearStyle3D; label: string }[] = [
  { id: 'kaki_beret', label: 'Kaki Beret' },
  { id: 'inspector_fedora', label: 'Detective Fedora' },
  { id: 'towkay_slick', label: 'Towkay Swept Hair' },
  { id: 'taitai_bun', label: 'Jade Hairpin Bun' },
  { id: 'fixer_spiky', label: 'Spiky Street Hair' },
  { id: 'hawker_cap', label: 'Kopitiam Visor Cap' },
];

const EYEWEAR_LIST: { id: EyewearStyle3D; label: string }[] = [
  { id: 'gold_specs', label: 'Gold Kopi Specs' },
  { id: 'kaki_mask', label: 'Kaki Domino Mask' },
  { id: 'night_shades', label: 'Cool Night Shades' },
  { id: 'vip_monocle', label: 'Towkay Monocle' },
  { id: 'none', label: 'No Eyewear' },
];

const FACIAL_LIST: { id: FacialStyle3D; label: string }[] = [
  { id: 'smile', label: 'Clean Smile' },
  { id: 'mustache', label: 'Kopi Master Mustache' },
  { id: 'goatee', label: 'Fixer Goatee' },
];

const PROP_LIST: { id: PropStyle3D; label: string }[] = [
  { id: 'kopi_cup', label: '3D Kopi Cup' },
  { id: 'magnifier', label: '3D Magnifier' },
  { id: 'gold_coin', label: '500-Pt Gold Token' },
  { id: 'none', label: 'No Prop' },
];

interface AvatarPhotoModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentAvatarUrl: string | null;
  onSelectAvatar: (url: string | null) => void;
  onShuffleGamePortraits: () => void;
  playerName: string;
}

/**
 * Fallback 2D Canvas renderer that draws a stylized 3D-shaded portrait of the
 * Custom3DCharacterConfig whenever headless/non-WebGL mode is active.
 */
function render2DPortraitSnapshot(cfg: Custom3DCharacterConfig, playerName: string): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 420;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Studio background gradient
  const grad = ctx.createRadialGradient(180, 175, 25, 180, 210, 230);
  grad.addColorStop(0, cfg.outfitHex);
  grad.addColorStop(1, '#1E1450');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 360, 420);

  // Pedestal ring
  ctx.strokeStyle = cfg.accentHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(180, 365, 120, 26, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Torso / Shoulders
  ctx.fillStyle = cfg.outfitHex;
  ctx.beginPath();
  ctx.ellipse(180, 360, 100, 75, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.fillStyle = cfg.skinHex;
  ctx.beginPath();
  ctx.ellipse(180, 190, 62, 74, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair / Hat
  ctx.fillStyle = cfg.hairHex;
  ctx.beginPath();
  ctx.ellipse(180, 130, 70, 34, -0.1, Math.PI, Math.PI * 2);
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#140E0A';
  ctx.beginPath();
  ctx.arc(155, 182, 7, 0, Math.PI * 2);
  ctx.arc(205, 182, 7, 0, Math.PI * 2);
  ctx.fill();

  // Eyewear
  if (cfg.eyewear !== 'none') {
    ctx.strokeStyle = cfg.accentHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(134, 168, 40, 26);
    ctx.strokeRect(186, 168, 40, 26);
  }

  // Smile
  ctx.strokeStyle = '#5C2C16';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(180, 212, 22, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Name plaque
  ctx.fillStyle = '#160F38';
  ctx.fillRect(50, 368, 260, 34);
  ctx.strokeStyle = cfg.accentHex;
  ctx.strokeRect(50, 368, 260, 34);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`3D KAKI · ${playerName.slice(0, 18)}`, 180, 390);

  return canvas.toDataURL('image/png');
}

export function AvatarPhotoModal({
  isOpen,
  onClose,
  currentAvatarUrl,
  onSelectAvatar,
  onShuffleGamePortraits,
  playerName,
}: AvatarPhotoModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rotationYRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);
  const lastPointerXRef = useRef<number>(0);

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string>('Drag 3D character to rotate · Customize traits below');
  const [config, setConfig] = useState<Custom3DCharacterConfig>({
    skinHex: SKIN_TONES[0].hex,
    hairHex: HAIR_COLORS[1].hex,
    outfitHex: OUTFIT_COLORS[1].outfit,
    accentHex: OUTFIT_COLORS[1].accent,
    headwear: 'kaki_beret',
    eyewear: 'gold_specs',
    facial: 'smile',
    prop: 'kopi_cup',
  });

  const configRef = useRef<Custom3DCharacterConfig>(config);
  configRef.current = config;

  // Build & update the Three.js 3D character scene inside the modal
  useEffect(() => {
    if (!isOpen) return;
    const container = viewportRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    let isSoftwareGl = false;
    try {
      const probeCanvas = document.createElement('canvas');
      const gl =
        (probeCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
        (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
      if (!gl) return;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        preserveDrawingBuffer: true, // Required so we can snapshot the 3D character to a Data URL!
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const width = container.clientWidth || 320;
    const height = container.clientHeight || 280;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x1e1450, 1);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 40);
    camera.position.set(0, 0.55, 4.3);
    camera.lookAt(0, 0.25, 0);
    cameraRef.current = camera;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Studio 3-point lighting
    const hemi = new THREE.HemisphereLight(0xfef08a, 0x312e81, 1.05);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.35);
    keyLight.position.set(2.8, 4.2, 3.8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x22d3ee, 1.45);
    rimLight.position.set(-3.2, 2.2, -2.5);
    scene.add(rimLight);

    // Character Root Group
    const characterRoot = new THREE.Group();
    scene.add(characterRoot);

    const rebuildCharacterMeshes = (cfg: Custom3DCharacterConfig) => {
      while (characterRoot.children.length > 0) {
        characterRoot.remove(characterRoot.children[0]);
      }

      const skinMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(cfg.skinHex),
        roughness: 0.48,
        metalness: 0.05,
      });
      const hairMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(cfg.hairHex),
        roughness: 0.55,
        metalness: 0.12,
      });
      const outfitMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(cfg.outfitHex),
        roughness: 0.42,
        metalness: 0.22,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(cfg.accentHex),
        emissive: new THREE.Color(cfg.accentHex),
        emissiveIntensity: 0.22,
        roughness: 0.25,
        metalness: 0.82,
      });
      const darkMat = new THREE.MeshStandardMaterial({
        color: 0x111827,
        roughness: 0.2,
        metalness: 0.5,
      });
      const whiteMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.2,
      });

      // 1. Turntable Pedestal & Gold Rim
      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(1.25, 1.4, 0.18, 32),
        new THREE.MeshStandardMaterial({ color: 0x3b1d7a, roughness: 0.4, metalness: 0.35 })
      );
      pedestal.position.y = -1.05;
      characterRoot.add(pedestal);

      const pedestalRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.26, 0.04, 12, 48),
        accentMat
      );
      pedestalRing.rotation.x = Math.PI / 2;
      pedestalRing.position.y = -0.96;
      characterRoot.add(pedestalRing);

      // 2. Sculpted Torso & Kopitiam Collar
      const torso = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.88, 0.95, 28),
        outfitMat
      );
      torso.position.y = -0.5;
      characterRoot.add(torso);

      const collarRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.06, 12, 32),
        accentMat
      );
      collarRing.rotation.x = Math.PI / 2;
      collarRing.position.y = -0.04;
      characterRoot.add(collarRing);

      // 3. Neck & Sculpted 3D Head
      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 0.28, 20),
        skinMat
      );
      neck.position.y = 0.06;
      characterRoot.add(neck);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.56, 32, 28), skinMat);
      head.scale.set(0.95, 1.08, 0.95);
      head.position.y = 0.56;
      characterRoot.add(head);

      // 4. Ears & 3D Nose
      const leftEar = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 16), skinMat);
      leftEar.position.set(-0.52, 0.54, 0);
      characterRoot.add(leftEar);

      const rightEar = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 16), skinMat);
      rightEar.position.set(0.52, 0.54, 0);
      characterRoot.add(rightEar);

      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 16), skinMat);
      nose.rotation.x = Math.PI * 0.42;
      nose.position.set(0, 0.53, 0.54);
      characterRoot.add(nose);

      // 5. Expressive 3D Eyes, Pupils & Brows
      [-0.2, 0.2].forEach((xOffset) => {
        const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), whiteMat);
        sclera.position.set(xOffset, 0.62, 0.46);
        characterRoot.add(sclera);

        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 14), darkMat);
        pupil.position.set(xOffset, 0.62, 0.52);
        characterRoot.add(pupil);

        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.04), hairMat);
        brow.position.set(xOffset, 0.74, 0.48);
        brow.rotation.z = xOffset < 0 ? 0.1 : -0.1;
        characterRoot.add(brow);
      });

      // 6. Facial Expression / Mustache / Goatee
      const smileArc = new THREE.Mesh(
        new THREE.TorusGeometry(0.13, 0.024, 10, 24, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.4 })
      );
      smileArc.rotation.z = Math.PI;
      smileArc.position.set(0, 0.41, 0.5);
      characterRoot.add(smileArc);

      if (cfg.facial === 'mustache' || cfg.facial === 'goatee') {
        const stacheLeft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.06), hairMat);
        stacheLeft.position.set(-0.08, 0.44, 0.52);
        stacheLeft.rotation.z = 0.22;
        characterRoot.add(stacheLeft);

        const stacheRight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.06), hairMat);
        stacheRight.position.set(0.08, 0.44, 0.52);
        stacheRight.rotation.z = -0.22;
        characterRoot.add(stacheRight);
      }
      if (cfg.facial === 'goatee') {
        const goatee = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 14), hairMat);
        goatee.rotation.x = Math.PI;
        goatee.position.set(0, 0.24, 0.46);
        characterRoot.add(goatee);
      }

      // 7. 3D Headwear / Hair Style
      if (cfg.headwear === 'kaki_beret') {
        const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.5, 0.22, 28), hairMat);
        beret.position.set(0.05, 1.04, 0);
        beret.rotation.z = -0.16;
        characterRoot.add(beret);

        const beretBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), accentMat);
        beretBadge.position.set(-0.22, 1.06, 0.46);
        characterRoot.add(beretBadge);
      } else if (cfg.headwear === 'inspector_fedora') {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.05, 32), hairMat);
        brim.position.set(0, 0.98, 0);
        characterRoot.add(brim);

        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.52, 0.34, 28), hairMat);
        crown.position.set(0, 1.15, 0);
        characterRoot.add(crown);

        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.525, 0.525, 0.07, 28), accentMat);
        band.position.set(0, 1.03, 0);
        characterRoot.add(band);
      } else if (cfg.headwear === 'taitai_bun') {
        const hairCap = new THREE.Mesh(
          new THREE.SphereGeometry(0.57, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.55),
          hairMat
        );
        hairCap.position.y = 0.6;
        characterRoot.add(hairCap);

        const topBun = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 20), hairMat);
        topBun.position.set(0, 1.22, -0.08);
        characterRoot.add(topBun);

        const jadePin = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 12), accentMat);
        jadePin.rotation.z = Math.PI * 0.42;
        jadePin.position.set(0, 1.22, -0.08);
        characterRoot.add(jadePin);
      } else if (cfg.headwear === 'fixer_spiky') {
        for (let i = 0; i < 7; i++) {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.38, 12), hairMat);
          const angle = (i / 7) * Math.PI * 1.4 - Math.PI * 0.7;
          spike.position.set(Math.sin(angle) * 0.32, 1.08, Math.cos(angle) * 0.18);
          spike.rotation.z = -angle * 0.45;
          characterRoot.add(spike);
        }
      } else if (cfg.headwear === 'hawker_cap') {
        const capDome = new THREE.Mesh(
          new THREE.SphereGeometry(0.57, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.52),
          outfitMat
        );
        capDome.position.y = 0.62;
        characterRoot.add(capDome);

        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.04, 0.38), accentMat);
        visor.position.set(0, 0.92, 0.48);
        visor.rotation.x = 0.15;
        characterRoot.add(visor);
      } else {
        // towkay_slick
        const slickTop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.88), hairMat);
        slickTop.position.set(0, 1.02, -0.02);
        characterRoot.add(slickTop);
      }

      // 8. 3D Eyewear / Mask
      if (cfg.eyewear === 'gold_specs' || cfg.eyewear === 'night_shades') {
        const isShades = cfg.eyewear === 'night_shades';
        [-0.2, 0.2].forEach((xOffset) => {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.13, 0.022, 10, 24),
            accentMat
          );
          ring.position.set(xOffset, 0.62, 0.54);
          characterRoot.add(ring);

          if (isShades) {
            const lens = new THREE.Mesh(
              new THREE.CircleGeometry(0.12, 20),
              darkMat
            );
            lens.position.set(xOffset, 0.62, 0.545);
            characterRoot.add(lens);
          }
        });
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.025), accentMat);
        bridge.position.set(0, 0.63, 0.54);
        characterRoot.add(bridge);
      } else if (cfg.eyewear === 'kaki_mask') {
        const dominoMask = new THREE.Mesh(
          new THREE.BoxGeometry(0.78, 0.24, 0.12),
          darkMat
        );
        dominoMask.position.set(0, 0.62, 0.48);
        characterRoot.add(dominoMask);
      } else if (cfg.eyewear === 'vip_monocle') {
        const monocle = new THREE.Mesh(
          new THREE.TorusGeometry(0.14, 0.025, 12, 28),
          accentMat
        );
        monocle.position.set(0.2, 0.62, 0.54);
        characterRoot.add(monocle);
      }

      // 9. 3D Hand Prop (Kopi Cup / Magnifying Glass / 500-Pt Gold Coin)
      if (cfg.prop === 'kopi_cup') {
        const cupGroup = new THREE.Group();
        const cupBody = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.14, 0.28, 24),
          whiteMat
        );
        const cupBand = new THREE.Mesh(
          new THREE.CylinderGeometry(0.183, 0.16, 0.08, 24),
          new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.3 })
        );
        cupGroup.add(cupBody);
        cupGroup.add(cupBand);
        cupGroup.position.set(0.76, -0.22, 0.48);
        cupGroup.rotation.z = -0.15;
        characterRoot.add(cupGroup);
      } else if (cfg.prop === 'magnifier') {
        const magRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.18, 0.03, 12, 28),
          accentMat
        );
        magRing.position.set(0.76, -0.05, 0.5);
        characterRoot.add(magRing);

        const magHandle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.03, 0.28, 14),
          darkMat
        );
        magHandle.position.set(0.86, -0.26, 0.5);
        magHandle.rotation.z = -0.4;
        characterRoot.add(magHandle);
      } else if (cfg.prop === 'gold_coin') {
        const coin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.24, 0.06, 28),
          accentMat
        );
        coin.rotation.x = Math.PI / 2;
        coin.position.set(0.76, -0.15, 0.5);
        characterRoot.add(coin);
      }
    };

    rebuildCharacterMeshes(configRef.current);
    (scene as unknown as { rebuild?: (c: Custom3DCharacterConfig) => void }).rebuild =
      rebuildCharacterMeshes;

    let frameId = 0;
    let disposed = false;
    const startMs = performance.now();

    const animate = () => {
      if (disposed) return;
      const elapsed = (performance.now() - startMs) / 1000;
      if (!isDraggingRef.current) {
        rotationYRef.current = Math.sin(elapsed * 0.9) * 0.38;
      }
      characterRoot.rotation.y = rotationYRef.current;
      characterRoot.position.y = Math.sin(elapsed * 2.1) * 0.03;

      renderer.render(scene, camera);
      frameId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      envTarget.dispose();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [isOpen]);

  // Whenever `config` changes while modal is open, immediately rebuild the 3D meshes in place
  useEffect(() => {
    const scene = sceneRef.current as unknown as {
      rebuild?: (c: Custom3DCharacterConfig) => void;
    } | null;
    if (scene && typeof scene.rebuild === 'function') {
      scene.rebuild(config);
      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
    }
  }, [config]);

  const capture3DCharacterSnapshot = useCallback(
    (targetConfig: Custom3DCharacterConfig) => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      if (renderer && scene && camera) {
        try {
          const rebuildFn = (
            scene as unknown as { rebuild?: (c: Custom3DCharacterConfig) => void }
          ).rebuild;
          if (rebuildFn) rebuildFn(targetConfig);
          renderer.render(scene, camera);
          const dataUrl = renderer.domElement.toDataURL('image/png');
          if (dataUrl && dataUrl.startsWith('data:image/png')) {
            return dataUrl;
          }
        } catch {
          // Fall back to 2D canvas portrait generator
        }
      }
      return render2DPortraitSnapshot(targetConfig, playerName);
    },
    [playerName]
  );

  const handleRandomize3DCharacter = () => {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const outfitPair = pick(OUTFIT_COLORS);
    const nextConfig: Custom3DCharacterConfig = {
      skinHex: pick(SKIN_TONES).hex,
      hairHex: pick(HAIR_COLORS).hex,
      outfitHex: outfitPair.outfit,
      accentHex: outfitPair.accent,
      headwear: pick(HEADWEAR_LIST).id,
      eyewear: pick(EYEWEAR_LIST).id,
      facial: pick(FACIAL_LIST).id,
      prop: pick(PROP_LIST).id,
    };
    setConfig(nextConfig);
    const snap = capture3DCharacterSnapshot(nextConfig);
    if (snap) {
      onSelectAvatar(snap);
      setStatusBanner('Randomized 3D character applied to your Kopitiam seat!');
    }
  };

  const handleSaveAndApply3DCharacter = () => {
    const snap = capture3DCharacterSnapshot(config);
    if (snap) {
      onSelectAvatar(snap);
      setStatusBanner('Your custom 3D character is now active!');
    }
    onClose();
  };

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a valid image file (PNG, JPG, WebP, or GIF).');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setUploadError('Image must be smaller than 6 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSelectAvatar(reader.result);
        setStatusBanner('Uploaded photo applied to your seat!');
      }
    };
    reader.onerror = () => {
      setUploadError('Could not read the selected photo.');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create Your 3D Character or Upload Photo"
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-b from-[#251659] via-[#1C1647] to-[#151138] text-white p-4 sm:p-6 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-indigo-400/35 pb-3.5">
          <div>
            <div className="font-mono text-xs font-bold text-cyan-300">
              3D CHARACTER CREATOR STUDIO &amp; PHOTO UPLOAD
            </div>
            <h2 className="font-display font-extrabold text-lg sm:text-xl text-white">
              Build Your 3D Kopitiam Character for {playerName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close 3D Character Creator"
            className="min-w-[38px] min-h-[38px] rounded-xl bg-[#2E1E6A] hover:bg-indigo-700/60 border border-cyan-400/40 flex items-center justify-center text-cyan-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main 2-Column 3D Studio Layout */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Left Column: Interactive Three.js 3D Character Turntable Viewport */}
          <div className="md:col-span-5 flex flex-col gap-3">
            <div
              ref={viewportRef}
              data-testid="character-3d-creator-viewport"
              onPointerDown={(e) => {
                isDraggingRef.current = true;
                lastPointerXRef.current = e.clientX;
              }}
              onPointerMove={(e) => {
                if (!isDraggingRef.current) return;
                const dx = e.clientX - lastPointerXRef.current;
                lastPointerXRef.current = e.clientX;
                rotationYRef.current += dx * 0.015;
              }}
              onPointerUp={() => {
                isDraggingRef.current = false;
              }}
              onPointerLeave={() => {
                isDraggingRef.current = false;
              }}
              className="relative w-full h-64 sm:h-72 rounded-2xl border-2 border-cyan-400/60 bg-[#1E1450] overflow-hidden cursor-grab active:cursor-grabbing select-none shadow-inner"
            />

            <div className="flex items-center justify-between gap-2 text-xs text-cyan-100 px-1">
              <span className="flex items-center gap-1.5">
                <RotateCw className="w-3.5 h-3.5 text-cyan-300" />
                <span className="truncate">{statusBanner}</span>
              </span>
            </div>

            {/* Randomize 3D Character & Upload Photo Buttons */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleRandomize3DCharacter}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-[#2B1D66] hover:bg-indigo-700/60 border border-cyan-400/45 text-cyan-100 font-display font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <Dices className="w-4 h-4 text-amber-300" />
                <span>Randomize 3D</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
                aria-label="Upload Your Own Photo File"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-[#2B1D66] hover:bg-indigo-700/60 border border-pink-400/45 text-pink-100 font-display font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <ImagePlus className="w-4 h-4 text-pink-300" />
                <span>Upload Photo</span>
              </button>
            </div>

            {currentAvatarUrl && (
              <div className="p-2.5 rounded-xl bg-[#1A1344] border border-cyan-400/40 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={currentAvatarUrl}
                    alt="Current active seat portrait"
                    className="w-9 h-9 rounded-lg object-cover border border-amber-300 shrink-0"
                  />
                  <span className="text-xs text-white truncate">Active Seat Portrait</span>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectAvatar(null)}
                  className="text-[11px] font-mono text-cyan-300 hover:underline shrink-0"
                >
                  Reset
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Live 3D Character Trait Customizer Controls */}
          <div className="md:col-span-7 space-y-3.5">
            {/* 1. Skin Tone Swatches */}
            <div>
              <label className="block font-mono text-[11px] font-bold text-cyan-300 mb-1.5">
                1. 3D SKIN TONE
              </label>
              <div className="flex flex-wrap gap-2">
                {SKIN_TONES.map((tone) => (
                  <button
                    key={tone.hex}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, skinHex: tone.hex }))}
                    title={tone.label}
                    aria-label={`Skin Tone ${tone.label}`}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all ${
                      config.skinHex === tone.hex
                        ? 'bg-cyan-400/25 border-cyan-300 text-white ring-1 ring-cyan-300'
                        : 'bg-[#1D154A] border-indigo-400/35 text-indigo-100'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-white/40 shrink-0"
                      style={{ backgroundColor: tone.hex }}
                    />
                    <span>{tone.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 2. 3D Headwear / Hair Style */}
            <div>
              <label className="block font-mono text-[11px] font-bold text-cyan-300 mb-1.5">
                2. 3D HEADWEAR &amp; HAIRSTYLE
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {HEADWEAR_LIST.map((hw) => (
                  <button
                    key={hw.id}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, headwear: hw.id }))}
                    className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                      config.headwear === hw.id
                        ? 'bg-gradient-to-r from-amber-400 to-pink-500 text-[#160F38] border-amber-300 font-bold'
                        : 'bg-[#1D154A] border-indigo-400/35 text-indigo-100 hover:text-cyan-200'
                    }`}
                  >
                    {hw.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Hair / Hat Color */}
            <div>
              <label className="block font-mono text-[11px] font-bold text-cyan-300 mb-1.5">
                3. HAIR &amp; HAT COLOR
              </label>
              <div className="flex flex-wrap gap-2">
                {HAIR_COLORS.map((hc) => (
                  <button
                    key={hc.hex}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, hairHex: hc.hex }))}
                    className={`px-2.5 py-1 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                      config.hairHex === hc.hex
                        ? 'bg-cyan-400/25 border-cyan-300 text-white'
                        : 'bg-[#1D154A] border-indigo-400/35 text-indigo-100'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0"
                      style={{ backgroundColor: hc.hex }}
                    />
                    <span>{hc.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 4. 3D Eyewear / Mask & Facial Style */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[11px] font-bold text-cyan-300 mb-1.5">
                  4. 3D EYEWEAR / MASK
                </label>
                <div className="grid grid-cols-1 gap-1.5">
                  {EYEWEAR_LIST.map((ew) => (
                    <button
                      key={ew.id}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, eyewear: ew.id }))}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold text-left ${
                        config.eyewear === ew.id
                          ? 'bg-cyan-400/25 border-cyan-300 text-white'
                          : 'bg-[#1D154A] border-indigo-400/35 text-indigo-100'
                      }`}
                    >
                      {ew.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block font-mono text-[11px] font-bold text-cyan-300 mb-1.5">
                    5. FACIAL STYLE
                  </label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {FACIAL_LIST.map((fc) => (
                      <button
                        key={fc.id}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, facial: fc.id }))}
                        className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold text-left ${
                          config.facial === fc.id
                            ? 'bg-cyan-400/25 border-cyan-300 text-white'
                            : 'bg-[#1D154A] border-indigo-400/35 text-indigo-100'
                        }`}
                      >
                        {fc.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[11px] font-bold text-cyan-300 mb-1.5">
                    6. 3D KOPITIAM PROP
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PROP_LIST.map((pr) => (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, prop: pr.id }))}
                        className={`min-h-[34px] px-2 py-1 rounded-lg border text-xs font-semibold ${
                          config.prop === pr.id
                            ? 'bg-cyan-400/25 border-cyan-300 text-white'
                            : 'bg-[#1D154A] border-indigo-400/35 text-indigo-100'
                        }`}
                      >
                        {pr.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* 7. 3D Outfit Color Theme */}
            <div>
              <label className="block font-mono text-[11px] font-bold text-cyan-300 mb-1.5">
                7. OUTFIT &amp; COLLAR THEME
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {OUTFIT_COLORS.map((oc) => (
                  <button
                    key={oc.label}
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        outfitHex: oc.outfit,
                        accentHex: oc.accent,
                      }))
                    }
                    className={`min-h-[36px] px-2.5 py-1 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                      config.outfitHex === oc.outfit
                        ? 'bg-cyan-400/25 border-cyan-300 text-white'
                        : 'bg-[#1D154A] border-indigo-400/35 text-indigo-100'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0"
                      style={{ backgroundColor: oc.accent }}
                    />
                    <span className="truncate">{oc.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {uploadError && (
          <div
            role="alert"
            className="p-2.5 rounded-xl bg-rose-950/90 border border-rose-400/70 text-xs text-rose-200"
          >
            {uploadError}
          </div>
        )}

        {/* Footer Actions: Shuffle Table Portraits & Save 3D Character */}
        <div className="pt-3 border-t border-indigo-400/35 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={onShuffleGamePortraits}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#2B1D66] hover:bg-indigo-700/60 border border-cyan-400/45 text-cyan-100 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Shuffle Other Table Portraits</span>
          </button>

          <button
            type="button"
            onClick={handleSaveAndApply3DCharacter}
            className="min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-pink-500 hover:from-amber-300 hover:to-pink-400 text-[#160F38] font-display font-extrabold text-sm sm:text-base shadow-lg flex items-center justify-center gap-2"
          >
            <UserCheck className="w-4 h-4" />
            <span>Save &amp; Use My 3D Character</span>
          </button>
        </div>
      </div>
    </div>
  );
}
