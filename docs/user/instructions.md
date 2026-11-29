# Instructions

**Settings → Agents → Instructions** holds standing instructions that every new agent session
receives, whichever provider runs it: where your knowledge base is, how you want answers
formatted, how to treat sensitive data, how commits should look. Write them once instead of
repeating them in each prompt.

## Blocks

Instructions are a list of blocks. Each block has a title, its text, a switch that turns it on or
off, and a provider filter. A block applies to every provider unless you pick some. Blocks are
sent in their order, and when two of them disagree the later one wins.

Instructions are guidance for the model, not enforcement. A block that says "never read `.env`
files" asks the agent not to; it can't stop it.

## Environments and projects

Use the "Applying settings for …" line at the top of the page, as on other settings pages:

- With **All projects** selected, you edit the blocks of the selected environments.
- With a project selected, the environment's blocks appear as **Inherited**. You can turn one off,
  change its text or its provider filter for that project only, and **Reset to inherited** later.
  Fields you don't change keep following the environment. Blocks you add there belong to the
  project and come after the inherited ones.

With **All environments** selected, an edit changes each environment's own copy of the block. A
block that exists on only some of them shows "On 2 of 3 environments"; **Add to the other
environments** copies it over. Instructions are stored on each environment's server, where its
agents run, and files in a repository can't change them.

## What a session receives

The preview at the bottom of the page shows the exact text a new session of the chosen provider
receives, with its size. A block has a size limit, and so do all blocks together. Over either
limit, new turns don't start and the thread says why; the text is never cut.

Each agent conversation keeps the instructions it started with. A new thread, a provider switch,
or a scheduled task that starts a fresh session gets the current blocks. Delegated tasks get the
instructions of their own project and provider. Thread titles, branch names and other generated
text use their own settings, not these blocks.

Open **Thread details** in a thread to see which blocks its conversation received and the text
that was sent. When your instructions have changed since, **Update** sends the new version from
the next turn. What the agent already read stays in the conversation, so removing a block can't
undo its effect on earlier turns.

Instructions reach the model even when T0 Code's MCP tools are off. Subagents that a provider runs
by itself, such as Claude's task agents, get what that provider passes them.
