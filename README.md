# Auto Workspace for DeepSeek Harness

Start a session without picking a folder. **New Session in New Folder** appears just below **New Session** in the sidebar. Each click creates a separate directory on the machine running Harness. The original button and shortcuts keep their usual behavior.

## Install

Tested with DeepSeek Harness 0.4.0-rc.1 on macOS, in the standalone app and a local browser. Windows and Linux directory resolution have simulated tests. Remote deployments have not been tested end to end.

1. [Download the ready-to-install plugin (.tgz)](https://github.com/defsen/dsh-auto-workspace/releases/download/v0.4.0-rc.3/dsh-auto-workspace-0.4.0-rc.3.tgz) from [GitHub Releases](https://github.com/defsen/dsh-auto-workspace/releases). Leave it packed. The source code archives are for development.
2. Place the resulting `.tgz` on the Harness host. For a remote server, use a path on that server.
3. In **Plugins → Add plugin**, enter the absolute archive path prefixed with `file:`. Select **Install**, then **Enable now**. Keep the archive available for profile reinstalls.
4. Repeat for each profile you use. Restart Harness and refresh any browser tabs if the button does not appear.

For a web profile, you can also install from the host CLI. Substitute your profile name and archive path.

```sh
dsh plugin --profile web add "file:/absolute/path/dsh-auto-workspace-0.4.0-rc.3.tgz"
```

The desktop profile is managed by the app. Use its Plugins page for installation and removal.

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
