import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { Link } from "@tanstack/react-router";
import { part, plural, useGT } from "gt-react";
import { useState } from "react";

import { useEnvironmentQuery } from "../../state/query";
import { useAtomCommand } from "../../state/use-atom-command";
import { userInstructionsEnvironment } from "../../state/userInstructions";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { ThreadDetailsSection } from "./ThreadDetailsSection";

/** t0: what this thread's agent conversation received from Settings → Agents → Instructions. */
export function ThreadDetailsInstructions(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
}) {
  const gt = useGT();
  const query = useEnvironmentQuery(
    userInstructionsEnvironment.state({
      environmentId: props.environmentId,
      input: { threadId: props.threadId },
    }),
  );
  const update = useAtomCommand(userInstructionsEnvironment.update);
  const [showText, setShowText] = useState(false);
  const [updating, setUpdating] = useState(false);
  const state = query.data;
  if (state === null) return null;
  const { delivered, updateAvailable, problems } = state;
  const tokens = delivered === null ? 0 : Math.ceil(delivered.bytes / 4);
  if (delivered === null && !updateAvailable && problems.length === 0) return null;

  const runUpdate = async () => {
    setUpdating(true);
    await update({ environmentId: props.environmentId, input: { threadId: props.threadId } });
    setUpdating(false);
    query.refresh();
  };

  return (
    <ThreadDetailsSection
      headingId="thread-details-instructions-heading"
      title={gt`Instructions`}
      actions={
        <Link to="/settings/instructions" className="text-muted-foreground text-xs hover:underline">
          {gt`Edit`}
        </Link>
      }
    >
      <div className="flex flex-col gap-2 px-3 pb-3 text-xs">
        {delivered === null ? (
          <p className="text-muted-foreground">
            {gt`This conversation started without instructions.`}
          </p>
        ) : (
          <>
            <p className="text-muted-foreground">
              {gt`${plural(
                { count: delivered.blocks.length },
                {
                  one: part`Sent to this conversation: ${{ count: delivered.blocks.length }} block, about ${{ tokens }} tokens.`,
                  other: part`Sent to this conversation: ${{ count: delivered.blocks.length }} blocks, about ${{ tokens }} tokens.`,
                },
              )}`}
            </p>
            <ul className="flex flex-col gap-1">
              {delivered.blocks.map((block) => (
                <li key={block.id} className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate">{block.title || gt`Untitled`}</span>
                  {block.source === "project" ? (
                    <Badge size="sm" variant="info">
                      {gt`Project`}
                    </Badge>
                  ) : null}
                  {block.overridden.length > 0 ? (
                    <Badge size="sm" variant="warning">
                      {gt`Changed in project`}
                    </Badge>
                  ) : null}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="self-start text-muted-foreground hover:underline"
              onClick={() => setShowText((shown) => !shown)}
            >
              {showText ? gt`Hide what was sent` : gt`Show what was sent`}
            </button>
            {showText ? (
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md bg-muted/40 p-2 font-mono text-2xs">
                {delivered.text}
              </pre>
            ) : null}
          </>
        )}
        {problems.length > 0 ? (
          <p className="text-destructive-foreground">
            {gt`Your current instructions are over the size limit. New turns won't start until you shorten them.`}
          </p>
        ) : null}
        {updateAvailable ? (
          <div className="flex flex-col gap-1.5 rounded-md border p-2">
            <p>
              {gt`Your instructions changed since this conversation started. Update to send the new version from the next turn. What the agent already read stays in the conversation.`}
            </p>
            <Button
              size="compact"
              variant="outline"
              className="self-start"
              disabled={updating}
              onClick={() => void runUpdate()}
            >
              {gt`Update`}
            </Button>
          </div>
        ) : null}
      </div>
    </ThreadDetailsSection>
  );
}
