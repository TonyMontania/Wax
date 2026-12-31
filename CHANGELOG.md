# Changelog

What changed in each version of Wax, as you'd notice it in the app.

## 1.1.4

- **Wax on your phone**: an Android app with your library. It plays the songs from your computer, at home or (if you turn it on and your router allows it) away from home, without accounts or other services, and shows synced lyrics (yours or LRCLIB's), and downloads albums, playlists and songs to listen offline with their tags, cover and lyrics, as they are or as smaller MP3s. Lyrics can be searched, saved as .lrc or embedded in the file from the phone too. Settings → General → Wax on your phone, then scan the QR code
- **Backup** (Settings → Library): playlists, favorites, stars, plays, settings and images in one file, saved every week by itself and easy to restore
- **Reduce size**: right-click an album (or Settings → Library, for all of them) with high-resolution FLAC songs (24-bit or above 48 kHz) to turn them into CD quality, about half the size. They're still FLAC, with their tags, cover and lyrics; the originals go to the Recycle Bin
- **Settings use the whole window**: in columns when it's wide, with the search above the categories
- **English names** for Japanese, Chinese and Korean songs and albums, when they have an official one (Settings → General). Only on screen, here and on your phone: files, tags and lyrics keep the original, and searching finds both
- **Album pages say more**: a description (Last.fm or Wikipedia), release date, label, genres and format
- **Settings in categories**: General, Library, Playback, Sound, Lyrics and images, Shortcuts, Accounts and About, with a search box that looks in all of them
- **Shorter right-click menus**: songs, albums, playlists and the app menu group their actions (Go to, Tags, Lyrics, File…); nothing was removed
- **Large lyrics**: a button in the lyrics panel makes them fill the main area, over the blurred cover, and back to the side. Wax remembers which one you use
- **Play next** (right-click a song, album, playlist or folder): right after what's playing, before the queue
- **Songs already in a playlist**: Wax tells you and lets you skip them or add them anyway
- **Keep a song out of radio and Auto DJ**: the button next to the heart, or right-click. It still plays from its album and your playlists; search `is:disliked` to see them
- **Random album** in Albums
- **Albums and playlists** have their cover, blurred, behind the whole page
- **A new logo**: a drop of green wax with a record's grooves pressed in
- **A full tag editor**, like Mp3tag: every field (composer, comment, label, ISRC, BPM, credits, sorting…), the files' own extra fields, the embedded cover (replace or remove), the format and quality of each file, and a table to edit each song on its own. Several songs at once keep each one's value where they differ. Actions: number the tracks, replace text (also with regular expressions), fix capitalization, tags from file names, **rename files from their tags**, MusicBrainz
- **Sync lyrics**, like LRCGET: play the song and press Enter as each line starts; nudge times, edit, add or remove lines, then save the `.lrc` (the song's own `.lrc` is rewritten where it is) and embed it if you want. From the lyrics panel or right-click a song → Sync lyrics
- **No more "Various Artists"**: an album with guests shows the artist of its folder
- **Smart playlists**: a playlist that fills itself from a rule (genre, years, stars, plays, date added, length, format…), with an order and a size; they follow your library as it changes. Make one from the sidebar (right-click → New smart playlist), from a preset (Most played, Recently added, Top rated, Never played…) or from a search
- **Album info from several sources**: "Find album info online" (album menu, tag editor and library check) asks MusicBrainz, Deezer and Apple Music at once, plus Discogs with a personal token (Settings → Accounts), and lists what each found. When MusicBrainz is busy, the others answer
- **Fallbacks everywhere**: credits come from MusicBrainz, else Discogs, else Deezer; album covers from Deezer, else Apple Music; artist photos from Deezer, else Discogs; new releases from Deezer, else Apple Music. MusicBrainz answers are kept for 30 days, and a busy server is asked again with growing pauses
- **Spanish interface** (Settings → General → Language): menus, views, settings, dialogs and messages. Wax starts in Spanish when the system is in Spanish. Song, album and artist names are never translated
- **Play on a TV or speaker**: Chromecast (Google TV, Nest speakers) and DLNA / UPnP devices (smart TVs, AV receivers, Sonos and many wireless speakers). The button next to the speed one lists what's on your network; the player controls, seeking and volume then drive the device. Formats it may not play are sent as MP3
- **Sync a device**: keep a phone, an SD card or a USB stick up to date with chosen playlists, your Favorites or the whole library. Each sync copies only what's new or changed (optionally converted to MP3), writes the playlists, and removes what Wax put there before and you unselected; other files are never touched
- **Import from iTunes or MusicBee**: play counts, stars, loved songs and playlists from their library XML, matched to your files by path, or by artist and title if the music moved (menu → Import from iTunes or MusicBee, or Settings → Library)
- **Visualizer**: the spectrum of what's playing, in the cover's color, in the full-screen Now playing (its button next to the lyrics one)
- **Smart crossfade**: crossfades start where the music ends, not after the silence at the end of a song (each song is analyzed the first time it plays)
- **Tempo and key**: Settings → Playback → Analyze tempo and key finds each song's BPM and key (with its Camelot code, for mixing). Show them as columns in Songs, sort by them, and search with `bpm:120-130` or `key:8A`
- **Waveform seek bar** (Settings → Playback): the seek bar takes the shape of the song
- **Signal path**: the playing song shows its quality under the artist (FLAC 24/96, MP3 320…); click it to see every step from the file to the device: decoder, sample-rate conversion, volume leveling, equalizer, crossfeed, speed, volume and output
- **Playback speed** from 0.5× to 2× with the same pitch (the 1× button in the player bar, or its mouse wheel). Long files keep their own speed, so a podcast can stay at 1.5× while music plays at 1×
- **Long files pick up where you left them**: audiobooks, podcasts and mixes over 20 minutes start where you stopped (Settings → Playback)
- **Command palette** (Ctrl+K): type to reach any page, action, song, album, artist or playlist
- **Zoom** the interface with Ctrl + / Ctrl − / Ctrl 0 or Ctrl + mouse wheel; Wax remembers it
- **On this day** in Your Stats: what you played on this date in earlier years
- Buttons with only an icon have names for screen readers, and moving with Tab shows where the focus is
- **Phone remote**: Settings → General → Phone remote, scan the QR code and control Wax from your phone's browser on the same Wi-Fi: cover, play/pause, skip, seek, volume, favorite, stars, shuffle, repeat, the queue (tap a song to jump to it) and search your library to play or queue songs. Nothing to install on the phone; the code is the key
- **Song radio**: right-click a song → Go to song radio. With a Last.fm key it plays the songs Last.fm finds similar and songs by similar artists that are in your library; without one it goes by artist, genre and era. When it runs out it keeps going
- Right-click the song in the player bar for its menu
- **Search with filters**: `year:1990-1999`, `genre:metal`, `rating:>=4`, `plays:>10`, `added:<30d`, `length:>6:00`, `format:flac`, `is:favorite`, `-artist:…` to leave out. They work in every filter box too
- **Wax picks up where you left it**: the song, the position in it, the list it was playing from and your queue come back when you open Wax again
- Settings are saved right away when you close Wax (a change made just before closing could be lost)
- **OPUS files play in Wax's own audio engine**: equalizer, AutoEQ, crossfeed, crossfade, gapless and exclusive mode work with them too
- **Ratings in your files**: stars set in MusicBee, foobar2000 or Windows show up in Wax; turn on Settings → Library → Save ratings in the files and Wax's stars go into the songs' tags too (MP3, FLAC, OGG)
- Editing an MP3's tags no longer drops what Wax doesn't use (ratings from other programs, private data) or all but the last of several genres or artists
- **Album folders right inside a music folder** (soundtracks, compilations) are one artist and one album, named after the folder, even when each song credits different people in its album-artist tag ("Written by: …")
- Fixed on macOS and Linux: copying to a folder or USB stick, organizing files, the Folders view, saving images next to the music, CUE sheets and importing M3U playlists used Windows folder separators
- Fixed: editing the tags of a FLAC whose header ends with a seek table damaged the first instant of the song

## 1.1.3

- **Albums with several discs** show each disc under its own header ("Disc 1", "Disc 2"…), which folds its songs away with a click. Albums whose discs are in folders ("Disc 1", "CD2"…) are one album now, with the cover found one folder up
- **Sort menus** in Songs, Your Favorites, Artists and every playlist (Albums already had one), next to their filter, with an arrow to reverse the order. Each playlist remembers its own; dragging songs to reorder works in the playlist's own order
- **Volume** in full-screen Now Playing and in the mini player (the mouse wheel works too) ([#6](https://github.com/TonyMontania/Wax/issues/6))
- **The sidebar folds to its icons** with the arrow at its top, for more room on smaller screens; each icon shows its name on hover ([#7](https://github.com/TonyMontania/Wax/issues/7))

## 1.1.2

- **Listen Together:** guests get the song-change notification too, and the lyrics panel shows the host's lyrics (their .lrc files, embedded or saved lyrics); if the host has none, Wax looks online as usual
- **Full-screen Now Playing shows the album cover and the artist's photo in turn**, every 20 seconds with a slow fade (the button next to Lyrics turns it off) ([#5](https://github.com/TonyMontania/Wax/issues/5))
- Full screen: a long song title no longer pushes the album line under the progress bar; titles longer than two lines are cut ([#4](https://github.com/TonyMontania/Wax/issues/4))
- Mini player: a bit taller, so the play button no longer touches the progress bar and the artist has room ([#4](https://github.com/TonyMontania/Wax/issues/4))

## 1.1.1

- **Albums can be sorted** by name, artist, year or recently added, in either direction ([#2](https://github.com/TonyMontania/Wax/issues/2))
- **Lyrics in a `Lyrics` subfolder** of the album folder are found too, and new `.lrc` files go there when the album has one ([#3](https://github.com/TonyMontania/Wax/issues/3))
- **Updates inside Wax**: a bar at the top when a new version is out; Update downloads it in a window with its progress, then **Install and restart**. If you have 1.1.0, download this version by hand once — from 1.1.1 on, Wax updates itself again
- **"Run Wax" at the end of the installer** opens Wax every time, also after installing for all users ([#1](https://github.com/TonyMontania/Wax/issues/1)); the same goes for reopening after an update

## 1.1.0

**Listen Together**
- Host a session and friends hear what you play, at the same moment — from Wax or any web browser,
  on a computer or a phone. Wax connects the computers directly, with no outside service
- Invite with a code: one for your network, one for the internet (your router opens the way by
  itself when it can), and one over IPv6 when your connection has it
- Guests can add songs from your library, or send songs from their own
- "Lighter" quality sends lossless songs as MP3 320 kbps for slow connections
- The session's key never travels over the network, and whoever keeps guessing codes is blocked

**New Releases and artist photos**
- Wax now tells your artist apart from others with the same name (Ghost the band ≠ Ghost the
  rapper): new releases and photos come from the artist whose music matches yours
- Releases filed by mistake under your artist's name on Deezer are left out
- Choosing a photo by hand shows only artists with that exact name, yours first

**Updates**
- Updates are checked against the maintainer's signature before installing
- Builds for Windows on ARM and Linux on ARM

## 1.0.0

The first release.
