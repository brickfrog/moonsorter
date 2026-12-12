# Moonsorter site

Run the Astro site from this directory with `bun install` and `bun run dev`.
Use `?demo=1` for a temporary eight-title ranking. Demo answers do not replace
the ranking saved in this browser.

## Tests

Run `bun run test` for the storage tests. To check the full UI, install the
Playwright browser once, build the site and run the browser tests.

```sh
bunx playwright install --only-shell chromium
bun run build
bun run test:ui
```

The tests load local files from the build, including the committed WebAssembly
ranker. They intercept AniList requests and use isolated browser sessions.
Use `GITHUB_PAGES=true bun run build` before the browser tests to exercise
the deployed base path.
