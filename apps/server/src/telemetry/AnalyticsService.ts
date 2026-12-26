// t0: product analytics removed (TELEMETRY-REGISTER.md T0-TEL-01). Upstream sent every event to
// ingest.t3.codes, which forwarded it to PostHog. This service keeps upstream's interface so call
// sites stay unchanged and merge cleanly, but nothing is buffered, hashed, or sent anywhere.
import {
  type ServerSetTelemetryTierInput,
  type ServerTelemetryStatus,
  TelemetryLockedError,
} from "@t3tools/contracts/server";
import type { ServerSettingsError } from "@t3tools/contracts/settings";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";

import type { TelemetryOwner } from "./Identify.ts";

export interface AnalyticsErrorReport {
  readonly runtime: "server" | "web" | "desktop";
  readonly source: string;
  readonly errorTag: string;
  readonly appFrames?: ReadonlyArray<string> | undefined;
  readonly provider?: string | undefined;
  readonly rawModel?: string | undefined;
}

export class AnalyticsService extends Context.Service<
  AnalyticsService,
  {
    /** Always off and locked, so no client offers to raise it. */
    readonly status: Effect.Effect<ServerTelemetryStatus>;
    readonly statusChanges: Stream.Stream<ServerTelemetryStatus>;

    /** Always false: t0code records no analytics. */
    readonly record: (
      event: string,
      properties?: Readonly<Record<string, unknown>>,
    ) => Effect.Effect<boolean>;

    /** Always false: t0code sends no error reports. */
    readonly recordError: (report: AnalyticsErrorReport) => Effect.Effect<boolean>;

    /** Always fails: there is no telemetry to turn on. */
    readonly setTier: (
      input: ServerSetTelemetryTierInput,
    ) => Effect.Effect<ServerTelemetryStatus, TelemetryLockedError | ServerSettingsError>;

    readonly flush: Effect.Effect<void>;

    readonly recordOwners: (
      owners: ReadonlyArray<TelemetryOwner>,
      observedBy: "server" | "client",
    ) => Effect.Effect<void>;

    readonly watchOwners: (
      owners: ReadonlyArray<TelemetryOwner>,
      observedBy: "server" | "client",
    ) => Effect.Effect<void, never, Scope.Scope>;
  }
>()("t0c/telemetry/AnalyticsService") {}

const LOCKED_OFF = {
  lockedBy: "environment",
  lockDetail: "T0 Code",
  effectiveTier: "off",
} as const;
const STATUS: ServerTelemetryStatus = { ...LOCKED_OFF, configuredTier: "off" };

/** @public */
export const make = Effect.succeed(
  AnalyticsService.of({
    status: Effect.succeed(STATUS),
    statusChanges: Stream.concat(Stream.make(STATUS), Stream.never),
    record: Effect.fn("AnalyticsService.record")(() => Effect.succeed(false)),
    recordError: Effect.fn("AnalyticsService.recordError")(() => Effect.succeed(false)),
    setTier: Effect.fn("AnalyticsService.setTier")(() =>
      Effect.fail(new TelemetryLockedError(LOCKED_OFF)),
    ),
    flush: Effect.void,
    recordOwners: Effect.fn("AnalyticsService.recordOwners")(() => Effect.void),
    watchOwners: Effect.fn("AnalyticsService.watchOwners")(() => Effect.void),
  }),
);

export const layer = Layer.effect(AnalyticsService, make);
