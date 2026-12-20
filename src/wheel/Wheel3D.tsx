import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { WheelController } from './controller';
import type { ThemeDef } from '../theme/themes';
import { paintWheelFace } from './paint';
import { TAU } from './math';

export interface WheelRendererProps {
  controller: WheelController;
  theme: ThemeDef;
  performance: boolean;
  onContextLost?: () => void;
}

const R = 2; // face radius
const RIM_R = R + 0.13;
const BULBS = 28;

function makeGlowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function Environment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    scene.environment = env;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
      room.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose?.();
      });
    };
  }, [gl, scene]);
  return null;
}

function CameraRig() {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / Math.max(1, size.height);
    const half = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    // keep the hub exactly at the centre of the viewport so HTML overlays line up
    const needH = 2.72 / half;
    const needW = 2.42 / (half * aspect);
    const d = Math.max(needH, needW);
    cam.position.set(0, 0, d);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

function WheelScene({ controller, theme, performance }: WheelRendererProps) {
  const wheel = useRef<THREE.Group>(null);
  const tilt = useRef<THREE.Group>(null);
  const pointer = useRef<THREE.Group>(null);
  const bulbs = useRef<THREE.InstancedMesh>(null);
  const glow = useRef<THREE.Points>(null);
  const highlight = useRef<THREE.Mesh>(null);
  const highlightMat = useRef<THREE.MeshBasicMaterial>(null);
  const pegs = useRef<THREE.InstancedMesh>(null);
  const versionRef = useRef(-1);
  const { gl } = useThree();

  const faceCanvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = performance ? 1024 : 2048;
    return c;
  }, [performance]);
  const faceTex = useMemo(() => {
    const tex = new THREE.CanvasTexture(faceCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return tex;
  }, [faceCanvas, gl]);
  const glowTex = useMemo(makeGlowTexture, []);
  useEffect(() => () => {
    faceTex.dispose();
    glowTex.dispose();
  }, [faceTex, glowTex]);

  const bodyGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0, -0.14),
      new THREE.Vector2(R + 0.02, -0.14),
      new THREE.Vector2(R + 0.07, -0.09),
      new THREE.Vector2(R + 0.07, 0.07),
      new THREE.Vector2(R + 0.02, 0.12),
      new THREE.Vector2(0, 0.12),
    ];
    const g = new THREE.LatheGeometry(pts, 128);
    g.rotateX(Math.PI / 2);
    return g;
  }, []);
  const hubGeo = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * (Math.PI / 2);
      pts.push(new THREE.Vector2(Math.sin(a) * 0.46, Math.cos(a) * 0.2));
    }
    pts.push(new THREE.Vector2(0.46, 0));
    const g = new THREE.LatheGeometry(pts.reverse(), 64);
    g.rotateX(Math.PI / 2);
    return g;
  }, []);
  const pointerGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.42);
    s.bezierCurveTo(0.08, -0.25, 0.2, -0.05, 0.2, 0.08);
    s.absarc(0, 0.08, 0.2, 0, Math.PI, false);
    s.bezierCurveTo(-0.2, -0.05, -0.08, -0.25, 0, -0.42);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 4, curveSegments: 24 });
    g.translate(0, 0, -0.035);
    return g;
  }, []);
  useEffect(() => () => {
    bodyGeo.dispose();
    hubGeo.dispose();
    pointerGeo.dispose();
  }, [bodyGeo, hubGeo, pointerGeo]);

  const bulbPositions = useMemo(() => {
    const arr = new Float32Array(BULBS * 3);
    for (let i = 0; i < BULBS; i++) {
      const a = (i / BULBS) * TAU;
      arr[i * 3] = Math.sin(a) * RIM_R;
      arr[i * 3 + 1] = Math.cos(a) * RIM_R;
      arr[i * 3 + 2] = 0.2;
    }
    return arr;
  }, []);
  const glowColors = useMemo(() => new Float32Array(BULBS * 3), []);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), c: new THREE.Color(), a: new THREE.Color(theme.bulb), b: new THREE.Color(theme.bulbAlt), off: new THREE.Color('#3a3a4a'), gold: new THREE.Color('#FFD76A') }), [theme]);

  useEffect(() => {
    const mesh = bulbs.current;
    if (!mesh) return;
    for (let i = 0; i < BULBS; i++) {
      tmp.m.makeTranslation(bulbPositions[i * 3], bulbPositions[i * 3 + 1], bulbPositions[i * 3 + 2]);
      mesh.setMatrixAt(i, tmp.m);
      mesh.setColorAt(i, tmp.a);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [bulbPositions, tmp]);

  useFrame(() => {
    const f = controller.frame(Date.now(), window.performance.now());
    const n = Math.max(1, controller.segments.length);

    if (versionRef.current !== controller.version) {
      versionRef.current = controller.version;
      paintWheelFace(faceCanvas, controller.segments, controller.colors, theme.hub);
      faceTex.needsUpdate = true;
      const pm = pegs.current;
      if (pm) {
        const count = n > 1 && n <= 48 ? n : 0;
        pm.count = count;
        for (let i = 0; i < count; i++) {
          const a = (i / n) * TAU;
          tmp.m.makeRotationX(Math.PI / 2).setPosition(Math.sin(a) * (R - 0.07), Math.cos(a) * (R - 0.07), 0.17);
          pm.setMatrixAt(i, tmp.m);
        }
        pm.instanceMatrix.needsUpdate = true;
      }
    }

    if (wheel.current) wheel.current.rotation.z = -f.rotation;
    if (pointer.current) pointer.current.rotation.z = f.pointer;
    if (tilt.current) {
      tilt.current.rotation.x = -0.12 + Math.sin(f.time * 0.6) * 0.012;
      tilt.current.rotation.y = Math.sin(f.time * 0.4) * 0.025;
    }

    // highlight wedge for the selected segment
    const hl = controller.highlight;
    if (highlight.current && highlightMat.current) {
      highlight.current.visible = hl !== null && !f.spinning;
      if (hl !== null) {
        const th = TAU / n;
        const geo = highlight.current.geometry as THREE.CircleGeometry;
        const wanted = `${n}:${hl}`;
        if (highlight.current.userData.key !== wanted) {
          geo.dispose();
          highlight.current.geometry = new THREE.CircleGeometry(R * 0.995, 48, Math.PI / 2 - (hl + 1) * th, th);
          highlight.current.userData.key = wanted;
        }
        const t = (window.performance.now() - controller.highlightSince) / 1000;
        highlightMat.current.opacity = 0.16 + 0.14 * (0.5 + 0.5 * Math.sin(t * 6));
      }
    }

    // bulbs: chase while idle, racing while spinning, gold flash on result
    const mesh = bulbs.current;
    const pts = glow.current;
    if (mesh && pts) {
      const t = window.performance.now() / 1000;
      const spinBoost = f.spinning ? Math.min(1, Math.abs(f.speed) / 10) : 0;
      for (let i = 0; i < BULBS; i++) {
        let on: number;
        let col = i % 2 ? tmp.a : tmp.b;
        if (hl !== null && !f.spinning) {
          on = Math.sin(t * 10) > 0 ? 1 : 0.35;
          col = tmp.gold;
        } else if (f.spinning) {
          on = (Math.floor(t * (8 + 24 * spinBoost)) + i) % 3 === 0 ? 1 : 0.25;
        } else {
          on = 0.45 + 0.55 * Math.max(0, Math.sin(t * 2.2 - i * 0.45));
        }
        tmp.c.copy(tmp.off).lerp(col, on);
        mesh.setColorAt(i, tmp.c);
        glowColors[i * 3] = tmp.c.r * on;
        glowColors[i * 3 + 1] = tmp.c.g * on;
        glowColors[i * 3 + 2] = tmp.c.b * on;
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      (pts.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    }
  });

  return (
    <>
      <Environment />
      <CameraRig />
      <ambientLight intensity={0.45} color={theme.ambient} />
      <directionalLight
        position={[-2.5, 4, 6]}
        intensity={2.4}
        color={theme.key}
        castShadow={!performance}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-4}
        shadow-camera-right={4}
        shadow-camera-top={4}
        shadow-camera-bottom={-4}
        shadow-bias={-0.0004}
      />
      <pointLight position={[-4.5, -1.5, 3]} intensity={18} color={theme.fillA} distance={14} />
      <pointLight position={[4.5, 1.5, 3]} intensity={14} color={theme.fillB} distance={14} />
      <spotLight position={[0, 6, 4]} angle={0.5} penumbra={0.8} intensity={30} color="#ffffff" distance={16} />

      <group ref={tilt}>
        {/* rotating wheel */}
        <group ref={wheel}>
          <mesh geometry={bodyGeo} castShadow={!performance}>
            <meshStandardMaterial color={theme.hub} metalness={0.5} roughness={0.38} />
          </mesh>
          <mesh position={[0, 0, 0.121]}>
            <circleGeometry args={[R, 128]} />
            <meshBasicMaterial map={faceTex} toneMapped={false} />
          </mesh>
          <mesh ref={highlight} position={[0, 0, 0.13]} visible={false}>
            <circleGeometry args={[R, 8, 0, 0.1]} />
            <meshBasicMaterial ref={highlightMat} color="#FFF4C8" transparent opacity={0.25} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
          <instancedMesh ref={pegs} args={[undefined, undefined, 48]} castShadow={!performance}>
            <cylinderGeometry args={[0.032, 0.04, 0.11, 12]} />
            <meshStandardMaterial color={theme.rim} metalness={1} roughness={0.2} />
          </instancedMesh>
        </group>

        {/* static frame */}
        <mesh position={[0, 0, 0.08]} castShadow={!performance}>
          <torusGeometry args={[RIM_R, 0.13, 28, 220]} />
          <meshStandardMaterial color={theme.rim} metalness={1} roughness={0.2} envMapIntensity={1.3} />
        </mesh>
        <mesh position={[0, 0, 0.13]}>
          <torusGeometry args={[R + 0.005, 0.03, 12, 200]} />
          <meshStandardMaterial color={theme.rimDark} metalness={1} roughness={0.3} />
        </mesh>
        <instancedMesh ref={bulbs} args={[undefined, undefined, BULBS]}>
          <sphereGeometry args={[0.05, 14, 14]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
        <points ref={glow}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[bulbPositions, 3]} />
            <bufferAttribute attach="attributes-color" args={[glowColors, 3]} />
          </bufferGeometry>
          <pointsMaterial map={glowTex} size={0.42} vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </points>

        {/* hub */}
        <mesh geometry={hubGeo} position={[0, 0, 0.13]} castShadow={!performance}>
          <meshStandardMaterial color={theme.hub} metalness={0.7} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0, 0.14]}>
          <torusGeometry args={[0.46, 0.04, 16, 64]} />
          <meshStandardMaterial color={theme.rim} metalness={1} roughness={0.18} />
        </mesh>

        {/* pointer, hinged at its top */}
        <group position={[0, RIM_R + 0.18, 0.32]}>
          <group ref={pointer}>
            <mesh geometry={pointerGeo} castShadow={!performance}>
              <meshPhysicalMaterial color={theme.pointer} metalness={0.35} roughness={0.25} clearcoat={1} clearcoatRoughness={0.1} />
            </mesh>
            <mesh position={[0, 0.08, 0.08]}>
              <sphereGeometry args={[0.085, 20, 20]} />
              <meshStandardMaterial color={theme.rim} metalness={1} roughness={0.15} />
            </mesh>
          </group>
        </group>
      </group>

      {!performance && (
        <mesh position={[0, -0.2, -0.6]} receiveShadow>
          <planeGeometry args={[16, 16]} />
          <shadowMaterial opacity={0.32} />
        </mesh>
      )}
    </>
  );
}

export default function Wheel3D(props: WheelRendererProps) {
  const { performance, onContextLost } = props;
  const lostRef = useRef(onContextLost);
  lostRef.current = onContextLost;
  return (
    <Canvas
      dpr={[1, performance ? 1 : 1.5]}
      shadows={performance ? false : 'percentage'}
      // offsetSize ignores CSS transforms, so an entrance animation (scale) can never
      // leave the canvas measured too small and the hub off-centre
      resize={{ offsetSize: true, debounce: { scroll: 50, resize: 0 } }}
      camera={{ fov: 32, near: 0.1, far: 50, position: [0, 0, 10] }}
      gl={{ antialias: !performance, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        const el = gl.domElement;
        let restored = false;
        el.addEventListener('webglcontextrestored', () => {
          restored = true;
        });
        el.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          restored = false;
          // React Three Fiber deliberately releases the context when a wheel unmounts
          // (navigation, the wheel→question switch, StrictMode remounts). Only a loss
          // on a canvas that is still on screen and never recovers is a real failure.
          window.setTimeout(() => {
            if (el.isConnected && !restored) lostRef.current?.();
          }, 1500);
        });
      }}
      style={{ position: 'absolute', inset: 0 }}
      aria-hidden
    >
      <WheelScene {...props} />
    </Canvas>
  );
}
