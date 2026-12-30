# Contributing to Wax

Bug reports and ideas are welcome in [issues](https://github.com/TonyMontania/Wax/issues). For code, open a pull request against `main`: the Check workflow runs formatting, lints, tests and the interface checks, and the Build workflow compiles it for Windows, macOS and Linux (x64 and ARM). Releases: see [docs/RELEASING.md](docs/RELEASING.md).

## Running locally

You need [Rust](https://rustup.rs/) (stable). On Linux, also the libraries from `.github/workflows/build.yml`:

```bash
sudo apt install libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libasound2-dev libdbus-1-dev
```

```bash
cargo run                                  # debug build
cargo build --release                      # target/release/wax(.exe)
npx @tauri-apps/cli@2 build --bundles nsis # Windows installer (deb,rpm,appimage on Linux · app,dmg on macOS)
```

The interface is plain HTML/CSS/JS in `ui/` (no build step). To work on it in a normal browser with fake data, serve the project root and open `dev/preview.html`:

```bash
python -m http.server 5174   # then http://localhost:5174/dev/preview.html
```

## Tests and checks

```bash
cargo test                                  # the audio tests use the 3-second files in tests/fixtures
cargo fmt --check
cargo clippy --all-targets -- -D warnings
npx eslint@10 ui                            # the interface scripts (eslint.config.mjs)
```

Some tests need the network or the real system, and are skipped unless asked for:

| Variable | Tests |
| --- | --- |
| `WAX_TEST_AUDIO=<folder>` | the audio tests with other files (a.flac b.mp3 c.m4a d.opus) |
| `WAX_TEST_PARTY_SERVE=1` | hosts a test tone for a while, to try the Listen Together web page by hand |
| `WAX_NET=1` | Deezer, MusicBrainz, Last.fm, AutoEQ, update check |
| `WAX_TEST_OUTPUT=1` (+ `WAX_TEST_EXCLUSIVE=1`) | opening the real audio outputs |
| `WAX_TEST_AUTOSTART=1` | "start with Windows" registry entry (added and removed) |

## Structure

| Path | What's there |
| --- | --- |
| `src/audio.rs` | Audio engine: decoding, resampling, gapless mixing, crossfade, EQ / AutoEQ, crossfeed, outputs (shared and WASAPI exclusive), R128 analysis |
| `src/player.rs` | Engine commands, loudness scan, OS media controls |
| `src/library.rs` | Incremental scan, tags, organizer, M3U, history, batch tools, copy / MP3 conversion |
| `src/covers.rs` | Album covers and artist photos (local, Deezer, chosen by hand) |
| `src/cue.rs` | CUE sheets |
| `src/lyrics.rs` | Lyrics (.lrc, tags, LRCLIB) |
| `src/tags.rs` | The tag editor's fields, saving tags without losing what Wax doesn't use, ratings |
| `src/opus.rs` | OPUS for the audio engine |
| `src/analysis.rs` | Waveform, tempo, key and where the music ends (smart crossfade) |
| `src/remote.rs`, `src/remote.html` | Phone remote: the page and its server |
| `src/backup.rs` | Backups: saving, restoring and the weekly automatic one |
| `src/shrink.rs` | Reduce size: high-resolution FLAC to CD quality |
| `src/names.rs` | Official English names of Japanese, Chinese and Korean songs (Apple Music, Deezer) |
| `src/phone.rs`, `src/phone.html` | The phone app's server: signed requests, library, songs (as they are or as MP3), covers; the page of the QR code |
| `android/` | The phone app (Kotlin + Media3; its interface is `app/src/main/assets/index.html`). Build it with `./gradlew assembleRelease`; `Wax.apk` is the built one that goes inside Wax |
| `src/cast.rs` | Playing on Chromecast and DLNA / UPnP devices: finding them, serving the song, controlling them |
| `src/albuminfo.rs` | Album info from MusicBrainz, Deezer, Apple Music and Discogs |
| `src/itunes.rs` | Reading an iTunes / MusicBee library XML |
| `src/online.rs` | MusicBrainz, Last.fm, ListenBrainz |
| `src/discover.rs` | New releases, credits, lyrics search, AutoEQ, Spotify CSV |
| `src/desktop.rs` | Tray, taskbar buttons, mini player, notifications, global shortcuts, full screen, autostart |
| `src/discord.rs` | Discord status |
| `src/updater.rs` | Updates from GitHub Releases: download with progress, checked against GitHub's SHA-256, then install |
| `src/party.rs`, `src/party.html` | Listen Together: the host's server, joining, the web listener page |
| `ui/` | Interface: `app.js` (state, views, player), `lyrics.js`, `settings.js` (also the equalizer), `files.js` (writing tags, organizer, M3U, reducing size, backups), `smart.js` (search filters, smart playlists), `radio.js`, `import.js` (iTunes / MusicBee), `sync.js` (device sync), `remote.js`, `phone.js` (the phone app's switch and QR code), `names.js` (English names), `palette.js` (command palette, zoom), `speed.js`, `cast.js`, `signal.js`, `analysis.js`, `extras.js`, `party.js`, `more.js`, `viz.js` (visualizer), `tagger.js`, `i18n.js` (Spanish: add a text to `ES` when you add one to the interface) (tag editor, lyrics sync), `engine.js` (engine bridge), `mini.html`, `osd.html`. Plain scripts sharing one scope, loaded in the order `index.html` lists them; buttons with `data-action` are registered with `addActions({...})` |
| `tests/fixtures/` | Short test tones for the audio tests |
| `packaging/` | Files that go into the portable zip |
| `dev/` | Interface preview and the icon generator (`make_icon.py`) |

## Style

- Rust: `cargo fmt` (wide lines, see `rustfmt.toml`), no clippy warnings, small focused functions, comments that explain *why*.
- UI text in English, short and plain.
