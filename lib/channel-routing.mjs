export const CHANNEL_STABLE = "stable";
export const CHANNEL_BETA = "beta";
export const DOC_CHANNELS = Object.freeze([CHANNEL_STABLE, CHANNEL_BETA]);
export const DOC_LANGUAGES = Object.freeze(["en", "zh", "ja", "ko"]);

const DOC_LANGUAGE_SET = new Set(DOC_LANGUAGES);
const NON_LOCALIZED_ROOT_SEGMENTS = new Set(["sdk", "sdk-beta", "python-sdk", "api", "_next"]);
const DOCS_BASE_PATH_PREFIX = /^\/docs(?=\/|$)/;
const DOCS_LINK_PREFIX = /^\/docs(?=\/|\?|#|$)/;
const EDGE_SLASHES = /^\/+|\/+$/g;
const RELATIVE_LINK_PREFIX = /^\.\.?\//;
const MARKDOWN_EXTENSION = /\.mdx?$/i;
const INDEX_SEGMENT = "index";
const CURRENT_DIR_SEGMENT = ".";
const PARENT_DIR_SEGMENT = "..";

/** Removes the Next.js /docs basePath prefix when present. */
export function stripDocsBasePath(pathname) {
  return String(pathname ?? "").replace(DOCS_BASE_PATH_PREFIX, "");
}

/** Resolves the active documentation channel from route slug segments. */
export function getChannelFromSlug(slug) {
  return slug?.[0] === CHANNEL_BETA ? CHANNEL_BETA : CHANNEL_STABLE;
}

/** Removes the leading beta channel segment from route slug segments. */
export function stripChannelFromSlug(slug) {
  if (!slug || slug.length === 0) return [];
  return slug[0] === CHANNEL_BETA ? slug.slice(1) : slug;
}

/** Extracts the active channel and normalized document slug from a pathname. */
export function extractDocSlugFromPathname(pathname) {
  const normalized = stripDocsBasePath(pathname);
  const segments = normalized.split("/").filter(Boolean);
  const rest = segments.slice(1);
  if (rest[0] === CHANNEL_BETA) {
    return {
      channel: CHANNEL_BETA,
      docSlug: rest.slice(1).join("/"),
    };
  }
  return {
    channel: CHANNEL_STABLE,
    docSlug: rest.join("/"),
  };
}

/** Resolves the documentation channel for either basePath-prefixed or stripped pathnames. */
export function getChannelFromPathname(pathname) {
  return extractDocSlugFromPathname(pathname).channel;
}

/**
 * Resolves relative MDX links and /docs-prefixed paths within the active locale and channel.
 *
 * On the Beta channel, root-relative `/docs/...` links automatically stay on `/${language}/beta/...`
 * unless the path targets a non-localized route (`sdk`, `python-sdk`, `api`, `_next`, or dotted
 * asset paths), is already localized (`/docs/<lang>/...`), or explicitly opts out to Stable via
 * `/docs/stable` or `/docs/stable/...`.
 */
export function resolveDocsLinkHref(options) {
  const { href, language, channel, pagePath } = options;
  if (typeof href !== "string" || href.length === 0) return href;

  if (DOCS_LINK_PREFIX.test(href)) {
    const suffixMatch = /[?#]/.exec(href);
    const rawPathname = suffixMatch ? href.slice(0, suffixMatch.index) : href;
    const suffix = suffixMatch ? href.slice(suffixMatch.index) : "";
    const strippedPathname = rawPathname.slice("/docs".length);
    const firstSegment = strippedPathname.split("/").filter(Boolean)[0] ?? "";

    if (
      NON_LOCALIZED_ROOT_SEGMENTS.has(firstSegment) ||
      strippedPathname.includes(".") ||
      DOC_LANGUAGE_SET.has(firstSegment)
    ) {
      return `${strippedPathname}${suffix}`;
    }

    if (DOC_LANGUAGE_SET.has(language)) {
      const normalizedPath = strippedPathname.replace(/^\/+/, "");
      if (firstSegment === CHANNEL_STABLE) {
        const stablePath = normalizedPath.slice(CHANNEL_STABLE.length).replace(/^\/+/, "");
        return stablePath ? `/${language}/${stablePath}${suffix}` : `/${language}${suffix}`;
      }
      const channelPrefix =
        channel === CHANNEL_BETA && firstSegment !== CHANNEL_BETA
          ? `/${language}/${CHANNEL_BETA}`
          : `/${language}`;
      return normalizedPath
        ? `${channelPrefix}/${normalizedPath}${suffix}`
        : `${channelPrefix}${suffix}`;
    }

    return `${strippedPathname || "/"}${suffix}`;
  }

  if (!RELATIVE_LINK_PREFIX.test(href)) {
    return href;
  }

  const hashIndex = href.indexOf("#");
  const rawPath = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
  const hashSuffix = hashIndex >= 0 ? href.slice(hashIndex) : "";

  const normalizedPagePath = String(pagePath ?? "").replaceAll("\\", "/");
  const pageSegments = normalizedPagePath.split("/").filter(Boolean);
  const resolved = pageSegments.length > 1 ? pageSegments.slice(0, -1) : [];

  for (const segment of rawPath.split("/")) {
    if (!segment || segment === CURRENT_DIR_SEGMENT) continue;
    if (segment === PARENT_DIR_SEGMENT) {
      resolved.pop();
    } else {
      resolved.push(segment.replace(MARKDOWN_EXTENSION, ""));
    }
  }

  if (resolved[resolved.length - 1] === INDEX_SEGMENT) {
    resolved.pop();
  }

  const channelPrefix = channel === CHANNEL_BETA ? `/${language}/${CHANNEL_BETA}` : `/${language}`;
  const slugSuffix = resolved.length > 0 ? `/${resolved.join("/")}` : "";
  return `${channelPrefix}${slugSuffix}${hashSuffix}`;
}

/** Computes the target route and fallback flag when switching documentation channels. */
export function buildChannelTarget(options) {
  const { language, targetChannel, currentDocSlug, targetChannelSlugs } = options;
  const slugSet =
    targetChannelSlugs instanceof Set ? targetChannelSlugs : new Set(targetChannelSlugs);

  const normalizedSlug = String(currentDocSlug ?? "").replace(EDGE_SLASHES, "");
  if (normalizedSlug && slugSet.has(normalizedSlug)) {
    const href =
      targetChannel === CHANNEL_BETA
        ? `/${language}/${CHANNEL_BETA}/${normalizedSlug}`
        : `/${language}/${normalizedSlug}`;
    return { href, isFallback: false };
  }

  const rootHref = targetChannel === CHANNEL_BETA ? `/${language}/${CHANNEL_BETA}` : `/${language}`;
  return {
    href: rootHref,
    isFallback: normalizedSlug.length > 0,
  };
}

/**
 * Computes Stable and Beta channel targets from the active channel, current doc slug,
 * and the compact set of slugs in the active channel that are absent from the other channel.
 */
export function buildChannelTargetsFromMissingSlugs(options) {
  const { language, activeChannel, currentDocSlug, missingTargetSlugs } = options;
  const missingSet =
    missingTargetSlugs instanceof Set ? missingTargetSlugs : new Set(missingTargetSlugs);

  const normalizedSlug = String(currentDocSlug ?? "").replace(EDGE_SLASHES, "");
  const stableRoot = `/${language}`;
  const betaRoot = `/${language}/${CHANNEL_BETA}`;

  const activeRoot = activeChannel === CHANNEL_BETA ? betaRoot : stableRoot;
  const activeTarget = {
    href: normalizedSlug ? `${activeRoot}/${normalizedSlug}` : activeRoot,
    isFallback: false,
  };

  const otherChannel = activeChannel === CHANNEL_BETA ? CHANNEL_STABLE : CHANNEL_BETA;
  const otherRoot = otherChannel === CHANNEL_BETA ? betaRoot : stableRoot;
  const isOtherFallback = normalizedSlug.length > 0 && missingSet.has(normalizedSlug);
  const otherTarget = {
    href: !normalizedSlug || isOtherFallback ? otherRoot : `${otherRoot}/${normalizedSlug}`,
    isFallback: isOtherFallback,
  };

  return activeChannel === CHANNEL_BETA
    ? { [CHANNEL_STABLE]: otherTarget, [CHANNEL_BETA]: activeTarget }
    : { [CHANNEL_STABLE]: activeTarget, [CHANNEL_BETA]: otherTarget };
}
