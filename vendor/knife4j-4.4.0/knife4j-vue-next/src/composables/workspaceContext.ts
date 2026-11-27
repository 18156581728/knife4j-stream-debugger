import type { InjectionKey } from "vue";
import type { createDebugWorkspace } from "./useDebugWorkspace";

export type WorkspaceState = ReturnType<typeof createDebugWorkspace>;

export const workspaceKey: InjectionKey<WorkspaceState> = Symbol("debug-workspace");
