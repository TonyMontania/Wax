// Checks the interface's scripts: npx eslint@10 ui
// The scripts in ui/ are plain <script>s sharing one global scope (engine.js → app.js →
// lyrics.js → settings.js → files.js → smart.js → radio.js → import.js → sync.js → remote.js → phone.js → names.js → palette.js → speed.js → cast.js → signal.js → analysis.js → extras.js → party.js → more.js → viz.js → tagger.js → i18n.js, as index.html lists them), so what one declares at the top level is known to the others.
import { readFileSync, readdirSync } from 'node:fs';

const UI = 'ui';
const scripts = readdirSync(UI).filter(f => f.endsWith('.js'));

// Top-level declarations of every script: `function x`, `class x`, `const/let/var x` (and `const a = …, b = …`)
const shared = {}, where = {};
// Two scripts declaring the same name: the second one doesn't load at all in the app
const declare = (n, f) => {
  if (where[n] && where[n] !== f) throw new Error(`"${n}" is declared at the top level of both ${where[n]} and ${f}`);
  where[n] = f; shared[n] = 'writable';
};
for (const f of scripts) {
  for (const line of readFileSync(`${UI}/${f}`, 'utf8').split('\n')) {
    let m = line.match(/^(?:async\s+)?(?:function\*?|class)\s+([A-Za-z_$][\w$]*)/);
    if (m) { declare(m[1], f); continue; }
    m = line.match(/^(?:const|let|var)\s+(.*)/);
    if (!m) continue;
    // Names declared on this line (skip what's inside brackets / strings / templates)
    let depth = 0, quote = '', rest = '';
    for (const c of m[1]) {
      if (quote) { if (c === quote) quote = ''; continue; }
      if ('`\'"'.includes(c)) { quote = c; continue; }
      if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) depth--;
      else if (depth === 0) rest += c;
    }
    for (const part of rest.split(',')) {
      const n = part.trim().match(/^([A-Za-z_$][\w$]*)\s*(=|;|$)/);
      if (n) declare(n[1], f);
    }
  }
}

const browser = Object.fromEntries([
  'window', 'document', 'navigator', 'location', 'history', 'console', 'performance', 'localStorage', 'sessionStorage',
  'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'queueMicrotask',
  'addEventListener', 'removeEventListener', 'dispatchEvent', 'getComputedStyle', 'matchMedia', 'fetch', 'URL', 'URLSearchParams',
  'Event', 'CustomEvent', 'EventTarget', 'MouseEvent', 'KeyboardEvent', 'Audio', 'Image', 'Blob', 'File', 'FileReader', 'FormData',
  'IntersectionObserver', 'ResizeObserver', 'MutationObserver', 'DOMParser', 'CSS', 'Intl', 'TextEncoder', 'TextDecoder', 'crypto',
  'atob', 'btoa', 'alert', 'confirm', 'structuredClone', 'HTMLElement', 'Element', 'Node', 'getSelection', 'innerWidth', 'innerHeight',
  'devicePixelRatio', 'screen', 'AbortController', 'WebSocket', 'Worker', 'OffscreenCanvas', 'createImageBitmap', 'scrollTo',
].map(n => [n, 'readonly']));

export default [
  {
    files: ['ui/**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'script', globals: { ...browser, ...shared } },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['warn', { vars: 'local', args: 'none', caughtErrors: 'none' }],
      'no-dupe-keys': 'error',
      'no-duplicate-case': 'error',
      'no-unreachable': 'error',
      'no-const-assign': 'error',
      'no-redeclare': 'off', // the shared scope is built from these very files
    },
  },
];
