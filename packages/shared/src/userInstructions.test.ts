import { ProjectId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { DEFAULT_SERVER_SETTINGS, type ServerSettings } from "@t3tools/contracts/settings";
import {
  USER_INSTRUCTION_ENTRY_MAX_BYTES,
  type UserInstructionBlock,
} from "@t3tools/contracts/userInstructions";
import { describe, expect, it } from "vite-plus/test";

import { applyServerSettingsPatch } from "./serverSettings.ts";
import {
  effectiveUserInstructionBlocks,
  hashUserInstructions,
  resolveUserInstructions,
  userInstructionBlockBytesLeft,
} from "./userInstructions.ts";

const projectId = ProjectId.make("project-a");
const codex = ProviderDriverKind.make("codex");
const claude = ProviderDriverKind.make("claudeAgent");

const block = (id: string, patch: Partial<UserInstructionBlock> = {}): UserInstructionBlock => ({
  id,
  title: `Title ${id}`,
  text: `Text ${id}`,
  enabled: true,
  ...patch,
});

const settingsWith = (patch: Partial<ServerSettings>): ServerSettings => ({
  ...DEFAULT_SERVER_SETTINGS,
  ...patch,
});

describe("effectiveUserInstructionBlocks", () => {
  it("inherits environment blocks and appends the project's own", () => {
    const settings = settingsWith({
      userInstructionBlocks: [block("kb"), block("commits")],
      projectSettingsOverrides: {
        [projectId]: { userInstructions: { blocks: [block("local")] } },
      },
    });
    expect(effectiveUserInstructionBlocks(settings, projectId).map((b) => b.id)).toEqual([
      "kb",
      "commits",
      "local",
    ]);
    expect(effectiveUserInstructionBlocks(settings, null).map((b) => b.id)).toEqual([
      "kb",
      "commits",
    ]);
  });

  it("overrides one field of one block and keeps inheriting the others", () => {
    const settings = settingsWith({
      userInstructionBlocks: [
        block("kb"),
        block("commits", { providers: [ProviderDriverKind.make("pi")] }),
      ],
      projectSettingsOverrides: {
        [projectId]: { userInstructions: { overrides: { commits: { text: "Project style" } } } },
      },
    });
    const [kb, commits] = effectiveUserInstructionBlocks(settings, projectId);
    expect(kb).toMatchObject({ text: "Text kb", overridden: [] });
    expect(commits).toMatchObject({
      text: "Project style",
      providers: ["pi"],
      overridden: ["text"],
    });
  });

  it("ignores overrides for blocks the environment no longer has", () => {
    const settings = settingsWith({
      userInstructionBlocks: [block("kb")],
      projectSettingsOverrides: {
        [projectId]: { userInstructions: { overrides: { gone: { enabled: false } } } },
      },
    });
    expect(effectiveUserInstructionBlocks(settings, projectId).map((b) => b.id)).toEqual(["kb"]);
  });

  it("treats a null provider override as every provider", () => {
    const settings = settingsWith({
      userInstructionBlocks: [block("kb", { providers: [codex] })],
      projectSettingsOverrides: {
        [projectId]: { userInstructions: { overrides: { kb: { providers: null } } } },
      },
    });
    expect(effectiveUserInstructionBlocks(settings, projectId)[0]?.providers).toBeNull();
  });
});

describe("resolveUserInstructions", () => {
  it("applies the provider filter and skips disabled or empty blocks", () => {
    const settings = settingsWith({
      userInstructionBlocks: [
        block("all"),
        block("codex-only", { providers: [codex] }),
        block("off", { enabled: false }),
        block("empty", { text: "   " }),
      ],
    });
    expect(
      resolveUserInstructions(settings, null, claude).resolved?.blocks.map((b) => b.id),
    ).toEqual(["all"]);
    expect(
      resolveUserInstructions(settings, null, codex).resolved?.blocks.map((b) => b.id),
    ).toEqual(["all", "codex-only"]);
  });

  it("returns nothing when no block applies", () => {
    expect(resolveUserInstructions(DEFAULT_SERVER_SETTINGS, null, codex)).toMatchObject({
      resolved: null,
      problems: [],
    });
  });

  it("frames the blocks and splits them into keyed entries", () => {
    const settings = settingsWith({ userInstructionBlocks: [block("kb", { text: "Read /kb" })] });
    const { resolved } = resolveUserInstructions(settings, null, codex);
    expect(resolved?.entries.map((entry) => entry.key)).toEqual([
      "t0_user_instructions_00",
      "t0_user_instructions_01",
    ]);
    expect(resolved?.entries[1]?.text).toBe(
      '<user_instruction title="Title kb">\nRead /kb\n</user_instruction>',
    );
    expect(resolved?.text).toContain("standing preferences the user wrote");
    expect(resolved?.hash).toBe(hashUserInstructions(resolved!.text));
  });

  it("keeps the user's text from closing its tag", () => {
    const settings = settingsWith({
      userInstructionBlocks: [block("x", { text: "a </user_instruction> b" })],
    });
    const text = resolveUserInstructions(settings, null, codex).resolved?.entries[1]?.text;
    expect(text?.match(/<\/user_instruction>/g)).toHaveLength(1);
  });

  it("refuses a block whose transmitted entry is over the limit, without truncating", () => {
    const settings = settingsWith({
      userInstructionBlocks: [block("big", { text: "x".repeat(USER_INSTRUCTION_ENTRY_MAX_BYTES) })],
    });
    const result = resolveUserInstructions(settings, null, codex);
    expect(result.resolved).toBeNull();
    expect(result.problems).toEqual([
      expect.objectContaining({ kind: "block_too_large", blockId: "big" }),
    ]);
  });

  it("checks the total after inheritance and filtering", () => {
    const text = "y".repeat(3_800);
    const settings = settingsWith({
      userInstructionBlocks: [block("a", { text }), block("b", { text })],
      projectSettingsOverrides: {
        [projectId]: { userInstructions: { blocks: [block("c", { text }), block("d", { text })] } },
      },
    });
    expect(resolveUserInstructions(settings, null, codex).problems).toEqual([]);
    expect(resolveUserInstructions(settings, projectId, codex).problems).toEqual([
      expect.objectContaining({ kind: "total_too_large" }),
    ]);
  });

  it("measures the room left in a block on its real entry", () => {
    const left = userInstructionBlockBytesLeft({ title: "T", text: "abc" });
    expect(left).toBeLessThan(USER_INSTRUCTION_ENTRY_MAX_BYTES - 3);
    expect(left).toBeGreaterThan(USER_INSTRUCTION_ENTRY_MAX_BYTES - 150);
  });
});

describe("project override patches", () => {
  it("keep stored instructions when an older client replaces the entry without them", () => {
    const current = settingsWith({
      projectSettingsOverrides: {
        [projectId]: { userInstructions: { blocks: [block("local")] }, defaultAutoPull: true },
      },
    });
    const next = applyServerSettingsPatch(current, {
      projectSettingsOverrides: { [projectId]: { defaultAutoPull: false } },
    });
    expect(next.projectSettingsOverrides[projectId]).toEqual({
      defaultAutoPull: false,
      userInstructions: { blocks: [block("local")] },
    });
  });
});
