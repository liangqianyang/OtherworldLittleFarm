import type { GameApp } from './GameApp';

/** Runtime reference shared by systems without importing the composition root. */
export class AppRuntime {
    public static app: GameApp | null = null;
}
