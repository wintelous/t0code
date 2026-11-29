import { createFileRoute } from "@tanstack/react-router";
import { UserInstructionsSettingsPanel } from "../components/settings/UserInstructionsSettings";

export const Route = createFileRoute("/_chat/settings/instructions")({
  component: UserInstructionsSettingsPanel,
});
