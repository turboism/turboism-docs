export const CHANNEL_STABLE = "stable";
export const CHANNEL_BETA = "beta";
export const DOC_CHANNELS = Object.freeze([CHANNEL_STABLE, CHANNEL_BETA]);

const DOCS_BASE_PATH_PREFIX = /^\/docs(?=\/|$)/;
const EDGE_SLASHES = /^\/+|\/+$/g;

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

/** Reports whether the pathname points to a localized docs home page. */
export function isDocsHomePathname(pathname) {
  const normalized = stripDocsBasePath(pathname);
  const segments = normalized.split("/").filter(Boolean);
  return segments.length <= 1;
}

/** Builds a localized audience entry route for the selected documentation channel. */
export function buildAudienceHref(language, channel, subPath) {
  const normalizedSubPath = subPath.startsWith("/") ? subPath : `/${subPath}`;
  return channel === CHANNEL_BETA
    ? `/${language}/${CHANNEL_BETA}${normalizedSubPath}`
    : `/${language}${normalizedSubPath}`;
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

  const rootHref =
    targetChannel === CHANNEL_BETA ? `/${language}/${CHANNEL_BETA}` : `/${language}`;
  return {
    href: rootHref,
    isFallback: normalizedSlug.length > 0,
  };
}
