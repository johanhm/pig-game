import { buildMessages, constructionLabels } from "../content/construction";
import { constructionPieces, pieceDefinitions, type BuildPreview } from "../domain/construction";

export function getConstructionView(preview: BuildPreview) {
  return {
    preview,
    statusText: buildMessages[preview.status],
    options: constructionPieces.map((piece) => ({
      piece,
      ...constructionLabels[piece],
      cost: pieceDefinitions[piece].cost,
    })),
  };
}
