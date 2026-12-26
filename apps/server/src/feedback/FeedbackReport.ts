import { AgentFeedbackKind, AgentFeedbackTrace } from "@t3tools/contracts/agentFeedback";
import { resolveT3McpToolId } from "@t3tools/shared/t3McpToolPresentation";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Struct from "effect/Struct";

// Code points, as the scrubber caps them, so a valid input stays a valid report after redaction.
const FeedbackText = Schema.String.check(Schema.isMaxCodePoints(300));

/** Turns the outline of a requested report covers at least. */
export const FEEDBACK_TRACE_TURNS = 5;

const reportFields = {
  kind: AgentFeedbackKind,
  subject: Schema.String.annotate({
    description: "T0 Code tool name, `t0c` command, or `general`.",
  }),
  expected: FeedbackText,
  actual: FeedbackText,
  workaround: FeedbackText.annotate({ description: "What you did instead, or empty." }),
  // Annotate before the default: an annotation after it never reaches the JSON schema.
  userRequested: Schema.Boolean.annotate({ description: "The user asked for this report." }).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(false)),
  ),
};

export const FeedbackInput = Schema.Struct({
  ...reportFields,
  turns: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
    .annotate({
      description: "How many recent turns, counting this one, the problem spans.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(1))),
});

export const FeedbackTrace = AgentFeedbackTrace;
export type FeedbackTrace = AgentFeedbackTrace;

const storedFields = {
  id: Schema.String,
  threadId: Schema.NullOr(Schema.String),
  createdAt: Schema.String,
  source: Schema.Literals(["mcp", "cli"]),
  sent: Schema.Boolean,
};

export const FeedbackReport = Schema.Struct({
  ...reportFields,
  ...storedFields,
  trace: Schema.NullOr(FeedbackTrace),
});

export const automaticFeedbackNote = (sent: boolean) =>
  sent
    ? "Queued metadata for delivery, including kind and subject. The report text (expected, actual, workaround), threadId, id and createdAt stayed local. No conversation was sent."
    : "Saved locally. Nothing was sent.";

/** The local report and delivery status for automatic feedback. */
export const FeedbackSubmitResult = Schema.Struct({
  ...reportFields,
  ...storedFields,
  note: Schema.optionalKey(Schema.String),
  trace: Schema.NullOr(FeedbackTrace.mapFields(Struct.omit(["entries"]))),
});

export const FEEDBACK_AWAITING_APPROVAL_NOTE =
  "The user sees this report in a card and chooses there whether to send it and whether to include the conversation. Nothing is sent until they do, and you will not learn their choice. Do not wait for it or send it another way. Call again only if the user asks to change it; that shows a new card.";

/** What `t0c_feedback` answers for a requested report: shown to the user, not yet sent. */
export const FeedbackAwaitingApproval = Schema.Struct({
  status: Schema.Literal("awaiting_approval"),
  note: Schema.String,
});
export type FeedbackAwaitingApproval = typeof FeedbackAwaitingApproval.Type;

export const FEEDBACK_OFF_MESSAGE =
  "Agent feedback is off. Turn it on in T0 Code under Settings > Maintenance, then try again.";

export class FeedbackOffError extends Schema.TaggedError<FeedbackOffError>()(
  "FeedbackOffError",
  {},
) {
  override get message() {
    return FEEDBACK_OFF_MESSAGE;
  }
}

export type FeedbackSource = "mcp" | "cli";

// Requested reports count when their card is shown, unprompted ones when stored.
export const MAX_REPORTS_PER_TURN = 3;
// Reports from no turn, such as `t0c feedback`, have no turn to count in.
export const MAX_REPORTS_OUTSIDE_TURNS_PER_HOUR = 10;

// One machine sends a problem (a subject and the failed call it follows) once in this long, so a
// day's reports of a problem count machines. Repeats are kept here and not sent.
export const REPEAT_REPORT_WINDOW_HOURS = 24;

export class FeedbackLimitError extends Schema.TaggedError<FeedbackLimitError>()(
  "FeedbackLimitError",
  { scope: Schema.Literals(["turn", "hour", "cards"]) },
) {
  override get message() {
    switch (this.scope) {
      case "turn":
        return `This turn already sent ${MAX_REPORTS_PER_TURN} agent feedback reports; nothing was sent.`;
      case "cards":
        return `This turn already showed the user ${MAX_REPORTS_PER_TURN} agent feedback reports to approve; nothing was shown.`;
      case "hour":
        return `This machine already sent ${MAX_REPORTS_OUTSIDE_TURNS_PER_HOUR} agent feedback reports outside a turn in the last hour; nothing was sent.`;
    }
  }
}

export class FeedbackNotRequestedError extends Schema.TaggedError<FeedbackNotRequestedError>()(
  "FeedbackNotRequestedError",
  { source: Schema.Literals(["mcp", "cli"]) },
) {
  override get message() {
    return this.source === "cli"
      ? "Agent feedback is set to When I ask: ask your agent in a thread to send it, so you can approve what is sent."
      : "Agent feedback is set to When I ask: send a report only when the user asks for one.";
  }
}

export class FeedbackStorageError extends Schema.TaggedError<FeedbackStorageError>()(
  "FeedbackStorageError",
  { cause: Schema.Defect() },
) {
  override get message() {
    return "Could not save agent feedback.";
  }
}

/** The MCP client label `t0c feedback` signs in with, so its reports count as `cli`. */
export const FEEDBACK_CLI_CLIENT_LABEL = "t0c feedback cli";

/** Listed `t0c` command paths a report may name. */
const T3_CLI_COMMANDS: ReadonlyArray<string> = [
  "t0c",
  "t0c help",
  "t0c serve",
  "t0c app",
  "t0c pair",
  "t0c auth",
  "t0c auth connect-device",
  "t0c auth connect-device approve",
  "t0c auth connect-device list",
  "t0c auth connect-device revoke",
  "t0c auth pairing",
  "t0c auth pairing create",
  "t0c auth pairing list",
  "t0c auth pairing revoke",
  "t0c auth session",
  "t0c auth session issue",
  "t0c auth session list",
  "t0c auth session revoke",
  "t0c environment",
  "t0c environment name",
  "t0c environment link",
  "t0c environment list",
  "t0c environment unlink",
  "t0c mcp",
  "t0c mcp url",
  "t0c browser",
  "t0c browser open",
  "t0c browser setup",
  "t0c project",
  "t0c project add",
  "t0c project remove",
  "t0c project rename",
  "t0c thread",
  "t0c thread list",
  "t0c thread start",
  "t0c thread send",
  "t0c thread show",
  "t0c thread configure",
  "t0c thread settle",
  "t0c thread unsettle",
  "t0c usage",
  "t0c usage limits",
  "t0c usage tokens",
  "t0c usage cost",
  "t0c feedback",
  "t0c feedback list",
  "t0c workflow",
  "t0c workflow start",
  "t0c workflow list",
  "t0c workflow show",
  "t0c workflow resume",
  "t0c workflow cancel",
  "t0c workflow signal",
  "t0c workflow withdraw",
  "t0c workflow questions",
  "t0c workflow hooks",
  "t0c workflow store",
  "t0c workflow store list",
  "t0c workflow store set",
  "t0c workflow store delete",
  "t0c up",
  "t0c status",
  "t0c service",
  "t0c service install",
  "t0c service restart",
  "t0c service uninstall",
  "t0c service status",
  "t0c service protect",
  "t0c update",
  "t0c install",
  "t0c uninstall",
  "t0c theme",
  "t0c theme set",
  "t0c theme clear",
  "t0c theme show",
  "t0c trace",
  "t0c trace summary",
  "t0c doctor",
  "t0c policy",
  "t0c policy show",
  "t0c policy check",
  "t0c policy templates",
  "t0c policy settings",
  "t0c policy sign",
  "t0c triage",
  "t0c connect",
  "t0c connect link",
  "t0c connect login",
  "t0c connect logout",
  "t0c connect publish",
  "t0c connect request",
  "t0c connect request status",
  "t0c connect request cancel",
  "t0c connect status",
  "t0c connect unlink",
];

export type FeedbackInput = typeof FeedbackInput.Type;
export type FeedbackReport = typeof FeedbackReport.Type;

// The shared resolver knows the presented tools; the prefix covers the rest, such as these.
// Codex also registers `t0-code-direct` for T0 Code tools it keeps out of Code Mode.
const T3_PREFIX = /^(?:mcp[-_]{1,2})?t0[-_]?code(?:[-_]direct)?(?:_{1,2}|[.:/])/iu;

/** The bare name of a registered T0 Code tool however a provider prefixed it, else undefined. */
export const resolveT3ToolName = (name: string, toolNames: ReadonlyArray<string>) => {
  const tool = resolveT3McpToolId(name) ?? name.replace(T3_PREFIX, "");
  if (toolNames.includes(tool)) return tool;
  // OpenCode 2 prefixes tools with `t0-code-<thread>_`, underscores and all: the longest name wins.
  if (!/^t0-code-/iu.test(name)) return undefined;
  return toolNames
    .filter((candidate) => name.endsWith(`_${candidate}`))
    .toSorted((a, b) => b.length - a.length)[0];
};

/**
 * The stored subject: a T0 Code tool, a `t0c` command, or `general` for anything else. An agent names
 * what it had trouble with, such as a bundled CLI; refusing that loses the report, and storing it
 * would send its free text.
 */
export const resolveFeedbackSubject = (value: string, toolNames: ReadonlyArray<string>) => {
  const subject = value.trim();
  if (T3_CLI_COMMANDS.includes(subject)) return subject;
  return resolveT3ToolName(subject, toolNames) ?? "general";
};
