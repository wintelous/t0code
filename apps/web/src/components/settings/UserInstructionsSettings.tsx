import {
  PROVIDER_DISPLAY_NAMES,
  type ProviderDriverKind,
  USER_INSTRUCTIONS_TOTAL_MAX_BYTES,
  type UserInstructionBlock,
  type UserInstructionsProblem,
} from "@t3tools/contracts";
import {
  type EffectiveUserInstructionBlock,
  effectiveUserInstructionBlocks,
  resolveUserInstructions,
  userInstructionBlockBytesLeft,
} from "@t3tools/shared/userInstructions";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useGT } from "gt-react";
import { useState } from "react";

import { useEnvironmentProviders } from "../../state/environments";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { DraftInput } from "../ui/draft-input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Switch } from "../ui/switch";
import { Textarea } from "../ui/textarea";
import { SettingsPageContainer, SettingsSection } from "./settingsLayout";
import { useSettingsScope } from "./SettingsScopeContext";
import { useScopedSettingsWriteAllowed, useUpdateUserInstructions } from "./useScopedSettings";
import {
  addBlock,
  addToMissing,
  moveBlock,
  newUserInstructionBlockId,
  overrideInherited,
  removeBlock,
  resetInherited,
  type UserInstructionBlockFields,
  updateBlock,
} from "./userInstructionsEdits";

interface BlockRow {
  readonly block: EffectiveUserInstructionBlock;
  /** Targets holding this block, of `total`. */
  readonly present: number;
  readonly total: number;
  readonly mixed: ReadonlySet<"title" | "text" | "enabled" | "providers">;
}

const sameProviders = (
  a: readonly ProviderDriverKind[] | null,
  b: readonly ProviderDriverKind[] | null,
) => (a ?? []).join(",") === (b ?? []).join(",");

/** One row per block ID across the selected targets, in the order they first appear. */
function blockRows(
  perTarget: ReadonlyArray<readonly EffectiveUserInstructionBlock[]>,
): readonly BlockRow[] {
  const rows = new Map<
    string,
    { block: EffectiveUserInstructionBlock; copies: EffectiveUserInstructionBlock[] }
  >();
  for (const blocks of perTarget) {
    for (const block of blocks) {
      const row = rows.get(block.id);
      if (row === undefined) rows.set(block.id, { block, copies: [block] });
      else row.copies.push(block);
    }
  }
  return [...rows.values()].map(({ block, copies }) => {
    const mixed = new Set<"title" | "text" | "enabled" | "providers">();
    for (const copy of copies) {
      if (copy.title !== block.title) mixed.add("title");
      if (copy.text !== block.text) mixed.add("text");
      if (copy.enabled !== block.enabled) mixed.add("enabled");
      if (!sameProviders(copy.providers, block.providers)) mixed.add("providers");
    }
    return { block, present: copies.length, total: perTarget.length, mixed };
  });
}

const toStoredBlock = (block: EffectiveUserInstructionBlock): UserInstructionBlock => ({
  id: block.id,
  title: block.title,
  text: block.text,
  enabled: block.enabled,
  ...(block.providers === null ? {} : { providers: [...block.providers] }),
});

const driverLabel = (driver: ProviderDriverKind) => PROVIDER_DISPLAY_NAMES[driver] ?? driver;

export function UserInstructionsSettingsPanel() {
  const gt = useGT();
  const { scope, targets } = useSettingsScope();
  const update = useUpdateUserInstructions();
  const canWrite = useScopedSettingsWriteAllowed();
  const providersByEnvironment = useEnvironmentProviders();
  const isProjectScope = scope.kind === "project" || scope.kind === "checkout";

  const perTarget = targets.map((target) =>
    effectiveUserInstructionBlocks(target.settings, target.projectId),
  );
  const rows = blockRows(perTarget);
  const drivers = [
    ...new Set(
      targets.flatMap(
        (target) => providersByEnvironment.get(target.environmentId)?.map((p) => p.driver) ?? [],
      ),
    ),
  ].toSorted((a, b) => driverLabel(a).localeCompare(driverLabel(b)));

  const edit = (row: BlockRow, fields: UserInstructionBlockFields) =>
    update(
      isProjectScope && row.block.source === "environment"
        ? overrideInherited(row.block.id, fields)
        : updateBlock(row.block.id, fields),
    );

  const add = () =>
    update(
      addBlock({
        id: newUserInstructionBlockId(),
        title: gt("New instructions"),
        text: "",
        enabled: true,
      }),
    );

  return (
    <SettingsPageContainer>
      <SettingsSection
        id="user-instructions"
        title={gt("Instructions")}
        headerAction={
          <Button size="compact" variant="outline" disabled={!canWrite} onClick={add}>
            <PlusIcon />
            {gt("Add block")}
          </Button>
        }
      >
        <div className="flex flex-col gap-3 px-4 py-3.5 text-muted-foreground text-sm">
          <p>
            {gt(
              "Standing instructions every new agent session receives: where your knowledge base is, how output should look, how to handle sensitive data, how to structure commits. Projects inherit these blocks and can change or add their own.",
            )}
          </p>
          <p>
            {gt(
              "New sessions get the current blocks. A running conversation keeps what it started with until you update it from the thread. Instructions are guidance for the model, not enforcement.",
            )}
          </p>
        </div>
        {rows.length === 0 ? (
          <div className="border-t px-4 py-6 text-center text-muted-foreground text-sm">
            {gt("No instructions yet.")}
          </div>
        ) : (
          rows.map((row, index) => (
            <BlockCard
              key={row.block.id}
              row={row}
              drivers={drivers}
              canWrite={canWrite}
              isProjectScope={isProjectScope}
              isFirst={index === 0 || rows[index - 1]?.block.source !== row.block.source}
              isLast={
                index === rows.length - 1 || rows[index + 1]?.block.source !== row.block.source
              }
              onEdit={(fields) => edit(row, fields)}
              onMove={(offset) => update(moveBlock(row.block.id, offset))}
              onRemove={() => update(removeBlock(row.block.id))}
              onReset={() => update(resetInherited(row.block.id))}
              onAddToMissing={() => update(addToMissing(toStoredBlock(row.block)))}
            />
          ))
        )}
      </SettingsSection>
      <InstructionsPreview drivers={drivers} />
    </SettingsPageContainer>
  );
}

function BlockCard(props: {
  readonly row: BlockRow;
  readonly drivers: readonly ProviderDriverKind[];
  readonly canWrite: boolean;
  readonly isProjectScope: boolean;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly onEdit: (fields: UserInstructionBlockFields) => void;
  readonly onMove: (offset: -1 | 1) => void;
  readonly onRemove: () => void;
  readonly onReset: () => void;
  readonly onAddToMissing: () => void;
}) {
  const gt = useGT();
  const { row, canWrite } = props;
  const { block, mixed } = row;
  const inherited = props.isProjectScope && block.source === "environment";
  const bytesLeft = userInstructionBlockBytesLeft(block);
  const providerSet = new Set(block.providers ?? []);
  const toggleProvider = (driver: ProviderDriverKind) => {
    const next = new Set(providerSet);
    if (next.has(driver)) next.delete(driver);
    else next.add(driver);
    props.onEdit({ providers: [...next] });
  };

  return (
    <div
      className="flex flex-col gap-2.5 border-t px-4 py-3.5"
      data-testid="user-instruction-block"
    >
      <div className="flex flex-wrap items-center gap-2">
        <DraftInput
          size="sm"
          className="min-w-40 flex-1"
          value={mixed.has("title") ? "" : block.title}
          placeholder={mixed.has("title") ? gt("Mixed") : gt("Title")}
          disabled={!canWrite}
          aria-label={gt("Block title")}
          onCommit={(title) => props.onEdit({ title: title.trim() })}
        />
        {inherited ? <Badge variant="outline">{gt("Inherited")}</Badge> : null}
        {props.isProjectScope && block.source === "project" ? (
          <Badge variant="info">{gt("This project")}</Badge>
        ) : null}
        {block.overridden.length > 0 ? (
          <Badge variant="warning">{gt("Changed in this project")}</Badge>
        ) : null}
        {row.present < row.total ? (
          <Badge variant="secondary">
            {gt("On {present} of {total} environments", {
              present: row.present,
              total: row.total,
            })}
          </Badge>
        ) : null}
        <Switch
          checked={block.enabled}
          mixed={mixed.has("enabled")}
          disabled={!canWrite}
          aria-label={gt("Send this block")}
          onCheckedChange={(enabled) => props.onEdit({ enabled })}
        />
        {!inherited ? (
          <>
            <Button
              size="icon-sm"
              variant="ghost-muted"
              disabled={!canWrite || props.isFirst}
              aria-label={gt("Move up")}
              onClick={() => props.onMove(-1)}
            >
              <ArrowUpIcon />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost-muted"
              disabled={!canWrite || props.isLast}
              aria-label={gt("Move down")}
              onClick={() => props.onMove(1)}
            >
              <ArrowDownIcon />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost-destructive"
              disabled={!canWrite}
              aria-label={gt("Delete block")}
              onClick={props.onRemove}
            >
              <Trash2Icon />
            </Button>
          </>
        ) : block.overridden.length > 0 ? (
          <Button size="compact" variant="ghost-muted" disabled={!canWrite} onClick={props.onReset}>
            <RotateCcwIcon />
            {gt("Reset to inherited")}
          </Button>
        ) : null}
      </div>
      <Textarea
        key={`${block.id}:${mixed.has("text")}:${block.text}`}
        rows={4}
        defaultValue={mixed.has("text") ? "" : block.text}
        disabled={!canWrite}
        aria-label={gt("Instructions text")}
        placeholder={
          mixed.has("text")
            ? gt("Mixed. Enter text to apply to all selected targets.")
            : gt("For example: Before answering questions about our services, read ~/notes/kb.")
        }
        onBlur={(event) => {
          if (event.target.value !== block.text) props.onEdit({ text: event.target.value });
        }}
      />
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-muted-foreground">{gt("Providers:")}</span>
        <Button
          size="compact"
          variant={providerSet.size === 0 ? "secondary" : "ghost-muted"}
          disabled={!canWrite}
          aria-pressed={providerSet.size === 0}
          onClick={() => props.onEdit({ providers: null })}
        >
          {gt("All")}
        </Button>
        {props.drivers.map((driver) => (
          <Button
            key={driver}
            size="compact"
            variant={providerSet.has(driver) ? "secondary" : "ghost-muted"}
            disabled={!canWrite}
            aria-pressed={providerSet.has(driver)}
            onClick={() => toggleProvider(driver)}
          >
            {driverLabel(driver)}
          </Button>
        ))}
        {mixed.has("providers") ? <Badge variant="secondary">{gt("Mixed")}</Badge> : null}
        <span
          className={
            bytesLeft < 0 ? "ms-auto text-destructive-foreground" : "ms-auto text-muted-foreground"
          }
        >
          {bytesLeft < 0
            ? gt("{bytes} bytes over the block limit", { bytes: -bytesLeft })
            : gt("{bytes} bytes left", { bytes: bytesLeft })}
        </span>
      </div>
      {row.present < row.total && !props.isProjectScope ? (
        <div>
          <Button
            size="compact"
            variant="outline"
            disabled={!canWrite}
            onClick={props.onAddToMissing}
          >
            {gt("Add to the other environments")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function problemText(gt: ReturnType<typeof useGT>, problem: UserInstructionsProblem) {
  switch (problem.kind) {
    case "block_too_large":
      return gt("A block is {bytes} bytes as sent; the limit is {max}.", {
        bytes: problem.bytes,
        max: problem.maxBytes,
      });
    case "total_too_large":
      return gt("All blocks together are {bytes} bytes as sent; the limit is {max}.", {
        bytes: problem.bytes,
        max: problem.maxBytes,
      });
    case "too_many_blocks":
      return gt(
        "{count, plural, one {# block applies; the limit is {max}.} other {# blocks apply; the limit is {max}.}}",
        {
          count: problem.count,
          max: problem.max,
        },
      );
  }
}

function InstructionsPreview(props: { readonly drivers: readonly ProviderDriverKind[] }) {
  const gt = useGT();
  const { targets } = useSettingsScope();
  const [chosen, setChosen] = useState<ProviderDriverKind | null>(null);
  const driver = chosen ?? props.drivers[0] ?? null;
  const target = targets[0];
  if (target === undefined || driver === null) return null;
  const { resolved, problems } = resolveUserInstructions(target.settings, target.projectId, driver);
  const bytes = resolved?.bytes ?? 0;

  return (
    <SettingsSection
      id="user-instructions-preview"
      title={gt("What a new session receives")}
      headerAction={
        <Select value={driver} onValueChange={(value) => value && setChosen(value)}>
          <SelectTrigger size="sm" className="w-44" aria-label={gt("Preview provider")}>
            <SelectValue>{driverLabel(driver)}</SelectValue>
          </SelectTrigger>
          <SelectPopup>
            {props.drivers.map((candidate) => (
              <SelectItem key={candidate} value={candidate}>
                {driverLabel(candidate)}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      }
    >
      <div className="flex flex-col gap-2 px-4 py-3.5 text-sm">
        {targets.length > 1 ? (
          <p className="text-muted-foreground text-xs">
            {gt("Shown for {target}.", { target: target.label })}
          </p>
        ) : null}
        {problems.length > 0 ? (
          <ul className="list-disc ps-5 text-destructive-foreground">
            {problems.map((problem) => (
              <li key={`${problem.kind}:${"blockId" in problem ? problem.blockId : ""}`}>
                {problemText(gt, problem)}
              </li>
            ))}
            <li>{gt("Sessions won't start until the instructions fit.")}</li>
          </ul>
        ) : resolved === null ? (
          <p className="text-muted-foreground">{gt("No block applies to this provider.")}</p>
        ) : (
          <>
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-md bg-muted/40 p-3 font-mono text-xs">
              {resolved.text}
            </pre>
            <p className="text-muted-foreground text-xs">
              {gt("{bytes} of {max} bytes, about {tokens} tokens", {
                bytes,
                max: USER_INSTRUCTIONS_TOTAL_MAX_BYTES,
                tokens: Math.ceil(bytes / 4),
              })}
            </p>
          </>
        )}
      </div>
    </SettingsSection>
  );
}
