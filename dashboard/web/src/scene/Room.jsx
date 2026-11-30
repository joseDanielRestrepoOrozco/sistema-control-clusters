import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  FLOOR_Y,
  ROOM_BACK,
  ROOM_H,
  ROOM_LEFT,
  ROOM_RIGHT,
  ROOM_W,
} from "./Plenum.jsx";
import { isAlarm, rgbColor } from "./palette.js";

const WALL_TOP = FLOOR_Y + ROOM_H;
const WALL_MID = FLOOR_Y + ROOM_H / 2;

const wallMaterial = (
  <meshStandardMaterial color="#5a626e" roughness={0.94} metalness={0.06} />
);

function Shell() {
  return (
    <group>
      {/* back + right walls */}
      <mesh position={[0, WALL_MID, ROOM_BACK - 0.06]} receiveShadow>
        <boxGeometry args={[ROOM_W + 0.24, ROOM_H, 0.12]} />
        {wallMaterial}
      </mesh>
      <mesh position={[ROOM_RIGHT + 0.06, WALL_MID, -1.15]} receiveShadow>
        <boxGeometry args={[0.12, ROOM_H, 2.3]} />
        {wallMaterial}
      </mesh>

      {/* left wall with the door opening (z -1.15 .. -0.05) */}
      <mesh position={[ROOM_LEFT - 0.06, WALL_MID, -1.725]} receiveShadow>
        <boxGeometry args={[0.12, ROOM_H, 1.15]} />
        {wallMaterial}
      </mesh>
      <mesh position={[ROOM_LEFT - 0.06, WALL_MID, 1.125]} receiveShadow>
        <boxGeometry args={[0.12, ROOM_H, 2.35]} />
        {wallMaterial}
      </mesh>
      <mesh position={[ROOM_LEFT - 0.06, 2.9, -0.6]} receiveShadow>
        <boxGeometry args={[0.12, 0.8, 1.1]} />
        {wallMaterial}
      </mesh>

      {/* door frame */}
      <mesh position={[ROOM_LEFT + 0.01, 1.45, -1.13]}>
        <boxGeometry args={[0.1, 2.1, 0.09]} />
        <meshStandardMaterial color="#3b444f" metalness={0.6} roughness={0.45} />
      </mesh>
      <mesh position={[ROOM_LEFT + 0.01, 1.45, -0.07]}>
        <boxGeometry args={[0.1, 2.1, 0.09]} />
        <meshStandardMaterial color="#3b444f" metalness={0.6} roughness={0.45} />
      </mesh>
      <mesh position={[ROOM_LEFT + 0.01, 2.52, -0.6]}>
        <boxGeometry args={[0.1, 0.09, 1.14]} />
        <meshStandardMaterial color="#3b444f" metalness={0.6} roughness={0.45} />
      </mesh>

      {/* skirting */}
      <mesh position={[0, FLOOR_Y + 0.05, ROOM_BACK + 0.03]}>
        <boxGeometry args={[ROOM_W, 0.1, 0.05]} />
        <meshStandardMaterial color="#2c323b" roughness={0.7} metalness={0.3} />
      </mesh>
      <mesh position={[ROOM_RIGHT - 0.03, FLOOR_Y + 0.05, -1.15]}>
        <boxGeometry args={[0.05, 0.1, 2.3]} />
        <meshStandardMaterial color="#2c323b" roughness={0.7} metalness={0.3} />
      </mesh>
      <mesh position={[ROOM_LEFT + 0.03, FLOOR_Y + 0.05, 1.125]}>
        <boxGeometry args={[0.05, 0.1, 2.35]} />
        <meshStandardMaterial color="#2c323b" roughness={0.7} metalness={0.3} />
      </mesh>
    </group>
  );
}

function Conduits() {
  return (
    <group>
      <mesh position={[0.1, 2.86, ROOM_BACK + 0.14]} castShadow>
        <boxGeometry args={[5.2, 0.07, 0.24]} />
        <meshStandardMaterial color="#2a3038" metalness={0.65} roughness={0.45} />
      </mesh>
      <mesh position={[0.1, 2.82, ROOM_BACK + 0.14]}>
        <boxGeometry args={[5.1, 0.02, 0.3]} />
        <meshStandardMaterial color="#11151a" roughness={0.8} />
      </mesh>
      {[2.62, 2.78].map((x) => (
        <mesh key={x} position={[x, 1.66, ROOM_BACK + 0.12]} castShadow>
          <cylinderGeometry args={[0.028, 0.028, 2.4, 10]} />
          <meshStandardMaterial color="#3d4550" metalness={0.7} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0.1, 0.95, ROOM_BACK + 0.12]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.026, 0.026, 5.1, 10]} />
        <meshStandardMaterial color="#3d4550" metalness={0.7} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Door({ open }) {
  const hinge = useRef();

  useFrame((_, dt) => {
    if (!hinge.current) return;
    hinge.current.rotation.y = THREE.MathUtils.damp(hinge.current.rotation.y, open ? 1.18 : 0, 3.5, dt);
  });

  return (
    <group ref={hinge} position={[ROOM_LEFT + 0.06, FLOOR_Y, -1.1]}>
      <mesh position={[0, 1.025, 0.51]} castShadow receiveShadow>
        <boxGeometry args={[0.06, 2.05, 1.02]} />
        <meshStandardMaterial color="#3d4652" metalness={0.55} roughness={0.42} />
      </mesh>

      {/* kick plate */}
      <mesh position={[0.038, 0.2, 0.51]}>
        <boxGeometry args={[0.012, 0.3, 0.94]} />
        <meshStandardMaterial color="#9aa4b1" metalness={0.9} roughness={0.25} />
      </mesh>

      {/* narrow vision panel */}
      <mesh position={[0.034, 1.55, 0.68]}>
        <boxGeometry args={[0.012, 0.55, 0.2]} />
        <meshStandardMaterial
          color="#0b1622"
          metalness={0.4}
          roughness={0.12}
          emissive="#2b5b86"
          emissiveIntensity={0.35}
        />
      </mesh>

      {/* handle */}
      <mesh position={[0.075, 1.05, 0.86]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.014, 0.014, 0.18, 12]} />
        <meshStandardMaterial color="#c3ccd6" metalness={0.95} roughness={0.18} />
      </mesh>
      <mesh position={[0.05, 1.05, 0.86]}>
        <boxGeometry args={[0.06, 0.07, 0.05]} />
        <meshStandardMaterial color="#2a3139" metalness={0.6} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Vent({ deg }) {
  const angle = THREE.MathUtils.clamp((deg * Math.PI) / 180, -1.1, 1.1);
  const slats = [-0.22, -0.11, 0, 0.11, 0.22];

  return (
    <group position={[1.5, 1.7, ROOM_BACK + 0.05]}>
      <mesh castShadow>
        <boxGeometry args={[1.06, 0.76, 0.08]} />
        <meshStandardMaterial color="#39414c" metalness={0.55} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.045]}>
        <boxGeometry args={[0.92, 0.62, 0.02]} />
        <meshStandardMaterial color="#0b0e13" roughness={0.9} />
      </mesh>
      {slats.map((y, i) => (
        <mesh key={i} position={[0, y, 0.05]} rotation={[angle, 0, 0]}>
          <boxGeometry args={[0.88, 0.025, 0.09]} />
          <meshStandardMaterial color="#79838f" metalness={0.85} roughness={0.32} />
        </mesh>
      ))}
      <mesh position={[0, -0.45, 0.02]}>
        <boxGeometry args={[0.16, 0.12, 0.14]} />
        <meshStandardMaterial color="#22272e" metalness={0.6} roughness={0.45} />
      </mesh>
      <mesh position={[0, -0.45, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.05, 10]} />
        <meshStandardMaterial color="#c9a35b" metalness={0.9} roughness={0.25} />
      </mesh>
    </group>
  );
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawConsole(ctx, w, h, state) {
  ctx.clearRect(0, 0, w, h);

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#0a1421");
  bg.addColorStop(1, "#050a12");
  ctx.fillStyle = bg;
  roundRect(ctx, 0, 0, w, h, 18);
  ctx.fill();

  ctx.strokeStyle = "rgba(120,180,255,0.25)";
  ctx.lineWidth = 3;
  roundRect(ctx, 2, 2, w - 4, h - 4, 16);
  ctx.stroke();

  ctx.fillStyle = "#0e1c2e";
  ctx.fillRect(18, 16, w - 36, 40);
  ctx.font = "600 20px ui-monospace, Menlo, monospace";
  ctx.fillStyle = "#7fa6d6";
  ctx.fillText("NODO 01  ·  SALA TÉCNICA", 30, 43);
  ctx.fillStyle = state.connected ? "#3ecf8e" : "#ffb454";
  ctx.beginPath();
  ctx.arc(w - 40, 36, 8, 0, Math.PI * 2);
  ctx.fill();

  const temp = state.tempC == null ? "--" : state.tempC.toFixed(1);
  ctx.font = "700 92px ui-monospace, Menlo, monospace";
  ctx.fillStyle = state.tempAlarm ? "#ff7a6b" : "#e8f2ff";
  ctx.fillText(temp, 30, 150);
  const tempWidth = ctx.measureText(temp).width;

  ctx.font = "500 30px ui-monospace, Menlo, monospace";
  ctx.fillStyle = "#6f8fae";
  ctx.fillText("°C", 30 + tempWidth + 12, 148);

  const gas = state.mq7 == null ? 0 : Math.min(state.mq7, 1023);
  const ratio = gas / 1023;

  ctx.font = "500 18px ui-monospace, Menlo, monospace";
  ctx.fillStyle = "#6f8fae";
  ctx.fillText("MQ-7", 30, 196);

  ctx.fillStyle = "#101d2c";
  roundRect(ctx, 30, 206, 300, 16, 8);
  ctx.fill();

  ctx.fillStyle = state.mq7Alarm ? "#ff6b4a" : "#4ea1ff";
  roundRect(ctx, 30, 206, Math.max(16, 300 * ratio), 16, 8);
  ctx.fill();

  ctx.font = "500 18px ui-monospace, Menlo, monospace";
  ctx.fillStyle = "#9db4cb";
  ctx.fillText(String(state.mq7 ?? "--"), 348, 220);

  const status = !state.magnetClosed
    ? "TAMPER"
    : state.tempAlarm || state.mq7Alarm
      ? "ALERTA"
      : state.fanOn
        ? "VENTILANDO"
        : "NOMINAL";
  const statusColor = !state.magnetClosed
    ? "#ff7a6b"
    : state.tempAlarm || state.mq7Alarm
      ? "#ff7a6b"
      : state.fanOn
        ? "#4ea1ff"
        : "#3ecf8e";
  ctx.fillStyle = statusColor;
  ctx.font = "600 20px ui-monospace, Menlo, monospace";
  ctx.fillText(status, 30, h - 24);

  ctx.fillStyle = state.magnetClosed ? "#4f6a86" : "#ff7a6b";
  ctx.font = "500 15px ui-monospace, Menlo, monospace";
  ctx.fillText(state.magnetClosed ? "GABINETE CERRADO" : "GABINETE ABIERTO", w - 210, h - 24);

  ctx.fillStyle = "rgba(140,200,255,0.05)";
  for (let y = 20; y < h; y += 4) ctx.fillRect(16, y, w - 32, 1);
}

function WallConsole({ state }) {
  const canvas = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 288;
    return c;
  }, []);

  const texture = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [canvas]);

  useEffect(() => {
    const ctx = canvas.getContext("2d");
    drawConsole(ctx, canvas.width, canvas.height, state);
    texture.needsUpdate = true;
  }, [canvas, texture, state]);

  return (
    <group position={[-1.55, 2.3, ROOM_BACK + 0.05]}>
      <mesh castShadow>
        <boxGeometry args={[1.3, 0.78, 0.07]} />
        <meshStandardMaterial color="#20262e" metalness={0.65} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0, 0.039]}>
        <planeGeometry args={[1.12, 0.63]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Buzzer({ active }) {
  const rings = useRef([]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    rings.current.forEach((ring, i) => {
      if (!ring) return;
      const phase = active ? (t * 0.85 + i * 0.33) % 1 : 0;
      ring.scale.setScalar(0.35 + phase * 1.5);
      ring.material.opacity = active ? (1 - phase) * 0.55 : 0;
    });
  });

  return (
    <group position={[-1.55, 1.82, ROOM_BACK + 0.08]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.085, 0.085, 0.07, 24]} />
        <meshStandardMaterial color="#1b2028" metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 0.02, 20]} />
        <meshStandardMaterial
          color={active ? "#ff8a5c" : "#2a3038"}
          emissive={active ? "#ff6b3d" : "#000000"}
          emissiveIntensity={active ? 2.2 : 0}
        />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(el) => (rings.current[i] = el)}
          position={[0, 0, 0.06]}
        >
          <torusGeometry args={[0.1, 0.009, 8, 40]} />
          <meshBasicMaterial color="#ff8a5c" transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function RackLeds() {
  const count = 24;
  const mesh = useRef();
  const color = useMemo(() => new THREE.Color(), []);

  useLayoutEffect(() => {
    const inst = mesh.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const slot = i % 6;
      const row = Math.floor(i / 6);
      dummy.position.set(-0.36 + slot * 0.132, -0.7 + row * 0.42, 0.008);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, color.set("#0d1a14"));
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.instanceColor.needsUpdate = true;
  }, [color]);

  useFrame(({ clock }) => {
    const inst = mesh.current;
    if (!inst) return;
    const t = clock.getElapsedTime();
    for (let i = 0; i < count; i++) {
      const slot = i % 6;
      const row = Math.floor(i / 6);
      const on = (Math.floor(t * (1.2 + row * 0.6)) + slot * 3 + row) % 5 < 2;
      color.set(on ? (row === 2 ? "#ff9a5c" : "#59e0a0") : "#0d1a14");
      inst.setColorAt(i, color);
    }
    inst.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[null, null, count]} frustumCulled={false}>
      <boxGeometry args={[0.05, 0.02, 0.014]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

function CabinetDoor({ open }) {
  const hinge = useRef();

  useFrame((_, dt) => {
    if (!hinge.current) return;
    hinge.current.rotation.y = THREE.MathUtils.damp(hinge.current.rotation.y, open ? -1.82 : 0, 4, dt);
  });

  return (
    <group ref={hinge} position={[-0.51, 0, 0.42]}>
      {/* frame */}
      <mesh position={[0.5, 0.9, 0]} castShadow>
        <boxGeometry args={[1.0, 0.06, 0.04]} />
        <meshStandardMaterial color="#333b45" metalness={0.7} roughness={0.4} />
      </mesh>
      <mesh position={[0.5, -0.9, 0]} castShadow>
        <boxGeometry args={[1.0, 0.06, 0.04]} />
        <meshStandardMaterial color="#333b45" metalness={0.7} roughness={0.4} />
      </mesh>
      <mesh position={[0.025, 0, 0]} castShadow>
        <boxGeometry args={[0.05, 1.8, 0.04]} />
        <meshStandardMaterial color="#333b45" metalness={0.7} roughness={0.4} />
      </mesh>
      <mesh position={[0.975, 0, 0]} castShadow>
        <boxGeometry args={[0.05, 1.8, 0.04]} />
        <meshStandardMaterial color="#333b45" metalness={0.7} roughness={0.4} />
      </mesh>

      {/* tinted glass */}
      <mesh position={[0.5, 0, 0]}>
        <boxGeometry args={[0.9, 1.74, 0.012]} />
        <meshStandardMaterial
          color="#0a1622"
          metalness={0.3}
          roughness={0.12}
          transparent
          opacity={0.34}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* handle */}
      <mesh position={[0.94, 0, 0.05]}>
        <boxGeometry args={[0.03, 0.24, 0.03]} />
        <meshStandardMaterial color="#aab4c0" metalness={0.9} roughness={0.22} />
      </mesh>

      {/* magnet on the free edge */}
      <mesh position={[0.97, 0.45, -0.03]}>
        <boxGeometry args={[0.025, 0.07, 0.03]} />
        <meshStandardMaterial color="#c8ced6" metalness={0.9} roughness={0.3} />
      </mesh>
    </group>
  );
}

function TamperLight({ active }) {
  const lamp = useRef();
  const light = useRef();

  useFrame(({ clock }) => {
    const on = active && Math.sin(clock.getElapsedTime() * 7) > -0.15;
    if (lamp.current) lamp.current.material.emissiveIntensity = on ? 3.4 : 0;
    if (light.current) light.current.intensity = on ? 3.5 : 0;
  });

  return (
    <group>
      <mesh ref={lamp} position={[0.34, 0.99, 0.32]}>
        <sphereGeometry args={[0.03, 12, 12]} />
        <meshStandardMaterial color="#2a0907" emissive="#ff4d3d" emissiveIntensity={0} toneMapped={false} />
      </mesh>
      <pointLight ref={light} position={[0.34, 1.05, 0.36]} color="#ff4d3d" intensity={0} distance={2.4} decay={2} />
    </group>
  );
}

function Rack({ tamper }) {
  const sensor = tamper ? "#ff4d3d" : "#3ecf8e";

  return (
    <group position={[2.34, FLOOR_Y + 0.94, -1.62]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[1.02, 1.88, 0.72]} />
        <meshStandardMaterial color="#191d24" metalness={0.5} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0, 0.365]}>
        <boxGeometry args={[0.94, 1.8, 0.02]} />
        <meshStandardMaterial color="#0d1116" metalness={0.4} roughness={0.7} />
      </mesh>

      {[-0.7, -0.28, 0.14, 0.56].map((y) => (
        <group key={y} position={[0, y, 0.38]}>
          <mesh>
            <boxGeometry args={[0.88, 0.3, 0.02]} />
            <meshStandardMaterial color="#232932" metalness={0.6} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.075, 0.012]}>
            <boxGeometry args={[0.8, 0.02, 0.006]} />
            <meshStandardMaterial color="#0a0d11" />
          </mesh>
        </group>
      ))}

      <group position={[0, 0, 0.38]}>
        <RackLeds />
      </group>

      <mesh position={[0, 0.965, -0.1]}>
        <boxGeometry args={[0.9, 0.02, 0.5]} />
        <meshStandardMaterial color="#2a3038" metalness={0.7} roughness={0.4} />
      </mesh>

      <CabinetDoor open={tamper} />

      {/* reed switch on the cabinet frame */}
      <group position={[0.47, 0.55, 0.445]}>
        <mesh>
          <boxGeometry args={[0.06, 0.12, 0.03]} />
          <meshStandardMaterial color="#20262d" metalness={0.5} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.018]}>
          <sphereGeometry args={[0.012, 10, 10]} />
          <meshStandardMaterial color={sensor} emissive={sensor} emissiveIntensity={1.8} />
        </mesh>
      </group>

      <TamperLight active={tamper} />

      {/* interior work light */}
      <pointLight position={[0, 0.1, 0.12]} intensity={0.6} distance={1.5} decay={2} color="#9fd0ff" />
    </group>
  );
}

function Cable({ from, to, lift = 0.08, color = "#b45f4d", radius = 0.007 }) {
  const geometry = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    mid.y += lift;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    return new THREE.TubeGeometry(curve, 24, radius, 6, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from[0], from[1], from[2], to[0], to[1], to[2], lift, radius]);

  return (
    <mesh geometry={geometry} castShadow>
      <meshStandardMaterial color={color} roughness={0.85} />
    </mesh>
  );
}

function Bench({ state }) {
  const top = FLOOR_Y + 0.6;
  const legHeight = top - FLOOR_Y - 0.03;

  return (
    <group position={[2.08, 0, 0.62]}>
      <mesh position={[0, top, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.5, 0.06, 0.74]} />
        <meshStandardMaterial color="#5b6169" metalness={0.45} roughness={0.55} />
      </mesh>

      {[
        [-0.68, -0.31],
        [0.68, -0.31],
        [-0.68, 0.31],
        [0.68, 0.31],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, FLOOR_Y + legHeight / 2, z]} castShadow>
          <boxGeometry args={[0.06, legHeight, 0.06]} />
          <meshStandardMaterial color="#2e343c" metalness={0.7} roughness={0.4} />
        </mesh>
      ))}

      {/* controller board */}
      <mesh position={[-0.16, top + 0.045, 0]} castShadow>
        <boxGeometry args={[0.4, 0.022, 0.26]} />
        <meshStandardMaterial color="#1d5a3a" roughness={0.6} metalness={0.2} />
      </mesh>
      <mesh position={[-0.16, top + 0.06, -0.01]}>
        <boxGeometry args={[0.13, 0.016, 0.08]} />
        <meshStandardMaterial color="#15181d" roughness={0.5} />
      </mesh>
      <mesh position={[-0.16, top + 0.06, 0.07]}>
        <boxGeometry args={[0.1, 0.018, 0.05]} />
        <meshStandardMaterial color="#c8b25a" metalness={0.8} roughness={0.35} />
      </mesh>

      {/* MQ-7 can */}
      <mesh position={[0.24, top + 0.09, -0.04]} castShadow>
        <cylinderGeometry args={[0.05, 0.05, 0.12, 18]} />
        <meshStandardMaterial color="#a8b0ba" metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0.24, top + 0.155, -0.04]}>
        <cylinderGeometry args={[0.04, 0.04, 0.012, 18]} />
        <meshStandardMaterial color="#3a3f46" metalness={0.6} roughness={0.5} />
      </mesh>

      {/* DHT22 */}
      <mesh position={[0.1, top + 0.07, 0.22]} castShadow>
        <boxGeometry args={[0.09, 0.06, 0.045]} />
        <meshStandardMaterial color="#e6ebf2" roughness={0.7} />
      </mesh>

      {/* PIR dome */}
      <mesh position={[-0.42, top + 0.07, 0.2]} castShadow>
        <sphereGeometry args={[0.052, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#e9eef5" roughness={0.5} />
      </mesh>
      <mesh position={[-0.42, top + 0.045, 0.2]}>
        <cylinderGeometry args={[0.055, 0.055, 0.03, 16]} />
        <meshStandardMaterial color="#d5dce5" roughness={0.6} />
      </mesh>

      {state.pir ? (
        <mesh position={[-0.42, top + 0.055, 0.245]}>
          <sphereGeometry args={[0.012, 8, 8]} />
          <meshStandardMaterial color="#ff6b4a" emissive="#ff6b4a" emissiveIntensity={2} />
        </mesh>
      ) : null}

      <Cable from={[-0.16, top + 0.055, 0.05]} to={[0.2, top + 0.14, -0.02]} lift={0.1} color="#b74b3d" />
      <Cable from={[-0.2, top + 0.055, 0.08]} to={[0.1, top + 0.09, 0.2]} lift={0.09} color="#c9b45a" />
      <Cable from={[-0.24, top + 0.055, 0.02]} to={[-0.38, top + 0.07, 0.18]} lift={0.08} color="#2f3a46" radius={0.006} />
    </group>
  );
}

function StatusLight({ rgb }) {
  const color = rgbColor(rgb);
  const alarm = isAlarm(rgb);
  const light = useRef();

  useFrame(({ clock }) => {
    if (!light.current) return;
    const t = clock.getElapsedTime();
    light.current.intensity = alarm ? 8 + Math.sin(t * 5.5) * 4 : 4;
  });

  return (
    <group position={[0.1, 2.92, ROOM_BACK + 0.06]}>
      <mesh castShadow>
        <boxGeometry args={[0.66, 0.1, 0.1]} />
        <meshStandardMaterial color="#22272f" metalness={0.6} roughness={0.45} />
      </mesh>
      <mesh position={[0, -0.05, 0.03]}>
        <boxGeometry args={[0.56, 0.028, 0.04]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.2} toneMapped={false} />
      </mesh>
      <pointLight ref={light} position={[0, -0.16, 0.55]} color={color} intensity={4} distance={9} decay={2} />
    </group>
  );
}

function LedStrip({ rgb }) {
  const color = rgbColor(rgb);
  const intensity = isAlarm(rgb) ? 2.8 : 1.4;

  return (
    <group>
      <mesh position={[0, WALL_TOP - 0.18, ROOM_BACK + 0.04]}>
        <boxGeometry args={[ROOM_W - 0.4, 0.045, 0.045]} />
        <meshStandardMaterial color="#121821" emissive={color} emissiveIntensity={intensity} toneMapped={false} />
      </mesh>
      <mesh position={[ROOM_RIGHT - 0.04, WALL_TOP - 0.18, -1.15]}>
        <boxGeometry args={[0.045, 0.045, 2.2]} />
        <meshStandardMaterial color="#121821" emissive={color} emissiveIntensity={intensity} toneMapped={false} />
      </mesh>
      <mesh position={[ROOM_LEFT + 0.04, WALL_TOP - 0.18, 1.6]}>
        <boxGeometry args={[0.045, 0.045, 1.3]} />
        <meshStandardMaterial color="#121821" emissive={color} emissiveIntensity={intensity} toneMapped={false} />
      </mesh>
    </group>
  );
}

function WallSign() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 192;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#0b1118";
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = "rgba(140,190,240,0.3)";
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 492, 172);

    ctx.fillStyle = "#9fc7ef";
    ctx.font = "700 46px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText("SALA TÉCNICA", 38, 84);

    ctx.fillStyle = "#5f7f9e";
    ctx.font = "500 23px ui-monospace, Menlo, monospace";
    ctx.fillText("NODO 01 · PISO ELEVADO", 38, 128);

    ctx.fillStyle = "#3ecf8e";
    ctx.fillRect(38, 148, 88, 6);

    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, []);

  return (
    <group position={[ROOM_LEFT + 0.02, 2.4, 1.0]} rotation={[0, Math.PI / 2, 0]}>
      <mesh>
        <boxGeometry args={[0.7, 0.28, 0.02]} />
        <meshStandardMaterial color="#1a1f26" metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.012]}>
        <planeGeometry args={[0.66, 0.25]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

export function Room({ state, doorOpen }) {
  return (
    <group>
      <Shell />
      <Door open={doorOpen} />
      <WallSign />
      <Vent deg={state.servoDeg ?? -10} />
      <WallConsole state={state} />
      <Buzzer active={state.buzzerOn} />
      <Conduits />
      <Rack tamper={!state.magnetClosed} />
      <Bench state={state} />
      <StatusLight rgb={state.rgb} />
      <LedStrip rgb={state.rgb} />
    </group>
  );
}
