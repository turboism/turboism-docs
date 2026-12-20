# Docs Project Rules

- The apex site (`turboism.dev`) proxies `/docs/*` to this independently deployed service.
- English is the authoritative language for documentation body content; keep `zh`, `ja`, and `ko` semantically aligned with every English change.
- Do not state unverified installation steps, API signatures, compatibility combinations, SDK coordinates, or release availability as facts. Published product facts come from the Turboism source repository, its `CHANGELOG.md`, and `api.turboism.dev`.
- Product documentation belongs here; third-party plugin manuals belong with their authors.
- Before changing Next.js routing or APIs, read the matching document in `node_modules/next/dist/docs/`.
- When starting a local preview server, expose it via a public tunnel and share that URL.
- The owner authorizes standing automated SDK Javadoc publication for each newly published Stable release (`sdk-publication.json`). Never weaken SDK review, approval, or exception guards for visual updates.
