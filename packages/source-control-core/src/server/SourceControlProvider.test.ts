import { assert, it } from "@effect/vitest";

import {
  repositoryPathFromRemoteUrl,
  transportSafeSourceControlErrorValue,
} from "./SourceControlProvider.ts";

it("removes URL credentials, query parameters, and fragments from error transport values", () => {
  assert.strictEqual(
    transportSafeSourceControlErrorValue(
      "https://user:secret@example.test/org/repo/pull/42?token=secret#discussion",
    ),
    "https://example.test/org/repo/pull/42",
  );
});

it.each([
  ["git@github.com:T3Tools/t0code.git", "T3Tools/t0code"],
  ["gitlab.com:T3Tools/platform/t0code", "T3Tools/platform/t0code"],
  ["https://github.com/T3Tools/t0code.git", "T3Tools/t0code"],
  ["https://dev.azure.com/Acme/My Project/_git/My Repo", "Acme/My Project/_git/My Repo"],
  ["ssh://git@git.example.test/Team Repos/My App.git", "Team Repos/My App"],
  ["https://dev azure.com/Acme/Repo", null],
  ["https://dev.azure.com/Acme/My\tProject/_git/My Repo", null],
  ["https://dev.azure.com/Acme/ /My Repo", null],
  ["C:/repos/t0code", null],
  ["file:///tmp/T3Tools/t0code.git", null],
])("reads the repository path of %s", (remoteUrl, expected) => {
  assert.strictEqual(repositoryPathFromRemoteUrl(remoteUrl), expected);
});
