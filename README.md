# Turboism Docs

Authoritative Turboism documentation, canonically served at [`turboism.dev/docs`](https://turboism.dev/docs) as an independent Next.js deployment.

## Local Development

```bash
npm install
npm run dev
```

Validate and build before previewing or deploying:

```bash
npm run release:check
npm run build
```

## Deployment

`.github/workflows/deploy.yml` handles preview and production deployments via Vercel CLI (`vercel@59.10.0`). Configure GitHub secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` from a local `vercel link` (`.vercel/` stays untracked).

## SDK Javadoc

`.github/workflows/deploy.yml` and `scripts/publish-sdk-api.mjs` automatically publish SDK Javadoc into `public/api/sdk/` for each newly published Stable release under the standing policy in `sdk-publication.json`.

For manual generation or policy changes, inspect the CLI options directly:

```bash
npm run generate:sdk-api -- --help
node scripts/publish-sdk-api.mjs
```
