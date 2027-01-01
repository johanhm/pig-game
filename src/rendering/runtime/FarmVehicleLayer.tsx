import { WorldHtmlLabel } from "../overlays/WorldHtmlLabel";
import { useRef, useState, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import type { FarmVehicleLayerPort } from "../../domain/farmActivity/worldSession";
import { NeighborRaceGhosts } from "../actors/farmVehicles/NeighborRaceGhosts";
import { FarmTractor, FarmTrailer, HayBale } from "../actors/farmVehicles/FarmVehicles";
import {
  createFarmLocalVehicle,
  parkFarmLocalVehicle,
  stepFarmWorldVehicle,
} from "../simulation/farmWorldVehicle";

/** A child of the existing world Canvas. Parent may wire `onLocalPose` to its
 * live position/camera reference and must pause all normal movement when occupied. */
export function FarmVehicleLayer(props: FarmVehicleLayerPort & { driver?: ReactNode }) {
  const {
    site,
    session,
    readSession,
    readControls,
    commitFrame,
    onLocalPose,
    focusPosition,
    paused,
    canOccupy,
    interaction,
    onInteractableClick,
    driver,
  } = props;
  const [vehicle] = useState(() => createFarmLocalVehicle(session));
  const wasOccupied = useRef(false);
  useFrame((_, dt) => {
    const live = readSession();
    if (!live.occupied) {
      if (
        wasOccupied.current ||
        vehicle.position.x !== live.tractor.position.x ||
        vehicle.position.y !== live.tractor.position.y ||
        vehicle.position.z !== live.tractor.position.z ||
        vehicle.rotationY !== live.tractor.yaw
      )
        parkFarmLocalVehicle(vehicle, live);
      wasOccupied.current = false;
      return;
    }
    if (!wasOccupied.current) {
      parkFarmLocalVehicle(vehicle, live);
      wasOccupied.current = true;
    }
    if (paused) {
      parkFarmLocalVehicle(vehicle, live);
      onLocalPose?.(live.tractor.position, live.tractor.yaw, null);
      return;
    }
    const frame = stepFarmWorldVehicle(site, vehicle, live, readControls(), dt, canOccupy);
    commitFrame(frame);
    onLocalPose?.(frame.observation.pose.position, frame.observation.pose.yaw, frame.engine);
  }, -1);
  const center = {
    x: (site.field.minX + site.field.maxX) / 2,
    z: (site.field.minZ + site.field.maxZ) / 2,
  };
  const distance = Math.hypot(center.x - focusPosition.x, center.z - focusPosition.z);
  if (distance > 110 && !session.occupied) return null;
  const lod = session.occupied || distance < 28 ? "high" : distance < 60 ? "medium" : "low";
  const link = () => {
    if (interaction && !session.occupied) onInteractableClick(interaction);
  };
  const load = site.deliveryRoute.load.center,
    drop = site.deliveryRoute.drop.center;
  const nextGate =
    session.race?.phase === "running"
      ? site.raceRoute.checkpoints[session.race.cleared]
      : undefined;
  const start = site.raceRoute.start.center;
  return (
    <group name="sol-field-activities">
      {!site.terrainBacked && (
        <mesh
          position={[center.x, site.home.position.y + 0.022, center.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <planeGeometry
            args={[site.field.maxX - site.field.minX, site.field.maxZ - site.field.minZ]}
          />
          <meshStandardMaterial color="#b7a56c" roughness={0.96} />
        </mesh>
      )}
      <mesh position={[load.x, load.y + 0.045, load.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry
          args={[site.deliveryRoute.load.radius - 0.12, site.deliveryRoute.load.radius, 32]}
        />
        <meshBasicMaterial color="#ead39b" />
      </mesh>
      <mesh position={[drop.x, drop.y + 0.045, drop.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry
          args={[site.deliveryRoute.drop.radius - 0.12, site.deliveryRoute.drop.radius, 32]}
        />
        <meshBasicMaterial color={session.delivery.completed ? "#80b56a" : "#e5b05c"} />
      </mesh>
      {session.delivery.trailer.cargo === "empty" &&
        !session.delivery.completed &&
        site.hayPickupDisplay.map((position, index) => (
          <HayBale key={`pickup-${index}`} position={position} lod={lod} />
        ))}
      {session.delivery.completed &&
        site.hayDropDisplay.map((position, index) => (
          <HayBale key={`drop-${index}`} position={position} lod={lod} />
        ))}
      {site.raceRoute.checkpoints.map((gate, index) => (
        <mesh
          key={gate.id}
          position={[gate.center.x, gate.center.y + 0.055, gate.center.z]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[gate.radius - 0.12, gate.radius, 32]} />
          <meshBasicMaterial
            color={session.race && session.race.cleared > index ? "#68b957" : "#e2af45"}
          />
        </mesh>
      ))}
      {session.occupied && !session.delivery.completed && (
        <WorldHtmlLabel
          position={
            session.delivery.trailer.cargo === "hay"
              ? [drop.x, drop.y + 1.3, drop.z]
              : [load.x, load.y + 1.3, load.z]
          }
          className="farm-field-label"
        >
          {session.delivery.trailer.cargo === "hay" ? "Lämna hö här" : "Hämta hö här"}
        </WorldHtmlLabel>
      )}
      {session.occupied &&
        (nextGate ? (
          <WorldHtmlLabel
            position={[nextGate.center.x, nextGate.center.y + 1.1, nextGate.center.z]}
            className="farm-field-label"
          >{`Port ${session.race!.cleared + 1}/${site.raceRoute.checkpoints.length}`}</WorldHtmlLabel>
        ) : (
          <WorldHtmlLabel position={[start.x, start.y + 1.1, start.z]} className="farm-field-label">
            Start / mål
          </WorldHtmlLabel>
        ))}
      {session.race?.competition && session.race.phase === "running" && (
        <NeighborRaceGhosts route={site.raceRoute} readSession={readSession} />
      )}
      <FarmTractor
        state={vehicle}
        lod={lod}
        occupied={session.occupied}
        driver={driver}
        onInteract={link}
      />
      <FarmTrailer
        trailer={session.delivery.trailer}
        rollingSpeed={session.speed}
        readTrailer={() => readSession().delivery.trailer}
        readSpeed={() => readSession().speed}
        lod={lod}
      />
    </group>
  );
}
