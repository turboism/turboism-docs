# Docs Project Rules

- The apex site (`turboism.dev`) proxies `/docs/*` to this independently deployed service.
- English is the authoritative language for documentation body content; keep `zh`, `ja`, and `ko` semantically aligned with every English change.
- Do not state unverified installation steps, API signatures, compatibility combinations, SDK coordinates, or release availability as facts. Published product facts come from the Turboism source repository, its `CHANGELOG.md`, and `api.turboism.dev`.
- Product documentation belongs here; third-party plugin manuals belong with their authors.
- Before changing Next.js routing or APIs, read the matching document in `node_modules/next/dist/docs/`.
- When starting a local preview server, expose it via a public tunnel and share that URL.
- The owner authorizes standing automated Java SDK Javadoc publication for each newly published Stable release and Python SDK documentation publication for the latest published non-nightly Beta or Stable release (`sdk-publication.json`). Never weaken SDK review, approval, or exception guards for visual updates.

## Local Verification

Run these checks locally before pushing so agent runs match `.github/workflows/ci.yml`:

- Workflow pinning audit (checks `.github/workflows/` for `*-latest` runners, non-SHA tags, and blocked Node 20 action SHAs):
  ```bash
  python3 scripts/check-workflows.py
  ```
- Documentation channel manifest check and whitespace/conflict-marker diff check (matching `.github/workflows/ci.yml`):
  ```bash
  npm run check:channels
  git diff --check
  ```
- Formatting, lint, typecheck, brand tests, docs tests, workflow/script contract tests, and full release check (`release:check` runs docs tests, `test:brand`, `lint`, `typecheck`, and `format:check`):
  ```bash
  npm run format:check
  npm run lint
  npm run typecheck
  npm run release:check
  ```
- Auto-format files with Prettier:
  ```bash
  npm run format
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

## Commit Attribution and Git Hooks

- Do not use AI coding agent identities (`aider`, `amp`, `claude`, `cline`, `codex`, `copilot`, `cursor`, `deepseek`, `devin`, `gemini`, `glm`, `kiro`, `mistral`, `openhands`, `sisyphus`, `vibe`, `windsurf`) or AI vendor email domains (`aider.chat`, `all-hands.dev`, `ampcode.com`, `anthropic.com`, `cline.bot`, `codeium.com`, `cognition.ai`, `cursor.com`, `deepseek.com`, `mistral.ai`, `openai.com`, `zhipuai.cn`) in Git author/committer identities or `Co-authored-by` trailers.
- Human identities, human `Co-authored-by` trailers, and accepted workspace bots (`google-labs-stitch[bot]`, `github-actions[bot]`, `turboism-plugin-directory[bot]`, `turboism[bot]`, and `turboism-agent`) remain permitted.
- `npm install` automatically configures `core.hooksPath` to `.githooks` via the `prepare` script in local Git checkouts. The versioned `.githooks/pre-commit` hook runs Prettier and ESLint checks, `.githooks/commit-msg` enforces this attribution policy at commit time, and `.githooks/pre-push` scans all outgoing commits before push. To activate them manually, run:
  ```bash
  git config core.hooksPath .githooks
  ```
- Note: setting `core.hooksPath` overrides `.git/hooks/`.
