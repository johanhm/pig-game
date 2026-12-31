export function RevealOverlay({
  title,
  text,
  buttonLabel,
  onContinue,
}: {
  title: string;
  text: string;
  buttonLabel: string;
  onContinue: () => void;
}) {
  return (
    <div className="cutscene-overlay pixel-panel">
      <p className="eyebrow">Cutscene klar</p>
      <h2>{title}</h2>
      <p>{text}</p>
      <button type="button" className="primary-button" onClick={onContinue}>
        {buttonLabel}
      </button>
    </div>
  );
}
