# regexp-sar for TypeScript and JavaScript

Register several SAR patterns, then scan a string and receive a callback for each match.
Each scanner has its own patterns and WebAssembly memory. All scanners share the compiled module.

Both the ES module and CommonJS entry points include WebAssembly and TypeScript declarations.
There are no runtime dependencies, native addons, install scripts, or extra binary URLs.

## Example

```ts
import { RegexpSar } from 'regexp-sar';

const sar = new RegexpSar();
const text = 'Order 42 contains 3 items';
const numbers: number[] = [];

try {
    sar.addRegexp(String.raw`\d+`, (from, to) => {
        numbers.push(Number(text.slice(from, to)));
        sar.continueFrom(to);
    });

    await sar.match(text);
    console.log(numbers); // [42, 3]
} finally {
    sar.dispose();
}
```

CommonJS users can use `const { RegexpSar } = require('regexp-sar')`.
For a browser without a bundler, serve `dist/index.js` as a JavaScript module and import it by URL.
The browser must allow WebAssembly compilation. Use `await RegexpSar.create()` to compile asynchronously
on first use. The synchronous constructor is also available.

## API

| Method | Behavior |
| --- | --- |
| `addRegexp(pattern, callback)` | Register a nonempty SAR pattern. Multiple callbacks can share a pattern. |
| `match(text)` | Try each starting position, including overlaps. |
| `matchFrom(text, position)` | Start scanning at a particular index. |
| `matchAt(text, position)` | Check just one starting position. |
| `continueFrom(position)` | In a callback, choose the next starting index for a scan. |
| `stopMatch()` | Finish the current starting position, then stop the scan. |
| `dispose()` | Release patterns and callbacks. Repeated disposal is safe. |

Callbacks have type `SarRegexpCallback = (from: number, to: number) => void`. The end is exclusive.
The three matching methods return `Promise<void>` for compatibility with the native package.
They scan synchronously on the calling thread. Callbacks must also be synchronous.
If a callback throws, the scan skips further callbacks and rejects with the error after cleanup.
Invalid arguments and attempts to reuse a disposed scanner throw immediately.

By default, `\d+` on `123` emits `123`, `23`, and `3`. Call `continueFrom(to)` to skip the rest of the token.
Callbacks sharing a starting position still run. The last requested next position wins unless you stop the scan.
Rewinding is allowed, so take care to avoid infinite loops. Use a second scanner for nested matches.
You cannot add patterns, dispose, or start another match on a scanner while it is running.

## Pattern syntax

| Syntax | Meaning |
| --- | --- |
| `.` | One UTF-16 code unit, including newlines |
| `\a`, `\d`, `\w`, `\s` | ASCII letter, digit, alphanumeric character, or whitespace |
| `\^` | Negate the following literal or class, e.g. `\^\d+` matches non-digits |
| `?`, `*`, `+` | Optional, zero or more, or one or more repetitions of the previous unit |
| `\.`, `\?`, `\*`, `\+`, `\\` | Escaped literals |

Patterns use SAR syntax. Parentheses, square brackets, and pipes are literals.
Use `String.raw` or double the backslashes in ordinary JavaScript strings.
Offsets follow JavaScript string indexing. A literal emoji can match as a pair of UTF-16 units,
while `.` can match either half. No Unicode normalization is performed. Empty matches are omitted.

Use trusted patterns. Many optional terms can expand into exponentially many paths and scanning
overlapping repetitions can take quadratic time. For large scans in a browser, run the matcher in a Web Worker.

## Building from this repository

From `bindings/typescript`, use Node.js 24, npm, Python 3 and Emscripten 4.0.21 with `emcc` on PATH.
The build reads the shared C engine from `../../src`. Python extracts the matching fixtures for tests
without installing the Python extension or Nose.

```sh
npm ci --ignore-scripts
npm test
npx playwright install --only-shell chromium
npm run check
npm pack --ignore-scripts
```

`npm test` builds the package and runs the Node tests. `npm run check` also runs lint, strict type checking,
and a Chromium test. To install this build in another project, run
`npm install /path/to/regexp-sar-0.1.0-beta.1.tgz`.
This beta replaces the native addon in the earlier npm package.
