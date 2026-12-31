import { GameIcon } from "../art";
import "./detective.css";

export interface DetectiveInterviewOption {
  id: string;
  prompt: string;
  speaker: string;
}
export interface DetectiveInterviewsProps {
  options: readonly DetectiveInterviewOption[];
  onSelect: (id: string) => void;
}

/** Only the currently available public conversation options are supplied by the app. */
export function DetectiveInterviews({ options, onSelect }: DetectiveInterviewsProps) {
  if (options.length === 0) return null;
  return (
    <section
      className="detective-interviews"
      aria-label="Ställ frågor"
      onKeyDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <h3>
        <GameIcon name="detective.interview.question" size={23} /> Ställ frågor
      </h3>
      <div className="detective-interview-list">
        {options.map((option) => (
          <button
            key={option.id}
            data-interview-id={option.id}
            type="button"
            onClick={() => onSelect(option.id)}
          >
            <small>
              <GameIcon name="detective.interview.question" size={15} /> {option.speaker}
            </small>
            <span>{option.prompt}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
