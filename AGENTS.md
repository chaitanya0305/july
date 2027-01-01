# Notes for coding agents

July is a community fork of Jan: a local-first LLM desktop app. These notes are for AI coding agents and for people new to the codebase. They cover what isn't obvious from the code. [CONTRIBUTING.md](CONTRIBUTING.md) and the per-directory `CONTRIBUTING.md` files explain the architecture.

Read [PRIVACY.md](PRIVACY.md), [SECURITY.md](SECURITY.md) and [GOVERNANCE.md](GOVERNANCE.md) before changing anything that touches the network, credentials, the updater or releases.

## Stack

- **Desktop shell**: Tauri v2, Rust backend in `src-tauri/`. Rust version pinned in `rust-toolchain.toml`.
- **UI**: React and TypeScript in `web-app/` (Vite, Zustand, TanStack Router, Vitest).
- **Core SDK and extensions**: `core/` and `extensions/`, TypeScript. Yarn 4 workspaces (`corepack enable`).
- **Tauri plugins**: `src-tauri/plugins/`, each its own crate. Several have their own `Cargo.lock`.
- **Inference**: llama.cpp is compiled in through a C++ shim in `src-tauri/plugins/tauri-plugin-llamacpp/`; it runs in a separate worker process (`jan-llama-worker`), not as a downloaded binary. MLX on Apple Silicon lives in `tauri-plugin-mlx` and `mlx-server/`.
- **CLI**: the `july` command, built from `src-tauri/jan-cli/` (same code as the app, `cli` feature). It still keeps its config in `~/.jan`.
- **E2E harness**: `e2e/`, its own Yarn project.

## Commands

| What | Command |
|---|---|
| Install dependencies | `yarn install --immutable` |
| Run the app in development | `make dev` |
| Lint, web app type check and all TypeScript tests | `make test-ts` |
| Rust tests (as CI runs them) | `make test-ci-rust` |
| CLI tests and lint | `make check-cli`, `make lint-cli` |
| Format Rust (CI checks it) | `make fmt-rust`, `make check-fmt-rust` |
| Type check the web app | `cd web-app && yarn tsc -b` |
| E2E harness unit tests | `cd e2e && yarn test:unit && yarn typecheck` |
| Regenerate icons | `yarn build:icon` |
| Full production build | `make build` |

- Rust tests need `--test-threads=1`: several tests change environment variables and the working directory.
- Running a single web-app test file directly with `vitest` fails to resolve `@janhq/core` until it has been built; `make test-ts` builds it first.
- `make build` and the first `make dev` compile llama.cpp, which takes a long time (tens of minutes on a laptop). Later builds reuse the cache.

## Pitfalls

- **Data folders and legacy config recovery.** The canonical config and data folder is `<OS data dir>/<Cargo package name>`, so the `name` in `src-tauri/Cargo.toml` decides where user data lives. Separately, on startup the app looks for a `settings.json` in a folder named after `TAURI_BUNDLE_IDENTIFIER` (`src-tauri/src/core/app/constants.rs`), copies it, and then **deletes the original**. If either value were Jan's, July would read Jan's data or take Jan's settings away from it. Never point these at Jan's names (`Jan`, `jan.ai.app`). The e2e launch guard (`e2e/launch-guard.ts`) refuses to run against real July or Jan folders. The one place July reads Jan's folders on purpose is the import from Jan (`src-tauri/src/core/jan_import/`). Detecting Jan only reads files; the import runs only when the user starts it, copies, and never deletes, except in the shared-folder model mode the user chooses. Keep it that way.
- **`actions.lock` pins every action to a commit.** The runner refuses an action whose ref doesn't resolve to the pinned commit. Don't use actions whose version refs are moving branches (for example `dtolnay/rust-toolchain@1.x`); install Rust with `rustup toolchain install`, which reads `rust-toolchain.toml`. After changing `uses:` lines, regenerate the lock and check that the Verify Lockfile workflow passes.
- **Required checks report from gate jobs.** Branch rules require `Rust Check passed` and `Linter & Test passed`. Those workflows have no path filters on pull requests; a `changes` job skips the expensive jobs instead. A workflow skipped by a path filter never reports, which would block merges, so don't add path filters to them.
- **Seven separate `Cargo.lock` files**: `src-tauri`, `src-tauri/jan-cli`, `src-tauri/utils`, and the `extensions`, `hardware`, `llamacpp` and `rag` plugins. Renaming a crate or bumping a shared dependency usually means updating several. Check with `cargo metadata --locked` against each.
- **Locale strings** in `web-app/src/locales/*/settings.json` repeat some keys at the top level and under `general`. Change both.
- **Upstream names remain** in places that are internal identifiers: the `@janhq/*` package scope, the `jan-cli` crate, `JAN_*` environment variables. They're being renamed step by step; don't rename them as a side effect of other work. User-visible text should say July.
- **No analytics.** Don't add telemetry, crash reporting or any connection that runs without the user starting it. Any new network destination must be added to `PRIVACY.md` in the same pull request.

## Updating llama.cpp

The pin lives in `src-tauri/plugins/tauri-plugin-llamacpp/build.rs`:

```rust
pub const LLAMA_CPP_TAG: &str = "b13865";
pub const LLAMA_CPP_BUILD_NUMBER: u32 = 13865;
pub const LLAMA_CPP_COMMIT: &str = "<full commit sha of the tag>";
```

1. Pick a tag from [ggml-org/llama.cpp releases](https://github.com/ggml-org/llama.cpp/releases). Get its commit with `git ls-remote https://github.com/ggml-org/llama.cpp refs/tags/<tag>`. The build checks out the tag and verifies it against the commit, because tags can move.
2. Update the three constants together.
3. Update the Flatpak manifest (`flatpak/io.github.julyhq.July.yml`): the llama.cpp git source's `tag` and `commit`, to match `build.rs`. If the manifest will be submitted to Flathub, do this by hand (see [Flathub](#flathub)).
4. Fix the shim (`shim/jan_llama_*.cpp` and `.h` in the plugin) for any llama.cpp API changes, and add any new static libraries llama.cpp starts to need to `ARCHIVES` and `ARCHIVE_DIRS` in `build.rs` (a link error naming undefined symbols is the sign; b13264 added `vendor-wuffs` for `mtmd`).
5. Build the engine (`make build-engine-dev`) and run `make check-engine-tests`.
6. Load a model the new version is meant to support in the built app, on at least Metal (macOS) or Vulkan, and chat with it. Say in the pull request which model and backend you tested.

The Engine Build workflow builds the worker on pull requests that touch the pin, the shim or the engine code.

## Dependencies that move together

Some dependencies must be updated in step. Dependabot leaves the Tauri crates and packages alone entirely (it would bump them one lockfile at a time); update these by hand in one pull request:

- the llama.cpp pin (see above) and the Flatpak manifest's `tag` and `commit`
- the lockfiles and their Flatpak source lists. After changing a lockfile, regenerate its list from the repository root:
  ```bash
  # one-time setup
  git clone https://github.com/flatpak/flatpak-builder-tools ~/flatpak-builder-tools
  pipx install ~/flatpak-builder-tools/node

  # regenerate
  pipx run ~/flatpak-builder-tools/cargo/flatpak-cargo-generator.py src-tauri/Cargo.lock -o flatpak/cargo.json
  pipx run ~/flatpak-builder-tools/cargo/flatpak-cargo-generator.py src-tauri/plugins/tauri-plugin-llamacpp/Cargo.lock -o flatpak/llama.json
  flatpak-node-generator yarn yarn.lock -o flatpak/node.json
  flatpak-node-generator yarn src-tauri/plugins/yarn.lock -o flatpak/plugins.json
  ```
- the Tauri crates (`tauri`, `tauri-build`, `tauri-plugin-*`) and their `@tauri-apps/*` npm packages

Pinned on purpose, in the root `package.json` `resolutions` (JSON has no comments, so the reasons are here):

- `@radix-ui/react-portal` stays at 1.2.3. In 1.3.0, a portal mounts in the same render as its parent instead of one render later. Because React commits children first, an overlay that opens together with its dialog (a nested dialog, a menu or popover open on mount) lands in the page, and in Radix's layer stack, before the dialog. Escape then closes the dialog too. `web-app/src/components/ui/__tests__/overlay-layer.test.tsx` fails if this comes back, for example when a Radix update asks for a newer 1.3.x the pin doesn't cover.
- `@types/react` and `@types/react-dom` are forced to one version across the workspace. When Dependabot bumps them in `web-app`, bump the `resolutions` entries to match, or the lockfile it writes won't install with `--immutable`. The same goes for `katex`.

## Pull requests

- Keep them focused and reviewable. Comments explain why, not what.
- Squash merges only. Changes to `master` need passing checks and a maintainer's approval.
- Agents never merge, release, or change repository settings on their own; a maintainer approves each of those.

## Flathub

Don't use AI tools to write or edit the Flatpak manifest if it will be submitted to Flathub. Flathub's [requirements](https://docs.flathub.org/docs/for-app-authors/requirements) don't allow it.
