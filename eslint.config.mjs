import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import eslintConfigPrettier from "eslint-config-prettier/flat";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  eslintConfigPrettier,
  globalIgnores([
    ".next/**",
    ".source/**",
    ".sdk-source/**",
    ".beta-sdk-source/**",
    ".python-sdk-source/**",
    ".vercel/**",
    "out/**",
    "build/**",
    "public/api/**",
    "next-env.d.ts",
  ]),
]);
