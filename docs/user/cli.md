# CLI reference (`t0c`)

The `t0c` command runs and manages T0 Code servers, background services, remote access, threads, workflows, and diagnostics. Run `t0c --help` or `t0c <command> --help` for full flags.

See [Install T0 Code](./install.md#command-line) for installation (`curl -fsSL https://t3.codes/install.sh | sh`, `irm https://t3.codes/install.ps1 | iex`, or `npx t0c@latest`).

## Running and connecting

| Command                   | Description                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `t3 [path]` / `t0c start` | Start a foreground server and open the web app (optionally in a project directory).                                              |
| `t0c serve`               | Start the server without opening a browser (`--lan`, `--tailscale-serve`, `--host`, `--port`, `--base-dir`).                     |
| `t0c app [path]`          | Open a directory as a project/thread in the running desktop app.                                                                 |
| `t0c up`                  | Interactive setup for remote access (T0 Connect and/or LAN) plus background service (`--connect`, `--lan`, `--no-lan`, `--yes`). |
| `t0c connect`             | Manage T0 Connect (`t0c connect`, `--for <email>`, `request`, `status`, `login`, `logout`, `link`, `unlink`).                    |
| `t0c status`              | Show how other devices can reach this host (`--json`).                                                                           |
| `t0c pair`                | Generate a one-time pairing URL / QR code (`--tailscale`, `--scope <scope>`).                                                    |

## Background service and updates

| Command                | Description                                                                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `t0c service`          | Manage the background service (`install`, `status`, `restart`, `uninstall`, `protect [--undo]`). See [Background service](./background-service.md). |
| `t0c update [version]` | Update `t0c` and the service (`--channel nightly`, `--allow-downgrade`, `--yes`).                                                                   |
| `t0c install`          | Install this version as the `t0c` command. To install the background service, run `t0c service install`.                                            |
| `t0c uninstall`        | Remove the launcher, background service, and downloaded versions (keeps `~/.t0c/userdata` and `service.env`).                                       |

## Threads, projects, and workflows

| Command        | Description                                                                                                                                                                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `t0c thread`   | Script threads on the host (`start`, `send`, `show`, `configure`, `settle`, `unsettle`, `list`; supports `--wait`, `--json`, `--worktree`, `--local`, `--provider`, `--model`, `--option`). See [Host scripts](./outside-agents.md#host-scripts-t3-thread). |
| `t0c project`  | Manage projects on the host (e.g. `t0c project add <path> --track <folder>`).                                                                                                                                                                               |
| `t0c workflow` | Start and steer durable workflows (`start`, `list`, `show`, `resume`, `cancel`, `questions`, `signal`, `withdraw`, `hooks`, `store`). See [Workflows](./workflows.md).                                                                                      |

## Environments, auth, themes, and policy

| Command           | Description                                                                                                                                                                            |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `t0c environment` | Name this environment on every device (`t0c environment name "Big Box"`, `--reset`), or link peer environments (`link <addr> --pairing-code <code> --access <mode>`, `--from <file>`). |
| `t0c auth`        | Manage pairing codes, sessions, and T0 Connect device approvals (`pairing create`, `session list/revoke/issue`, `connect-device list/approve/revoke`).                                 |
| `t0c theme`       | Manage server-published themes (`set <id>`, `clear`, `show`). See [Appearance](./appearance.md#environment-themes).                                                                    |
| `t0c policy`      | Validate, inspect, sign, and generate MDM/GPO templates for [managed policies](./managed-policy.md) (`check`, `show`, `settings`, `templates`, `sign`).                                |

## Diagnostics and maintenance

| Command             | Description                                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------------------------- |
| `t0c doctor`        | Inspect database size and reclaim disk space (`--dry-run`, `--fix`); names a settings file it cannot read. |
| `t0c browser setup` | One-time Linux host setup (AppArmor sandbox profile, libraries, fonts) for the headless preview browser.   |
| `t0c browser open`  | Open a URL in the thread's built-in browser or the default browser; Linux terminals use it as `BROWSER`.   |
| `t0c trace summary` | Summarize local server trace latency and errors (`--since 30m`, `--limit 50`).                             |
| `t0c triage`        | Launch Claude Code, Codex, or Antigravity in your terminal with the T0 Code triage playbook.               |
| `t0c feedback`      | Send or inspect agent feedback reports (`list [--json]`, `--kind`, `--subject`, `--expected`, `--actual`). |
