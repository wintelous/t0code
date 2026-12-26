import { Platform } from "react-native";
import { supportsAndroidAgentNotifications } from "./androidNotifications";

export function supportsAgentAwarenessPush() {
  // t0: iOS builds have no push entitlement; pushes came through T0 Connect, which is removed.
  return Platform.OS === "android" && supportsAndroidAgentNotifications();
}
