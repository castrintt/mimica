'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import {
  D6_ROLL_DURATION_MS,
  D20_ROLL_DURATION_MS,
  DICE_STALE_GRACE_MS,
} from '@/lib/types';
import type { DiceRollPhase, RoomCategory } from '@/lib/types';

export interface ThreeDiceCanvasProps {
  kind: 'd20' | 'category';
  rollId?: string | null;
  startedAt?: number | null;
  phase: DiceRollPhase;
  value?: number | null;
  category?: RoomCategory | null;
  size?: number;
  onAnimationComplete?: (rollId: string, targetValue: number | RoomCategory) => void;
}

const CAT_META: Record<RoomCategory, { letter: string; label: string; bg: string; shade: string }> = {
  Pessoa: { letter: 'P', label: 'PESSOA', bg: '#FF5A5F', shade: '#C92A32' },
  Objeto: { letter: 'O', label: 'OBJETO', bg: '#3B82F6', shade: '#1D4ED8' },
  Acao: { letter: 'A', label: 'AÇÃO', bg: '#10B981', shade: '#047857' },
  Lazer: { letter: 'L', label: 'LAZER', bg: '#F59E0B', shade: '#B45309' },
  Dificil: { letter: 'D', label: 'DIFÍCIL', bg: '#EC4899', shade: '#BE185D' },
  Filme: { letter: 'F', label: 'FILME', bg: '#06B6D4', shade: '#0E7490' },
  Livre: { letter: 'V', label: 'LIVRE', bg: '#A78BFA', shade: '#6C5CE7' },
};

// BoxGeometry material order: +x, -x, +y, -y, +z, -z
const BOX_FACE_ORDER: RoomCategory[] = [
  'Acao',    // +x (right)
  'Lazer',   // -x (left)
  'Dificil', // +y (top)
  'Filme',   // -y (bottom)
  'Pessoa',  // +z (front)
  'Objeto',  // -z (back)
];

// Target quaternions that orient each BoxGeometry face directly toward the +Z camera
const CATEGORY_TARGET_EULER: Record<RoomCategory, THREE.Euler> = {
  Pessoa: new THREE.Euler(0, 0, 0),
  Objeto: new THREE.Euler(0, Math.PI, 0),
  Acao: new THREE.Euler(0, -Math.PI / 2, 0),
  Lazer: new THREE.Euler(0, Math.PI / 2, 0),
  Dificil: new THREE.Euler(Math.PI / 2, 0, 0),
  Filme: new THREE.Euler(-Math.PI / 2, 0, 0),
  Livre: new THREE.Euler(Math.PI, 0, 0),
};

// Subtle alternating purple shades matching the Stitch palette
const D20_FACE_COLORS = ['#7C3AED', '#6D28D9', '#5B21B6'];

interface BakedFrame {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
}

const ANTICIPATION_RATIO = 0.08;
const ALIGN_START_RATIO = 0.7;

function bakeTrajectory(kind: 'd20' | 'category', steps: number): { frames: BakedFrame[]; qEnd: THREE.Quaternion } {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -28, 0) });
  const groundMat = new CANNON.Material({ friction: 0.4, restitution: 0.42 });
  const groundBody = new CANNON.Body({
    type: CANNON.Body.STATIC,
    shape: new CANNON.Plane(),
    material: groundMat,
  });
  groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  groundBody.position.set(0, -1.15, 0);
  world.addBody(groundBody);

  const diceMat = new CANNON.Material({ friction: 0.35, restitution: 0.48 });
  world.addContactMaterial(
    new CANNON.ContactMaterial(groundMat, diceMat, {
      friction: 0.38,
      restitution: 0.45,
    }),
  );

  const body = new CANNON.Body({
    mass: 1,
    material: diceMat,
    shape:
      kind === 'category'
        ? new CANNON.Box(new CANNON.Vec3(0.76, 0.76, 0.76))
        : new CANNON.Sphere(1.05),
    linearDamping: 0.2,
    angularDamping: 0.2,
  });
  body.position.set(0, 0.35, 0);
  body.velocity.set(
    (Math.random() - 0.5) * 1.4,
    8.4 + Math.random() * 1.8,
    (Math.random() - 0.5) * 0.8,
  );
  body.angularVelocity.set(
    (Math.random() > 0.5 ? 1 : -1) * (11 + Math.random() * 6),
    (Math.random() > 0.5 ? 1 : -1) * (12 + Math.random() * 6),
    (Math.random() - 0.5) * 8,
  );
  world.addBody(body);

  const frames: BakedFrame[] = [];
  for (let i = 0; i < steps; i++) {
    world.step(1 / 60);
    // Gently pull position back to center over the last 30% so it settles right on stage
    const t = i / (steps - 1);
    const settleRaw = t > ALIGN_START_RATIO ? (t - ALIGN_START_RATIO) / (1 - ALIGN_START_RATIO) : 0;
    const settle = settleRaw * settleRaw * (3 - 2 * settleRaw);
    const x = THREE.MathUtils.lerp(THREE.MathUtils.clamp(body.position.x, -0.35, 0.35), 0, settle);
    const y = THREE.MathUtils.lerp(Math.max(body.position.y, -0.38), 0, settle);
    const z = THREE.MathUtils.lerp(THREE.MathUtils.clamp(body.position.z, -0.35, 0.35), 0, settle);
    frames.push({
      pos: new THREE.Vector3(x, y, z),
      quat: new THREE.Quaternion(
        body.quaternion.x,
        body.quaternion.y,
        body.quaternion.z,
        body.quaternion.w,
      ),
    });
  }

  return {
    frames,
    qEnd: frames[frames.length - 1].quat.clone(),
  };
}

function sampleTrajectory(
  frames: BakedFrame[],
  t: number,
  outPos: THREE.Vector3,
  outQuat: THREE.Quaternion,
) {
  const maxIdx = frames.length - 1;
  const fIdx = THREE.MathUtils.clamp(t, 0, 1) * maxIdx;
  const i0 = Math.floor(fIdx);
  const i1 = Math.min(maxIdx, i0 + 1);
  const frac = fIdx - i0;
  outPos.lerpVectors(frames[i0].pos, frames[i1].pos, frac);
  outQuat.slerpQuaternions(frames[i0].quat, frames[i1].quat, frac);
}

function makeCategoryTexture(cat: RoomCategory): THREE.CanvasTexture {
  const { letter, label, bg, shade } = CAT_META[cat];
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, shade);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle rounded inner bevel
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 228, 228);

  // Highlight sheen
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.ellipse(90, 56, 90, 36, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // Letter
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 120px Nunito, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 128, 118);

  // Label
  ctx.font = '800 28px Nunito, system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(label, 128, 198);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeD20FaceTexture(num: number, bgHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 256);

  const grad = ctx.createRadialGradient(128, 110, 12, 128, 128, 140);
  grad.addColorStop(0, 'rgba(221, 214, 254, 0.24)');
  grad.addColorStop(1, 'rgba(59, 7, 100, 0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const text = String(num);
  const isTwoDigits = text.length === 2;
  ctx.font = isTwoDigits
    ? '900 64px "JetBrains Mono", monospace'
    : '900 72px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Exact centroid of UV triangle (v_top=0.92, v_base=0.14 -> v_c=0.40 -> canvas y=(1-0.40)*256=153.6)
  const cx = 128;
  const cy = 154;

  ctx.lineWidth = 6;
  ctx.strokeStyle = '#2E1065';
  ctx.shadowColor = 'rgba(46, 16, 101, 0.65)';
  ctx.shadowBlur = 6;
  ctx.strokeText(text, cx, cy);

  ctx.fillStyle = '#FFFFFF';
  ctx.shadowBlur = 0;
  ctx.fillText(text, cx, cy);

  // Discreet underline for 6 and 9 for clarity at any angle
  if (num === 6 || num === 9) {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy + 32);
    ctx.lineTo(cx + 16, cy + 32);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function ThreeDiceCanvas({
  kind,
  rollId = null,
  startedAt = null,
  phase,
  value = null,
  category = null,
  size = 184,
  onAnimationComplete,
}: ThreeDiceCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({ rollId, startedAt, phase, value, category });
  stateRef.current = { rollId, startedAt, phase, value, category };

  const onAnimationCompleteRef = useRef(onAnimationComplete);
  onAnimationCompleteRef.current = onAnimationComplete;

  const activeRollIdRef = useRef<string | null>(null);
  const completedRollIdRef = useRef<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Scene & Camera
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 1.35, 5.2);
    camera.lookAt(0, 0.1, 0);

    // Renderer
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Lighting
    scene.add(new THREE.AmbientLight(0xffffff, 0.85));

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.05);
    keyLight.position.set(3.5, 6, 4.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.radius = 4;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xddd6fe, 0.55);
    fillLight.position.set(-4, -1, 2);
    scene.add(fillLight);

    // Invisible shadow-receiving ground plane
    const groundGeo = new THREE.PlaneGeometry(10, 10);
    const groundMat = new THREE.ShadowMaterial({ opacity: 0.18 });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = -1.15;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    // Root physics-controlled group + innerGroup offset for deterministic landing
    const rootGroup = new THREE.Group();
    const innerGroup = new THREE.Group();
    rootGroup.add(innerGroup);
    scene.add(rootGroup);

    const disposables: { dispose: () => void }[] = [groundGeo, groundMat];
    const d20FaceQuats: THREE.Quaternion[] = [];

    if (kind === 'category') {
      const geo = new THREE.BoxGeometry(1.52, 1.52, 1.52);
      const mats = BOX_FACE_ORDER.map((cat) => {
        const tex = makeCategoryTexture(cat);
        disposables.push(tex);
        const mat = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.32,
          metalness: 0.08,
        });
        disposables.push(mat);
        return mat;
      });
      disposables.push(geo);
      const mesh = new THREE.Mesh(geo, mats);
      mesh.castShadow = true;
      innerGroup.add(mesh);
    } else {
      const geo = new THREE.IcosahedronGeometry(1.16, 0);
      const posAttr = geo.getAttribute('position');
      const uvArray = new Float32Array(posAttr.count * 2);
      const mats: THREE.MeshStandardMaterial[] = [];

      const camDir = new THREE.Vector3()
        .copy(camera.position)
        .sub(new THREE.Vector3(0, 0.1, 0))
        .normalize();
      const camUp = new THREE.Vector3(0, 1, 0);
      const camRight = new THREE.Vector3().crossVectors(camUp, camDir).normalize();
      const orthoCamUp = new THREE.Vector3().crossVectors(camDir, camRight).normalize();
      const camBasis = new THREE.Matrix4().makeBasis(camRight, orthoCamUp, camDir);

      const v0 = new THREE.Vector3();
      const v1 = new THREE.Vector3();
      const v2 = new THREE.Vector3();
      const edge1 = new THREE.Vector3();
      const edge2 = new THREE.Vector3();
      const normal = new THREE.Vector3();
      const centroid = new THREE.Vector3();
      const faceUp = new THREE.Vector3();
      const faceRight = new THREE.Vector3();
      const faceBasis = new THREE.Matrix4();

      geo.clearGroups();

      for (let i = 0; i < 20; i++) {
        const base = i * 3;
        v0.fromBufferAttribute(posAttr, base);
        v1.fromBufferAttribute(posAttr, base + 1);
        v2.fromBufferAttribute(posAttr, base + 2);

        centroid.copy(v0).add(v1).add(v2).divideScalar(3);
        edge1.copy(v1).sub(v0);
        edge2.copy(v2).sub(v0);
        normal.crossVectors(edge1, edge2).normalize();
        if (normal.dot(centroid) < 0) normal.negate();

        faceUp.copy(v0).sub(centroid).normalize();
        faceRight.crossVectors(faceUp, normal).normalize();
        faceUp.crossVectors(normal, faceRight).normalize();

        uvArray[base * 2] = 0.5;
        uvArray[base * 2 + 1] = 0.92;
        uvArray[(base + 1) * 2] = 0.08;
        uvArray[(base + 1) * 2 + 1] = 0.14;
        uvArray[(base + 2) * 2] = 0.92;
        uvArray[(base + 2) * 2 + 1] = 0.14;

        faceBasis.makeBasis(faceRight, faceUp, normal);
        const rotMat = new THREE.Matrix4().copy(camBasis).multiply(faceBasis.clone().invert());
        d20FaceQuats.push(new THREE.Quaternion().setFromRotationMatrix(rotMat));

        geo.addGroup(base, 3, i);
        const tex = makeD20FaceTexture(i + 1, D20_FACE_COLORS[i % D20_FACE_COLORS.length]);
        const mat = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.3,
          metalness: 0.12,
          flatShading: true,
        });
        disposables.push(tex, mat);
        mats.push(mat);
      }

      geo.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));

      const edgesGeo = new THREE.EdgesGeometry(geo);
      const edgesMat = new THREE.LineBasicMaterial({
        color: 0xddd6fe,
        transparent: true,
        opacity: 0.9,
      });
      disposables.push(geo, edgesGeo, edgesMat);

      const mesh = new THREE.Mesh(geo, mats);
      mesh.castShadow = true;
      mesh.add(new THREE.LineSegments(edgesGeo, edgesMat));
      innerGroup.add(mesh);
    }

    const idleQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.32, -0.35, 0));

    const getTargetQuat = (val: number | null, cat: RoomCategory | null): THREE.Quaternion => {
      if (kind === 'category') {
        return cat
          ? new THREE.Quaternion().setFromEuler(CATEGORY_TARGET_EULER[cat])
          : idleQuat.clone();
      }
      if (val != null && val >= 1 && val <= 20 && d20FaceQuats[val - 1]) {
        return d20FaceQuats[val - 1].clone();
      }
      return (d20FaceQuats[19] || idleQuat).clone();
    };

    const getTargetValue = (
      val: number | null | undefined,
      cat: RoomCategory | null | undefined,
    ): number | RoomCategory | null => {
      if (kind === 'category') return cat ?? null;
      return val ?? null;
    };

    const durationMs = kind === 'category' ? D6_ROLL_DURATION_MS : D20_ROLL_DURATION_MS;
    const bakeSteps = Math.max(60, Math.round((durationMs / 1000) * 60));

    // Initial resting orientation based on initial phase
    if (stateRef.current.phase === 'revealed') {
      innerGroup.quaternion.copy(
        getTargetQuat(stateRef.current.value ?? null, stateRef.current.category ?? null),
      );
    } else {
      innerGroup.quaternion.copy(idleQuat);
    }
    rootGroup.quaternion.identity();
    rootGroup.position.set(0, 0, 0);

    interface ActiveRoll {
      id: string;
      frames: BakedFrame[];
      qEnd: THREE.Quaternion;
      innerStart: THREE.Quaternion;
      startWorldQuat: THREE.Quaternion;
      rollStartPerf: number;
    }

    let activeRoll: ActiveRoll | null = null;
    let rafId = 0;
    let pendingCompleteRafId: number | null = null;
    let pendingCompleteRollId: string | null = null;

    const cancelPendingComplete = () => {
      if (pendingCompleteRafId !== null) {
        cancelAnimationFrame(pendingCompleteRafId);
        pendingCompleteRafId = null;
        pendingCompleteRollId = null;
      }
    };

    const snapToTarget = (val: number | null, cat: RoomCategory | null) => {
      rootGroup.position.set(0, 0, 0);
      rootGroup.quaternion.identity();
      innerGroup.quaternion.copy(getTargetQuat(val, cat));
    };

    const snapToIdle = () => {
      rootGroup.position.set(0, 0, 0);
      rootGroup.quaternion.identity();
      innerGroup.quaternion.copy(idleQuat);
    };

    const scheduleCompleteOnce = (id: string, target: number | RoomCategory | null) => {
      if (completedRollIdRef.current === id) return;
      completedRollIdRef.current = id;
      if (activeRollIdRef.current === id) {
        activeRollIdRef.current = null;
      }
      if (target == null || !onAnimationCompleteRef.current) return;
      cancelPendingComplete();
      pendingCompleteRollId = id;
      pendingCompleteRafId = requestAnimationFrame(() => {
        pendingCompleteRafId = null;
        if (pendingCompleteRollId !== id) return;
        pendingCompleteRollId = null;
        onAnimationCompleteRef.current?.(id, target);
      });
    };

    const tmpPos = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpAntiQuat = new THREE.Quaternion();
    const tmpCurrentWorldQuat = new THREE.Quaternion();
    const tmpInnerEnd = new THREE.Quaternion();
    const antiEuler = new THREE.Euler(-0.18, 0.14, -0.06);
    const antiPeakQuat = new THREE.Quaternion().setFromEuler(antiEuler);

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const {
        rollId: curRollId,
        startedAt: curStartedAt,
        phase: curPhase,
        value: curVal,
        category: curCat,
      } = stateRef.current;

      if (curPhase === 'rolling') {
        const isNewRoll =
          curRollId != null &&
          curRollId !== activeRollIdRef.current &&
          curRollId !== completedRollIdRef.current;

        if (isNewRoll) {
          // Cancel any previous roll cleanly without firing its callback
          activeRoll = null;
          cancelPendingComplete();
          activeRollIdRef.current = curRollId;

          const isStale =
            curStartedAt != null &&
            Date.now() - curStartedAt > durationMs + DICE_STALE_GRACE_MS;

          if (prefersReducedMotion || isStale) {
            snapToTarget(curVal ?? null, curCat ?? null);
            scheduleCompleteOnce(curRollId, getTargetValue(curVal, curCat));
          } else {
            let initialElapsedMs = 0;
            if (curStartedAt != null) {
              const delta = Date.now() - curStartedAt;
              if (Math.abs(delta) < 5000) {
                initialElapsedMs = Math.max(0, delta);
              }
            }
            const baked = bakeTrajectory(kind, bakeSteps);
            tmpCurrentWorldQuat.copy(rootGroup.quaternion).multiply(innerGroup.quaternion);
            const innerStart = baked.frames[0].quat
              .clone()
              .invert()
              .multiply(tmpCurrentWorldQuat);

            activeRoll = {
              id: curRollId,
              frames: baked.frames,
              qEnd: baked.qEnd,
              innerStart,
              startWorldQuat: tmpCurrentWorldQuat.clone(),
              rollStartPerf: performance.now() - initialElapsedMs,
            };
          }
        }

        if (activeRoll) {
          const rawT = THREE.MathUtils.clamp(
            (performance.now() - activeRoll.rollStartPerf) / durationMs,
            0,
            1,
          );

          if (rawT >= 1) {
            const finishedId = activeRoll.id;
            activeRoll = null;
            snapToTarget(curVal ?? null, curCat ?? null);
            if (completedRollIdRef.current !== finishedId) {
              completedRollIdRef.current = finishedId;
              if (activeRollIdRef.current === finishedId) {
                activeRollIdRef.current = null;
              }
              const finalTarget = getTargetValue(curVal, curCat);
              if (finalTarget != null) {
                onAnimationCompleteRef.current?.(finishedId, finalTarget);
              }
            }
          } else if (rawT < ANTICIPATION_RATIO) {
            // Subtle micro-anticipation dip & wind-up before launch
            const a = rawT / ANTICIPATION_RATIO;
            const dip = Math.sin(a * Math.PI);
            rootGroup.position.set(0, -0.14 * dip, 0);
            tmpAntiQuat.copy(activeRoll.startWorldQuat).multiply(antiPeakQuat);
            rootGroup.quaternion.identity();
            innerGroup.quaternion.slerpQuaternions(
              activeRoll.startWorldQuat,
              tmpAntiQuat,
              dip * 0.65,
            );
          } else {
            // Fast launch and progressive deceleration (ease-out cubic blended for natural physics)
            const u = (rawT - ANTICIPATION_RATIO) / (1 - ANTICIPATION_RATIO);
            const easeOutCubic = 1 - Math.pow(1 - u, 3);
            const trajT = u * 0.35 + easeOutCubic * 0.65;

            sampleTrajectory(activeRoll.frames, trajT, tmpPos, tmpQuat);
            // Smoothly blend position out of (0,0,0) right after anticipation to avoid any pop
            if (u < 0.12) {
              const launchBlend = u / 0.12;
              tmpPos.multiplyScalar(launchBlend * launchBlend * (3 - 2 * launchBlend));
            }

            if (rawT < ALIGN_START_RATIO) {
              // Free-spin phase: no biasing toward the target face
              rootGroup.position.copy(tmpPos);
              rootGroup.quaternion.copy(tmpQuat);
              innerGroup.quaternion.copy(activeRoll.innerStart);
            } else {
              // Final ~30%: smooth continuous slerp into the exact target face without snapping
              const alignRaw = (rawT - ALIGN_START_RATIO) / (1 - ALIGN_START_RATIO);
              const alignBlend = alignRaw * alignRaw * (3 - 2 * alignRaw);
              rootGroup.position.copy(tmpPos).multiplyScalar(1 - alignBlend);
              rootGroup.quaternion.copy(tmpQuat);

              const qTargetFace = getTargetQuat(curVal ?? null, curCat ?? null);
              tmpInnerEnd.copy(activeRoll.qEnd).invert().multiply(qTargetFace);
              innerGroup.quaternion.slerpQuaternions(
                activeRoll.innerStart,
                tmpInnerEnd,
                alignBlend,
              );
            }
          }
        }
      } else if (curPhase === 'revealed') {
        activeRoll = null;
        snapToTarget(curVal ?? null, curCat ?? null);
      } else {
        // idle
        activeRoll = null;
        activeRollIdRef.current = null;
        snapToIdle();
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      cancelPendingComplete();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [kind, size]);

  return (
    <div
      ref={containerRef}
      style={{ width: size, height: size }}
      className="flex items-center justify-center select-none pointer-events-none"
      aria-hidden="true"
    />
  );
}
