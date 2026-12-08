import type { OverworldController } from './OverworldController';

/** Shared overworld state that keeps the controller and HUD decoupled. */
export class OverworldRuntime {
    public static controller: OverworldController | null = null;
    public static titleOpen = true;
}
