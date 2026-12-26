import { ProjectId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { DEFAULT_SERVER_SETTINGS, type ServerSettings } from "@t3tools/contracts/settings";
import type { UserInstructionBlock } from "@t3tools/contracts/userInstructions";
import { effectiveUserInstructionBlocks } from "@t3tools/shared/userInstructions";
import { describe, expect, it } from "vite-plus/test";

import {
  addBlock,
  addToMissing,
  moveBlock,
  overrideInherited,
  removeBlock,
  resetInherited,
  updateBlock,
} from "./userInstructionsEdits";

const block = (id: string, patch: Partial<UserInstructionBlock> = {}): UserInstructionBlock => ({
  id,
  title: id,
  text: `${id} text`,
  enabled: true,
  ...patch,
});
const projectId = ProjectId.make("p");
const withBlocks = (blocks: UserInstructionBlock[]): ServerSettings => ({
  ...DEFAULT_SERVER_SETTINGS,
  userInstructionBlocks: blocks,
});

describe("environment edits", () => {
  it("change only the environments that have the block", () => {
    const edit = updateBlock("kb", { text: "new" });
    expect(edit.environment([block("kb"), block("x")])?.[0]?.text).toBe("new");
    expect(edit.environment([block("x")])).toBeNull();
  });

  it("copy a block only where it is missing", () => {
    const edit = addToMissing(block("kb"));
    expect(edit.environment([block("kb")])).toBeNull();
    expect(edit.environment([block("x")])?.map((b) => b.id)).toEqual(["x", "kb"]);
  });

  it("add, move and remove by ID", () => {
    const blocks = addBlock(block("c")).environment([block("a"), block("b")])!;
    expect(blocks.map((b) => b.id)).toEqual(["a", "b", "c"]);
    expect(
      moveBlock("c", -1)
        .environment(blocks)
        ?.map((b) => b.id),
    ).toEqual(["a", "c", "b"]);
    expect(moveBlock("a", -1).environment(blocks)).toBeNull();
    expect(
      removeBlock("b")
        .environment(blocks)
        ?.map((b) => b.id),
    ).toEqual(["a", "c"]);
  });

  it("store an empty provider filter as every provider", () => {
    const filtered = block("kb", { providers: [ProviderDriverKind.make("codex")] });
    expect(updateBlock("kb", { providers: [] }).environment([filtered])?.[0]).not.toHaveProperty(
      "providers",
    );
  });
});

describe("project edits", () => {
  it("override one field of an inherited block and keep inheriting the rest", () => {
    const settings = withBlocks([block("kb"), block("commits")]);
    const next = overrideInherited("commits", { text: "project style" }).project({}, settings)!;
    const merged: ServerSettings = {
      ...settings,
      userInstructionBlocks: [block("kb"), block("commits", { enabled: false })],
      projectSettingsOverrides: { [projectId]: { userInstructions: next } },
    };
    const [kb, commits] = effectiveUserInstructionBlocks(merged, projectId);
    expect(kb).toMatchObject({ text: "kb text", overridden: [] });
    // The environment turned the block off later; the project overrode only its text.
    expect(commits).toMatchObject({ text: "project style", enabled: false, overridden: ["text"] });
  });

  it("reset an inherited block without touching the project's other overrides", () => {
    const current = { overrides: { kb: { enabled: false }, commits: { text: "x" } } };
    expect(resetInherited("kb").project(current, withBlocks([]))).toEqual({
      overrides: { commits: { text: "x" } },
    });
    expect(resetInherited("missing").project(current, withBlocks([]))).toBeNull();
  });

  it("refuse to override a block the environment doesn't have", () => {
    expect(overrideInherited("gone", { enabled: false }).project({}, withBlocks([]))).toBeNull();
  });

  it("edit the project's own blocks", () => {
    const current = { blocks: [block("own")] };
    expect(updateBlock("own", { title: "Renamed" }).project(current, withBlocks([]))).toEqual({
      blocks: [block("own", { title: "Renamed" })],
    });
    expect(removeBlock("own").project(current, withBlocks([]))).toEqual({});
  });
});
