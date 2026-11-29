import { createUserInstructionsEnvironmentAtoms } from "@t3tools/client-runtime/state/userInstructionsCommands";

import { connectionAtomRuntime } from "../connection/runtime";

export const userInstructionsEnvironment =
  createUserInstructionsEnvironmentAtoms(connectionAtomRuntime);
