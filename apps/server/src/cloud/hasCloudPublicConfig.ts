import { normalizeSecureRelayUrl } from "@t3tools/shared/relayUrl";

declare const __T0CODE_BUILD_RELAY_URL__: string | undefined;
declare const __T0CODE_BUILD_CLERK_PUBLISHABLE_KEY__: string | undefined;
declare const __T0CODE_BUILD_CLERK_CLI_OAUTH_CLIENT_ID__: string | undefined;

export function readBuildTimeValue(value: string | undefined): string {
  return typeof value === "undefined" ? "" : value.trim();
}

export const buildTimeRelayUrl =
  typeof __T0CODE_BUILD_RELAY_URL__ === "undefined"
    ? ""
    : (normalizeSecureRelayUrl(__T0CODE_BUILD_RELAY_URL__) ?? "");

export const buildTimeClerkPublishableKey = readBuildTimeValue(
  typeof __T0CODE_BUILD_CLERK_PUBLISHABLE_KEY__ === "undefined"
    ? undefined
    : __T0CODE_BUILD_CLERK_PUBLISHABLE_KEY__,
);

export const buildTimeClerkCliOAuthClientId = readBuildTimeValue(
  typeof __T0CODE_BUILD_CLERK_CLI_OAUTH_CLIENT_ID__ === "undefined"
    ? undefined
    : __T0CODE_BUILD_CLERK_CLI_OAUTH_CLIENT_ID__,
);

// t0: T0 Connect is removed (TELEMETRY-REGISTER T0-CON-01); neither build values nor
// T0CODE_RELAY_URL / T0CODE_CLERK_* turn it back on. Remote access is LAN, tailnet or SSH.
export const hasCloudPublicConfig = false as boolean;
