# Releasing July

The rules are in [GOVERNANCE.md](GOVERNANCE.md#releases). This file is the checklist.

1. **Bump the version** in a pull request: `src-tauri/Cargo.toml`, `src-tauri/jan-cli/Cargo.toml` and `src-tauri/tauri.conf.json` must agree (`bash .github/scripts/stamp-version.sh --check`). Update both `Cargo.lock` files. Rename `## Unreleased` in `CHANGES.md` to `## X.Y.Z`; its text becomes the release notes. Add a `<release version="X.Y.Z" date="YYYY-MM-DD"/>` entry at the top of `<releases>` in `flatpak/io.github.julyhq.July.metainfo.xml`.
2. **Build the draft:** run *Release (draft)* (`release.yml`) on `master` with the version. It builds macOS, Windows and Linux unsigned, and attaches them with `SHA256SUMS` to a draft release. Nothing is published and no tag exists yet.
3. **Sign (macOS and Windows):** a signer downloads the builds from the draft, signs them on their own machine with an account they hold or are authorized to sign with (on macOS, also notarizes and staples them), replaces them in the draft, updates `SHA256SUMS`, and adds a row to `SIGNERS.md`. Without a signer, the builds stay unsigned and the notes say so. The macOS steps are [below](#signing-the-macos-build).
4. **Updater bundles:** run *Release updater bundles* (`release-updater.yml`) on `master`, with the version and the platforms to offer: `linux`, plus `macos` and `windows` only once they are signed. The job checks the platform signatures, signs the update bundles with the updater key, and attaches them with `latest.json`.
5. **Check and publish:** a second maintainer checks every file against `SHA256SUMS` and the signatures, then publishes the draft. Publishing creates the tag `vX.Y.Z` at the commit that was built. Release immutability is on: a published release can't be changed.

## Signing the macOS build

You need a Mac with Xcode's command line tools, a "Developer ID Application" certificate in your Keychain, and permission to use the account it belongs to. Read the [notes for signers](GOVERNANCE.md#notes-for-signers) first.

Once per Mac, save the notarization credentials in your Keychain. Use an App Store Connect API key made for July, and keep the `.p8` file outside this repository, readable only by you:

```bash
xcrun notarytool store-credentials july-notary --key <AuthKey_XXXX.p8> --key-id <key id> --issuer <issuer id>
```

For each release:

1. Tell the second maintainer not to publish yet, then download the draft:

   ```bash
   gh release download vX.Y.Z --repo julyhq/july --dir unsigned
   ```

2. Sign it. The script checks the `.dmg` against `SHA256SUMS`, signs the app and the programs in it, has Apple notarize the app and the `.dmg`, and writes both the `.dmg` and an updated `SHA256SUMS` to `signed`. It uploads nothing to GitHub.

   ```bash
   SIGN_IDENTITY="Developer ID Application: Name (TEAMID)" NOTARY_PROFILE=july-notary scripts/sign-macos.sh unsigned signed
   ```

3. Open the signed app and chat with a local model. When the previous release was unsigned or had another signer, also update from it with an API key saved: macOS may ask again for access to the key.
4. Replace the two files in the draft:

   ```bash
   gh release upload vX.Y.Z --repo julyhq/july --clobber signed/*
   ```

5. Correct the "Unsigned build" text at the top of the release notes, and say who signed the macOS build. Add the row to `SIGNERS.md` in a pull request, and update the macOS install steps in `README.md` once the release is out.

`bun` and `uv` keep their makers' signatures. The script stops if either one has none, because signing `bun` again without its entitlements would break it.

## Notes

- **Pre-releases and the updater:** the app's update feed is `releases/latest/download/latest.json`. GitHub's "latest" skips pre-releases, so a pre-release is never offered as an update. Installs pick up updates from the first full release on.
- **Apple Silicon only:** the macOS build is for Apple Silicon. The llama.cpp worker, `mlx-server`, `bun` and `uv` have no Intel builds, so an Intel slice would open July without local models or tools. The build job fails if anything in the app has no arm64 slice, and `latest.json` lists only `darwin-aarch64`.
