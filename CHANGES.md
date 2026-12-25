# Changes from Jan

July is a modified version of [Jan](https://github.com/janhq/jan), created by Menlo Research and licensed under the Apache License 2.0.

July starts from Jan's `main` branch at commit [`49a84bd`](https://github.com/julyhq/july/commit/49a84bdeaebdfc0f36c00f252eb638f516a48432) (18 November 2026). The tag `fork-point-49a84bd` marks that commit. Every file changed after it has been modified by the July contributors; `git log fork-point-49a84bd..` lists each change, and `git diff fork-point-49a84bd -- <file>` shows how a file differs from Jan.

This file summarises the changes. The git history is the complete record.

## Unreleased

- More fixes for bugs reported on Jan that July shared:
  - MLX models see which tool call a result answers, so they use the result instead of making the same call again (fix by igorod0 in janhq/jan#9853).
  - MLX models imported from a folder are offered tools, like downloaded ones (fix by igorod0 in janhq/jan#9854).
  - A message queued while a reply is being regenerated stays in the conversation after a reload (janhq/jan#9837; fix by LeonEvo1103 in janhq/jan#9838).
  - PDFs and other documents dropped onto the chat are attached as documents instead of being refused as images, with any model (janhq/jan#9848; file name handling by harappa in janhq/jan#9207). July keeps a copy of a dropped document in `dropped-files` in its data folder until the next start.
  - The web fetch tool names itself (`july-websearch`) to the sites it fetches directly, so Wikipedia and others stop answering with HTTP 403 (janhq/jan#9842; fix by 0xArx in janhq/jan#9844).
  - Settings that are shown as disabled can't be changed from the keyboard either (janhq/jan#9807).
  - Forcing one named tool works with OpenAI Responses and Gemini models (by chaitanya0305 in janhq/jan#9756).
  - When a provider rejects a sampling setting such as `top_k`, July's retry without its own settings also works with providers that don't format errors the way OpenAI does (janhq/jan#9811; fix by goetterbote2342 in #80).
  - The context size stays editable when auto-fit is on (by Alpha-dev-code in janhq/jan#9778).
  - A provider that lists a model twice shows it once (by harappa in janhq/jan#9212).
  - The token count and speed under a reply cover the whole reply, not just the last request after a tool call (by harappa in janhq/jan#9219).
  - An Azure provider without an endpoint sends nothing. July used to ship Azure's example address as the endpoint, so opening the page or chatting contacted that address, with the API key if one was entered (by harappa in janhq/jan#9210).
  - The Logs and System Monitor windows close again; the Cowork close handler is installed on the main window only (fix by dariuszkowalski-com in janhq/jan#9868).
  - When one turn's own tool results outgrow the context window, it keeps the newest user question instead of refusing the send, and Auto Compact summarizes every message it drops (fix by dariuszkowalski-com in janhq/jan#9859).
  - Auto Compact reserves room for its summary before trimming, so messages dropped to make room for the summary are summarized instead of lost; if a summary still outgrows its room, it falls back to a plain trim and flags the failed compaction (fix by dariuszkowalski-com in janhq/jan#9857).
  - Thread titles are generated in the interface language instead of English (janhq/jan#9804; fix by goetterbote2342 in #85).
  - Files that a Cowork task writes open in the preview pane instead of failing with HTTP 403, and more of the files it writes from the shell are found (by dariuszkowalski-com in janhq/jan#9856).
  - A Cowork model stuck repeating itself is stopped and told to move on, and the run ends if it keeps doing it. With local models, one step also writes at most 32,768 tokens unless the assistant sets its own limit (by dariuszkowalski-com in janhq/jan#9860).
  - A Cowork run that stops at its token budget can be continued with "Keep going", and compacting from that notice resumes the run (by dariuszkowalski-com in janhq/jan#9858).
  - Chats are ordered by their last message. Renaming, starring or moving one no longer brings it to the top or replaces its creation date (by dariuszkowalski-com in janhq/jan#9869).
- New, from open pull requests on Jan:
  - The assistant instructions editor can be expanded (by Alpha-dev-code in janhq/jan#9780).
  - Settings → General → Enter Adds a New Line leaves sending to the send button, off by default (by harappa in janhq/jan#9216).
  - A reply that stalls while streaming shows "Working…" and how long it has waited (by harappa in janhq/jan#9217).
  - A reply that hits a cloud provider's rate limit counts down and tries again by itself, at most twice in a row, with a button to call it off. A reply that already used tools is not repeated automatically (by harappa in janhq/jan#9213).
  - Models are listed by name in the model picker and on the provider pages, with a button to go back to the provider's own order (by harappa in janhq/jan#9215).
  - A Cowork task can be added to a project, or removed from one, from its menu in the sidebar (by dariuszkowalski-com in janhq/jan#9855).
  - Conversations on a project's page show when they were last active (by dariuszkowalski-com in janhq/jan#9870).

## 0.0.2

A pre-release, unsigned on macOS and Windows.

- July on macOS is built for Apple Silicon only. The Intel half of the old universal build opened without local models or tools, since the engine, `mlx-server`, `bun` and `uv` were Apple Silicon only, and building it doubled the macOS build time. The download is now `July_<version>_aarch64.dmg`, and Intel Macs are not offered updates.
- `july login` asks which provider to sign in to (Claude, Codex, DeepSeek, OpenCode or Tokamak) instead of assuming Tokamak, and takes `--provider <id>`. A key piped into `july login` now needs `--provider`; `--paste-token` on its own still means Tokamak. The sign-in and model pickers list providers by name, with none pinned first. PRIVACY.md lists Tokamak, which the CLI can sign in to.
- `july --help` no longer says the CLI sends a daily usage ping; July removed it.
- The Documentation, CLI guide and llama.cpp version links in Settings go to July's wiki instead of jan.ai.
- Settings → Check for Updates says the check failed when it can't reach the update server, instead of reporting that you're on the latest version.
- First-run setup describes what it does now that the engine is built in, and no longer names an unnamed recommended model "Jan Model".
- `make clean` only removes build output in the checkout. It used to delete `~/jan/extensions` and Jan's cache folders, which belong to Jan.
- Security: `semver` updated for a ReDoS in range parsing; Markdown tables in chat exports and diagnostics reports escape backslashes, so a cell ending in `\` no longer splits its row.
- The e2e harness pins `readdir-glob`'s `minimatch` to 11, which fixes two ReDoS and escaping advisories in 10.
- Fixes for bugs reported on Jan that July shared:
  - Auto Compact summarizes tool results too, puts the summary before the messages it kept, makes sure the result fits the context, and warns when it can't summarize instead of dropping messages without a word (janhq/jan#9824). Context overflow messages from more providers are recognised (janhq/jan#9317).
  - Thread titles keep accents and other combining marks (janhq/jan#9790).
  - The Delete Assistant dialog no longer shows an old error when it is opened again (janhq/jan#9809).
  - The splash screen follows the app's own light or dark theme instead of the system's (janhq/jan#9587).
  - Stop sequences and JSON response formats reach OpenAI Responses, Gemini and Anthropic models (janhq/jan#9783). The local server's Anthropic endpoint reports real token usage when the model streams (janhq/jan#9812).
  - When one file of a multi-file download fails, the others stop instead of downloading on; what they fetched is kept for resuming (janhq/jan#9782).
  - An MCP tool call no longer holds up every other MCP call while it runs (janhq/jan#9784), and Stop or a timeout tells the MCP server to stop working on it (janhq/jan#9816).
  - Quitting while a model is busy and no window is open finishes after 30 seconds instead of never (janhq/jan#9717).
  - The `july` updater refuses an update whose manifest gives no SHA-256 (janhq/jan#9750).
  - The tray menu says "Open July".
- The `july` CLI's MCP client reports its real version to MCP servers instead of a fixed 0.0.1.

## 0.0.1

July's first release: a pre-release, unsigned on macOS and Windows. On macOS, local models run on Apple Silicon only.

### Continuous integration

- Removed the workflows that published to Menlo's infrastructure, posted to Discord, injected analytics keys, signed with Menlo's Apple and Azure credentials, or ran on Menlo's self-hosted runners.
- Unsigned test builds for macOS, Windows and Linux, uploaded as workflow artifacts only, with the in-app updater turned off.
- All Rust code is formatted with `cargo fmt`, and Rust Check fails on unformatted code (`make check-fmt-rust`; `make fmt-rust` fixes it).
- The e2e suite runs on Linux and macOS on its schedule; Windows runs on demand. Its migration scenario is removed: it tested the upgrade of a Jan 0.8.3 profile, which July never reads.
- The e2e specs no longer wait for the analytics consent panel, which July removed. Route files name their route as a string literal, so the TanStack route generator runs again instead of failing on every build.

### Dependencies

- Security upgrades for the open Dependabot alerts that have a fix: `tar` 8 (also through `node-gyp` 13), `vitest` 4, `zod` 4 everywhere (TanStack Router 1.17x, rolldown 1.5), `i18next` 26 with `react-i18next` 17, `katex` 0.18, `glob` 15, `minimatch` 11, `typescript-eslint` 8.76 and `eslint` 9.39. `cpx`, an unused `rimraf` 3 and the unused `istanbul-*` packages are removed, which also removes the old `braces` and `decode-uri-component`.
- Rolldown 1.x no longer writes `"use strict"` into IIFE bundles. The worker prelude and the sample extension now ask for it, since SES refuses to start in sloppy mode.
- Dependabot no longer proposes updates to the Tauri crates or the `@tauri-apps/*` packages, which have to move together and are updated by hand.
- An extension's worker refuses to start if its bundle declares a global `harden`. From `ses` 2.4 on, lockdown takes such a function for its own and would freeze nothing with it; `ses` 2.3 failed on its own.
- The web build no longer includes Node polyfills. Only an unused helper needed `path`, and the polyfill package brought in `crypto-browserify` and `elliptic`, which had an open alert with no fix.

### Engine

- llama.cpp moves from b12359 to b13264, which adds support for Qwen4 models. The move includes upstream Jan's unmerged fixes for b12649 (commit `9dbca80`).

### Name and branding

- The CLI is now `july` instead of `jan`: the binary, its help, its logo, its sign-in page and the names it reports over ACP, MCP and the ADK's RPC channel. Its User-Agent is `July-Agent/<version>`. The install scripts are `scripts/install-july-agent.sh` and `.ps1`, and `jan-agent.sh` is `july-agent.sh`. It still reads its config from `~/.jan`.
- Renamed the app to **July**, with the identifier `io.github.julyhq.July` (`io.github.julyhq.July.ios` on iOS), the URL scheme `july://` and the publisher "July contributors".
- July stores its data and settings in its own folders, separate from Jan's, and no longer recovers configuration from Jan's folders.
- July keeps API keys under its own name in the system keychain (`july-providers`). July builds before this shared Jan's entry (`jan-providers`), so the two apps read and overwrote each other's keys. A key July stored there is copied over the first time July needs it; Jan's entry is left alone.
- New placeholder icons.
- The About screen says July is a community fork of Jan and keeps the Menlo Research notice, and its links point to this repository.
- The Flatpak manifest uses the ID `io.github.julyhq.July`.
- The app's executable is `July` (`July.exe` on Windows), so the Dock, Activity Monitor and Task Manager name it July. Jan's was `Jan-Desktop`.
- The updater uses July's own signing key and checks this repository's releases only.
- The interface, its translations, the default assistant, the agent's identity and git author, the name July gives MCP servers and the local API server's description say July instead of Jan. Model names such as Jan V3.5 and links to Jan's documentation are unchanged.
- The contributing guides point to July's repository, issues and `master` branch, and no longer link to Jan's Discord or say that signed commits are required.
- `LICENSE` (also bundled with the app) is titled July and says July is a modified version of Jan. Menlo Research's copyright and attribution lines are unchanged.
- `autoqa`, the end-to-end runner, installs, starts and removes July instead of Jan. Its cleanup scripts only touch July's app and data folders, and refuse to run outside CI unless `AUTOQA_ALLOW_CLEANUP=1` is set.

### Import from Jan

- July can import from Jan: conversations, settings and providers, API keys, and local models, each optional. To offer it, setup and Settings > General look for Jan's data folder and count what's in it, without opening the keychain; nothing is copied until you start an import.
- Models can come over three ways: hard links (no extra space, Jan unchanged, same disk only), copies (any disk, twice the space), or a shared folder you choose (no extra space, any disk; Jan's model settings are pointed at it, with backups kept).
- Imported settings leave out update checks, Jan-only entries and providers hosted by Jan. MCP servers come over switched off.

### Privacy

- The CLI install scripts and the ADKs' runtime installers no longer download Jan's builds from `delta.jan.ai`. The scripts build `july` from source, and the installers download only from a manifest you name.
- Model downloads go straight to Hugging Face. Jan routed them through its own mirror (`apps.jan.ai`), with a session ID and your Hugging Face token.
- Update checks carry no install or session ID, and are no longer signed with a key built into the app.
- The `jan` CLI no longer contacts Jan's servers (`apps-nightly.jan.ai`, `delta.jan.ai`) and no longer keeps an install ID in `~/.jan/cli_telemetry.json`. It checks for its own updates only if a build sets an update manifest URL, and July's builds don't yet.
- PostHog analytics are removed: the code, the consent prompt and setup page, the Privacy settings page, and the PostHog hosts in the content security policy.
- The web build can no longer inject Google Analytics. Jan's build added Google's tag script to the page when `GA_MEASUREMENT_ID` was set.
- Web search results, citations and providers show local icons. Jan fetched favicons from Google for each host.
- Requests to OpenRouter name July as the app, not Jan.
- Automatic update checks are off until you turn them on in Settings. Jan checked at launch and every hour.
- First-run setup downloads nothing, and fetches no model suggestion, until you start it. Jan fetched its embedding model and its latest model's details at launch.
- The update notice shows the release notes that come with the update check. Jan fetched its own GitHub releases for them at every launch.
