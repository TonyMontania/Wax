# Releasing Wax

Releases are made by hand from the maintainer's account. CI only builds.

## 1. Version

The version lives in one place: `version` in `Cargo.toml`. The in-app updater only offers a
release whose number is higher than the installed one, so every release needs a new number.
Add what changed to `CHANGELOG.md` (what users see, not internals).

The phone app goes inside Wax (`android/Wax.apk`), and its version is the same one. After changing
the number, or anything in `android/`, build it on the maintainer's computer and commit it:

```bash
cd android && ./gradlew assembleRelease testDebugUnitTest
cp app/build/outputs/apk/release/app-release.apk Wax.apk
```

It has to be signed with the same key every time (`~/.android/debug.keystore`: keep a copy). With
another one, phones refuse the update until the app is uninstalled.

## 2. Build

Run the **Build** workflow (Actions → Build → Run workflow). It makes, for each system, the files
below and opens each app for 15 seconds as a smoke test:

| Artifact | Files |
| --- | --- |
| `wax-Windows-x64` | `Wax_<v>_amd64-setup.exe`, `Wax-portable-<v>-win-amd64.zip` |
| `wax-Windows-arm64` | `Wax_<v>_arm64-setup.exe`, `Wax-portable-<v>-win-arm64.zip` |
| `wax-macOS-universal` | `Wax_<v>_universal.dmg`, `Wax_<v>_universal.app.tar.gz` |
| `wax-Linux-x64` | `Wax_<v>_amd64.AppImage`, `Wax_<v>_amd64.deb`, `Wax-<v>-1.amd64.rpm` |
| `wax-Linux-arm64` | `Wax_<v>_arm64.AppImage`, `Wax_<v>_arm64.deb`, `Wax-<v>-1.arm64.rpm` |

**Keep these names.** The processor is always `amd64` or `arm64`: GitHub lists a release's files
alphabetically and Wax 1.0.0's updater takes the first file that fits its kind of install
without looking at the processor, so the x64 file has to come first (`amd64` < `arm64`).

Windows builds are unsigned for now; if signing is ever set up (below), use the `…-signed` artifacts.

## 3. Publish

Upload only the 12 files above — nothing else. The in-app updater checks each download against
the SHA-256 GitHub publishes for every release file (it shows in the release's file list), and
won't install a file without one.

```bash
gh release create v<version> release/* --draft --title "Wax <version>" --notes-file notes.md
```

Check the draft (12 files, each digest matching the local file's SHA-256), then publish it:

```bash
gh release edit v<version> --draft=false --latest
```

Commits and releases carry only the maintainer's name.

## Windows code signing (optional, not set up)

Unsigned Windows builds show a SmartScreen warning. [SignPath Foundation](https://signpath.org)
signs open-source projects for free:

1. Apply at signpath.org with the repository link.
2. Once accepted, create in SignPath a project `wax`, a signing policy `release-signing` and an
   artifact configuration `windows` that signs the `*-setup.exe` and the `Wax.exe` inside the
   portable `.zip`.
3. In GitHub → Settings → Secrets and variables → Actions, add the variable
   `SIGNPATH_ORGANIZATION_ID` and the secret `SIGNPATH_API_TOKEN`.

From then on the Build workflow sends the Windows files to SignPath and keeps the signed ones as
`wax-Windows-x64-signed` and `wax-Windows-arm64-signed`.
