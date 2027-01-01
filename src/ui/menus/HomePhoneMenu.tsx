import { useState } from "react";
import { GameButton } from "../art";
import { GameModal } from "../shell/GameShell";
import type { Season } from "../../domain/season";

const weatherReplies: Record<Season, string> = {
  spring: "Våren är så fin. Tänk vad mycket som kan växa när solen tittar fram!",
  summer: "Kom ihåg att ta en paus i skuggan och njut av sommaren.",
  autumn: "Hösten är perfekt för en kopp varmt te och lite mys inomhus.",
  winter: "Håll dig varm när du går ut. Det är skönt att komma in i stugvärmen igen.",
};
type Topic = "farm" | "weather" | "day";
const topics: readonly { key: Topic; label: string }[] = [
  { key: "farm", label: "Berätta om gården" },
  { key: "weather", label: "Prata om årstiden" },
  { key: "day", label: "Prata om dagen" },
];

export function HomePhoneMenu({ season, onHangUp }: { season: Season; onHangUp: () => void }) {
  const [topic, setTopic] = useState<Topic | null>(null);
  const reply =
    topic === "farm"
      ? "Vad roligt att höra om gården! Hoppas både djuren och odlingarna mår bra."
      : topic === "weather"
        ? weatherReplies[season]
        : topic === "day"
          ? "Vad mysigt att du ringde. Du får både ta det lugnt och hitta på roliga äventyr."
          : "Hallå där! Vad trevligt att du ringer. Hur har du det på gården?";
  const fatherReply =
    topic === "farm"
      ? "Och glöm inte att njuta av allt ni har byggt upp!"
      : topic === "weather"
        ? "Det finns alltid något fint med just den här årstiden."
        : topic === "day"
          ? "En liten paus då och då är också en bra dag."
          : "Hej hej! Kul att höra från dig.";
  return (
    <GameModal
      title="Ring mamma och pappa"
      onBack={onHangUp}
      footer={
        <GameButton variant="primary" onClick={onHangUp}>
          Lägg på
        </GameButton>
      }
    >
      <div className="pig-settings">
        <p>☏ Samtal i spelvärlden</p>
        <p aria-live="polite">
          <strong>Mamma:</strong> {reply}
        </p>
        <p aria-live="polite">
          <strong>Pappa:</strong> {fatherReply}
        </p>
        {topics.map(({ key, label }) => (
          <GameButton key={key} type="button" onClick={() => setTopic(key)}>
            {label}
          </GameButton>
        ))}
      </div>
    </GameModal>
  );
}
