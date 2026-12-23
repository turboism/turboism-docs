# Docs Project Rules

- The apex site (`turboism.dev`) proxies `/docs/*` to this independently deployed service.
- English is the authoritative language for documentation body content; keep `zh`, `ja`, and `ko` semantically aligned with every English change.
- Do not state unverified installation steps, API signatures, compatibility combinations, SDK coordinates, or release availability as facts. Published product facts come from the Turboism source repository, its `CHANGELOG.md`, and `api.turboism.dev`.
- Product documentation belongs here; third-party plugin manuals belong with their authors.
- Before changing Next.js routing or APIs, read the matching document in `node_modules/next/dist/docs/`.
- When starting a local preview server, expose it via a public tunnel and share that URL.
- The owner authorizes standing automated SDK Javadoc publication for each newly published Stable release (`sdk-publication.json`). Never weaken SDK review, approval, or exception guards for visual updates.

## Local Verification

Run these checks locally before pushing so agent runs match `.github/workflows/ci.yml`:

- Brand tests, docs tests, lint, and typecheck (`release:check` includes `test:brand`):
  ```bash
  npm run test:brand
  npm run release:check
  ```
- Production Next.js build:
  ```bash
  npm run build
  ```

## Documentation Channels

`content/docs/stable/` is the base tree and is served as-is. `content/docs/beta/` holds only the
pages where the Beta line differs from that base, plus `content/docs/channel-deletions.json` for
pages Beta removes. `npm run prepare:content` materializes the Beta tree into the gitignored
`content/docs/.channels/beta/`, which is what Fumadocs builds and what `docs-channels.json`
advertises as the Beta `contentDir`.

Edit the base when a sentence is true for every channel; edit the Beta overlay only where the Beta
runtime genuinely differs. A Beta overlay file that is byte-identical to the base fails
`tests/docs-invariants.test.mjs`, so shared prose can never drift into two copies.

## Commit Attribution

- Do not add AI coding agent `Co-authored-by` trailers (such as Claude, Copilot, Cursor, Codex, Gemini, Aider, Devin, DeepSeek, GLM, OpenHands, or Sisyphus) to commit messages.
- Human `Co-authored-by` trailers and commits from accepted workspace bots (`google-labs-stitch[bot]`, `github-actions[bot]`, `turboism-plugin-directory[bot]`, `turboism[bot]`, and `turboism-agent`) are allowed.
- Install the local `commit-msg` hook via `pre-commit` to enforce this policy before commits are created:
  ```bash
  pre-commit install --hook-type commit-msg
  ```
- Run or test the hook directly:
  ```bash
  pre-commit run --hook-stage commit-msg --commit-msg-filename .git/COMMIT_EDITMSG
  node scripts/check-commit-msg.mjs .git/COMMIT_EDITMSG
  node scripts/check-commit-msg.mjs --strip .git/COMMIT_EDITMSG
  ```
  Set `TURBOISM_STRIP_COAUTHOR=1` to automatically strip matching AI co-author trailers in the `commit-msg` hook instead of rejecting the commit.
