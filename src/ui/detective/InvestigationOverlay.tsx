import { GameModal } from "../shell/GameShell";
import { DetectiveNotebook, type DetectiveNotebookProps } from "./DetectiveNotebook";

/** App owns the notebook overlay and supplies the public read model. Outer
 * GameModal is the sole focus owner/scroll viewport; the draft remains inside. */
export function InvestigationOverlay({
  onClose,
  ...props
}: Omit<DetectiveNotebookProps, "embedded" | "onClose"> & { onClose: () => void }) {
  return (
    <GameModal title="Anteckningsbok" motif="owl" wide onBack={onClose}>
      <DetectiveNotebook {...props} embedded />
    </GameModal>
  );
}
