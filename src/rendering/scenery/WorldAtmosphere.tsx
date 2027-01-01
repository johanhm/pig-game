import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { dayPhaseAt, gameDayAt, type DayPhase, type Season } from "../../domain/season";
import type { TerrainSeasonVisual } from "./terrain/terrainVisualMaterial";
import type { Vector3Like } from "../../domain/model";
import { advanceWorldClock, sampleWorldAtmosphere, type Rgb } from "./worldAtmosphere";
import { terrainVisualAtmosphere } from "./terrain/terrainVisualAtmosphere";

const fract = (value: number) => value - Math.floor(value);
const seeded = (n: number) => fract(Math.sin(n * 78.233 + 17.71) * 43758.5453);
const color = (target: THREE.Color, value: Rgb) => target.setRGB(...value, THREE.SRGBColorSpace);
const RAIN_COUNT = 100;
const SNOW_COUNT = 65;
const cloudPositions = [
  [-64, 34, -85],
  [-21, 37, -96],
  [37, 39, -82],
  [74, 34, -38],
  [-82, 32, 34],
  [18, 38, 90],
] as const;
export const STAR_COUNT = 360;
/** Uniformly scattered across the upper hemisphere, with enough low-altitude
 * points to read from the normal gameplay camera and restrained tint variation. */
export function starField() {
  const positions = new Float32Array(STAR_COUNT * 3);
  const colors = new Float32Array(STAR_COUNT * 3);
  for (let i = 0; i < STAR_COUNT; i++) {
    const yaw = seeded(i * 5 + 1) * Math.PI * 2;
    const elevation = 0.035 + Math.asin(seeded(i * 5 + 2) * 0.98);
    const brightness = 0.34 + 0.66 * seeded(i * 5 + 3) ** 1.65;
    const tint = seeded(i * 5 + 4);
    positions.set(
      [
        Math.cos(yaw) * Math.cos(elevation) * 130,
        Math.sin(elevation) * 130,
        Math.sin(yaw) * Math.cos(elevation) * 130,
      ],
      i * 3,
    );
    colors.set([brightness * (0.82 + tint * 0.18), brightness * 0.9, brightness], i * 3);
  }
  return { positions, colors };
}
function starlightAlpha() {
  const n = 16,
    bytes = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(((x + 0.5) / n) * 2 - 1, ((y + 0.5) / n) * 2 - 1);
      const value = Math.round(255 * Math.exp(-d * d * 3.6) * Math.max(0, 1 - d));
      bytes.set([value, value, value, 255], (y * n + x) * 4);
    }
  const texture = new THREE.DataTexture(bytes, n, n);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
/** Small low-poly aurora curtain with transparent, glowing color bands. */
function auroraRibbon() {
  const vertices: number[] = [];
  const colors: number[] = [];
  // One additive mesh: two layered curtains, gently folded and tapered into
  // the sky. Black additive vertices fade transparently without postprocessing.
  function point(i: number, h: number, layer: number) {
    const t = i / 31;
    const x = -74 + i * 4.6;
    const y = 12 + Math.sin(i * 0.43 + layer) * 5 + h * (15 + layer * 4) + layer * 4;
    const z = -100 + Math.cos(i * 0.32 + layer) * 9 + layer * 10;
    vertices.push(x, y, z);
    const fade = Math.sin(t * Math.PI) ** 0.65 * Math.sin(h * Math.PI) ** 0.6;
    const vertical = Math.sin(h * Math.PI * 0.75) * 0.8;
    const shimmer = 0.8 + 0.2 * Math.sin(i * 1.65 + layer);
    const strength = fade * shimmer * (layer === 0 ? 1 : 0.55);
    colors.push(
      (0.05 + vertical * 0.26) * strength,
      (0.82 - vertical * 0.48) * strength,
      (0.35 + vertical * 0.5) * strength,
    );
  }
  for (let layer = 0; layer < 2; layer++)
    for (let i = 0; i < 31; i++)
      for (let j = 0; j < 5; j++) {
        const a = j / 5,
          b = (j + 1) / 5;
        point(i, a, layer);
        point(i + 1, a, layer);
        point(i, b, layer);
        point(i, b, layer);
        point(i + 1, a, layer);
        point(i + 1, b, layer);
      }
  return { positions: new Float32Array(vertices), colors: new Float32Array(colors) };
}
function updatePrecipitation(values: Float32Array, count: number, time: number, snow: boolean) {
  for (let i = 0; i < count; i++) {
    const x = (seeded(i * 5 + 1) - 0.5) * 34 + (snow ? Math.sin(time * 0.8 + i) * 1.6 : 0);
    const z = (seeded(i * 5 + 2) - 0.5) * 34;
    const y = fract(seeded(i * 5 + 3) - time * (snow ? 0.045 : 0.38)) * 24 - 5;
    if (snow) values.set([x, y, z], i * 3);
    else values.set([x, y, z, x + 0.12, y + 0.68, z], i * 6);
  }
}

/** Terrain atmosphere owner: a single directional, hemisphere and ambient light.
 * Frame mutation is local to Three objects; no React state changes per tick. */
export function WorldAtmosphere({
  clock,
  paused,
  getFocus,
  onSeasonChange,
  onDayPhaseChange,
  onGameDayChange,
  onClockCheckpoint,
  onTerrainSeason,
}: {
  clock: MutableRefObject<number>;
  paused: boolean;
  getFocus: () => Vector3Like;
  onSeasonChange?: (season: Season) => void;
  onDayPhaseChange?: (phase: DayPhase) => void;
  onGameDayChange?: (day: number) => void;
  onClockCheckpoint?: (seconds: number) => void;
  onTerrainSeason?: (season: TerrainSeasonVisual) => void;
}) {
  const base = useMemo(() => terrainVisualAtmosphere({ visibleRadius: 185, mobile: true }), []);
  const initial = useMemo(() => sampleWorldAtmosphere(clock.current), [clock]);
  const sampled = useRef(initial);
  const lastSample = useRef(-Infinity);
  const lastGardenUpdate = useRef(-Infinity);
  const lastSeason = useRef<Season | null>(null);
  const lastDayPhase = useRef<DayPhase | null>(null);
  const lastGameDay = useRef<number | null>(null);
  const lastCheckpoint = useRef(-Infinity);
  const sky = useRef<THREE.Color>(null);
  const fog = useRef<THREE.Fog>(null);
  const hemisphere = useRef<THREE.HemisphereLight>(null);
  const ambient = useRef<THREE.AmbientLight>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const skyGroup = useRef<THREE.Group>(null);
  const sunDisk = useRef<THREE.Mesh>(null),
    moonDisk = useRef<THREE.Mesh>(null);
  const sunMaterial = useRef<THREE.MeshBasicMaterial>(null),
    moonMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const starMaterial = useRef<THREE.PointsMaterial>(null);
  const starMesh = useRef<THREE.Points>(null);
  const auroraMesh = useRef<THREE.Mesh>(null);
  const rainMesh = useRef<THREE.LineSegments>(null),
    snowMesh = useRef<THREE.Points>(null);
  const cloudMaterials = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const auroraMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const rainMaterial = useRef<THREE.LineBasicMaterial>(null),
    snowMaterial = useRef<THREE.PointsMaterial>(null);
  const rainAttr = useRef<THREE.BufferAttribute>(null),
    snowAttr = useRef<THREE.BufferAttribute>(null);
  const rainValues = useMemo(() => new Float32Array(RAIN_COUNT * 6), []);
  const snowValues = useMemo(() => new Float32Array(SNOW_COUNT * 3), []);
  const stars = useMemo(starField, []);
  const starAlpha = useMemo(starlightAlpha, []);
  useEffect(() => () => starAlpha.dispose(), [starAlpha]);
  const ribbon = useMemo(auroraRibbon, []);
  useFrame((state, delta) => {
    clock.current = advanceWorldClock(
      clock.current,
      delta,
      paused,
      typeof document !== "undefined" && document.hidden,
    );
    if (clock.current - lastSample.current >= 0.1 || clock.current < lastSample.current) {
      lastSample.current = clock.current;
      sampled.current = sampleWorldAtmosphere(clock.current);
    }
    const s = sampled.current,
      focus = getFocus();
    let clockBoundary = false;
    if (lastSeason.current !== s.season) {
      clockBoundary = true;
      lastSeason.current = s.season;
      onSeasonChange?.(s.season);
    }
    const phase = dayPhaseAt(s.phase);
    const canvas = state.gl.domElement;
    const celestial = s.stars > 0.005 && s.moonVisible > 0.005 ? "visible" : "hidden";
    if (canvas.dataset.skyWeather !== s.weather) canvas.dataset.skyWeather = s.weather;
    if (canvas.dataset.skyCelestial !== celestial) canvas.dataset.skyCelestial = celestial;
    if (lastDayPhase.current !== phase) {
      clockBoundary = true;
      lastDayPhase.current = phase;
      onDayPhaseChange?.(phase);
    }
    const day = gameDayAt(clock.current);
    if (lastGameDay.current !== day) {
      clockBoundary = true;
      lastGameDay.current = day;
      onGameDayChange?.(day);
    }
    if (
      clockBoundary ||
      clock.current - lastCheckpoint.current >= 5 ||
      clock.current < lastCheckpoint.current
    ) {
      lastCheckpoint.current = clock.current;
      onClockCheckpoint?.(clock.current);
    }
    onTerrainSeason?.(s.terrainSeason);
    // Seasonal garden décor is tagged explicitly; never affect quest markers or collision.
    if (state.clock.elapsedTime - lastGardenUpdate.current > 0.8) {
      lastGardenUpdate.current = state.clock.elapsedTime;
      state.scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        const material = mesh.material;
        if (!mesh.isMesh || !(material instanceof THREE.MeshStandardMaterial)) return;
        if (object.name === "seasonal-garden-bloom" || object.name === "seasonal-garden-foliage") {
          object.scale.y = s.garden.plantHeight;
          color(
            material.color,
            object.name === "seasonal-garden-bloom" ? s.garden.bloom : s.garden.foliage,
          );
        } else if (object.name === "seasonal-garden-bed") color(material.color, s.garden.bed);
        else if (object.name === "seasonal-garden-hedge") {
          color(material.color, [
            s.garden.foliage[0] * 0.43,
            s.garden.foliage[1] * 0.56,
            s.garden.foliage[2] * 0.31,
          ]);
        }
      });
    }
    if (sky.current) color(sky.current, s.sky);
    if (fog.current) {
      color(fog.current.color, s.fog);
      fog.current.near = base.fog.near * s.fogScale;
      fog.current.far = base.fog.far * s.fogScale;
    }
    if (hemisphere.current) {
      color(hemisphere.current.color, s.ambientSky);
      color(hemisphere.current.groundColor, s.ambientGround);
      hemisphere.current.intensity = s.hemisphere;
    }
    if (ambient.current) {
      color(ambient.current.color, s.ambientSky);
      ambient.current.intensity = s.ambient;
    }
    if (sun.current) {
      color(sun.current.color, s.sun);
      sun.current.intensity = s.sunIntensity;
      sun.current.position.set(
        focus.x + s.sunOffset[0],
        focus.y + s.sunOffset[1],
        focus.z + s.sunOffset[2],
      );
      sun.current.target.position.set(focus.x, focus.y, focus.z);
      sun.current.target.updateMatrixWorld();
    }
    skyGroup.current?.position.set(focus.x, focus.y, focus.z);
    const [sx, sy, sz] = s.sunDirection;
    sunDisk.current?.position.set(sx * 120, sy * 120, sz * 120);
    const [mx, my, mz] = s.moonDirection;
    moonDisk.current?.position.set(mx * 120, my * 120, mz * 120);
    if (sunMaterial.current) {
      sunMaterial.current.opacity = s.sunVisible;
      color(sunMaterial.current.color, s.sun);
    }
    if (sunDisk.current) sunDisk.current.visible = s.sunVisible > 0.005;
    if (moonDisk.current) moonDisk.current.visible = s.moonVisible > 0.005;
    if (starMesh.current) starMesh.current.visible = s.stars > 0.005;
    if (auroraMesh.current) auroraMesh.current.visible = s.aurora > 0.005;
    if (rainMesh.current) rainMesh.current.visible = s.rain > 0.005;
    if (snowMesh.current) snowMesh.current.visible = s.snow > 0.005;
    if (moonMaterial.current) moonMaterial.current.opacity = s.moonVisible;
    if (starMaterial.current) starMaterial.current.opacity = s.stars * 0.96;
    for (const material of cloudMaterials.current)
      if (material) {
        material.opacity = s.clouds * 0.78;
        color(material.color, [
          Math.min(1, s.sky[0] + 0.12),
          Math.min(1, s.sky[1] + 0.12),
          Math.min(1, s.sky[2] + 0.13),
        ]);
      }
    if (auroraMaterial.current)
      auroraMaterial.current.opacity = s.aurora * (0.62 + Math.sin(clock.current * 0.28) * 0.12);
    if (rainMaterial.current) rainMaterial.current.opacity = s.rain * 0.64;
    if (snowMaterial.current) snowMaterial.current.opacity = s.snow * 0.93;
    if (s.rain > 0.01 && rainAttr.current) {
      updatePrecipitation(rainValues, RAIN_COUNT, clock.current, false);
      rainAttr.current.needsUpdate = true;
    }
    if (s.snow > 0.01 && snowAttr.current) {
      updatePrecipitation(snowValues, SNOW_COUNT, clock.current, true);
      snowAttr.current.needsUpdate = true;
    }
  });
  return (
    <>
      <color ref={sky} attach="background" args={[base.sky]} />
      <fog ref={fog} attach="fog" args={[base.fog.color, base.fog.near, base.fog.far]} />
      <hemisphereLight
        ref={hemisphere}
        intensity={base.hemisphere.intensity}
        color={base.hemisphere.sky}
        groundColor={base.hemisphere.ground}
      />
      <ambientLight ref={ambient} intensity={0.4} />
      <directionalLight
        ref={sun}
        castShadow
        intensity={base.sun.intensity}
        shadow-camera-left={-base.sun.shadowHalfSpan}
        shadow-camera-right={base.sun.shadowHalfSpan}
        shadow-camera-top={base.sun.shadowHalfSpan}
        shadow-camera-bottom={-base.sun.shadowHalfSpan}
        shadow-mapSize-width={base.sun.shadowMapSize}
        shadow-mapSize-height={base.sun.shadowMapSize}
        shadow-bias={-0.0004}
      />
      <group ref={skyGroup}>
        <mesh ref={sunDisk}>
          <sphereGeometry args={[3.8, 12, 8]} />
          <meshBasicMaterial
            ref={sunMaterial}
            color="#ffe7b0"
            transparent
            opacity={0}
            fog={false}
            depthWrite={false}
          />
        </mesh>
        <mesh ref={moonDisk}>
          <sphereGeometry args={[2.8, 12, 8]} />
          <meshBasicMaterial
            ref={moonMaterial}
            color="#dce8f9"
            transparent
            opacity={0}
            fog={false}
            depthWrite={false}
          />
        </mesh>
        <points ref={starMesh} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[stars.positions, 3]} />
            <bufferAttribute attach="attributes-color" args={[stars.colors, 3]} />
          </bufferGeometry>
          <pointsMaterial
            ref={starMaterial}
            color="#f0f6ff"
            vertexColors
            alphaMap={starAlpha}
            size={0.95}
            sizeAttenuation
            transparent
            opacity={0}
            fog={false}
            depthWrite={false}
          />
        </points>
        <mesh ref={auroraMesh} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[ribbon.positions, 3]} />
            <bufferAttribute attach="attributes-color" args={[ribbon.colors, 3]} />
          </bufferGeometry>
          <meshBasicMaterial
            ref={auroraMaterial}
            vertexColors
            transparent
            opacity={0}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            fog={false}
            depthWrite={false}
          />
        </mesh>
        {cloudPositions.map((p, i) => (
          <group position={p} key={i}>
            <mesh scale={[18, 2.4, 8]}>
              <sphereGeometry args={[1, 8, 6]} />
              <meshBasicMaterial
                ref={(material) => {
                  cloudMaterials.current[i] = material;
                }}
                transparent
                opacity={0}
                fog={false}
                depthWrite={false}
              />
            </mesh>
          </group>
        ))}
        <lineSegments ref={rainMesh} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute
              ref={rainAttr}
              attach="attributes-position"
              args={[rainValues, 3]}
              usage={THREE.DynamicDrawUsage}
            />
          </bufferGeometry>
          <lineBasicMaterial
            ref={rainMaterial}
            color="#adcdf1"
            transparent
            opacity={0}
            depthWrite={false}
          />
        </lineSegments>
        <points ref={snowMesh} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute
              ref={snowAttr}
              attach="attributes-position"
              args={[snowValues, 3]}
              usage={THREE.DynamicDrawUsage}
            />
          </bufferGeometry>
          <pointsMaterial
            ref={snowMaterial}
            color="#fff9f2"
            size={0.17}
            transparent
            opacity={0}
            depthWrite={false}
          />
        </points>
      </group>
    </>
  );
}
