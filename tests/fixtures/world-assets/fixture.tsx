import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Mesh, Vector3 } from "three";
import { selectOpenWorldView } from "../../../src/application/openWorldView";
import { defaultGameState } from "../../../src/application/progression";
import { environmentAssets } from "../../../src/content/world/environmentAssets";
import type { AssetManifest, AssetManifestEntry } from "../../../src/domain/world/types";
import type { DetectiveStageId } from "../../../src/domain/detective";
import type { Vector3Like } from "../../../src/domain/model";
import {
  WorldAssetPlacements,
  WorldAssetFootpaths,
} from "../../../src/rendering/scenery/WorldAssetPlacements";
import {
  DetectiveClueArtwork,
  hasLiteralClueArtwork,
} from "../../../src/rendering/scenery/clueArtwork/DetectiveClueArtwork";

const clueArtwork = { Component: DetectiveClueArtwork, hasArtwork: hasLiteralClueArtwork };
const scenarios = {
  hub: { stage: "gold", focus: { x: 8, y: 0, z: 7 }, inspect: "marker.gold-photo" },
  cart: { stage: "gold", focus: { x: -10, y: 0, z: -83.3 }, inspect: "sol.workbench-handcart" },
  orchard: { stage: "tulip", focus: { x: 99, y: 0, z: -78 }, inspect: "marker.tulp-glimpse" },
  expired: { stage: undefined, focus: { x: 8, y: 0, z: 7 }, inspect: "" },
} as const satisfies Record<
  string,
  { stage: DetectiveStageId | undefined; focus: Vector3Like; inspect: string }
>;
type Scenario = keyof typeof scenarios;

function Probe({ scenario }: { scenario: Scenario }) {
  const { camera, gl, scene } = useThree();
  const { focus, inspect } = scenarios[scenario];
  useEffect(() => {
    camera.position.set(focus.x + 5, 15, focus.z + 8);
    camera.lookAt(focus.x, 0.6, focus.z);
    camera.updateMatrixWorld();
  }, [camera, focus]);
  useFrame(() => {
    const placements = scene.getObjectByName("world-registry-placements");
    const groups =
      placements?.children.map((group) => {
        const meshes: string[] = [];
        const literal: string[] = [];
        group.traverse((object) => {
          if (object instanceof Mesh) meshes.push(object.name);
          if (object.name.startsWith("clue-art:")) literal.push(object.name);
        });
        return { name: group.name, meshes, literal, position: group.position.toArray() };
      }) ?? [];
    const selected = scene.getObjectByName(`world-placement:${inspect}`);
    const meshCenters: [number, number][] = [];
    selected?.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.geometry.computeBoundingBox();
      const bounds = object.geometry.boundingBox;
      if (!bounds) return;
      const center = bounds.getCenter(new Vector3());
      object.localToWorld(center);
      center.project(camera);
      const rect = gl.domElement.getBoundingClientRect();
      meshCenters.push([
        rect.left + ((center.x + 1) / 2) * rect.width,
        rect.top + ((1 - center.y) / 2) * rect.height,
      ]);
    });
    const data = {
      scenario,
      groups,
      meshCenters,
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      contextLost: gl.getContext().isContextLost(),
    };
    const node = document.querySelector<HTMLElement>("#probe");
    if (node) node.textContent = JSON.stringify(data);
  });
  return null;
}

function App({ assets }: { assets: readonly AssetManifestEntry[] }) {
  const [scenario, setScenario] = useState<Scenario>("hub");
  const [clicked, setClicked] = useState("");
  const { stage, focus } = scenarios[scenario];
  const view = useMemo(
    () => selectOpenWorldView(defaultGameState, focus, null, stage),
    [focus, stage],
  );
  return (
    <>
      <div style={{ position: "absolute", zIndex: 10, padding: 10, background: "white" }}>
        {(Object.keys(scenarios) as Scenario[]).map((id) => (
          <button
            key={id}
            onClick={() => {
              setClicked("");
              setScenario(id);
            }}
          >
            {id}
          </button>
        ))}
        <output id="clicked">{clicked}</output>
      </div>
      <output hidden id="probe" />
      <div style={{ height: "100vh" }}>
        <Canvas
          orthographic
          camera={{ zoom: 52, near: 0.1, far: 300, position: [13, 15, 15] }}
          gl={{ preserveDrawingBuffer: true }}
        >
          <color attach="background" args={["#96b495"]} />
          <ambientLight intensity={0.9} />
          <directionalLight position={[6, 12, 8]} intensity={2} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
            <planeGeometry args={[450, 450]} />
            <meshStandardMaterial color="#adc08e" />
          </mesh>
          <WorldAssetFootpaths footpaths={view.footpaths} />
          <WorldAssetPlacements
            worldView={view}
            assets={assets}
            focusPosition={focus}
            clueArtwork={clueArtwork}
            onInteractableClick={(item) => setClicked(item.id)}
          />
          <Probe scenario={scenario} />
        </Canvas>
      </div>
    </>
  );
}

async function start() {
  const manifestUrl = new URL(
    `${import.meta.env.BASE_URL}assets/models/props/manifest.json`,
    window.location.origin,
  );
  const manifestResponse = await fetch(manifestUrl);
  if (!manifestResponse.ok) throw new Error("Cannot read registry manifest");
  const manifest = (await manifestResponse.json()) as AssetManifest;
  createRoot(document.getElementById("root")!).render(
    <App assets={[...manifest.entries, ...environmentAssets]} />,
  );
}
void start();
