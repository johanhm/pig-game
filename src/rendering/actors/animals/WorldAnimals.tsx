import { nearbyAnimalCall } from "./animalCalls";
import type { AnimalSpecies } from "../../../domain/world/animals";
import { memo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Group } from "three";
import {
  ANIMAL_STEP_SECONDS,
  createAnimalPopulation,
  selectAnimalRenderViews,
  stepAnimalPopulation,
  type AnimalAvoidance,
  type AnimalPopulationPlan,
  type AnimalRenderView,
  type AnimalLod,
} from "../../../domain/world/animals";
import type { Vector3Like } from "../../../domain/model";
import { AnimalBody } from "./AnimalBody";
import { lerpAngle } from "../../shared/math";

const AnimalActor = memo(function AnimalActor({ view }: { view: AnimalRenderView }) {
  const group = useRef<Group>(null);
  useFrame((_state, delta) => {
    const actor = group.current;
    if (!actor) return;
    const blend = Math.min(1, Math.max(0, delta) * 9);
    actor.position.x += (view.position.x - actor.position.x) * blend;
    actor.position.y += (view.position.y - actor.position.y) * blend;
    actor.position.z += (view.position.z - actor.position.z) * blend;
    actor.rotation.y = lerpAngle(actor.rotation.y, view.yaw, blend);
  });
  const first = useRef(view);
  return (
    <group
      name={`animal:${view.species}:${view.id}`}
      ref={group}
      position={[first.current.position.x, first.current.position.y, first.current.position.z]}
      rotation={[0, first.current.yaw, 0]}
    >
      <AnimalBody id={view.species} lod={view.lod} walking={view.walking} phase={view.phase} />
    </group>
  );
});

/** A bounded fixed-step population; only its actual render read model reaches actors. */
export function WorldAnimals({
  plan,
  getFocus,
  getAvoidances,
  onPopulation,
  onPositions,
  onCall,
  callsPaused,
}: {
  plan: AnimalPopulationPlan;
  getFocus: () => Vector3Like;
  getAvoidances: () => readonly AnimalAvoidance[];
  onPopulation?: (count: number, walking: number) => void;
  onPositions?: (views: readonly AnimalRenderView[]) => void;
  onCall?: (species: AnimalSpecies) => void;
  callsPaused?: () => boolean;
}) {
  const simulation = useRef<ReturnType<typeof createAnimalPopulation> | null>(null);
  if (!simulation.current)
    simulation.current = createAnimalPopulation(plan, getFocus(), getAvoidances());
  const [views, setViews] = useState(() =>
    selectAnimalRenderViews(simulation.current!, getFocus()),
  );
  const lods = useRef<ReadonlyMap<string, AnimalLod>>(
    new Map(views.map((view) => [view.id, view.lod])),
  );
  const accumulator = useRef(0);
  const callCooldown = useRef(2);
  const lastSpecies = useRef<AnimalSpecies | null>(null);
  useFrame((_state, delta) => {
    accumulator.current += Math.min(0.5, Math.max(0, delta));
    if (accumulator.current < ANIMAL_STEP_SECONDS) return;
    let next = simulation.current!;
    const focus = getFocus(),
      avoidances = getAvoidances();
    // Never attempt hours of catch-up after a tab was suspended.
    for (let i = 0; i < 2 && accumulator.current >= ANIMAL_STEP_SECONDS; i++) {
      next = stepAnimalPopulation(next, plan, focus, avoidances).state;
      accumulator.current -= ANIMAL_STEP_SECONDS;
    }
    simulation.current = next;
    const nextViews = selectAnimalRenderViews(next, focus, lods.current);
    lods.current = new Map(nextViews.map((view) => [view.id, view.lod]));
    setViews(nextViews);
    onPositions?.(nextViews);
    if (onCall && !callsPaused?.()) {
      callCooldown.current -= ANIMAL_STEP_SECONDS;
      if (callCooldown.current <= 0) {
        const species = nearbyAnimalCall(nextViews, focus, lastSpecies.current);
        if (species) {
          onCall(species);
          lastSpecies.current = species;
          callCooldown.current = 6;
        } else callCooldown.current = 1;
      }
    }
    onPopulation?.(nextViews.length, nextViews.filter((view) => view.walking).length);
  });
  return (
    <group name="world-animals">
      {views.map((view) => (
        <AnimalActor key={view.id} view={view} />
      ))}
    </group>
  );
}
