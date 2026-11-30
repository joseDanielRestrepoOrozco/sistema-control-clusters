import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getFloorTileTexture, getPerforatedTexture } from "./textures.js";

/** Raised-floor geometry, in metres. */
export const FLOOR_Y = 0.4;
export const PLENUM_H = 0.4;
export const ROOM_W = 6.4;
export const ROOM_D = 4.6;
export const ROOM_H = 2.9;
export const ROOM_LEFT = -ROOM_W / 2;
export const ROOM_RIGHT = ROOM_W / 2;
export const ROOM_BACK = -ROOM_D / 2;

/** Centre line of the perforated grille / supply duct. */
const AIR_Z = 1.5;

const TILE_XS = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5];
const TILE_ZS = [-1.5, -0.5, 0.5, 1.5];

// Tiles lifted out so the plenum, fan and duct stay visible (cut-away view).
const OPEN_TILES = new Set(["-2.5:1.5", "-2.5:0.5", "-1.5:1.5", "-1.5:0.5"]);
// Tiles replaced by perforated grilles where the air comes up.
const GRILLE_TILES = new Set(["-0.5:1.5", "0.5:1.5"]);

function Tile({ x, z, floorTex, plateTex, grille, active }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, FLOOR_Y - 0.03, 0]} receiveShadow castShadow>
        <boxGeometry args={[0.97, 0.06, 0.97]} />
        {grille ? (
          <meshStandardMaterial
            color="#0a0d13"
            emissive="#8ecbff"
            emissiveIntensity={active ? 0.1 : 0}
            metalness={0.4}
            roughness={0.6}
          />
        ) : (
          <meshStandardMaterial color="#4d545e" metalness={0.65} roughness={0.5} />
        )}
      </mesh>

      <mesh position={[0, FLOOR_Y + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[0.97, 0.97]} />
        <meshStandardMaterial
          map={grille ? plateTex : floorTex}
          color={grille ? "#8d949e" : "#b9c0ca"}
          alphaTest={grille ? 0.5 : 0}
          metalness={0.32}
          roughness={0.62}
        />
      </mesh>
    </group>
  );
}

function Stringers() {
  const posts = [
    [-1.02, 0.02],
    [-1.02, 1.02],
    [-1.02, 2.02],
    [-2.02, 2.02],
    [-2.02, 1.02],
  ];
  return (
    <group>
      {posts.map(([x, z], i) => (
        <mesh key={i} position={[x, PLENUM_H / 2 - 0.02, z]} castShadow>
          <boxGeometry args={[0.07, PLENUM_H - 0.04, 0.07]} />
          <meshStandardMaterial color="#3c434d" metalness={0.7} roughness={0.45} />
        </mesh>
      ))}
    </group>
  );
}

function FanUnit({ spinning }) {
  const blades = useRef();
  const speed = useRef(0);

  useFrame((_, dt) => {
    const target = spinning ? 14 : 0;
    speed.current = THREE.MathUtils.damp(speed.current, target, 3, dt);
    if (blades.current) blades.current.rotation.y += speed.current * dt;
  });

  return (
    <group position={[-1.78, 0.02, 1.45]}>
      {/* base / motor housing */}
      <mesh position={[0, 0.07, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.29, 0.32, 0.14, 30]} />
        <meshStandardMaterial color="#262d36" metalness={0.75} roughness={0.38} />
      </mesh>

      {/* fan shroud */}
      <mesh position={[0, 0.2, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.3, 0.15, 30, 1, true]} />
        <meshStandardMaterial
          color="#414a56"
          metalness={0.85}
          roughness={0.32}
          side={THREE.DoubleSide}
        />
      </mesh>

      <mesh position={[0, 0.283, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.245, 0.3, 34]} />
        <meshStandardMaterial color="#6e7987" metalness={0.9} roughness={0.26} side={THREE.DoubleSide} />
      </mesh>

      {/* blades */}
      <group ref={blades} position={[0, 0.215, 0]}>
        {Array.from({ length: 5 }).map((_, i) => (
          <group key={i} rotation={[0, (i * Math.PI * 2) / 5, 0]}>
            <mesh position={[0, 0, 0.115]} rotation={[0, 0.06, 0.55]}>
              <boxGeometry args={[0.085, 0.012, 0.145]} />
              <meshStandardMaterial color="#cfd7e2" metalness={0.35} roughness={0.5} />
            </mesh>
          </group>
        ))}
        <mesh>
          <cylinderGeometry args={[0.05, 0.05, 0.05, 20]} />
          <meshStandardMaterial color="#171c22" metalness={0.6} roughness={0.4} />
        </mesh>
      </group>

      {/* guard bars */}
      <mesh position={[0, 0.3, 0]} rotation={[0, 0.4, 0]}>
        <boxGeometry args={[0.56, 0.012, 0.02]} />
        <meshStandardMaterial color="#59616c" metalness={0.8} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.305, 0]} rotation={[0, 1.75, 0]}>
        <boxGeometry args={[0.56, 0.012, 0.02]} />
        <meshStandardMaterial color="#59616c" metalness={0.8} roughness={0.35} />
      </mesh>

      {/* status LED on the housing */}
      <mesh position={[0.0, 0.09, 0.31]}>
        <boxGeometry args={[0.08, 0.03, 0.03]} />
        <meshStandardMaterial color="#151a20" metalness={0.6} roughness={0.5} />
      </mesh>
      <mesh position={[0.0, 0.09, 0.327]}>
        <sphereGeometry args={[0.013, 10, 10]} />
        <meshStandardMaterial
          color="#4dffb0"
          emissive="#4dffb0"
          emissiveIntensity={spinning ? 2.2 : 0.06}
        />
      </mesh>

      {/* accent ring, on only while the fan runs */}
      <mesh position={[0, 0.292, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.305, 0.007, 8, 48]} />
        <meshStandardMaterial
          color="#0c1a24"
          emissive="#5fc8ff"
          emissiveIntensity={spinning ? 1.8 : 0}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

function Airflow({ active }) {
  const mesh = useRef();
  const count = 200;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  const seeds = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: Math.random() * 1.1 - 0.55,
        z: Math.random() * 0.6 - 0.3,
        offset: Math.random(),
        speed: 0.22 + Math.random() * 0.26,
        sway: Math.random() * Math.PI * 2,
        scale: 0.55 + Math.random() * 0.9,
      })),
    []
  );

  useLayoutEffect(() => {
    const inst = mesh.current;
    if (!inst) return;
    const c = new THREE.Color("#8ec8ff");
    for (let i = 0; i < count; i++) inst.setColorAt(i, c);
    inst.instanceColor.needsUpdate = true;
  }, []);

  useFrame(({ clock }) => {
    const inst = mesh.current;
    if (!inst) return;

    const t = clock.getElapsedTime();
    const power = active ? 1 : 0.02;

    for (let i = 0; i < count; i++) {
      const s = seeds[i];
      const life = (s.offset + t * s.speed) % 1;
      const spread = 0.5 + life * 0.6;
      const drift = 0.04 * life;

      dummy.position.set(
        s.x * spread + Math.sin(t * 1.15 + s.sway) * drift,
        FLOOR_Y + 0.02 + life * 2.35,
        AIR_Z + s.z * spread + Math.cos(t * 0.95 + s.sway) * drift
      );
      const pulse = Math.sin(Math.PI * life);
      const size = 0.0062 * s.scale * (0.6 + pulse * 0.9) * (active ? 1 : 0.4);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);

      const fade = Math.min(1, life / 0.1) * Math.pow(1 - life, 1.35) * power;
      color.setRGB(0.42 * fade, 0.66 * fade, 1.0 * fade);
      inst.setColorAt(i, color);
    }

    inst.instanceMatrix.needsUpdate = true;
    inst.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={mesh} args={[null, null, count]} frustumCulled={false}>
        <sphereGeometry args={[1, 6, 5]} />
        <meshBasicMaterial
          transparent
          opacity={0.55}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>
      <pointLight
        position={[0, 0.85, AIR_Z]}
        intensity={active ? 1.6 : 0}
        distance={3.4}
        decay={2}
        color="#a6d6ff"
      />
    </group>
  );
}

export function Plenum({ active }) {
  const floorTex = useMemo(() => getFloorTileTexture(), []);
  const plateTex = useMemo(() => getPerforatedTexture(), []);

  const tiles = useMemo(() => {
    const out = [];
    for (const x of TILE_XS) {
      for (const z of TILE_ZS) {
        const key = `${x}:${z}`;
        if (OPEN_TILES.has(key)) continue;
        out.push({ key, x, z, grille: GRILLE_TILES.has(key) });
      }
    }
    return out;
  }, []);

  return (
    <group>
      {/* sub-floor slab */}
      <mesh position={[0, -0.04, 0]} receiveShadow>
        <boxGeometry args={[ROOM_W + 0.5, 0.08, ROOM_D + 0.5]} />
        <meshStandardMaterial color="#1a1d23" roughness={0.95} metalness={0.05} />
      </mesh>

      {/* plenum walls */}
      <mesh position={[0, PLENUM_H / 2, ROOM_BACK + 0.03]}>
        <boxGeometry args={[ROOM_W, PLENUM_H, 0.06]} />
        <meshStandardMaterial color="#15181e" roughness={0.9} />
      </mesh>
      <mesh position={[ROOM_LEFT + 0.03, PLENUM_H / 2, 0]}>
        <boxGeometry args={[0.06, PLENUM_H, ROOM_D]} />
        <meshStandardMaterial color="#15181e" roughness={0.9} />
      </mesh>
      <mesh position={[ROOM_RIGHT - 0.03, PLENUM_H / 2, 0]}>
        <boxGeometry args={[0.06, PLENUM_H, ROOM_D]} />
        <meshStandardMaterial color="#15181e" roughness={0.9} />
      </mesh>

      {/* service strip inside the plenum */}
      <mesh position={[ROOM_LEFT + 0.12, 0.3, 0]}>
        <boxGeometry args={[0.04, 0.03, ROOM_D - 0.6]} />
        <meshStandardMaterial color="#2d4256" emissive="#6fb6ff" emissiveIntensity={0.9} />
      </mesh>

      <Stringers />
      <FanUnit spinning={active} />

      {/* plenum work light so the fan reads through the cut-away */}
      <pointLight position={[-1.78, 0.32, 1.15]} intensity={6} distance={3.2} decay={2} color="#a8d2ff" />

      {tiles.map((tile) => (
        <Tile
          key={tile.key}
          x={tile.x}
          z={tile.z}
          floorTex={floorTex}
          plateTex={plateTex}
          grille={tile.grille}
          active={active}
        />
      ))}

      <Airflow active={active} />
    </group>
  );
}
