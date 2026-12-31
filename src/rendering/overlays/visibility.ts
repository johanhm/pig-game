import type { WorldInteractable, WorldLevelConfig } from "../../domain/model";

function isContextualInteractableId(
  interactableId: string | null | undefined,
  focusedInteractableId: string | null,
  nearbyInteractableId: string | null,
) {
  return (
    !!interactableId &&
    (interactableId === focusedInteractableId || interactableId === nearbyInteractableId)
  );
}

function isLabeledFarmHideout(scene: WorldLevelConfig, interactable: WorldInteractable) {
  if (scene.kind !== "farm" || interactable.interactionType !== "hideout") {
    return false;
  }

  switch (scene.farmCaseId) {
    case "kvallsviken":
      return (
        interactable.hideoutId === "kva-boat-hall" ||
        interactable.hideoutId === "kva-kelp-cellar" ||
        interactable.hideoutId === "kva-dance-barn"
      );
    case "granbacka":
      return (
        interactable.hideoutId === "gra-feed-barn" ||
        interactable.hideoutId === "gra-bastu-barn" ||
        interactable.hideoutId === "gra-log-stack" ||
        interactable.hideoutId === "gra-hay-loft"
      );
    case "solglantan":
      return interactable.hideoutId === "sol-cellar";
    default:
      return false;
  }
}

export function shouldShowStaticStructureLabel(
  interactableId: string | null | undefined,
  focusedInteractableId: string | null,
  nearbyInteractableId: string | null,
) {
  return isContextualInteractableId(interactableId, focusedInteractableId, nearbyInteractableId);
}

export function shouldShowNpcLabel(
  interactableId: string | null | undefined,
  focusedInteractableId: string | null,
  nearbyInteractableId: string | null,
) {
  return isContextualInteractableId(interactableId, focusedInteractableId, nearbyInteractableId);
}

export function shouldShowTrackBeaconLabel(
  interactableId: string,
  discoveredInteractableIds: string[],
  focusedInteractableId: string | null,
  nearbyInteractableId: string | null,
) {
  return (
    !discoveredInteractableIds.includes(interactableId) &&
    isContextualInteractableId(interactableId, focusedInteractableId, nearbyInteractableId)
  );
}

export function shouldShowGenericInteractableLabel({
  scene,
  interactable,
  focusedInteractableId,
  nearbyInteractableId,
}: {
  scene: WorldLevelConfig;
  interactable: WorldInteractable;
  focusedInteractableId: string | null;
  nearbyInteractableId: string | null;
}) {
  if (!isContextualInteractableId(interactable.id, focusedInteractableId, nearbyInteractableId)) {
    return false;
  }

  return scene.kind === "overworld" && interactable.interactionType === "teaser";
}

export function getVisibleStaticStructureLabelCount({
  scene,
  interactables,
  focusedInteractableId,
  nearbyInteractableId,
  hidden,
}: {
  scene: WorldLevelConfig;
  interactables: WorldInteractable[];
  focusedInteractableId: string | null;
  nearbyInteractableId: string | null;
  hidden: boolean;
}) {
  if (hidden || scene.kind === "reveal") {
    return 0;
  }

  if (scene.kind === "overworld") {
    return interactables.filter(
      (item) =>
        item.interactionType === "travel" &&
        shouldShowStaticStructureLabel(item.id, focusedInteractableId, nearbyInteractableId),
    ).length;
  }

  if (scene.kind === "toilet") {
    return interactables[0] &&
      shouldShowStaticStructureLabel(
        interactables[0].id,
        focusedInteractableId,
        nearbyInteractableId,
      )
      ? 1
      : 0;
  }

  const welcomeSignCount = 1;
  const farmHideoutLabelCount = interactables.filter(
    (item) =>
      isLabeledFarmHideout(scene, item) &&
      shouldShowStaticStructureLabel(item.id, focusedInteractableId, nearbyInteractableId),
  ).length;

  return welcomeSignCount + farmHideoutLabelCount;
}

export function getVisibleNpcLabelCount({
  scene,
  interactables,
  focusedInteractableId,
  nearbyInteractableId,
  hidden,
}: {
  scene: WorldLevelConfig;
  interactables: WorldInteractable[];
  focusedInteractableId: string | null;
  nearbyInteractableId: string | null;
  hidden: boolean;
}) {
  if (hidden) {
    return 0;
  }

  return scene.npcActors.filter((npc) => {
    const interactable = interactables.find((item) => item.npcId === npc.npcId);

    return shouldShowNpcLabel(interactable?.id, focusedInteractableId, nearbyInteractableId);
  }).length;
}

export function getVisibleGenericLabelCount({
  scene,
  interactables,
  discoveredInteractableIds,
  focusedInteractableId,
  nearbyInteractable,
  magnifierEnabled,
  hidden,
}: {
  scene: WorldLevelConfig;
  interactables: WorldInteractable[];
  discoveredInteractableIds: string[];
  focusedInteractableId: string | null;
  nearbyInteractable: WorldInteractable | null;
  magnifierEnabled: boolean;
  hidden: boolean;
}) {
  if (hidden) {
    return 0;
  }

  const nearbyInteractableId = nearbyInteractable?.id ?? null;
  const interactiveChipCount = interactables.filter((item) =>
    shouldShowGenericInteractableLabel({
      scene,
      interactable: item,
      focusedInteractableId,
      nearbyInteractableId,
    }),
  ).length;
  const trackBeaconCount = interactables.filter(
    (item) =>
      item.interactionType === "track" &&
      magnifierEnabled &&
      shouldShowTrackBeaconLabel(
        item.id,
        discoveredInteractableIds,
        focusedInteractableId,
        nearbyInteractableId,
      ),
  ).length;
  const nearbyPromptCount = nearbyInteractable && scene.kind !== "reveal" ? 1 : 0;

  return interactiveChipCount + trackBeaconCount + nearbyPromptCount;
}
