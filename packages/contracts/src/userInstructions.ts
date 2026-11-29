import * as Schema from "effect/Schema";

import { TrimmedNonEmptyString, TrimmedString } from "./baseSchemas.ts";
import { ThreadId } from "./baseSchemas.ts";
import { ProviderDriverKind } from "./providerInstance.ts";

/**
 * t0: standing instructions the user writes once in Settings → Agents → Instructions. An
 * environment holds ordered blocks; a project inherits them, overrides fields per block, and adds
 * its own. Limits apply to the transmitted payload, checked when instructions are resolved.
 */

/** Codex cuts each context entry at 4,000 bytes; a block's entry also carries its title and tags. */
export const USER_INSTRUCTION_ENTRY_MAX_BYTES = 4_000;
export const USER_INSTRUCTIONS_TOTAL_MAX_BYTES = 16_000;
export const USER_INSTRUCTION_BLOCKS_MAX = 40;
const USER_INSTRUCTION_TITLE_MAX_LENGTH = 120;
/** A schema bound so a broken client can't store unbounded text; the byte limits are stricter. */
const USER_INSTRUCTION_TEXT_MAX_LENGTH = 20_000;

export const UserInstructionBlockId = TrimmedNonEmptyString.check(Schema.isMaxLength(64));
export type UserInstructionBlockId = typeof UserInstructionBlockId.Type;

const UserInstructionTitle = TrimmedString.check(
  Schema.isMaxLength(USER_INSTRUCTION_TITLE_MAX_LENGTH),
);
const UserInstructionText = Schema.String.check(
  Schema.isMaxLength(USER_INSTRUCTION_TEXT_MAX_LENGTH),
);

export const UserInstructionBlock = Schema.Struct({
  id: UserInstructionBlockId,
  title: UserInstructionTitle,
  text: UserInstructionText,
  enabled: Schema.Boolean,
  /** Provider types the block applies to; absent means every provider. */
  providers: Schema.optionalKey(Schema.Array(ProviderDriverKind)),
});
export type UserInstructionBlock = typeof UserInstructionBlock.Type;

/** Absent fields follow the environment's block; `providers: null` means every provider. */
export const UserInstructionBlockOverride = Schema.Struct({
  enabled: Schema.optionalKey(Schema.Boolean),
  title: Schema.optionalKey(UserInstructionTitle),
  text: Schema.optionalKey(UserInstructionText),
  providers: Schema.optionalKey(Schema.NullOr(Schema.Array(ProviderDriverKind))),
});
export type UserInstructionBlockOverride = typeof UserInstructionBlockOverride.Type;

export const ProjectUserInstructions = Schema.Struct({
  /** Field overrides of inherited blocks, by block ID. */
  overrides: Schema.optionalKey(
    Schema.Record(UserInstructionBlockId, UserInstructionBlockOverride),
  ),
  /** The project's own blocks, placed after the inherited ones. */
  blocks: Schema.optionalKey(Schema.Array(UserInstructionBlock)),
});
export type ProjectUserInstructions = typeof ProjectUserInstructions.Type;

export const UserInstructionSource = Schema.Literals(["environment", "project"]);
export type UserInstructionSource = typeof UserInstructionSource.Type;

export const UserInstructionOverriddenField = Schema.Literals([
  "enabled",
  "title",
  "text",
  "providers",
]);
export type UserInstructionOverriddenField = typeof UserInstructionOverriddenField.Type;

/** One block as an agent session received it. */
export const DeliveredUserInstructionBlock = Schema.Struct({
  id: UserInstructionBlockId,
  title: Schema.String,
  source: UserInstructionSource,
  overridden: Schema.Array(UserInstructionOverriddenField),
});
export type DeliveredUserInstructionBlock = typeof DeliveredUserInstructionBlock.Type;

/**
 * The instructions resolved for one provider conversation. `text` is the payload as sent;
 * `entries` splits it for providers that take keyed context entries (Codex).
 */
export const ResolvedUserInstructions = Schema.Struct({
  hash: Schema.String,
  text: Schema.String,
  entries: Schema.Array(Schema.Struct({ key: Schema.String, text: Schema.String })),
  blocks: Schema.Array(DeliveredUserInstructionBlock),
  bytes: Schema.Number,
});
export type ResolvedUserInstructions = typeof ResolvedUserInstructions.Type;

export const UserInstructionsProblem = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("block_too_large"),
    blockId: UserInstructionBlockId,
    bytes: Schema.Number,
    maxBytes: Schema.Number,
  }),
  Schema.Struct({
    kind: Schema.Literal("total_too_large"),
    bytes: Schema.Number,
    maxBytes: Schema.Number,
  }),
  Schema.Struct({
    kind: Schema.Literal("too_many_blocks"),
    count: Schema.Number,
    max: Schema.Number,
  }),
]);
export type UserInstructionsProblem = typeof UserInstructionsProblem.Type;

/** What a thread's active provider conversation received, and whether newer settings exist. */
export const ThreadUserInstructionsState = Schema.Struct({
  delivered: Schema.NullOr(ResolvedUserInstructions),
  deliveredAt: Schema.NullOr(Schema.String),
  /** Current settings resolve to different instructions than the conversation received. */
  updateAvailable: Schema.Boolean,
  /** The current settings can't be delivered, for example over the size limit. */
  problems: Schema.Array(UserInstructionsProblem),
});
export type ThreadUserInstructionsState = typeof ThreadUserInstructionsState.Type;

export const ThreadUserInstructionsInput = Schema.Struct({ threadId: ThreadId });
export type ThreadUserInstructionsInput = typeof ThreadUserInstructionsInput.Type;

export class ThreadUserInstructionsError extends Schema.TaggedError<ThreadUserInstructionsError>()(
  "ThreadUserInstructionsError",
  { message: Schema.String },
) {}
