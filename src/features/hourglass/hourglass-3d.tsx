"use client";

import { Environment, Lightformer, Sparkles } from "@react-three/drei";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { SceneCanvas, useSceneQuality } from "@/components/three/scene-canvas";
import { useFirebaseEmulators } from "@/lib/firebase/config";
import type { HourglassFrame } from "./frame";
import {
  HALF_HEIGHT,
  INNER_HEIGHT,
  chamberProfile,
  glassProfile,
  sandLevels,
} from "./geometry";
import {
  BREAK_SAND,
  FALL_PERIOD,
  FOCUS_SAND,
  createGrainMaterial,
  createSandMaterial,
  radialTexture,
} from "./materials";

const FLIP_SECONDS = 1.15;
const GRAINS = 96;
const NECK_Y = 0.02;
const FALL_DISTANCE = NECK_Y + INNER_HEIGHT;
const GRAVITY = (2 * FALL_DISTANCE) / (FALL_PERIOD * FALL_PERIOD);
const CAP_Y = HALF_HEIGHT + 0.05;
const PILLAR_RADIUS = 0.69;
// One pillar behind the glass, two at the front corners: the stream stays visible.
const PILLAR_ANGLES = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
const SWAY = 0.42;
/** Scratch colour; only used synchronously inside a single frame callback. */
const PALETTE = new THREE.Color();
const INK = new THREE.Color();
/** Resting yaw, so the rear pillar never lines up behind the stream. */
const BASE_YAW = 0.28;

/** What the scene last drew; exposed to the emulator-only browser checks. */
export type HourglassProbe = {
  frames: number;
  progress: number;
  display: number;
  flowing: boolean;
  flipping: boolean;
  tone: number;
};

declare global {
  interface Window {
    __focusflowHourglass?: HourglassProbe;
  }
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const damp = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));

function lathe(points: Array<[number, number]>, segments: number) {
  return new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  );
}

/** Window-wide pointer position in −1…1, for a gentle parallax. */
function usePointer(enabled: boolean) {
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    if (!enabled || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      pointer.current = { x: 0, y: 0 };
      return;
    }
    const onMove = (event: PointerEvent) => {
      pointer.current = {
        x: (event.clientX / window.innerWidth) * 2 - 1,
        y: (event.clientY / window.innerHeight) * 2 - 1,
      };
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [enabled]);
  return pointer;
}

function Hourglass({ read, light }: { read: () => HourglassFrame; light: boolean }) {
  const { ambientMotion, active } = useSceneQuality();
  const outer = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const stream = useRef<THREE.Mesh>(null);
  const pileGlow = useRef<THREE.Sprite>(null);
  const neckGlow = useRef<THREE.Sprite>(null);
  const shadow = useRef<THREE.Mesh>(null);
  // Per-frame uniform writes go through refs; the memoized assets stay immutable.
  const topMesh = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>(null);
  const bottomMesh = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>(null);
  const grainMesh =
    useRef<THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>>(null);
  const hovered = useRef(false);
  const pointer = usePointer(ambientMotion);
  const probe = useRef<HourglassProbe>({
    frames: 0,
    progress: 0,
    display: 0,
    flowing: false,
    flipping: false,
    tone: 0,
  });
  useEffect(() => {
    if (!useFirebaseEmulators) return;
    window.__focusflowHourglass = probe.current;
    return () => {
      delete window.__focusflowHourglass;
    };
  }, []);

  const assets = useMemo(() => {
    const glass = lathe(glassProfile(), 96);
    const chamber = lathe(chamberProfile(), 72);
    const lower = chamber.clone();
    lower.scale(1, -1, 1);
    // Mirroring flips the winding (normals are mirrored by scale already).
    const index = lower.getIndex();
    if (index) {
      const arr = index.array as Uint16Array | Uint32Array;
      for (let i = 0; i < arr.length; i += 3)
        [arr[i + 1], arr[i + 2]] = [arr[i + 2], arr[i + 1]];
      index.needsUpdate = true;
    }

    const grainGeometry = new THREE.IcosahedronGeometry(1, 0);
    const seeds = new Float32Array(GRAINS);
    for (let i = 0; i < GRAINS; i++) {
      // Deterministic golden-ratio jitter keeps the stream irregular but reproducible.
      seeds[i] = (i + ((i * 0.618034) % 1) * 0.5) / GRAINS;
    }
    grainGeometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));

    return {
      glass,
      upper: chamber,
      lower,
      grainGeometry,
      topSand: createSandMaterial(FOCUS_SAND),
      bottomSand: createSandMaterial(FOCUS_SAND),
      grains: createGrainMaterial(FOCUS_SAND, FALL_DISTANCE),
      glowTexture: radialTexture("rgba(255,255,255,1)", "rgba(255,255,255,0)"),
      shadowTexture: radialTexture("rgba(8,6,20,0.85)", "rgba(8,6,20,0)"),
    };
  }, []);

  useEffect(
    () => () => {
      assets.glass.dispose();
      assets.upper.dispose();
      assets.lower.dispose();
      assets.grainGeometry.dispose();
      assets.topSand.dispose();
      assets.bottomSand.dispose();
      assets.grains.dispose();
      assets.glowTexture.dispose();
      assets.shadowTexture.dispose();
    },
    [assets],
  );

  const anim = useRef({
    display: -1,
    flip: -1,
    tone: 0,
    hover: 0,
    flowing: false,
    flowStart: 1e9,
    flowStop: 1e9,
    spin: 0,
    px: 0,
    py: 0,
  });
  // Parked: whatever happened meanwhile, the next view starts from the current
  // sand level (as a fresh scene would) instead of easing or flipping to it.
  useEffect(() => {
    if (active) return;
    anim.current.display = -1;
    anim.current.flip = -1;
  }, [active]);

  useFrame((state, delta) => {
    const topMaterial = topMesh.current?.material;
    const bottomMaterial = bottomMesh.current?.material;
    const grainMaterial = grainMesh.current?.material;
    if (!topMaterial || !bottomMaterial || !grainMaterial) return;
    const a = anim.current;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.1);
    const frame = read();
    const toneTarget = frame.tone === "break" ? 1 : 0;

    if (a.display < 0) {
      a.display = frame.progress;
      a.tone = toneTarget;
    }

    // A new phase after a finished one turns the hourglass over.
    if (a.flip < 0 && a.display > 0.97 && frame.progress < 0.05 && !frame.settled) {
      if (ambientMotion) a.flip = 0;
      else a.display = frame.progress;
    }
    if (a.flip >= 0) {
      a.flip += dt / FLIP_SECONDS;
      if (a.flip >= 1) {
        a.flip = -1;
        a.display = frame.progress;
      }
    } else if (!ambientMotion || Math.abs(frame.progress - a.display) <= 0.02) {
      a.display = frame.progress;
    } else {
      // Resets and recoveries ease the sand instead of jumping.
      a.display = damp(a.display, frame.progress, 5, dt);
    }

    a.tone = ambientMotion ? damp(a.tone, toneTarget, 3, dt) : toneTarget;
    a.hover = damp(a.hover, hovered.current ? 1 : 0, 6, dt);

    const flipping = a.flip >= 0;
    const flipT = flipping ? easeInOut(a.flip) : 0;
    const levels = sandLevels(flipping ? 1 : a.display);
    const top = topMaterial.uniforms;
    const bottom = bottomMaterial.uniforms;

    if (flipping && a.flip >= 0.5) {
      // Second half of the turn: the full chamber is now upside, its sand
      // resting against the neck, which becomes the next phase's start.
      const next = sandLevels(frame.progress);
      top.uLevel.value = -10;
      bottom.uDir.value = -1;
      bottom.uLevel.value = -next.top;
      bottom.uCurve.value = next.topCurve;
      bottom.uRadius.value = next.topRadius;
    } else {
      top.uDir.value = 1;
      top.uLevel.value = levels.topEmpty ? -10 : levels.top;
      top.uCurve.value = levels.topCurve;
      top.uRadius.value = levels.topRadius;
      bottom.uDir.value = 1;
      bottom.uLevel.value = levels.bottomEmpty ? -10 : levels.bottom;
      bottom.uCurve.value = levels.bottomCurve;
      bottom.uRadius.value = levels.bottomRadius;
    }

    const flowing = frame.flowing && !flipping && !levels.topEmpty;
    const p = probe.current;
    p.frames += 1;
    p.progress = frame.progress;
    p.display = a.display;
    p.flowing = flowing;
    p.flipping = flipping;
    p.tone = a.tone;
    if (flowing !== a.flowing) {
      a.flowing = flowing;
      if (flowing) {
        a.flowStart = t;
        a.flowStop = 1e9;
      } else {
        a.flowStop = t;
      }
    }

    const palette = PALETTE;
    for (const material of [topMaterial, bottomMaterial]) {
      const u = material.uniforms;
      u.uTime.value = t;
      u.uFlow.value = flowing ? 1 : 0;
      u.uHighlight.value = a.hover;
      (u.uDeep.value as THREE.Color).lerpColors(FOCUS_SAND.deep, BREAK_SAND.deep, a.tone);
      (u.uGlow.value as THREE.Color).lerpColors(FOCUS_SAND.glow, BREAK_SAND.glow, a.tone);
      (u.uHot.value as THREE.Color).lerpColors(FOCUS_SAND.hot, BREAK_SAND.hot, a.tone);
    }
    palette.lerpColors(FOCUS_SAND.glow, BREAK_SAND.glow, a.tone);
    INK.lerpColors(FOCUS_SAND.deep, BREAK_SAND.deep, a.tone);

    const grains = grainMaterial.uniforms;
    grains.uTime.value = t;
    grains.uTop.value = NECK_Y;
    grains.uBottom.value = levels.pileTop;
    grains.uFlowStart.value = ambientMotion ? a.flowStart : 1e9;
    grains.uFlowStop.value = a.flowStop;
    (grains.uGlow.value as THREE.Color).copy(palette);
    (grains.uDeep.value as THREE.Color).copy(INK);
    grains.uInk.value = light ? 1 : 0;
    grainMaterial.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;

    // A thin continuous thread between the grains; it drains after a pause.
    if (stream.current) {
      const fall = (s: number) => 0.5 * GRAVITY * s * s;
      const topY = a.flowing ? NECK_Y : NECK_Y - fall(Math.max(0, t - a.flowStop));
      const bottomY = ambientMotion
        ? Math.max(levels.pileTop, NECK_Y - fall(Math.max(0, t - a.flowStart)))
        : levels.pileTop;
      const length = topY - bottomY;
      const visible = length > 0.004 && (a.flowing || ambientMotion) && !flipping;
      stream.current.visible = visible;
      if (visible) {
        stream.current.position.y = (topY + bottomY) / 2;
        stream.current.scale.set(1, length, 1);
      }
      (stream.current.material as THREE.MeshBasicMaterial).color.copy(
        light ? INK : palette,
      );
    }

    if (pileGlow.current) {
      const material = pileGlow.current.material;
      pileGlow.current.position.y = levels.bottomEmpty
        ? -INNER_HEIGHT
        : levels.pileTop - 0.05;
      material.opacity =
        (levels.bottomEmpty ? 0 : 0.22) + (flowing ? 0.18 : 0) + a.hover * 0.1;
      material.color.copy(palette);
    }
    if (neckGlow.current) {
      const material = neckGlow.current.material;
      material.opacity = damp(material.opacity, flowing ? 0.55 : 0, 4, dt);
      material.color.copy(palette);
    }

    if (inner.current) inner.current.rotation.z = flipT * Math.PI;
    if (outer.current) {
      if (ambientMotion) {
        a.spin += dt;
        a.px = damp(a.px, pointer.current.x, 2.5, dt);
        a.py = damp(a.py, pointer.current.y, 2.5, dt);
      } else {
        a.px = 0;
        a.py = 0;
      }
      const float = ambientMotion ? Math.sin(t * 0.8) * 0.05 : 0;
      outer.current.position.y = float;
      // A slow sway rather than a full turn, so no pillar crosses the stream.
      const sway = Math.sin(a.spin * 0.11) * SWAY;
      outer.current.rotation.set(
        0.06 + a.py * 0.12,
        BASE_YAW + sway + a.px * 0.28,
        a.px * -0.04,
      );
      if (shadow.current) {
        const material = shadow.current.material as THREE.MeshBasicMaterial;
        const scale = 2.2 - float * 2;
        shadow.current.scale.set(scale, scale, 1);
        material.opacity = (light ? 0.22 : 0.5) - float;
      }
    }
  });

  const onOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    hovered.current = true;
  };
  const onOut = () => {
    hovered.current = false;
  };

  const frameColor = light ? "#5b5677" : "#34304a";
  const accentColor = light ? "#8b74f0" : "#b7a3ff";

  return (
    <>
      <group ref={outer}>
        <group ref={inner}>
          <mesh ref={topMesh} geometry={assets.upper} material={assets.topSand} />
          <mesh ref={bottomMesh} geometry={assets.lower} material={assets.bottomSand} />
          <mesh ref={stream} visible={false} renderOrder={2}>
            <cylinderGeometry args={[0.0065, 0.0065, 1, 8, 1, true]} />
            <meshBasicMaterial
              transparent
              opacity={light ? 0.7 : 0.85}
              blending={light ? THREE.NormalBlending : THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          <instancedMesh
            ref={grainMesh}
            args={[assets.grainGeometry, assets.grains, GRAINS]}
            frustumCulled={false}
            renderOrder={2}
          />
          <sprite ref={pileGlow} scale={[1.3, 0.8, 1]} renderOrder={2}>
            <spriteMaterial
              map={assets.glowTexture}
              transparent
              opacity={0}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </sprite>
          <sprite
            ref={neckGlow}
            position={[0, NECK_Y, 0]}
            scale={[0.42, 0.42, 1]}
            renderOrder={2}
          >
            <spriteMaterial
              map={assets.glowTexture}
              transparent
              opacity={0}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </sprite>

          {/* Clear glass: inner wall first, then the outer wall over the grains. */}
          <mesh geometry={assets.glass} renderOrder={1}>
            <Glass side={THREE.BackSide} envMapIntensity={0.7} light={light} />
          </mesh>
          <mesh
            geometry={assets.glass}
            renderOrder={3}
            onPointerOver={onOver}
            onPointerOut={onOut}
          >
            <Glass side={THREE.FrontSide} envMapIntensity={2} light={light} />
          </mesh>

          {[1, -1].map((side) => (
            <group key={side} position={[0, side * CAP_Y, 0]}>
              <mesh>
                <cylinderGeometry args={[0.8, 0.8, 0.1, 72]} />
                <meshStandardMaterial
                  color={frameColor}
                  metalness={1}
                  roughness={0.24}
                  envMapIntensity={1.4}
                />
              </mesh>
              <mesh position={[0, -side * 0.065, 0]}>
                {/* Open band: a closed disc here would hide the bottom of the sand. */}
                <cylinderGeometry args={[0.6, 0.66, 0.035, 72, 1, true]} />
                <meshStandardMaterial
                  color={frameColor}
                  metalness={1}
                  roughness={0.18}
                  envMapIntensity={1.4}
                />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.8, 0.016, 12, 96]} />
                <meshStandardMaterial
                  color={accentColor}
                  metalness={1}
                  roughness={0.12}
                  envMapIntensity={1.6}
                  emissive={accentColor}
                  emissiveIntensity={0.12}
                />
              </mesh>
            </group>
          ))}
          {PILLAR_ANGLES.map((angle) => (
            <group
              key={angle}
              position={[
                Math.cos(angle) * PILLAR_RADIUS,
                0,
                Math.sin(angle) * PILLAR_RADIUS,
              ]}
            >
              <mesh>
                <cylinderGeometry args={[0.026, 0.026, 2 * HALF_HEIGHT, 16]} />
                <meshStandardMaterial
                  color={frameColor}
                  metalness={1}
                  roughness={0.2}
                  envMapIntensity={1.5}
                />
              </mesh>
              {[1, -1].map((side) => (
                <mesh key={side} position={[0, side * (HALF_HEIGHT - 0.04), 0]}>
                  <sphereGeometry args={[0.042, 16, 12]} />
                  <meshStandardMaterial
                    color={accentColor}
                    metalness={1}
                    roughness={0.15}
                    envMapIntensity={1.6}
                  />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      </group>
      <mesh ref={shadow} position={[0, -CAP_Y - 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={assets.shadowTexture} transparent depthWrite={false} />
      </mesh>
    </>
  );
}

/**
 * Lets reflections, not a milky body, carry the glass: alpha follows the
 * reflected light and the colour is added on top (premultiplied blending), so
 * the sand stays crisp behind it and highlights glow over the aurora. Cheaper
 * than `transmission`, which re-renders the whole scene every frame.
 */
function reflectiveAlpha(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `float glassLight = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
    gl_FragColor = vec4(outgoingLight, clamp(diffuseColor.a + glassLight * 0.65, 0.0, 1.0));`,
  );
}

function Glass({
  side,
  envMapIntensity,
  light,
}: {
  side: THREE.Side;
  envMapIntensity: number;
  light: boolean;
}) {
  return (
    <meshPhysicalMaterial
      color="#000000"
      emissive={light ? "#8b74f0" : "#c4b5fd"}
      emissiveIntensity={light ? 0.04 : 0.035}
      metalness={0}
      roughness={0.05}
      ior={1.5}
      clearcoat={1}
      clearcoatRoughness={0.04}
      envMapIntensity={envMapIntensity}
      transparent
      opacity={light ? 0.1 : 0.07}
      depthWrite={false}
      side={side}
      blending={THREE.CustomBlending}
      blendSrc={THREE.OneFactor}
      blendDst={THREE.OneMinusSrcAlphaFactor}
      blendSrcAlpha={THREE.OneFactor}
      blendDstAlpha={THREE.OneMinusSrcAlphaFactor}
      onBeforeCompile={reflectiveAlpha}
    />
  );
}

/** Keeps the scene current when the canvas renders on demand (reduced motion). */
function DemandTicker({ version, running }: { version: unknown; running: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const { live, active } = useSceneQuality();
  useEffect(() => {
    if (!active) return;
    invalidate();
    if (live || !running) return;
    const id = window.setInterval(() => invalidate(), 1000);
    return () => window.clearInterval(id);
  }, [active, invalidate, live, running, version]);
  return null;
}

function Studio({ light }: { light: boolean }) {
  return (
    <Environment resolution={128} frames={1}>
      <Lightformer
        form="rect"
        intensity={light ? 2.2 : 1.8}
        position={[0, 5, -2]}
        rotation-x={Math.PI / 2}
        scale={[8, 4, 1]}
      />
      <Lightformer
        form="rect"
        color="#8b5cf6"
        intensity={3}
        position={[-4, 0.5, 1]}
        rotation-y={Math.PI / 2}
        scale={[2, 7, 1]}
      />
      <Lightformer
        form="rect"
        color="#3b82f6"
        intensity={2.6}
        position={[4, -0.5, 1]}
        rotation-y={-Math.PI / 2}
        scale={[2, 7, 1]}
      />
      <Lightformer form="ring" intensity={1.4} position={[0, 1.5, 5]} scale={2.4} />
    </Environment>
  );
}

export interface Hourglass3DProps {
  read: () => HourglassFrame;
  fallback: ReactNode;
  /** Changes on every timer transition (re-render trigger in on-demand mode). */
  version: unknown;
  running: boolean;
  /** Ambient motion allowed (float, spin, parallax, flip, falling grains). */
  ambient: boolean;
  light: boolean;
  /** False while the scene is parked off the page (see HourglassHost). */
  active?: boolean;
  /** Changes whenever the scene is moved to another place on the page. */
  placement?: number;
  className?: string;
  label?: string;
  onFailure?: () => void;
}

/** The signature 3D hourglass. Lazy loaded; it only reads timer progress. */
export default function Hourglass3D({
  read,
  fallback,
  version,
  running,
  ambient,
  light,
  active,
  placement,
  className,
  label,
  onFailure,
}: Hourglass3DProps) {
  return (
    <SceneCanvas
      fallback={fallback}
      className={className}
      label={label}
      animate={ambient}
      active={active}
      placement={placement}
      onFailure={onFailure}
      maxFps={running ? 60 : 30}
      camera={{ position: [0, 0.35, 6.9], fov: 30 }}
    >
      <ambientLight intensity={light ? 0.9 : 0.45} />
      <directionalLight position={[2.5, 4, 3]} intensity={light ? 1.6 : 1.3} />
      <pointLight position={[-2.2, 0.6, 2]} intensity={9} color="#8b5cf6" distance={9} />
      <pointLight
        position={[2.4, -0.8, 1.6]}
        intensity={7}
        color="#3b82f6"
        distance={9}
      />
      <Studio light={light} />
      <Hourglass read={read} light={light} />
      {ambient && (
        <Sparkles
          count={26}
          scale={[3.2, 3.4, 2]}
          size={2.2}
          speed={0.25}
          opacity={light ? 0.45 : 0.7}
          color={light ? "#7c5cf0" : "#b9a6ff"}
          noise={0.6}
        />
      )}
      <DemandTicker version={version} running={running} />
    </SceneCanvas>
  );
}
