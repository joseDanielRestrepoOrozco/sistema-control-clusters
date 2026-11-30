import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { Plenum } from "./scene/Plenum.jsx";
import { Room } from "./scene/Room.jsx";

export function ClusterScene({ state, doorOpen }) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [5.9, 4.8, 8.5], fov: 40, near: 0.1, far: 60 }}
      gl={{ antialias: true }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
    >
      <color attach="background" args={["#090c11"]} />
      <fog attach="fog" args={["#090c11", 15, 34]} />

      {/* site ground so the room is not floating in a void */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.09, 0]} receiveShadow>
        <planeGeometry args={[44, 44]} />
        <meshStandardMaterial color="#0b0e13" roughness={1} metalness={0} />
      </mesh>

      <ambientLight intensity={0.42} />
      <hemisphereLight args={["#b8c9e0", "#0b0e12", 0.55]} />
      <directionalLight
        position={[6, 9, 5]}
        intensity={2.2}
        color="#f2f6ff"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-camera-near={0.5}
        shadow-camera-far={30}
      />
      <directionalLight position={[-7, 5, -4]} intensity={0.55} color="#8fb4ff" />
      <pointLight position={[3.4, 2.6, 3.6]} intensity={14} distance={13} decay={2} color="#ffb98a" />
      <pointLight position={[-3.0, 3.0, 4.2]} intensity={6} distance={10} decay={2} color="#8fc4ff" />

      <Room state={state} doorOpen={doorOpen} />
      <Plenum active={state.fanOn} />

      <OrbitControls
        makeDefault
        target={[0, 1.05, 0.05]}
        enablePan={false}
        minDistance={6}
        maxDistance={16}
        minPolarAngle={0.3}
        maxPolarAngle={1.42}
      />
    </Canvas>
  );
}
