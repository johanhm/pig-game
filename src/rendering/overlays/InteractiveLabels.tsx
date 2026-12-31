import type { WorldInteractable, WorldLevelConfig } from "../../domain/model";
import { shouldShowGenericInteractableLabel } from "./visibility";
import { WorldHtmlLabel } from "./WorldHtmlLabel";
import { ScreenSpaceHtml } from "./ScreenSpaceHtml";

export function InteractiveLabels({
  scene,
  interactables,
  focusedInteractableId,
  nearbyInteractable,
  magnifierEnabled,
  activeVehicleLabel,
  onJump,
  hideGenericLabels,
  hideHud,
}: {
  scene: WorldLevelConfig;
  interactables: WorldInteractable[];
  focusedInteractableId: string | null;
  nearbyInteractable: WorldInteractable | null;
  magnifierEnabled: boolean;
  activeVehicleLabel: string | null;
  onJump: () => void;
  hideGenericLabels: boolean;
  hideHud: boolean;
}) {
  const hasTrackInteractables = interactables.some((item) => item.interactionType === "track");
  const nearbyInteractableId = nearbyInteractable?.id ?? null;
  const showJumpButton = !activeVehicleLabel && scene.kind !== "reveal";
  const nearbyPrompt =
    nearbyInteractable?.interactionType === "travel" && nearbyInteractable.locked
      ? `kolla ${nearbyInteractable.label.toLowerCase()}`
      : nearbyInteractable?.interactionType === "track" && !magnifierEnabled
        ? "sla pa forstoringsglaset vid det markerade sparet"
        : nearbyInteractable?.prompt.toLowerCase();

  return (
    <>
      {!hideGenericLabels
        ? interactables
            .filter((item) =>
              shouldShowGenericInteractableLabel({
                scene,
                interactable: item,
                focusedInteractableId,
                nearbyInteractableId,
              }),
            )
            .map((item) => (
              <WorldHtmlLabel
                key={`label-${item.id}`}
                position={[item.position.x, item.position.y + 2.4, item.position.z]}
                className={`world-chip ${
                  item.interactionType === "travel" || item.interactionType === "finishToilet"
                    ? "world-chip-strong"
                    : ""
                }`.trim()}
              >
                {item.label}
              </WorldHtmlLabel>
            ))
        : null}
      {scene.kind === "farm" && !hideHud ? (
        <ScreenSpaceHtml>
          <div className="world-hud">
            <div className="world-chip world-hud-card">
              {activeVehicleLabel
                ? `${activeVehicleLabel}: styr med WASD eller pilar, hall Shift for handbromssladd och tryck Enter for att hoppa ur.`
                : nearbyInteractable
                  ? `Piltangenter/WASD for att ga. Space hoppar och Enter eller E later dig ${nearbyPrompt}.`
                  : !hasTrackInteractables
                    ? scene.sceneId === "tulpanfarmen-farm"
                      ? "Promenera runt bland tulpanfalten, hoppa med Space och ga tillbaka genom parkgrinden nar du vill till overworlden."
                      : "Promenera runt i garden, hoppa med Space och ga tillbaka genom grinden nar du vill till overworlden."
                    : magnifierEnabled
                      ? "Forstoringsglaset ar pa. Space hoppar. Folj de blinkande kryssen, ga nara sparet och tryck Enter."
                      : "Piltangenter/WASD for att ga, Space hoppar. Tryck F for forstoringsglaset och folj kryssmarkeringarna till sparen."}
            </div>
            {showJumpButton ? (
              <div className="world-hud-actions">
                <button type="button" className="world-tool-button" onClick={onJump}>
                  Hoppa
                </button>
              </div>
            ) : null}
          </div>
        </ScreenSpaceHtml>
      ) : null}
      {scene.kind === "overworld" && !hideHud ? (
        <ScreenSpaceHtml>
          <div className="world-hud">
            <div className="world-chip world-hud-card">
              {activeVehicleLabel
                ? `${activeVehicleLabel}: styr med WASD eller pilar, hall Shift for handbromssladd och tryck Enter for att hoppa ur.`
                : nearbyInteractable
                  ? `Ga med pilarna eller WASD, hoppa med Space och tryck Enter eller E for att ${nearbyPrompt}.`
                  : "Ga med pilarna eller WASD, hoppa med Space och stanna vid en gard eller Volvon for att trycka Enter."}
            </div>
            {showJumpButton ? (
              <div className="world-hud-actions">
                <button type="button" className="world-tool-button" onClick={onJump}>
                  Hoppa
                </button>
              </div>
            ) : null}
          </div>
        </ScreenSpaceHtml>
      ) : null}
      {scene.kind === "toilet" && !hideHud ? (
        <ScreenSpaceHtml>
          <div className="world-hud">
            <div className="world-chip world-hud-card">
              Ga med pilarna eller WASD, hoppa med Space och tryck Enter vid dassdorren.
            </div>
            {showJumpButton ? (
              <div className="world-hud-actions">
                <button type="button" className="world-tool-button" onClick={onJump}>
                  Hoppa
                </button>
              </div>
            ) : null}
          </div>
        </ScreenSpaceHtml>
      ) : null}
      {nearbyInteractable && scene.kind !== "reveal" && !hideGenericLabels ? (
        <WorldHtmlLabel
          position={[nearbyInteractable.position.x, 3.1, nearbyInteractable.position.z]}
          className="world-chip world-chip-strong"
        >
          {`Enter/E: ${
            nearbyInteractable.interactionType === "track" && !magnifierEnabled
              ? "Vanta, forstoringsglaset kravs"
              : nearbyInteractable.interactionType === "track" && magnifierEnabled
                ? nearbyInteractable.prompt
                : nearbyInteractable.interactionType === "travel" && nearbyInteractable.locked
                  ? `Kolla ${nearbyInteractable.label}`
                  : nearbyInteractable.prompt
          }`}
        </WorldHtmlLabel>
      ) : null}
    </>
  );
}
