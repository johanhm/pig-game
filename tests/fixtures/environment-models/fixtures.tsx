import { createRoot } from "react-dom/client";
import { Canvas, useFrame } from "@react-three/fiber";
import { type ReactNode, useEffect } from "react";
import { PerimeterFence, WelcomeSign } from "../../../src/rendering/scenery/Buildings";
import * as THREE from "three";

function Ready({ id }: { id: string }) {
  useFrame(() => {
    document.getElementById(id)?.setAttribute("data-rendered", "true");
  });
  return null;
}
function Showcase({
  id,
  title,
  zoom,
  camera,
  children,
}: {
  id: string;
  title: string;
  zoom: number;
  camera: [number, number, number];
  children: ReactNode;
}) {
  return (
    <section id={id} style={{ width: 680, height: 600, position: "relative" }}>
      <div
        style={{
          position: "absolute",
          left: 12,
          top: 10,
          zIndex: 1,
          font: "bold 19px Arial",
          color: "#14372b",
          background: "#ffffffd9",
          padding: "8px 12px",
          borderRadius: 5,
        }}
      >
        {title}
      </div>
      <Canvas
        shadows
        orthographic
        camera={{ position: camera, zoom, near: 0.1, far: 100 }}
        onCreated={({ camera }) => camera.lookAt(0, 1.05, 0)}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.1 }}
      >
        <color attach="background" args={["#dce5d8"]} />
        <hemisphereLight args={["#e4f3ff", "#9d876f", 1.0]} />
        <directionalLight
          color="#fff0d6"
          intensity={3}
          position={[3.2, 6, 5]}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-6}
          shadow-camera-right={6}
          shadow-camera-top={6}
          shadow-camera-bottom={-6}
        />
        <directionalLight color="#c5ddff" intensity={1.1} position={[-4, 3, 2]} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.015, 0]} receiveShadow>
          <planeGeometry args={[30, 30]} />
          <meshStandardMaterial color="#a7b9a2" roughness={1} />
        </mesh>
        {children}
        <Ready id={id} />
      </Canvas>
    </section>
  );
}
function App() {
  useEffect(() => {
    document.body.style.margin = "0";
  }, []);
  return (
    <main style={{ display: "flex", gap: 4 }}>
      <Showcase id="sign" title="Farm welcome sign" zoom={115} camera={[5, 3.8, 9]}>
        <WelcomeSign
          position={[0, 0, 0]}
          label="Solgläntan"
          sceneId="solglantan-farm"
          hideLabel={false}
        />
      </Showcase>
      <Showcase id="fence" title="Farm boundary and gate" zoom={56} camera={[7, 7, 10]}>
        <PerimeterFence
          bounds={{ minX: -4, maxX: 4, minZ: -3, maxZ: 3 }}
          gatePosition={[0, 0, 2.38]}
          sceneId="solglantan-farm"
        />
      </Showcase>
    </main>
  );
}
createRoot(document.body.appendChild(document.createElement("div"))).render(<App />);
