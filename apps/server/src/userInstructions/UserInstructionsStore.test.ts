import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import { ProjectId, ProviderThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import * as ServerConfig from "../config.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as UserInstructionsStore from "./UserInstructionsStore.ts";

const block = (id: string, text: string) => ({ id, title: id, text, enabled: true });

const conversation = (id: string) => ({
  providerThreadId: ProviderThreadId.make(id),
  projectId: ProjectId.make("project-a"),
  driver: ProviderDriverKind.make("codex"),
});

const testLayer = UserInstructionsStore.layer.pipe(
  Layer.provideMerge(
    ServerSettings.ServerSettingsService.layerTest({
      userInstructionBlocks: [block("kb", "Read the knowledge base first.")],
    }),
  ),
  Layer.provideMerge(ServerConfig.layerTest(process.cwd(), { prefix: "user-instructions-" })),
  Layer.provideMerge(NodeServices.layer),
);

it.layer(testLayer)("UserInstructionsStore", (it) => {
  it.effect("keeps a conversation's copy until Update, while new conversations read settings", () =>
    Effect.gen(function* () {
      const store = yield* UserInstructionsStore.UserInstructionsStore;
      const settings = yield* ServerSettings.ServerSettingsService;

      const first = yield* store.forConversation(conversation("thread-1"));
      expect(first?.blocks.map((b) => b.id)).toEqual(["kb"]);

      yield* settings.updateSettings({
        userInstructionBlocks: [
          block("kb", "Read the knowledge base first."),
          block("out", "Be brief."),
        ],
      });

      const resumed = yield* store.forConversation(conversation("thread-1"));
      expect(resumed?.hash).toBe(first?.hash);
      const state = yield* store.state(conversation("thread-1"));
      expect(state.updateAvailable).toBe(true);

      const fresh = yield* store.forConversation(conversation("thread-2"));
      expect(fresh?.blocks.map((b) => b.id)).toEqual(["kb", "out"]);

      const updated = yield* store.update(conversation("thread-1"));
      expect(updated?.hash).toBe(fresh?.hash);
      expect((yield* store.state(conversation("thread-1"))).updateAvailable).toBe(false);
    }),
  );

  it.effect("persists what was delivered across restarts of the store", () =>
    Effect.gen(function* () {
      const store = yield* UserInstructionsStore.UserInstructionsStore;
      const delivered = yield* store.forConversation(conversation("thread-3"));
      const config = yield* ServerConfig.ServerConfig;
      const path = yield* Path.Path;
      const fileSystem = yield* FileSystem.FileSystem;
      const file = yield* fileSystem.readFileString(
        path.join(config.stateDir, "user-instructions.json"),
      );
      expect(file).toContain(delivered!.hash);
      expect(file).toContain("thread-3");
    }),
  );

  it.effect("refuses instructions over the limit instead of cutting them", () =>
    Effect.gen(function* () {
      const store = yield* UserInstructionsStore.UserInstructionsStore;
      const settings = yield* ServerSettings.ServerSettingsService;
      yield* settings.updateSettings({ userInstructionBlocks: [block("big", "x".repeat(5_000))] });
      const error = yield* store.forConversation(conversation("thread-4")).pipe(Effect.flip);
      expect(error._tag).toBe("UserInstructionsUndeliverableError");
      expect(error.message).toContain("Settings → Agents → Instructions");
      expect((yield* store.state(conversation("thread-4"))).problems).toHaveLength(1);
    }),
  );
});
