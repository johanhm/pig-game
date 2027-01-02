import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import {
  rocketAltitude,
  rocketOrbitalPosition,
  rocketUsesOrbitalView,
  STORYBOOK_PLANET_RADIUS,
  type RocketFlight,
} from "../../../domain/rocket/flight";
import { disposeModel, requireJoint } from "../models/geometry";
import { createRocketModel } from "./rocketModel";

const PLANET_RADIUS = 24;
const GAME_TO_SCENE = PLANET_RADIUS / STORYBOOK_PLANET_RADIUS;
const starPositions = new Float32Array(
  Array.from({ length: 210 }, (_, i) => {
    const phi = i * 2.399963,
      y = 1 - (2 * (i + 0.5)) / 210,
      r = Math.sqrt(1 - y * y);
    return [r * Math.cos(phi) * 92, y * 92, r * Math.sin(phi) * 92];
  }).flat(),
);
const daySky = new T.Color("#82b9db");
const deepSky = new T.Color("#08152f");

/** Original storybook world chart. Its procedural land marks are not an
 * assertion that the game's endless planar terrain is a finite planet map. */
function createPlanetGeometry() {
  const globe = new T.SphereGeometry(PLANET_RADIUS, 112, 64);
  const position = globe.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const deep = new T.Color("#246ca7");
  const coast = new T.Color("#4bacc6");
  const beach = new T.Color("#d3cf86");
  const grass = new T.Color("#78ae60");
  const forest = new T.Color("#3e825b");
  const ice = new T.Color("#e4eff0");
  const color = new T.Color();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / PLANET_RADIUS,
      y = position.getY(i) / PLANET_RADIUS,
      z = position.getZ(i) / PLANET_RADIUS;
    const field =
      Math.sin(4.6 * x + 1.7 * z) * Math.cos(3.9 * y - 1.3 * z) +
      0.5 * Math.sin(7.5 * z - 3.2 * y + x) +
      0.2 * Math.cos(15 * x - 13 * y + 9 * z);
    if (field < 0.05) color.copy(deep).lerp(coast, T.MathUtils.clamp((field + 0.7) / 0.75, 0, 1));
    else if (field < 0.18) color.copy(beach).lerp(grass, (field - 0.05) / 0.13);
    else color.copy(grass).lerp(forest, T.MathUtils.clamp((field - 0.18) / 1.3, 0, 1));
    color.lerp(ice, T.MathUtils.smoothstep(Math.abs(y), 0.83, 0.99));
    colors.set([color.r, color.g, color.b], i * 3);
  }
  globe.setAttribute("color", new T.BufferAttribute(colors, 3));
  return globe;
}

export function RocketFlightScene({
  flight,
  cameraPerspective = "third",
}: {
  flight: RocketFlight;
  cameraPerspective?: "first" | "third";
}) {
  const model = useMemo(createRocketModel, []);
  const globe = useMemo(createPlanetGeometry, []);
  const camera = useThree((state) => state.camera);
  const canvas = useThree((state) => state.gl.domElement);
  const initialized = useRef(false);
  const rocket = useRef<T.Group>(null),
    attitude = useRef<T.Group>(null),
    stars = useRef<T.Points>(null),
    starMaterial = useRef<T.PointsMaterial>(null);
  const frame = useMemo(
    () => ({
      target: new T.Vector3(),
      radial: new T.Vector3(),
      tangent: new T.Vector3(),
      right: new T.Vector3(),
      aim: new T.Vector3(),
      basis: new T.Matrix4(),
    }),
    [],
  );
  useLayoutEffect(() => {
    const previousUp = camera.up.clone();
    return () => {
      camera.up.copy(previousUp);
      delete canvas.dataset.rocketOrbitalRendered;
    };
  }, [camera, canvas]);
  useEffect(() => () => disposeModel(model), [model]);
  useEffect(() => () => globe.dispose(), [globe]);

  useFrame(({ scene }, dt) => {
    if (!rocket.current || !attitude.current || !stars.current || !starMaterial.current) return;
    const position = rocketOrbitalPosition(flight);
    frame.target.set(position.x, position.y, position.z).multiplyScalar(GAME_TO_SCENE);
    frame.radial.copy(frame.target).normalize();
    const orbital = rocketUsesOrbitalView(flight);
    const angle = orbital ? flight.orbitAngle : 0;
    frame.tangent.set(Math.cos(angle), 0, -Math.sin(angle));
    frame.right.crossVectors(frame.radial, frame.tangent).normalize();
    frame.basis.makeBasis(frame.right, frame.radial, frame.tangent);
    const lerp = initialized.current ? Math.min(1, dt * 18) : 1;
    rocket.current.position.lerp(frame.target, lerp);
    rocket.current.quaternion.setFromRotationMatrix(frame.basis);
    const altitude = rocketAltitude(flight);
    const skyBlend = T.MathUtils.smoothstep(Math.log10(Math.max(1, altitude)), 2, 4.65);
    const inOrbit =
      flight.phase === "orbit" || (flight.phase === "return" && !!flight.returnOrbitFrom);
    attitude.current.rotation.x = inOrbit ? 1.1 + flight.orbitHeight * 0.12 : 0;
    attitude.current.rotation.z = -flight.bank * 0.38;
    rocket.current.visible = cameraPerspective !== "first";
    camera.up.copy(frame.radial);

    if (cameraPerspective === "first") {
      camera.position
        .copy(rocket.current.position)
        .addScaledVector(frame.radial, 3.7)
        .addScaledVector(frame.tangent, 5);
      frame.aim
        .copy(camera.position)
        .addScaledVector(frame.tangent, 18)
        .addScaledVector(frame.radial, -6);
    } else {
      camera.position
        .copy(rocket.current.position)
        .addScaledVector(frame.right, 10.5)
        .addScaledVector(frame.radial, 10)
        .addScaledVector(frame.tangent, -15);
      frame.aim
        .copy(rocket.current.position)
        .addScaledVector(frame.radial, -Math.min(16, 2 + altitude * GAME_TO_SCENE * 0.3));
    }
    camera.lookAt(frame.aim);
    stars.current.position.copy(camera.position);
    starMaterial.current.opacity = skyBlend;
    if (scene.background instanceof T.Color) scene.background.lerpColors(daySky, deepSky, skyBlend);
    const dust = requireJoint(model, "stardust");
    dust.visible = flight.phase !== "aboard" && flight.phase !== "landed";
    dust.rotation.y += dt * 2;
    dust.scale.setScalar(0.85 + Math.sin(dust.rotation.y * 4) * 0.16);
    if (orbital && canvas.dataset.rocketOrbitalRendered !== "true")
      canvas.dataset.rocketOrbitalRendered = "true";
    initialized.current = true;
  });
  return (
    <>
      <color attach="background" args={["#82b9db"]} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[50, 30, 60]} intensity={3} />
      <directionalLight position={[-30, -10, -20]} intensity={0.75} color="#a6badf" />
      <points ref={stars}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[starPositions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          ref={starMaterial}
          color="#f6f1dc"
          size={0.19}
          sizeAttenuation
          transparent
          opacity={0}
          depthWrite={false}
        />
      </points>
      <mesh geometry={globe}>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
      <mesh>
        <sphereGeometry args={[PLANET_RADIUS * 1.025, 64, 32]} />
        <meshBasicMaterial
          color="#b4e7fc"
          side={T.BackSide}
          transparent
          opacity={0.23}
          depthWrite={false}
        />
      </mesh>
      <group ref={rocket}>
        <group ref={attitude}>
          <primitive object={model} dispose={null} />
        </group>
      </group>
    </>
  );
}
