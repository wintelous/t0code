import { WS_METHODS } from "@t3tools/contracts/rpc";
import type * as Atom from "effect/reactivity/Atom";

import { createEnvironmentRpcCommand, createEnvironmentRpcQueryAtomFamily } from "./runtime.ts";
import type { EnvironmentRegistry } from "../connection/registry.ts";

/** t0: what a thread's agent conversation received from its user instructions, and Update. */
export function createUserInstructionsEnvironmentAtoms<R, E>(
  runtime: Atom.AtomRuntime<EnvironmentRegistry | R, E>,
) {
  return {
    state: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:threads:user-instructions",
      tag: WS_METHODS.threadsUserInstructions,
      staleTimeMs: 10_000,
      idleTtlMs: 5 * 60_000,
    }),
    update: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:threads:update-user-instructions",
      tag: WS_METHODS.threadsUpdateUserInstructions,
    }),
  };
}
