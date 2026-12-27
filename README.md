# Auto Workspace for DeepSeek Harness

Start a session without picking a folder. **New Session in New Folder** appears just below **New Session** in the sidebar. Each click creates a separate directory on the machine running Harness. The original button and shortcuts keep their usual behavior.

## Install directly from GitHub

Open **Plugins → Add plugin** in DeepSeek Harness and paste this reference to install version `v0.4.0-rc.3`:

```text
github:defsen/dsh-auto-workspace#v0.4.0-rc.3
```

Select **Install**, then **Enable now**. Harness downloads the plugin and its dependencies. No manual download or build is required.

Look for **New Session in New Folder** below **New Session**. If the button is missing, restart Harness and refresh any open browser tabs.

### Web profile via CLI

Run this command on the machine hosting Harness. Replace `web` with your profile name if needed.

```sh
dsh plugin --profile web add 'github:defsen/dsh-auto-workspace#v0.4.0-rc.3'
```

Install the plugin once per profile. For the standalone desktop app, use the Plugins page.

### Alternative: install from an archive

[Download the plugin package (.tgz)](https://github.com/defsen/dsh-auto-workspace/releases/download/v0.4.0-rc.3/dsh-auto-workspace-0.4.0-rc.3.tgz) and leave it packed. Place it on the Harness host. In **Plugins → Add plugin**, enter its absolute path prefixed with `file:`, then select **Install** and **Enable now**. Keep the archive available for profile reinstalls.

## Compatibility

Tested with DeepSeek Harness 0.4.0-rc.1 on macOS, in the standalone app and a local browser. Windows and Linux directory resolution have simulated tests. Remote deployments have not been tested end to end.

## Choose a location

Open **Plugins → dsh-auto-workspace → Settings → New session folder**. Browse or enter an absolute path, then choose **Save**. Choose **Use default** and **Save** to reset it.

By default, the plugin creates a directory like `Documents/DeepSeek Chats/2026-12-27_20-37-41-a085cafd`. The timestamp is UTC. The plugin looks up Documents using macOS system services, Windows MyDocuments or Linux XDG settings. It falls back to Documents under the host user's home directory.

Use a dedicated writable directory. On POSIX, the host user must own it and other users must not have write access. Profiles sharing `DSH_HOME` share the setting in `auto-workspace.json`. The default configuration directory is `~/.dsh`. Changing the location affects future sessions. Existing directories stay in place and cleanup of the previous location may pause.

To use an existing project, select it in the session's workspace picker before sending the first message.

## Cleanup and privacy

The plugin keeps folder identity and session mappings under `.records`. The client checks inactive sessions every five seconds. After two inactive checks it can request cleanup if it sees no draft or messages. The host checks ownership, directory identity, session activity and connected clients before attempting a non-recursive removal. Hidden files prevent removal.

If the connection drops, the client retries after reconnecting. Leave the client open for cleanup. Empty directories can remain after a restart or if browser storage is cleared. Drafts are local to the browser profile. A draft in a disconnected browser may be invisible to another client. Use a manually selected workspace for shared projects.

Cleanup depends on the Harness draft storage format and the internal gateway client list. Retest it when upgrading Harness. Disabling or uninstalling the plugin leaves existing user files in place.

## Development

Use Node.js 24. Run `npm pack` at the repository root to create the installable archive. Run `node --test test/*.test.js` for the local test suite. For a smoke test, open three sessions, leave the first empty, type an unsent draft in the second and keep the third open. With one connected client, verify that only the first directory disappears and the second draft is restored when reopened.

Write documentation, code comments, tests and commit messages in English. Keep translated UI strings in their target languages. Follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), for example `fix: preserve drafts after reconnecting`.
