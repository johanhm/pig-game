import { sideQuestHubId, type HomeQuestId } from "../../domain/activities/sideQuestHub";
import { GameButton } from "../art";
import type { ActivityAction, ActivitySession } from "../../domain/activities";
import type { ProposalProgress } from "../../domain/activities/proposal";
import type { PicnicProgress } from "../../domain/activities/picnic";
import type { SharedTreeProgress } from "../../domain/activities/sharedTree";
import {
  proposalId,
  proposalReady,
  type ProposalLocation,
  type ProposalAction,
} from "../../domain/activities/proposal";
import { picnicId, picnicReady, type PicnicAction } from "../../domain/activities/picnic";
import { sharedTreeId, type SharedTreeAction } from "../../domain/activities/sharedTree";
import "./homeSideQuest.css";

const places = [
  ["home", "Fruktlunden vid Äppelgläntan"],
  ["tulip", "Tulpanträdgården"],
] as const;
const placeName = (place: ProposalLocation | null) =>
  places.find(([id]) => id === place)?.[1] ?? "Ingen plats vald";

function Places({
  value,
  onChange,
}: {
  value: ProposalLocation | null;
  onChange: (p: ProposalLocation) => void;
}) {
  return (
    <fieldset className="home-quest-places">
      <legend>Välj plats för överraskningen</legend>
      {places.map(([id, label]) => (
        <GameButton key={id} aria-pressed={value === id} onClick={() => onChange(id)}>
          {label}
        </GameButton>
      ))}
    </fieldset>
  );
}

function Step({
  done,
  label,
  onClick,
  disabled = false,
}: {
  done: boolean;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <GameButton disabled={done || disabled} onClick={onClick}>
      {done ? "✓ " : ""}
      {label}
    </GameButton>
  );
}

export function HomeSideQuestPanel({
  view,
  onAction,
}: {
  view: {
    session: ActivitySession;
    proposal?: ProposalProgress;
    picnic?: PicnicProgress;
    sharedTree?: SharedTreeProgress;
  };
  onAction: (action: ActivityAction) => void;
}) {
  const { session } = view;
  if (session.id === sideQuestHubId) {
    const choose = (quest: HomeQuestId) =>
      onAction({ type: "choose-side-quest", id: sideQuestHubId, quest });
    return (
      <section className="home-quest" aria-label="Välj sidouppdrag">
        <GameButton onClick={() => choose(proposalId)}>
          💐 En liten överraskning{" "}
          {view.proposal?.answer ? " · Avslutad" : view.proposal ? " · Påbörjad" : ""}
        </GameButton>
        {session.role === "jennie" && (
          <GameButton onClick={() => choose(picnicId)}>
            🧺 Jennies överraskningspicknick{" "}
            {view.picnic?.answer ? " · Avslutad" : view.picnic ? " · Påbörjad" : ""}
          </GameButton>
        )}
        {session.here === "home" && (
          <GameButton onClick={() => choose(sharedTreeId)}>
            🌱 Vårt äppelträd{" "}
            {view.sharedTree?.stage === 3 ? " · Klart" : view.sharedTree ? " · Påbörjat" : ""}
          </GameButton>
        )}
      </section>
    );
  }
  if (session.id === proposalId && view.proposal) {
    const p = view.proposal;
    const act = (action: ProposalAction) => onAction({ type: "proposal", id: proposalId, action });
    const samePlace =
      p.location === session.here && (session.here === "tulip" || session.atOrchard);
    return (
      <section className="home-quest" aria-label="Frieriets sidouppdrag">
        <div className="home-quest-illustration" aria-hidden="true">
          🌷 💍 🍎
        </div>
        {p.answer ? (
          <div className="home-quest-story" role="status">
            <h3>
              {p.answer === "yes"
                ? "Ett litet lyckligt minne"
                : p.answer === "not-now"
                  ? "När tiden känns rätt"
                  : "Ett ärligt svar"}
            </h3>
            <p>
              Jennie:{" "}
              {p.answer === "yes" ? "Ja, gärna!" : "Jag behöver välja det som känns rätt för mig."}
            </p>
            <p>
              Johan:{" "}
              {p.answer === "yes"
                ? "Då får vi fira med något gott på gården!"
                : "Självklart. Jag respekterar ditt svar."}
            </p>
            <small>
              Sparat minne från {placeName(p.location)} i det här spelet. Inget påverkar
              detektivmysteriet.
            </small>
          </div>
        ) : p.asked ? (
          <div className="home-quest-story">
            <h3>En stund bara för er två</h3>
            <p>
              <strong>Johan:</strong> Jennie, jag tycker om vårt lilla liv med alla djuren och
              äventyren. Vill du gifta dig med mig?
            </p>
            {samePlace ? (
              <fieldset className="home-quest-places">
                <legend>
                  {session.role === "jennie"
                    ? "Vad vill du svara som Jennie?"
                    : "Välj hur den fiktiva Jennie svarar"}
                </legend>
                <GameButton onClick={() => act({ kind: "answer", answer: "yes" })}>
                  Ja, gärna
                </GameButton>
                <GameButton onClick={() => act({ kind: "answer", answer: "not-now" })}>
                  Inte just nu
                </GameButton>
                <GameButton onClick={() => act({ kind: "answer", answer: "no" })}>
                  Nej, tack
                </GameButton>
              </fieldset>
            ) : (
              <p>Gå tillbaka till {placeName(p.location)} för att fortsätta berättelsen.</p>
            )}
          </div>
        ) : (
          <>
            <p>
              {session.role === "johan"
                ? "Förbered en liten överraskning åt Jennie med en bukett och en ring i spelet."
                : "Johan har en liten överraskning och undrar om du vill följa med på en promenad."}
            </p>
            <Places
              value={p.location}
              onChange={(location) => act({ kind: "choose-location", location })}
            />
            <div className="home-quest-actions">
              {session.role === "johan" ? (
                <>
                  <Step
                    done={p.flowers}
                    label="Gör en bukett"
                    onClick={() => act({ kind: "prepare", item: "flowers" })}
                  />
                  <Step
                    done={p.ring}
                    label="Förbered en spelring"
                    onClick={() => act({ kind: "prepare", item: "ring" })}
                  />
                </>
              ) : (
                <Step
                  done={p.walk}
                  label="Följ med på promenaden"
                  onClick={() => act({ kind: "walk" })}
                />
              )}
              <GameButton
                variant="primary"
                disabled={!proposalReady(p, session)}
                onClick={() => act({ kind: "ask" })}
              >
                {session.role === "johan" ? "Fria till Jennie" : "Lyssna på Johan"}
              </GameButton>
            </div>
            {p.location && !samePlace && (
              <p role="status">Gå till {placeName(p.location)} och öppna sidouppdraget där.</p>
            )}
          </>
        )}
        <small>En frivillig fiktiv spelberättelse. Du kan stänga och fortsätta senare.</small>
      </section>
    );
  }
  if (session.id === picnicId && view.picnic) {
    const p = view.picnic,
      act = (action: PicnicAction) => onAction({ type: "picnic", id: picnicId, action });
    return (
      <section className="home-quest" aria-label="Picknickens sidouppdrag">
        <div className="home-quest-illustration" aria-hidden="true">
          🧺 🍎 🥧
        </div>
        {p.answer ? (
          <div className="home-quest-story" role="status">
            <h3>{p.answer === "join" ? "En mysig picknick" : "En annan dag"}</h3>
            <p>
              Johan:{" "}
              {p.answer === "join"
                ? "Äppelsaft och hembakad äppelpaj! Vilken fin överraskning."
                : "Tack för överraskningen. Vi tar en picknick en annan gång."}
            </p>
            <small>Minne sparat i gårdens berättelse.</small>
          </div>
        ) : p.invited ? (
          <div className="home-quest-story">
            <p>
              Jennie: Johan, vill du följa med på en picknick? Jag har gjort äppelsaft och hembakad
              äppelpaj!
            </p>
            {session.here === p.location && (session.here === "tulip" || session.atOrchard) ? (
              <fieldset className="home-quest-places">
                <legend>Välj hur den fiktiva Johan svarar</legend>
                <GameButton onClick={() => act({ kind: "answer", answer: "join" })}>
                  Så gärna!
                </GameButton>
                <GameButton onClick={() => act({ kind: "answer", answer: "later" })}>
                  En annan dag
                </GameButton>
              </fieldset>
            ) : (
              <p>Gå tillbaka till {placeName(p.location)} för att fortsätta berättelsen.</p>
            )}
          </div>
        ) : (
          <>
            <Places
              value={p.location}
              onChange={(location) => act({ kind: "choose-location", location })}
            />
            <div className="home-quest-actions">
              <Step
                done={p.juice}
                disabled={!session.atKitchen}
                label="Gör äppelsaft"
                onClick={() => act({ kind: "prepare", item: "juice" })}
              />
              <Step
                done={p.pie}
                disabled={!session.atKitchen}
                label="Baka hembakad äppelpaj"
                onClick={() => act({ kind: "prepare", item: "pie" })}
              />
              <GameButton
                variant="primary"
                disabled={!picnicReady(p, session)}
                onClick={() => act({ kind: "invite" })}
              >
                Bjud Johan på picknick
              </GameButton>
            </div>
            {!session.atKitchen && (!p.juice || !p.pie) && (
              <p role="status">Gå till köket hemma för att förbereda picknickkorgen.</p>
            )}
            {p.juice && p.pie && p.location && !picnicReady(p, session) && (
              <p role="status">Ta med korgen till {placeName(p.location)} utomhus.</p>
            )}
          </>
        )}
        <small>
          Picknickkorgen hör till sidouppdraget; den skapar eller förbrukar inget i det vanliga
          skafferiet.
        </small>
      </section>
    );
  }
  if (session.id === sharedTreeId && view.sharedTree) {
    const stage = view.sharedTree.stage;
    const act = (action: SharedTreeAction) =>
      onAction({ type: "shared-tree", id: sharedTreeId, action });
    return (
      <section className="home-quest" aria-label="Vårt äppelträds sidouppdrag">
        <div className="home-quest-illustration" aria-hidden="true">
          🌱 ❤️ 🍎
        </div>
        {stage === 3 ? (
          <div className="home-quest-story home-quest-sign" role="status">
            <h3>Jennie &amp; Johans äppelträd</h3>
            <p>Ert lilla minnesträd är planterat och vattnat. En skylt står i fruktlunden.</p>
            <small>Ett sparat spelminne på Äppelgläntans gård.</small>
          </div>
        ) : (
          <>
            <p>
              Johan och Jennie planterar ett litet äppelträd tillsammans i berättelsen. Gör ett steg
              i taget.
            </p>
            <div className="home-quest-actions">
              <Step
                done={stage > 0}
                disabled={!session.atOrchard || stage !== 0}
                label="Johan gräver planteringsgropen"
                onClick={() => act("dig")}
              />
              <Step
                done={stage > 1}
                disabled={!session.atOrchard || stage !== 1}
                label="Jennie planterar trädet"
                onClick={() => act("plant")}
              />
              <Step
                done={stage > 2}
                disabled={!session.atOrchard || stage !== 2}
                label="Jennie vattnar och sätter upp skylten"
                onClick={() => act("water")}
              />
            </div>
            {!session.atOrchard && <p>Gå ut till fruktlunden för att plantera trädet.</p>}
          </>
        )}
        <small>
          Frivilligt sidouppdrag med ett spelminne, utan att ändra huvudmysteriet eller den vanliga
          terrängen.
        </small>
      </section>
    );
  }
  return null;
}
