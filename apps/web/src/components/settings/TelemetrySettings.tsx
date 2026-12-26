import { T } from "gt-react";

import { SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

/** t0: upstream's telemetry level control; T0 Code has no telemetry (TELEMETRY-REGISTER T0-TEL-08). */
export function TelemetrySettings() {
  const setting = useSearchableSetting();
  return (
    <SettingsRow
      {...setting("telemetry")}
      description={
        <T>
          T0 Code sends no usage data, error reports or connection diagnostics. There is nothing to
          turn off.
        </T>
      }
    />
  );
}
