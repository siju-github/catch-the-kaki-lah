/**
 * Single Shared Lazy-Loaded 3D Hero Stage (Three.js WebGL + Clean 2D Fallback).
 * Used strictly for the two hero moments:
 * 1. 'CHIT_UNFOLD': Tactile Kopitiam Paper Chit with Wax Seal unfolding in 3D during DRAW.
 * 2. 'RESOLUTION_HEIST': "500 PTS STOLEN!" heist coin scatter vs "CASE CRACKED!" detective star trophy during RESOLUTION.
 *
 * Never mounts 5 canvases at once. Automatically degrades to a crisp 2D fallback
 * when WebGL is unavailable, `prefers-reduced-motion: reduce` is active, or `force2DFallback` is toggled.
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoleDefinition, RoundOutcome } from '../engine/types';
import { RoleSymbolIcon } from './RoleSymbolIcon';

export interface HeroStage3DProps {
  mode: 'CHIT_UNFOLD' | 'RESOLUTION_HEIST';
  isUnfolded?: boolean;
  role?: RoleDefinition | null;
  outcome?: RoundOutcome | null;
  force2DFallback?: boolean;
  onInteract?: () => void;
}

/** Detects whether WebGL2 or WebGL1 is available and whether it is a CPU software rasterizer */
function probeWebGlCapabilities(): { supported: boolean; isSoftwareGl: boolean } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { supported: false, isSoftwareGl: true };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      return { supported: false, isSoftwareGl: true };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

export default function HeroStage3D({
  mode,
  isUnfolded = false,
  role,
  outcome,
  force2DFallback = false,
  onInteract,
}: HeroStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const unfoldedRef = useRef<boolean>(isUnfolded);
  const modeRef = useRef(mode);
  const outcomeRef = useRef(outcome);

  unfoldedRef.current = isUnfolded;
  modeRef.current = mode;
  outcomeRef.current = outcome;

  const [useFallback2D, setUseFallback2D] = useState<boolean>(() => {
    if (force2DFallback) return true;
    if (typeof window !== 'undefined') {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if (reduced) return true;
    }
    return false;
  });

  useEffect(() => {
    if (force2DFallback) {
      setUseFallback2D(true);
      return;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) {
      setUseFallback2D(true);
      return;
    }
    const probe = probeWebGlCapabilities();
    if (!probe.supported) {
      setUseFallback2D(true);
    } else {
      setUseFallback2D(false);
    }
  }, [force2DFallback]);

  useEffect(() => {
    if (useFallback2D) return;
    const container = mountRef.current;
    if (!container) return;

    const { supported, isSoftwareGl } = probeWebGlCapabilities();
    if (!supported) {
      setUseFallback2D(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setUseFallback2D(true);
      return;
    }

    const width = container.clientWidth || 340;
    const height = container.clientHeight || 220;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 50);
    camera.position.set(0, 2.3, 4.6);
    camera.lookAt(0, 0.1, 0);

    // Studio environment reflection
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Warm/cool studio lighting contrast
    const hemiLight = new THREE.HemisphereLight(0xfde68a, 0x1e293b, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffedd5, 2.2);
    keyLight.position.set(3, 5, 4);
    keyLight.castShadow = !isSoftwareGl;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
    rimLight.position.set(-3, 2, -3);
    scene.add(rimLight);

    // Contact shadow disc grounded at y = -0.78
    const shadowGeo = new THREE.CircleGeometry(1.9, 32);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.position.y = -0.78;
    scene.add(shadowDisc);

    // Composite 7-part Kopitiam Chit Group (for CHIT_UNFOLD)
    const chitGroup = new THREE.Group();
    const paperMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.65,
      metalness: 0.08,
    });
    const innerGoldMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.22,
      roughness: 0.25,
      metalness: 0.85,
    });
    const sealMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      roughness: 0.3,
      metalness: 0.25,
    });
    const saucerMat = new THREE.MeshStandardMaterial({
      color: 0x3b1d7a,
      roughness: 0.35,
      metalness: 0.35,
    });

    // Part 1: Kopitiam wooden tray pedestal
    const trayMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.8, 0.16, 32), saucerMat);
    trayMesh.position.y = -0.7;
    chitGroup.add(trayMesh);

    // Part 2: Brass rim ring
    const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(1.66, 0.04, 12, 48), innerGoldMat);
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.y = -0.62;
    chitGroup.add(rimMesh);

    // Part 3: Center paper base leaf
    const baseLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 1.35), paperMat);
    baseLeaf.position.y = -0.1;
    chitGroup.add(baseLeaf);

    // Part 4: Embossed gold role plaque inside base leaf
    const innerPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 0.95), innerGoldMat);
    innerPlaque.position.y = -0.05;
    chitGroup.add(innerPlaque);

    // Part 5 & 6: Hinged upper paper flap + wax seal
    const flapPivot = new THREE.Group();
    flapPivot.position.set(0, -0.04, -0.67);
    const topFlap = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 1.35), paperMat);
    topFlap.position.set(0, 0, 0.67);
    flapPivot.add(topFlap);

    const waxSeal = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.08, 24), sealMat);
    waxSeal.position.set(0, 0.06, 0.67);
    flapPivot.add(waxSeal);

    // Part 7: Gold star emblem on the wax seal
    const sealStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), innerGoldMat);
    sealStar.position.set(0, 0.11, 0.67);
    flapPivot.add(sealStar);

    chitGroup.add(flapPivot);
    scene.add(chitGroup);

    // Composite 8-part Resolution Heist / Case Cracked Trophy Group (for RESOLUTION_HEIST)
    const heistGroup = new THREE.Group();
    const isStolen = outcomeRef.current !== 'CAUGHT';
    const badgeColor = isStolen ? 0xf43f5e : 0x10b981;
    const badgeMat = new THREE.MeshStandardMaterial({
      color: badgeColor,
      roughness: 0.25,
      metalness: 0.6,
    });

    const vaultBase = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 0.25, 32), saucerMat);
    vaultBase.position.y = -0.65;
    heistGroup.add(vaultBase);

    const centralCoin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.85, 0.18, 32),
      innerGoldMat
    );
    centralCoin.rotation.x = Math.PI / 2;
    centralCoin.position.y = 0.25;
    heistGroup.add(centralCoin);

    const coreEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), badgeMat);
    coreEmblem.position.set(0, 0.25, 0.14);
    heistGroup.add(coreEmblem);

    // Orbiting gold tokens (5 tokens for 500 points)
    const orbitTokens: THREE.Mesh[] = [];
    const tokenGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.08, 20);
    for (let i = 0; i < 5; i++) {
      const token = new THREE.Mesh(tokenGeo, innerGoldMat);
      token.rotation.x = Math.PI / 2;
      orbitTokens.push(token);
      heistGroup.add(token);
    }
    scene.add(heistGroup);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    const startTimeMs = performance.now();
    let lastFrameMs = startTimeMs;
    let currentFlapAngle = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 85);
          }
        };
        frameId = window.setTimeout(poll, 8);
      } else {
        frameId = window.setTimeout(cb, 90);
      }
    }

    function tick() {
      if (disposed) return;
      const nowMs = performance.now();
      const dt = Math.min((nowMs - lastFrameMs) / 1000, 0.05);
      lastFrameMs = nowMs;
      const elapsed = (nowMs - startTimeMs) / 1000;

      const activeMode = modeRef.current;
      chitGroup.visible = activeMode === 'CHIT_UNFOLD';
      heistGroup.visible = activeMode === 'RESOLUTION_HEIST';

      if (activeMode === 'CHIT_UNFOLD') {
        const targetAngle = unfoldedRef.current ? -Math.PI * 0.72 : -0.12;
        currentFlapAngle = THREE.MathUtils.damp(currentFlapAngle, targetAngle, 6, dt);
        flapPivot.rotation.x = currentFlapAngle;
        chitGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.25;
        chitGroup.position.y = Math.sin(elapsed * 2.0) * 0.04;
      } else {
        heistGroup.rotation.y = elapsed * 0.7;
        for (let i = 0; i < orbitTokens.length; i++) {
          const angle = elapsed * 1.6 + (i * Math.PI * 2) / 5;
          const radius = 1.35;
          orbitTokens[i].position.set(
            Math.cos(angle) * radius,
            0.25 + Math.sin(elapsed * 2.5 + i) * 0.18,
            Math.sin(angle) * radius * 0.45
          );
          orbitTokens[i].rotation.z = elapsed * 2 + i;
        }
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 340;
      const h = container.clientHeight || 220;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      envTarget.dispose();
      renderer.dispose();
    };
  }, [useFallback2D]);

  // Clean 2D Fallback when WebGL is disabled/unavailable or prefers-reduced-motion is active
  if (useFallback2D) {
    return (
      <div
        data-testid="hero-stage-2d-fallback"
        onClick={onInteract}
        className="relative w-full h-48 sm:h-56 rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-br from-[#371A75] via-[#212468] to-[#113158] flex flex-col items-center justify-center p-5 text-center select-none cursor-pointer overflow-hidden shadow-lg"
      >
        {mode === 'CHIT_UNFOLD' ? (
          <>
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400/30 to-pink-500/30 border-2 border-amber-300 flex items-center justify-center mb-3 text-amber-200 shadow-inner">
              {isUnfolded && role ? (
                <RoleSymbolIcon symbolName={role.symbolName} className="w-9 h-9" />
              ) : (
                <span className="font-mono font-bold text-2xl">?</span>
              )}
            </div>
            <div className="font-display font-bold text-lg text-white">
              {isUnfolded && role
                ? `Secret Chit: ${role.displayName} (${role.basePoints} PTS)`
                : 'Folded Kopitiam Paper Chit (2D Pop View)'}
            </div>
            <p className="text-xs text-cyan-200 mt-1">
              {isUnfolded
                ? 'Memorize your secret chit before the Inspector steps forward!'
                : 'Tap or swipe to unfold your secret role chit'}
            </p>
          </>
        ) : (
          <>
            <div
              className={`px-4 py-1.5 rounded-xl font-display font-extrabold text-xl tracking-wide mb-2 border-2 ${
                outcome === 'CAUGHT'
                  ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                  : 'bg-rose-950/90 border-rose-400 text-rose-200'
              }`}
            >
              {outcome === 'CAUGHT' ? 'CASE CRACKED! +100 VIP BONUS' : '500 PTS STOLEN BY KAKI!'}
            </div>
            <p className="text-xs text-cyan-100 max-w-md">
              {outcome === 'CAUGHT'
                ? 'The Inspector caught the Kaki red-handed and kept all 500 points!'
                : 'The Kaki slipped away into the night market with the Inspector’s 500 points!'}
            </p>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="hero-stage-3d-canvas"
      onClick={onInteract}
      className="relative w-full h-48 sm:h-56 rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-b from-[#331A70] via-[#212363] to-[#132C54] overflow-hidden cursor-pointer select-none shadow-lg"
    >
      {/* Dedicated isolated WebGL canvas mount container (zero backdrop-filter over canvas) */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Solid / RGBA HUD Caption Bar pinned at bottom of hero stage */}
      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between px-3 py-1.5 rounded-xl bg-[#160F38]/95 border border-cyan-400/40 text-xs">
        {mode === 'CHIT_UNFOLD' ? (
          <>
            <span className="font-semibold text-cyan-100">
              {isUnfolded && role
                ? `Unfolded: ${role.displayName}`
                : 'Sealed Kopitiam Paper Chit'}
            </span>
            <span className="font-mono tabular-nums font-bold text-amber-300">
              {isUnfolded && role ? `${role.basePoints} BASE PTS` : 'Tap / Swipe to Peek'}
            </span>
          </>
        ) : (
          <>
            <span className="font-display font-bold text-cyan-100">
              {outcome === 'CAUGHT' ? 'CASE CRACKED! 500 PTS PROTECTED' : '500 PTS STOLEN!'}
            </span>
            <span className="font-mono tabular-nums font-bold text-amber-300">
              {outcome === 'CAUGHT' ? '+100 VIP BONUS' : 'KAKI HEIST'}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
