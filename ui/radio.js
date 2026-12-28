'use strict';
/* Wax — song radio: a song and others like it from your library. With a Last.fm key it uses
   Last.fm's similar songs and artists; without one (or for what Last.fm doesn't know) it goes by
   artist, genre and era. When the radio runs out it keeps going the same way (Auto DJ).
   Loaded after app.js (uses its globals). */

const songKey = (artist, title) => `${norm(artist).trim()}|${norm(title).replace(/\s*[([].*?[)\]]\s*/g, ' ').trim()}`;
let songKeys = null, songKeysOf = null;
// Library songs by "artist|title" (title without "(Remastered)", "[Live]"…)
function songIndex() {
  if (songKeysOf === S.tracks) return songKeys;
  songKeys = new Map();
  S.tracks.forEach((t, i) => {
    for (const a of new Set([t.artist, t.albumArtist, ...(t.artists || [])].filter(Boolean))) {
      const k = songKey(a, t.title);
      if (!songKeys.has(k)) songKeys.set(k, i);
    }
  });
  songKeysOf = S.tracks;
  return songKeys;
}

// Songs of the library close to `seed` by artist, genre and era, best first
function localSimilar(seed, exclude) {
  const sg = new Set(seed._g.map(norm)), out = [];
  S.tracks.forEach((t, i) => {
    if (exclude.has(i) || isDisliked(i)) return;
    const sameArtist = t._owner === seed._owner;
    const genre = t._g.some(g => sg.has(norm(g)));
    const era = seed.year && t.year && Math.abs(t.year - seed.year) <= 5;
    if (!sameArtist && !genre) return;
    out.push([(sameArtist ? 2 : 0) + (genre ? 2.5 : 0) + (era ? 1 : 0) + (S.fav.has(t.path) ? 0.7 : 0) + (ratingOf(t.path) || 0) * 0.2 + Math.random() * 2, i]);
  });
  return out.sort((a, b) => b[0] - a[0]).map(x => x[1]);
}

async function songRadio(i) {
  const seed = S.tracks[i]; if (!seed) return;
  toast(`Starting ${seed.title} Radio…`);
  const used = new Set([i]), picks = [];
  const perArtist = new Map();
  const take = j => {
    if (j === undefined || used.has(j) || isDisliked(j)) return false;
    const o = S.tracks[j]._owner, n = perArtist.get(o) || 0;
    if (n >= (o === seed._owner ? 6 : 4)) return false;
    used.add(j); perArtist.set(o, n + 1); picks.push(j); return true;
  };
  let fromLastfm = 0;
  if (lfKey()) {
    const idx = songIndex();
    const [songs, artists] = await Promise.all([
      lf('track.getSimilar', { artist: seed.artist, track: seed.title, limit: '250', autocorrect: '1' }, 30),
      lf('artist.getSimilar', { artist: artistOf(seed), limit: '60', autocorrect: '1' }, 30),
    ]);
    // Similar songs that are in the library, in Last.fm's order
    for (const s of arr(songs?.similartracks?.track)) if (take(idx.get(songKey(s.artist?.name || '', s.name || '')))) fromLastfm++;
    // Then songs by similar artists (the best rated and most played of each first)
    const byArtist = [];
    for (const a of arr(artists?.similarartists?.artist)) {
      const ar = S.artistMap.get(ownerOf(a.name)); if (!ar) continue;
      const R = S.prefs.ratings || {}, PL = S.prefs.plays || {};
      byArtist.push(ar.tracks.filter(j => !used.has(j) && !isDisliked(j)).map(j => [(R[S.tracks[j].path] || 0) + Math.log1p(PL[S.tracks[j].path] || 0) + Math.random() * 2, j]).sort((x, y) => y[0] - x[0]).map(x => x[1]));
    }
    // A few from each similar artist in turn, so no artist takes over
    for (let round = 0; round < 3; round++) for (const list of byArtist) { const j = list.find(k => !used.has(k)); if (take(j)) fromLastfm++; }
  }
  // The rest from the library
  for (const j of localSimilar(seed, used)) { if (picks.length >= 80) break; take(j); }
  if (!picks.length) { toast(`Nothing like ${seed.title} in your library yet`); return; }
  // Last.fm's picks are best first: shuffle in small groups so the radio isn't predictable but stays close
  const mixed = [];
  for (let k = 0; k < picks.length; k += 8) mixed.push(...shuffleArr(picks.slice(k, k + 8)));
  const list = [i, ...mixed.slice(0, 80)];
  const was = S.prefs.shuffle; S.prefs.shuffle = false;
  playList(list, 0, { view: 'queue', radio: seed.path });
  S.prefs.shuffle = was; syncModeButtons();
  P.autoDJ = true;   // keeps going when the radio runs out
  toast(`${seed.title} Radio: ${plural(list.length, 'song', 'songs')}${fromLastfm ? ` · ${fromLastfm} picked by Last.fm` : ''}`);
}

// Right-click on the playing song (player bar): the song's menu
$('#player .np').addEventListener('contextmenu', e => {
  if (P.current < 0) return;
  e.preventDefault();
  trackMenu(e.clientX, e.clientY, [P.current]);
});
