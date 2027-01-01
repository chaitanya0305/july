# July

July is an open-source, local-first desktop app for running large language models on your own computer with full control and privacy, and optional connections to cloud providers.

July is one product: the desktop app. The `july` command and the local API server are part of the same project and share the app's code. Jan's other projects, such as jan-next, are not part of July.

**July is a community fork of [Jan](https://github.com/janhq/jan).** Jan was created by [Menlo Research](https://menlo.ai). Its repository has had no maintainer activity since 18 November 2026, so July continues it from Jan's last commit ([`49a84bd`](https://github.com/julyhq/july/commit/49a84bdeaebdfc0f36c00f252eb638f516a48432)), with Jan's full history and original authors kept. July is not affiliated with or endorsed by Menlo Research or the Jan project.

> **Status: early.** July has pre-releases for macOS, Windows and Linux, and is [looking for maintainers](#project). Expect rough edges, and please [report them](https://github.com/julyhq/july/issues).

## Download

Get the latest build from the [releases page](https://github.com/julyhq/july/releases):

- **macOS** (Apple Silicon): `.dmg`
- **Windows** (x64): `.exe` installer
- **Linux** (x64): `.AppImage`, `.deb`, or `.flatpak` (not self-updating)

The `.flatpak` can't run agent shell commands yet. Use the `.deb` or `.AppImage` if you need them.

The macOS and Windows builds so far are **not code-signed**. Check your download against the `SHA256SUMS` file on the release before you open it.

- **Windows**: SmartScreen warns before installing.
- **macOS**: macOS refuses to open July. If System Settings > Privacy & Security offers to open it anyway, use that. If macOS says July is damaged instead, there is no such button. Once the checksum matches, move July to Applications and remove the download mark, which turns off macOS's check for this one app:

  ```bash
  xattr -dr com.apple.quarantine /Applications/July.app
  ```

## What it does

- **Local models**: download and run open models (Llama, Gemma, Qwen and others) from Hugging Face, using a bundled [llama.cpp](https://github.com/ggml-org/llama.cpp) engine
- **Cloud providers, if you want them**: connect to OpenAI, Anthropic, Mistral, Groq and others with your own API keys
- **Assistants**: create assistants with their own instructions for writing, coding and other tasks
- **OpenAI-compatible API**: a local server at `localhost:1337` for other tools
- **Model Context Protocol**: MCP tools and an agent mode

## What's different from Jan

July's first goals:

1. **Keep llama.cpp current**, so new open models load within days of llama.cpp supporting them. July's first release added Qwen4 support.
2. **Nothing leaves your computer unless you start it or opt in.** Jan's builds contact some of Menlo's servers by default, such as a Hugging Face download proxy and an update check. July has removed those defaults, and [PRIVACY.md](PRIVACY.md) lists every network destination July uses.
3. **Governance that survives people leaving.** At least three maintainers, reviewed changes, and an update-signing key held jointly. See [GOVERNANCE.md](GOVERNANCE.md).

### July and Jan side by side

July has its own app name, identifier (`io.github.julyhq.July`) and data folder, so it can be installed next to Jan.

**Import from Jan** can bring over your conversations, settings and providers, API keys and local models, each one optional. It's offered during setup and in Settings > General. To offer it, July looks for Jan's data folder and counts what's in it; nothing is copied until you start an import. Your Jan install is left as it is, unless you choose to keep models in a folder both apps share, which points Jan's model settings at that folder.

## Build from source

### Prerequisites

- Node.js 20 or later (for example via [nvm](https://github.com/nvm-sh/nvm))
- Yarn 4.5.3, through Corepack: `corepack enable`
- Rust via [rustup](https://rustup.rs/); the version is pinned in `rust-toolchain.toml` and installed automatically
- Make, CMake and Ninja
- macOS on Apple Silicon: Xcode command-line tools and the Metal toolchain (`xcodebuild -downloadComponent MetalToolchain`)

### Build and run

```bash
git clone https://github.com/julyhq/july
cd july
make dev
```

`make dev` installs dependencies, builds the core packages and the llama.cpp engine, and launches the app. The first engine build takes a while; later builds reuse its cache.

Other targets:

- `make build`: production build
- `make test`: tests and linting
- `make clean`: delete build output and start fresh

### Building on Windows

Run `make dev` from **Git Bash** (installed with Git for Windows). Make runs its recipes through `sh`, so a plain `cmd.exe` won't work.

You need these installed and on `PATH`:

- Visual Studio 2022 Build Tools (MSVC x64 workload and Windows SDK)
- LLVM (for `clang-cl`)
- Ninja
- CMake
- CUDA Toolkit, only for `JAN_ENGINE_VARIANT=cuda12` or `cuda13` builds

Pick an engine variant with `JAN_ENGINE_VARIANT` (`cpu`, `vulkan`, `metal`, `cuda12`, `cuda13`, `hip`/`rocm`, joined by `-`), for example:

```bash
make dev JAN_ENGINE_VARIANT=cuda13
```

If the CUDA build fails with `nvcc fatal : Could not open output file`, the build path has passed Windows' 260-character limit. Set `JAN_ENGINE_BUILD_DIR` to a short path such as `C:\jb`, or move the checkout closer to the drive root.

## System requirements

- **macOS** 13.6 or later, on Apple Silicon (M1 or later). About 8 GB of RAM for 3B models, 16 GB for 7B, 32 GB for 13B.
- **Windows** 10 or later, with GPU support for NVIDIA, AMD and Intel Arc
- **Linux**: most distributions, with GPU acceleration available

## Project

- **Bugs and feature requests**: [GitHub Issues](https://github.com/julyhq/july/issues)
- **Security issues**: please report them privately through [GitHub's private vulnerability reporting](https://github.com/julyhq/july/security/advisories/new), not in a public issue
- **Contributing**: see [CONTRIBUTING.md](CONTRIBUTING.md). We're looking for maintainers, especially people who know Tauri, Rust, React/TypeScript, llama.cpp builds or release engineering, and people with an Apple Developer account or a Windows code-signing certificate who are willing to sign releases.
- **Changes since Jan**: see [CHANGES.md](CHANGES.md)

Much of [Jan's documentation](https://jan.ai/docs) still applies to July.

## License and attribution

July is licensed under the [Apache License 2.0](LICENSE), the same licence as Jan.

This product includes software developed by Menlo Research (https://menlo.ai). "Jan" is the name of Menlo Research's project; July uses it only to describe where it comes from.

Built on [llama.cpp](https://github.com/ggml-org/llama.cpp), [Tauri](https://tauri.app/) and [Scalar](https://github.com/scalar/scalar), among many other open-source projects.
