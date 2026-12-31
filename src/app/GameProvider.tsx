import {
  createContext,
  useContext,
  useLayoutEffect,
  useReducer,
  type Dispatch,
  type ReactNode,
} from "react";
import { createInitialState, gameReducer } from "../application/progression";
import { loadSaveData, saveGameState } from "../platform/storage";
import type { GameAction, GameState } from "../domain/model";

interface GameContextValue {
  state: GameState;
  dispatch: Dispatch<GameAction>;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(gameReducer, null, () => createInitialState(loadSaveData()));

  // Persist the committed state before presenting the new frame. A deferred
  // passive effect can lose a completed puzzle if the player immediately reloads.
  useLayoutEffect(() => {
    saveGameState(state);
  }, [state]);

  return <GameContext.Provider value={{ state, dispatch }}>{children}</GameContext.Provider>;
}

export function useGame() {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error("useGame must be used inside GameProvider");
  }

  return context;
}
