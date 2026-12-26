import type { ProjectId, ProviderThreadId } from "@t3tools/contracts/baseSchemas";
import type { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import {
  ResolvedUserInstructions,
  type ThreadUserInstructionsState,
  UserInstructionsProblem,
} from "@t3tools/contracts/userInstructions";
import { resolveUserInstructions } from "@t3tools/shared/userInstructions";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";

import * as ServerConfig from "../config.ts";
import * as ServerSettings from "../serverSettings.ts";

/**
 * t0: what each provider conversation received from Settings → Agents → Instructions. A new
 * conversation resolves the current settings; resuming it keeps its copy until the user picks
 * Update. Kept in a file of its own rather than the database, so the fork adds no migration that
 * could collide with upstream's numbering.
 */

const StoredConversation = Schema.Struct({
  /** Null: no block applied when the conversation started. */
  hash: Schema.NullOr(Schema.String),
  deliveredAt: Schema.String,
});

const StoreFile = Schema.Struct({
  version: Schema.Literal(1),
  payloads: Schema.Record(Schema.String, ResolvedUserInstructions),
  conversations: Schema.Record(Schema.String, StoredConversation),
});
type StoreFile = typeof StoreFile.Type;

const EMPTY: StoreFile = { version: 1, payloads: {}, conversations: {} };
const decodeStoreFile = Schema.decodeUnknownEffect(Schema.fromJsonString(StoreFile));
const encodeStoreFile = Schema.encodeEffect(Schema.fromJsonString(StoreFile));

export class UserInstructionsUndeliverableError extends Schema.TaggedError<UserInstructionsUndeliverableError>()(
  "UserInstructionsUndeliverableError",
  { problems: Schema.Array(UserInstructionsProblem) },
) {
  override get message() {
    return describeUserInstructionsProblems(this.problems);
  }
}

function describeUserInstructionsProblems(
  problems: ReadonlyArray<UserInstructionsProblem>,
): string {
  const parts = problems.map((problem) => {
    switch (problem.kind) {
      case "block_too_large":
        return `block "${problem.blockId}" is ${problem.bytes} bytes as sent; the limit is ${problem.maxBytes}`;
      case "total_too_large":
        return `all blocks together are ${problem.bytes} bytes as sent; the limit is ${problem.maxBytes}`;
      case "too_many_blocks":
        return `${problem.count} blocks apply; the limit is ${problem.max}`;
    }
  });
  if (parts.length === 0) {
    return "Your instructions in Settings → Agents → Instructions couldn't be read. Check the server's settings file, then send the message again.";
  }
  return `Your instructions in Settings → Agents → Instructions can't be sent: ${parts.join("; ")}. Shorten them, then send the message again.`;
}

export interface UserInstructionsConversation {
  readonly providerThreadId: ProviderThreadId | string;
  readonly projectId: ProjectId | null;
  readonly driver: ProviderDriverKind | string;
}

export class UserInstructionsStore extends Context.Service<
  UserInstructionsStore,
  {
    /** The conversation's instructions, resolving and recording them the first time. */
    readonly forConversation: (
      input: UserInstructionsConversation,
    ) => Effect.Effect<ResolvedUserInstructions | null, UserInstructionsUndeliverableError>;
    /** Replaces the conversation's copy with the current settings. */
    readonly update: (
      input: UserInstructionsConversation,
    ) => Effect.Effect<ResolvedUserInstructions | null, UserInstructionsUndeliverableError>;
    readonly state: (
      input: UserInstructionsConversation,
    ) => Effect.Effect<ThreadUserInstructionsState>;
  }
>()("t0c/userInstructions/UserInstructionsStore") {}

export const layer: Layer.Layer<
  UserInstructionsStore,
  never,
  | FileSystem.FileSystem
  | Path.Path
  | ServerConfig.ServerConfig
  | ServerSettings.ServerSettingsService
> = Layer.effect(
  UserInstructionsStore,
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const config = yield* ServerConfig.ServerConfig;
    const settingsService = yield* ServerSettings.ServerSettingsService;
    const filePath = path.join(config.stateDir, "user-instructions.json");
    const lock = yield* Semaphore.make(1);
    const cache = yield* Ref.make<StoreFile | undefined>(undefined);

    const load = Effect.gen(function* () {
      const cached = yield* Ref.get(cache);
      if (cached !== undefined) return cached;
      const loaded = yield* fileSystem.readFileString(filePath).pipe(
        Effect.flatMap(decodeStoreFile),
        Effect.catch((cause) =>
          fileSystem.exists(filePath).pipe(
            Effect.orElseSucceed(() => false),
            Effect.flatMap((exists) =>
              exists
                ? Effect.logWarning("Could not read the delivered instructions; starting over.", {
                    cause,
                  })
                : Effect.void,
            ),
            Effect.as(EMPTY),
          ),
        ),
      );
      yield* Ref.set(cache, loaded);
      return loaded;
    });

    const save = Effect.fn("UserInstructionsStore.save")(
      function* (next: StoreFile) {
        const referenced = new Set(
          Object.values(next.conversations).flatMap((entry) =>
            entry.hash === null ? [] : [entry.hash],
          ),
        );
        const pruned: StoreFile = {
          ...next,
          payloads: Object.fromEntries(
            Object.entries(next.payloads).filter(([hash]) => referenced.has(hash)),
          ),
        };
        yield* Ref.set(cache, pruned);
        const encoded = yield* encodeStoreFile(pruned);
        const tempPath = `${filePath}.${process.pid}.tmp`;
        yield* fileSystem.makeDirectory(config.stateDir, { recursive: true });
        yield* fileSystem.writeFileString(tempPath, encoded);
        yield* fileSystem.rename(tempPath, filePath);
      },
      // The copy in memory still serves this server's life; the next save retries the file.
      Effect.catchCause((cause) =>
        Effect.logWarning("Could not save the delivered instructions.", { cause }),
      ),
    );

    const resolveCurrent = (input: UserInstructionsConversation) =>
      settingsService.getSettings.pipe(
        Effect.map((settings) => resolveUserInstructions(settings, input.projectId, input.driver)),
        Effect.catch((cause) =>
          Effect.logWarning("Could not read settings to resolve instructions.", { cause }).pipe(
            Effect.as(undefined),
          ),
        ),
      );

    const record = Effect.fn("UserInstructionsStore.record")(function* (
      input: UserInstructionsConversation,
      store: StoreFile,
      resolved: ResolvedUserInstructions | null,
    ) {
      const deliveredAt = DateTime.formatIso(yield* DateTime.now);
      yield* save({
        ...store,
        payloads:
          resolved === null ? store.payloads : { ...store.payloads, [resolved.hash]: resolved },
        conversations: {
          ...store.conversations,
          [input.providerThreadId]: { hash: resolved?.hash ?? null, deliveredAt },
        },
      });
      return resolved;
    });

    const resolveAndRecord = Effect.fn("UserInstructionsStore.resolveAndRecord")(function* (
      input: UserInstructionsConversation,
      store: StoreFile,
    ) {
      const current = yield* resolveCurrent(input);
      // Settings that can't be read must not silently drop instructions a session expects.
      if (current === undefined || current.problems.length > 0) {
        return yield* new UserInstructionsUndeliverableError({ problems: current?.problems ?? [] });
      }
      return yield* record(input, store, current.resolved);
    });

    const forConversation = (input: UserInstructionsConversation) =>
      lock.withPermit(
        Effect.gen(function* () {
          const store = yield* load;
          const existing = store.conversations[input.providerThreadId];
          if (existing !== undefined) {
            if (existing.hash === null) return null;
            const payload = store.payloads[existing.hash];
            if (payload !== undefined) return payload;
          }
          return yield* resolveAndRecord(input, store);
        }),
      );

    const update = (input: UserInstructionsConversation) =>
      lock.withPermit(load.pipe(Effect.flatMap((store) => resolveAndRecord(input, store))));

    const state = Effect.fn("UserInstructionsStore.state")(function* (
      input: UserInstructionsConversation,
    ) {
      const store = yield* lock.withPermit(load);
      const existing = store.conversations[input.providerThreadId];
      const delivered = existing?.hash == null ? null : (store.payloads[existing.hash] ?? null);
      const current = yield* resolveCurrent(input);
      const currentHash = current?.resolved?.hash ?? null;
      return {
        delivered,
        deliveredAt: existing?.deliveredAt ?? null,
        updateAvailable:
          existing !== undefined &&
          current !== undefined &&
          current.problems.length === 0 &&
          currentHash !== (existing.hash ?? null),
        problems: current?.problems ?? [],
      } satisfies ThreadUserInstructionsState;
    });

    return UserInstructionsStore.of({ forConversation, update, state });
  }),
);
