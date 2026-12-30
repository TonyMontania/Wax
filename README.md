<div align="center">

<img src="icons/icon.png" width="96" alt="Wax logo">

# Wax

**Your own music, in the Spotify you remember.**

The classic 2015–2017 Spotify desktop look · for the files on your computer · no streaming, no account

[![Download](https://img.shields.io/badge/Download-latest%20release-1db954?style=for-the-badge)](https://github.com/TonyMontania/Wax/releases/latest)

[![Latest release](https://img.shields.io/github/v/release/TonyMontania/Wax?color=1db954&label=release)](https://github.com/TonyMontania/Wax/releases/latest)
[![Release date](https://img.shields.io/github/release-date/TonyMontania/Wax?color=1db954&label=released)](https://github.com/TonyMontania/Wax/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/TonyMontania/Wax/total?color=1db954)](https://github.com/TonyMontania/Wax/releases)
[![Build](https://github.com/TonyMontania/Wax/actions/workflows/build.yml/badge.svg)](https://github.com/TonyMontania/Wax/actions/workflows/build.yml)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-1db954)](LICENSE)

![Platform: Windows · macOS · Linux](https://img.shields.io/badge/platform-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-informational)
![Local-first](https://img.shields.io/badge/local--first-no%20account%20%C2%B7%20no%20telemetry-success)
[![Built with Tauri](https://img.shields.io/badge/built%20with-Tauri%202%20%2B%20Rust-24C8DB?logo=tauri&logoColor=white)](https://tauri.app/)
[![GitHub stars](https://img.shields.io/github/stars/TonyMontania/Wax?style=social)](https://github.com/TonyMontania/Wax/stargazers)

</div>

- **The old Spotify, for your files** — Browse, Radio, Your Music, artist pages with Popular and Related Artists, the lyrics column.
- **Sounds right** — its own Rust audio engine: gapless, crossfade, ReplayGain, 10-band EQ, AutoEQ for your headphones, WASAPI exclusive mode.
- **Takes care of your library** — tags, covers, synced lyrics, duplicates, organizing files, CUE sheets, Last.fm.
- **Yours, offline** — no accounts, no cloud, no telemetry. Your library stays in your folders; Wax keeps a few JSON files you own.

<p align="center">
  <img width="1280" alt="Wax — Browse: recently played and recently added albums" src="docs/screenshots/browse.webp" />
</p>

## Contents

- [Install](#install)
- [See it in action](#see-it-in-action)
- [Why Wax?](#why-wax)
- [Features](#features)
- [Listen Together](#listen-together)
- [Your music folder](#your-music-folder)
- [Online services](#online-services)
- [Storage](#storage)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Privacy](#privacy)
- [Credits](#credits)
- [License](#license)

## Install

| OS | Quickest way |
| --- | --- |
| **Windows** | [`-setup.exe` installer](https://github.com/TonyMontania/Wax/releases/latest) — or the portable `.zip` |
| **macOS** | [`.dmg`](https://github.com/TonyMontania/Wax/releases/latest) — one build for Apple Silicon and Intel |
| **Linux** | [`.AppImage`](https://github.com/TonyMontania/Wax/releases/latest), `.deb` or `.rpm` |

Builds are unsigned, so Windows SmartScreen and macOS Gatekeeper show a one-time warning on first launch. Details for every package are below.

<details>
<summary><b>Windows — all packages</b></summary>

| Package | File | Command | Notes |
| --- | --- | --- | --- |
| **Installer** | `Wax_<version>_x64-setup.exe` | double-click | For your user (no admin) or for everyone, in any folder or drive. Recommended. |
| **Portable ZIP** | `Wax-portable-<version>-win64.zip` | extract, run `Wax.exe` | Anywhere: a folder, another drive, a USB stick. Windows 10 21H2+ and Windows 11 already have WebView2; on older builds install the [Evergreen runtime](https://developer.microsoft.com/microsoft-edge/webview2/) once. |

Data lives under `%APPDATA%\Wax\` (the portable build keeps it in `data\` next to `Wax.exe`).

</details>

<details>
<summary><b>macOS — all packages</b></summary>

| Package | File | Command | Notes |
| --- | --- | --- | --- |
| **DMG** | `Wax_<version>_universal.dmg` | drag to Applications | Universal: M1 / M2 / M3 / M4 and Intel Macs. macOS 10.15+. |

First launch on macOS 14 Sonoma or earlier: right-click **Open** → **Open**. On macOS 15 Sequoia the right-click bypass is gone, so run once from the Terminal:

```bash
xattr -cr /Applications/Wax.app
open /Applications/Wax.app
```

The `xattr -cr` clears the quarantine flag Gatekeeper set on the download.

Data lives under `~/Library/Application Support/Wax/`.

</details>

<details>
<summary><b>Linux — all packages</b></summary>

| Package | File | Command | Notes |
| --- | --- | --- | --- |
| **AppImage** | `Wax_<version>_amd64.AppImage` | `chmod +x Wax_<version>_amd64.AppImage && ./Wax_<version>_amd64.AppImage` | Universal, updates itself. Debian / Ubuntu 22.04+ need `libfuse2` (`sudo apt install libfuse2`). No FUSE? Run with `--appimage-extract-and-run`. |
| **Debian package** | `Wax_<version>_amd64.deb` | `sudo apt install ./Wax_<version>_amd64.deb` | Debian, Ubuntu, Mint, Pop!_OS, elementary. |
| **RPM package** | `Wax-<version>-1.x86_64.rpm` | `sudo dnf install ./Wax-<version>-1.x86_64.rpm` | Fedora, RHEL, Rocky, Alma, openSUSE. |

Data lives under `~/.local/share/wax/`.

</details>

**Updates** — Settings → About checks GitHub Releases (and once a day on its own) and installs the new version in the same place Wax is: the portable folder, the install folder, `Wax.app` or the AppImage. `.deb` / `.rpm` updates are handed to your system's installer.

Building from source? See [CONTRIBUTING.md → Running locally](CONTRIBUTING.md#running-locally).

## See it in action

<img width="1919" alt="Wax — Artist page with Popular songs from Last.fm" src="docs/screenshots/artist.webp" />

*Artist page — the artist's photo, Popular songs ranked by Last.fm, Related Artists and About tabs, and every album below.*

<img width="1919" alt="Wax — Full-screen Now Playing with synced lyrics and volume" src="docs/screenshots/now-playing.webp" />

*Full-screen Now Playing (F11) — big cover, a background tinted by the album art and synced lyrics that follow the song.*

## Why Wax?

| | Streaming apps | Classic local players | **Wax** |
| --- | :---: | :---: | :---: |
| Plays the files you own (FLAC, MP3, CUE…) | — | ✓ | ✓ |
| The classic Spotify look and flow | ✓ | — | ✓ |
| Artist pages: Popular, Related Artists, bio | ✓ | Rarely | ✓ (Last.fm) |
| Synced lyrics | ✓ | Plugins | ✓ (LRCLIB, .lrc) |
| Gapless, ReplayGain, EQ, exclusive mode | Partly | ✓ | ✓ |
| Fixes your tags, covers and folders | — | Varies | ✓ |
| Works offline, no account | — | ✓ | ✓ |
| Free and open source | — | Varies | ✓ |

## Features

<table>
<tr>
<td width="33%" valign="top">

**Listen**

- **Own audio engine** in Rust (symphonia): MP3, FLAC, OGG, M4A/AAC, ALAC, WAV, AIFF, OPUS
- **Gapless** playback (encoder silence trimmed) and **crossfade** 0–12 s, skipped inside live / concept albums
- **ReplayGain** from tags or Wax's own **EBU R128** analysis (track / album), preamp, clipping protection
- **10-band equalizer** with presets, **AutoEQ** for ~9,000 headphones, **crossfeed**
- **Output device** picker and **WASAPI exclusive mode**
- High-quality resampling and a 3 s decode buffer: no stutter, no harsh highs
- **CUE sheets** — one-file albums split into sample-exact, gapless tracks
- **Synced lyrics** column (LRCGET `.lrc`, embedded, LRCLIB) and **full-screen Now Playing** (F11) — cover and artist photo in turn, its own volume
- **On your Android phone** — an app that plays your computer's library at home or away, and downloads songs to listen offline; no accounts (Settings → General → Wax on your phone)
- **Play on Chromecast and DLNA** TVs and speakers
- **Playback speed** with the same pitch, **visualizer**, waveform seek bar
- **Auto DJ**, song and artist **Radio**, **sleep timer**, mini player

</td>
<td width="33%" valign="top">

**Your library**

- **Artists = your artist folders** — guests never clutter the list
- **Browse, Albums, Songs, Genres, Folders**, Recently Played, Favorites, **ratings** — filter and sort every list; albums split by disc
- **Smart playlists** and **search with filters** (`year:1990-1999`, `rating:>=4`…)
- **Playlists** with folders, images, descriptions, drag & drop, M3U import / export
- **Import Spotify playlists** (Exportify CSV) — rebuilt with your files
- **Full tag editor**, **album info online** (MusicBrainz, Deezer, Apple Music, Discogs), **lyrics sync**, **tags from file names**, **fix capitalization**, **credits**
- **Covers & artist photos** — local, Deezer, or pick your own; embed in bulk
- **Organize files** with saved patterns — and **undo**
- **Library check** — missing covers, lyrics, years, track numbers, genres, ReplayGain, with one-click fixes
- **Duplicates** — keeps the best copy, moves the rest to the Recycle Bin
- **Reduce size** — high-resolution FLAC to CD quality, about half the space
- **Backups** of your playlists, plays and settings, every week
- **Copy or sync to a USB stick / SD card**, optionally converting to MP3
- **Import from iTunes and MusicBee**
- New music is picked up as soon as you copy it

</td>
<td width="33%" valign="top">

**Discover & desktop**

- **Last.fm** — scrobbling, Popular songs, Related Artists, bios, album notes, tags as genres, ♥ ↔ Loved tracks, import your history
- **ListenBrainz** scrobbling (queued when offline)
- **New Releases** from your artists you don't own yet — matched to *your* artist, not a namesake
- **Listen Together** — host a session and friends hear it in sync, from Wax or any web browser; they can add songs from your library or send their own; lighter MP3 mode, IPv6; direct connection, no outside service
- **Your Stats** and a yearly **Wrapped**
- **Search inside lyrics**
- **Media keys**, Windows media panel, taskbar ⏮ ⏯ ⏭ buttons
- **Tray**, **global shortcuts**, song-change notification, mini player with volume, a sidebar that folds to its icons
- **Discord** "Listening to" status
- **Start with Windows** (or macOS / Linux login), Start-menu shortcut
- **English and Spanish**, **8 accent colors**, command palette (Ctrl+K), zoom
- **In-app updater** — installs where Wax lives
- **Portable or installed**, your choice

</td>
</tr>
</table>

## Listen Together

Listen to the same music at the same moment with friends: one person hosts and plays songs from their own library, everyone who joins hears them in sync.

1. **Host:** sidebar → **Listen Together** → **Start session**. Wax shows the invite codes:
   - **Same Wi-Fi or network** — for people next to you.
   - **Anywhere else** — Wax asks your router to open the way (UPnP). If it can't, forward **port 47800 (TCP)** to your computer in the router's settings. Some internet providers share one address among many customers (CGNAT): then this code can't work, but…
   - **Anywhere else, over IPv6** — appears when your connection has IPv6, which often works where the other one doesn't.
2. **Guests with Wax:** **Listen Together** → paste the code → **Join**. They can add songs from your library (if you allow it) and send songs from their own — right-click a song → *Add to …'s session*, or search under *Play one of your songs*.
3. **Guests without Wax:** copy the link (🔗 next to a code) and open it in any browser, on a computer or a phone.

Good to know:

- **Upload speed matters:** each guest receives the songs from your computer. With a slow upload or many guests, choose **Lighter (MP3 320 kbps)**: lossless files travel about 3 times smaller.
- **Songs guests send** play for everyone, then are deleted when the session ends. They don't count in your stats or scrobbles.
- The first time, your system may ask whether Wax can use the network: allow it.

## Your music folder

Wax expects this layout inside each music folder you add:

```
Music/
  Artist/
    Album or EP/
      01 - Song.flac
      cover.jpg          ← optional (or embedded in the files)
    Singles/             ← loose singles work too
      Song.mp3
  Another Artist/
    …/Album.flac + Album.cue   ← one-file albums with a CUE sheet
```

- **Artists** are the artist folders: every song belongs to its folder's artist, whatever the tags say; "feat." guests and collaborations link to existing artists but never create new ones.
- **Artist photos**: `artist.jpg` / `folder.jpg` in the artist's folder, otherwise Deezer — or choose one (right-click the artist).
- **Lyrics**: `Song.lrc` / `Song.txt` next to the file (what [LRCGET](https://github.com/tranxuanthang/lrcget) downloads), embedded lyrics, or LRCLIB.

## Online services

Everything online is optional. Keys (only for the services that need them) go in **Settings**.

| Service | What it's for | Auth |
| --- | --- | --- |
| [Deezer](https://www.deezer.com/) | Missing album covers, artist photos, cover picker, New Releases | No key |
| [MusicBrainz](https://musicbrainz.org/) | Fill in album tags (titles, artists, numbers, year, genres), song credits | No key |
| Apple Music, Deezer | English names of Japanese, Chinese and Korean songs (off by default) | No key |
| [Wikipedia](https://www.wikipedia.org/), Deezer, Apple Music | Album pages: description, release date, label | No key |
| [LRCLIB](https://lrclib.net/) | Lyrics, synced when available | No key |
| [Last.fm](https://www.last.fm/) | Scrobbling, Popular songs, Related Artists, bios, tags, Loved tracks, history import | Free API key (step-by-step guide inside Wax) |
| [ListenBrainz](https://listenbrainz.org/) | Scrobbling | User token |
| [AutoEQ](https://github.com/jaakkopasanen/AutoEq) | Headphone correction profiles | No key |
| [Discord](https://discord.com/developers/applications) | "Listening to" status | Your own application ID (guide inside Wax) |
| [GitHub Releases](https://github.com/TonyMontania/Wax/releases) | Update check | No key |

## Storage

Your music is never moved or changed unless you ask (tag editing, organizing, embedding). Wax's own data lives in the OS's app data folder — or in `data/` next to the program for the portable build:

```
state.json            ← folders, playlists, favorites, ratings, settings, EQ, shortcuts
library.json          ← library cache: rescans only re-read files that changed
history.jsonl         ← every play (Your Stats, Wrapped)
loudness.json         ← R128 loudness analysis
scrobble_queue.json   ← plays waiting to be sent while offline
covers/               ← "Architects - Machine - Single.jpg" (+ " (large)"), index.json
artists/              ← "Currents.jpg" … (images you choose replace the ones found)
playlists/            ← playlist images
lyrics/               ← "Architects - Machine.json": LRCLIB answers
lastfm/  cache/       ← Last.fm, Deezer, MusicBrainz and AutoEQ answers, named after what they're about
```

Settings → About opens the program folder and the data folder. Settings → Library saves and restores a backup of it (also every week, in `Wax backups/` next to the data folder).

## Keyboard shortcuts

- **Space** — play / pause
- **Ctrl+← / →** — previous / next · **Ctrl+↑ / ↓** — volume
- **Ctrl+F** — filter the current list / search
- **Ctrl+A**, **Shift / Ctrl+click** — select several songs
- **Alt+← / →** — back / forward
- **F11** — full-screen Now Playing · **Esc** — close it
- **Right-click** — quick actions on any song, album, artist or playlist
- **Global** (work while Wax is in the background, configurable): Ctrl+Alt+P play / pause, Ctrl+Alt+← / → previous / next, Ctrl+Alt+↑ / ↓ volume, Ctrl+Alt+L favorite, Ctrl+Alt+W show Wax, Ctrl+Alt+M mini player

## Privacy

- **No accounts, no telemetry, no analytics.** Nothing is sent home.
- **Outbound requests only for the services above** — and each can be turned off in Settings. The update check against GitHub Releases runs once a day (can be turned off too).
- **Listen Together** connects the computers directly, with no server in between. Guests can only get the song playing and the ones queued (search shows names, never your file paths). The key inside a code never travels over the network: Wax guests sign each request with it, so someone watching the network can't join. The web link has a separate key that can listen and ask for songs, nothing more. Whoever keeps guessing keys is blocked for 10 minutes, and codes stop working when the session ends. Songs travel without encryption, as on any local music share.
- **Keys and tokens** you paste (Last.fm, ListenBrainz, Discord) live in `state.json` on your disk and are only sent to that service.

## Credits

- Audio: [symphonia](https://github.com/pdeljanov/Symphonia), [rodio](https://github.com/RustAudio/rodio) / [cpal](https://github.com/RustAudio/cpal), [rubato](https://github.com/HEnquist/rubato), [wasapi](https://github.com/HEnquist/wasapi-rs), [ebur128](https://github.com/sdroege/ebur128), [LAME](https://lame.sourceforge.io/) for MP3 conversion
- Tags: [lofty](https://github.com/Serial-ATA/lofty-rs) · App: [Tauri](https://tauri.app/)
- Headphone profiles: [AutoEQ](https://github.com/jaakkopasanen/AutoEq) by Jaakko Pasanen · Lyrics: [LRCLIB](https://lrclib.net/)
- The look is a tribute to the 2015–2017 Spotify desktop app. Wax isn't affiliated with Spotify.

## License

[GPL-3.0](LICENSE) — free to use, study, share and modify; modified versions you distribute stay open source too. The program includes LAME (LGPL).

---

<div align="center">

**If Wax is useful to you, a ⭐ on the repo helps other people find it.**

</div>

- Bugs / feature requests → [issues](https://github.com/TonyMontania/Wax/issues)
- Building from source / contributing → [CONTRIBUTING.md](CONTRIBUTING.md)
- Changelog → [releases page](https://github.com/TonyMontania/Wax/releases)
