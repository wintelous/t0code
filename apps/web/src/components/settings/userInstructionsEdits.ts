import { randomUUID } from "../../lib/utils";
import type { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import type { ServerSettings } from "@t3tools/contracts/settings";
import type {
  ProjectUserInstructions,
  UserInstructionBlock,
  UserInstructionBlockOverride,
} from "@t3tools/contracts/userInstructions";

/**
 * t0: edits for Settings → Agents → Instructions. Each edit is applied to every selected
 * environment's own copy, matched by block ID, so a block on only some environments changes
 * only there; `addToMissing` is the explicit way to copy it to the others.
 */
export interface UserInstructionsEdit {
  /** The environment's next blocks, or null to leave that environment unchanged. */
  readonly environment: (
    blocks: readonly UserInstructionBlock[],
  ) => readonly UserInstructionBlock[] | null;
  /** The project's next instructions, or null to leave them unchanged. */
  readonly project: (
    current: ProjectUserInstructions,
    settings: ServerSettings,
  ) => ProjectUserInstructions | null;
}

export type UserInstructionBlockFields = Partial<
  Pick<UserInstructionBlock, "title" | "text" | "enabled">
> & {
  /** Empty or null means every provider. */
  readonly providers?: readonly ProviderDriverKind[] | null;
};

const unchanged = () => null;

const withFields = (
  block: UserInstructionBlock,
  fields: UserInstructionBlockFields,
): UserInstructionBlock => {
  const { providers, ...rest } = fields;
  const next: UserInstructionBlock = { ...block, ...rest };
  if (providers === undefined) return next;
  const { providers: _previous, ...withoutProviders } = next;
  return providers === null || providers.length === 0
    ? withoutProviders
    : { ...withoutProviders, providers: [...providers] };
};

const replaceById = (
  blocks: readonly UserInstructionBlock[],
  id: string,
  update: (block: UserInstructionBlock) => UserInstructionBlock | null,
) => {
  const index = blocks.findIndex((block) => block.id === id);
  if (index === -1) return null;
  const next = update(blocks[index]!);
  return next === null
    ? blocks.filter((_, position) => position !== index)
    : blocks.map((block, position) => (position === index ? next : block));
};

const moveById = (blocks: readonly UserInstructionBlock[], id: string, offset: -1 | 1) => {
  const index = blocks.findIndex((block) => block.id === id);
  const target = index + offset;
  if (index === -1 || target < 0 || target >= blocks.length) return null;
  const next = [...blocks];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
};

const projectBlocks = (
  current: ProjectUserInstructions,
  update: (blocks: readonly UserInstructionBlock[]) => readonly UserInstructionBlock[] | null,
): ProjectUserInstructions | null => {
  const next = update(current.blocks ?? []);
  if (next === null) return null;
  const { blocks: _blocks, ...rest } = current;
  return next.length === 0 ? rest : { ...rest, blocks: [...next] };
};

/** A new block; called with the same block for every environment so its ID is shared. */
export function addBlock(block: UserInstructionBlock): UserInstructionsEdit {
  return {
    environment: (blocks) => [...blocks, block],
    project: (current) => projectBlocks(current, (blocks) => [...blocks, block]),
  };
}

/** Copies a block to the selected environments that don't have it yet. */
export function addToMissing(block: UserInstructionBlock): UserInstructionsEdit {
  return {
    environment: (blocks) =>
      blocks.some((candidate) => candidate.id === block.id) ? null : [...blocks, block],
    project: unchanged,
  };
}

/** Changes an environment block, or the project's own block, where it exists. */
export function updateBlock(id: string, fields: UserInstructionBlockFields): UserInstructionsEdit {
  return {
    environment: (blocks) => replaceById(blocks, id, (block) => withFields(block, fields)),
    project: (current) =>
      projectBlocks(current, (blocks) =>
        replaceById(blocks, id, (block) => withFields(block, fields)),
      ),
  };
}

export function removeBlock(id: string): UserInstructionsEdit {
  return {
    environment: (blocks) => replaceById(blocks, id, () => null),
    project: (current) => projectBlocks(current, (blocks) => replaceById(blocks, id, () => null)),
  };
}

export function moveBlock(id: string, offset: -1 | 1): UserInstructionsEdit {
  return {
    environment: (blocks) => moveById(blocks, id, offset),
    project: (current) => projectBlocks(current, (blocks) => moveById(blocks, id, offset)),
  };
}

/** Overrides fields of an inherited block in a project; other fields keep following it. */
export function overrideInherited(
  id: string,
  fields: UserInstructionBlockFields,
): UserInstructionsEdit {
  return {
    environment: unchanged,
    project: (current, settings) => {
      if (!settings.userInstructionBlocks.some((block) => block.id === id)) return null;
      const { providers, ...rest } = fields;
      const override: UserInstructionBlockOverride = {
        ...current.overrides?.[id],
        ...rest,
        ...(providers === undefined
          ? {}
          : { providers: providers === null || providers.length === 0 ? null : [...providers] }),
      };
      return { ...current, overrides: { ...current.overrides, [id]: override } };
    },
  };
}

/** Makes an inherited block follow the environment again in this project. */
export function resetInherited(id: string): UserInstructionsEdit {
  return {
    environment: unchanged,
    project: (current) => {
      if (current.overrides?.[id] === undefined) return null;
      const { [id]: _removed, ...overrides } = current.overrides;
      const { overrides: _overrides, ...rest } = current;
      return Object.keys(overrides).length === 0 ? rest : { ...rest, overrides };
    },
  };
}

/** A block ID unique enough to be shared across environments without coordination. */
export function newUserInstructionBlockId(): string {
  return `b_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
}
