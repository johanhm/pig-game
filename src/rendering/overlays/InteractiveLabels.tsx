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
        ? "slå på förstoringsglaset vid det markerade spåret"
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
                ? `${activeVehicleLabel}: styr med WASD eller pilar, håll Skift för att sladda med handbromsen och tryck Enter för att hoppa ur.`
                : nearbyInteractable
                  ? `Gå med piltangenterna eller WASD. Hoppa med mellanslag och tryck Enter eller E för att ${nearbyPrompt}.`
                  : !hasTrackInteractables
                    ? scene.sceneId === "tulpanfarmen-farm"
                      ? "Promenera runt bland tulpanfälten, hoppa med mellanslag och gå tillbaka genom parkgrinden när du vill till spelvärlden."
                      : "Promenera runt på gården, hoppa med mellanslag och gå tillbaka genom grinden när du vill till spelvärlden."
                    : magnifierEnabled
                      ? "Förstoringsglaset är på. Hoppa med mellanslag. Följ de blinkande kryssen, gå nära spåret och tryck Enter."
                      : "Gå med piltangenterna eller WASD, hoppa med mellanslag. Tryck F för förstoringsglaset och följ kryssmarkeringarna till spåren."}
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
                ? `${activeVehicleLabel}: styr med WASD eller pilar, håll Skift för att sladda med handbromsen och tryck Enter för att hoppa ur.`
                : nearbyInteractable
                  ? `Gå med pilarna eller WASD, hoppa med mellanslag och tryck Enter eller E för att ${nearbyPrompt}.`
                  : "Gå med pilarna eller WASD, hoppa med mellanslag och stanna vid en gård eller Volvon för att trycka Enter."}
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
              Gå med pilarna eller WASD, hoppa med mellanslag och tryck Enter vid dassdörren.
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
              ? "Vänta, förstoringsglaset krävs"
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
