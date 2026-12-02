/**
 * The single-file page: what it emits, and the two builds it refuses.
 *
 * `web/build-single.mjs` is a dozen lines of assembly and two guards, and the
 * guards are the only reason it exists as a function rather than a shell
 * one-liner: a page that fails them works on the machine that built it and
 * nowhere else, which is not a failure that shows up in the builder's output.
 * Both refusals are exercised here, and so is the case they must *not* refuse —
 * prose citing a relative path, which this codebase is full of.
 *
 * The end-to-end claim (the emitted file opens from `file://` and reproduces the
 * Node fingerprint) needs a browser and is measured in `web/README.md`, not here.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The builder is plain ESM beside the page it builds, so it is reached by path
// rather than compiled into dist/test; the URL is relative to this module's
// location (dist/test/) at runtime, which is where the two directories differ.
const { inlineIntoShell, hasRelativeImport, stampFooter, SCRIPT_TAG, FOOTER_RE } = (await import(
  new URL('../../web/build-single.mjs', import.meta.url).href
)) as {
  inlineIntoShell: (a: { shell: string; js: string; revision: string; files: string[] }) => {
    html: string;
    banner: string;
  };
  hasRelativeImport: (js: string) => boolean;
  stampFooter: (shell: string, revision: string) => string;
  SCRIPT_TAG: string;
  FOOTER_RE: RegExp;
};

const revision = 'abc1234';
const files = ['web/app.mjs', 'src/sim/dish.js'];

// What the shipped shell's footer holds: content for the served page, which the
// build replaces rather than appends to.
const SHELL_FOOTER = '<footer id="build"><a href="../DIVERGENCES.md">DIVERGENCES.md</a> lists every difference</footer>';

const emit = (over: Partial<{ shell: string; js: string }> = {}) =>
  inlineIntoShell({
    shell: `<body>${SCRIPT_TAG}${SHELL_FOOTER}</body>`,
    js: 'const x = 1;\n',
    revision,
    files,
    ...over,
  });

test('the built page is self-contained and says where it came from', () => {
  const { html, banner } = emit();

  // The module script tag is gone: nothing is fetched, so nothing can go stale.
  assert.ok(!html.includes(SCRIPT_TAG), 'the external module script tag should be replaced');
  assert.ok(html.includes('<script type="module">'), 'the bundle should be inlined as a module');
  assert.ok(html.includes('const x = 1;'), 'the bundle body should be in the page');

  // Provenance, in the artefact rather than only in the build log: a file someone
  // copies elsewhere can still be traced to a commit.
  assert.ok(banner.includes(`"${revision}"`), 'the banner should name the revision');
  assert.ok(html.includes(`window.__tsbugsBuild = `), 'the page should carry its build info');
  assert.ok(
    html.includes(`<footer id="build">Single file, built from ${revision}.</footer>`),
    'the footer should name the revision too',
  );

  // The banner is the *first* thing in the module, so the revision is set before
  // any simulation code runs.
  assert.ok(
    html.indexOf('window.__tsbugsBuild') < html.indexOf('const x = 1;'),
    'build info should be assigned before the bundle body',
  );
});

test('a shell that no longer loads the app as a module is refused, not built', () => {
  // The failure this catches: the shell is edited (script moved, attribute
  // changed) and the builder silently emits a page with no simulation in it.
  // Nothing downstream would notice — the file still opens.
  assert.throws(
    () => emit({ shell: '<body><script src="./app.mjs"></script></body>' }),
    /no longer loads web\/app\.mjs as a module script/,
  );
});

test('a shell with no footer to stamp is refused, not silently built', () => {
  // `String.replace` with no match is a no-op, so this failure used to be silent:
  // the page still carried `window.__tsbugsBuild` and still ran, and only the
  // visible revision line was missing. Refused for the same reason as the script
  // tag above — nothing downstream would notice. Both halves of the selector are
  // exercised: an element with no id, and one with no footer at all.
  for (const shell of [
    `<body>${SCRIPT_TAG}<footer>built from something</footer></body>`,
    `<body>${SCRIPT_TAG}<div id="build"></div></body>`,
  ]) {
    assert.throws(() => emit({ shell }), /no longer has a <footer id="build"> to stamp/, shell);
  }
});

test('a shell with two footers is refused, because stamping one leaves the other stale', () => {
  // `String.replace` takes the first match, so the page would carry two revision
  // lines of which only one is current — and a reader has no way to tell which.
  assert.throws(
    () => emit({ shell: `<body>${SCRIPT_TAG}${SHELL_FOOTER}${SHELL_FOOTER}</body>` }),
    /has 2 <footer id="build"> elements/,
  );
});

test('the footer is replaced whole, because its served-page content cannot travel', () => {
  // The link resolves against a checkout of this repository. A single file is
  // opened from a desktop with no repository next to it, so keeping the element's
  // content and appending a revision line would ship a dead relative link.
  const { html } = emit();
  assert.ok(!html.includes('DIVERGENCES.md'), 'the served page\'s link should not survive the build');
  assert.ok(
    html.includes(`<footer id="build">Single file, built from ${revision}.</footer>`),
    'the footer should hold the revision line and nothing else',
  );
  assert.equal(html.match(/<footer id="build">/g)?.length, 1, 'exactly one footer should remain');
});

test('a revision holding $ is emitted literally, not read as a replacement pattern', () => {
  // $& in a replacement string means "the whole match", so a revision like this
  // would otherwise print the footer element inside its own revision line. The
  // revision comes from `git rev-parse --short` today, which cannot contain one;
  // this exists because the fix is a function replacement, and a comment claiming
  // that is worth nothing unless something runs it.
  const html = stampFooter(SHELL_FOOTER, 'abc$&def');
  assert.equal(html, '<footer id="build">Single file, built from abc$&def.</footer>');
});

test('the shell the page ships still has the footer the builder stamps', () => {
  // One selector, not two copies of it: the builder's regex and the shipped shell
  // are read against each other, so reshaping the footer in index.html fails here
  // rather than at the next deploy, where the only symptom is a missing line.
  const shipped = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8');
  assert.ok(FOOTER_RE.test(shipped), `web/index.html has no element matching ${FOOTER_RE}`);
  // And the shell is not already stamped: shipping a revision line in the shell
  // would make the served page claim a commit it was not built from.
  assert.ok(
    !/Single file, built from/.test(shipped),
    'the shell should not ship the built page\'s revision line',
  );
  // The served page's link points at the repository root, which is where the file
  // is; `./DIVERGENCES.md` would resolve inside web/ and 404.
  assert.ok(shipped.includes('href="../DIVERGENCES.md"'), 'the footer link should resolve from web/');
});

test('a bundle that still imports a relative path is refused', () => {
  for (const js of [
    `import { a } from './other.js';\n`,
    `export { a } from '../src/sim/dish.js';\n`,
    `const m = await import('./lazy.js');\n`,
  ]) {
    assert.throws(() => emit({ js }), /still imports a relative path/, `accepted: ${js.trim()}`);
  }
});

test('the relative-import guard reads code, not prose', () => {
  // Both directions, because a guard that fires on everything is as useless as one
  // that fires on nothing. Comments citing paths are everywhere in this repo; a
  // bundler-level bare specifier is not a missing file (esbuild inlined it).
  // Prose and real imports, at the same shape: each pair differs only in whether
  // the relative path is code. Stated as a quote *and* a path, because anything
  // looser passes whether or not comments are stripped — which is how the first
  // version of this test passed against a guard that read raw text.
  assert.equal(hasRelativeImport(`// re-exported from './app.mjs'\nconst x = 1;\n`), false);
  assert.equal(hasRelativeImport(`/* re-exported from "./app.mjs" */\nconst x = 1;\n`), false);
  assert.equal(
    hasRelativeImport(`const u = 'https://example.com/'; // see from './x.js'\n`),
    false,
  );
  assert.equal(hasRelativeImport(`import { createHash } from 'node:crypto';\n`), false);
  assert.equal(hasRelativeImport(`import { a } from './a.js';\n`), true);
  assert.equal(hasRelativeImport(`export { a } from "../src/sim/dish.js";\n`), true);
  assert.equal(hasRelativeImport(`await import('./lazy.js');\n`), true);
});
