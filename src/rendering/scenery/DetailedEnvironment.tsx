import { animalHomeKind, createAnimalHomeGeometry } from "./animalHomeGeometry";
import { createChickenYardGeometry } from "./chickenYardGeometry";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  createBarnGeometry,
  createAppleTreeGeometry,
  type EnvironmentLod,
  createGroundGeometry,
  createGardenHouseGeometry,
  createGreenhouseGeometry,
  createTreeGeometry,
  createTulipBloomGeometry,
  createTulipFoliageGeometry,
} from "./environmentGeometry";

function useGeometry(factory: () => THREE.BufferGeometry) {
  const geometry = useMemo(factory, [factory]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

export function DetailedBarnBody({ color, roofColor }: { color: string; roofColor: string }) {
  const geometry = useMemo(() => createBarnGeometry(color, roofColor), [color, roofColor]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.88} />
    </mesh>
  );
}

export function DetailedGardenHouseBody() {
  const geometry = useGeometry(createGardenHouseGeometry);
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.85} />
    </mesh>
  );
}

export function DetailedTreeBody({ kind, seed }: { kind: "spruce" | "birch"; seed: number }) {
  const geometry = useMemo(() => createTreeGeometry(kind, seed), [kind, seed]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} />
    </mesh>
  );
}

export function DetailedAppleTreeBody({
  seed,
  lod = "high",
}: {
  seed: number;
  lod?: EnvironmentLod;
}) {
  const geometry = useMemo(() => createAppleTreeGeometry(lod, seed), [lod, seed]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} castShadow={lod !== "low"} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.92} />
    </mesh>
  );
}

export function DetailedGreenhouseBody({ lod = "high" }: { lod?: EnvironmentLod }) {
  const geometry = useMemo(() => createGreenhouseGeometry(lod), [lod]);
  useEffect(
    () => () => {
      geometry.frame.dispose();
      geometry.glass.dispose();
    },
    [geometry],
  );
  return (
    <>
      <mesh geometry={geometry.frame} castShadow={lod !== "low"} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.86} />
      </mesh>
      <mesh geometry={geometry.glass}>
        <meshStandardMaterial
          vertexColors
          transparent
          opacity={0.28}
          depthWrite={false}
          roughness={0.22}
          side={THREE.DoubleSide}
        />
      </mesh>
    </>
  );
}

type TulipInstance = {
  color: string;
  position: [number, number, number];
  rotationY: number;
  scale: number;
};

export function DetailedTulipBatch({ items }: { items: TulipInstance[] }) {
  const foliage = useGeometry(createTulipFoliageGeometry);
  const bloom = useGeometry(createTulipBloomGeometry);
  const foliageRef = useRef<THREE.InstancedMesh>(null);
  const bloomRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const leaves = foliageRef.current;
    const flowers = bloomRef.current;
    if (!leaves || !flowers) return;
    const transform = new THREE.Object3D();
    const color = new THREE.Color();
    items.forEach((item, index) => {
      transform.position.set(...item.position);
      transform.rotation.set(0, item.rotationY, 0);
      transform.scale.setScalar(item.scale);
      transform.updateMatrix();
      leaves.setMatrixAt(index, transform.matrix);
      flowers.setMatrixAt(index, transform.matrix);
      flowers.setColorAt(index, color.set(item.color));
    });
    for (const mesh of [leaves, flowers]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [items]);
  return (
    <>
      <instancedMesh
        key={`foliage-${items.length}`}
        ref={foliageRef}
        name="seasonal-garden-foliage"
        args={[foliage, undefined, items.length]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial vertexColors roughness={0.93} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh
        key={`bloom-${items.length}`}
        ref={bloomRef}
        name="seasonal-garden-bloom"
        args={[bloom, undefined, items.length]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial vertexColors roughness={0.7} side={THREE.DoubleSide} />
      </instancedMesh>
    </>
  );
}

export function DetailedGroundSurface({
  width,
  depth,
  centerX,
  centerZ,
  color,
}: {
  width: number;
  depth: number;
  centerX: number;
  centerZ: number;
  color: string;
}) {
  const geometry = useMemo(
    () => createGroundGeometry(width, depth, centerX, centerZ, color),
    [width, depth, centerX, centerZ, color],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <>
      <primitive object={geometry} attach="geometry" />
      <meshStandardMaterial vertexColors roughness={1} />
    </>
  );
}

export function DetailedChickenYardBody() {
  const geometry = useGeometry(createChickenYardGeometry);
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.9} />
    </mesh>
  );
}

export function DetailedAnimalHomeBody({ assetId }: { assetId: string }) {
  const geometry = useMemo(() => {
    const kind = animalHomeKind(assetId);
    return kind ? createAnimalHomeGeometry(kind) : null;
  }, [assetId]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry ? (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.9} />
    </mesh>
  ) : null;
}
