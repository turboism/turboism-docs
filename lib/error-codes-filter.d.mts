import type { DocChannel } from "./channel-routing.mjs";
import type {
  ErrorCodesFilterCriteria,
  ErrorCodesFilterEntry,
  ErrorCodesFilterGroup,
  ErrorCodesFilterIndex,
  ErrorCodesFilterResult,
} from "./error-codes-filter-runtime.mjs";
import type { Language } from "./i18n";

export type {
  ErrorCodesFilterCriteria,
  ErrorCodesFilterEntry,
  ErrorCodesFilterGroup,
  ErrorCodesFilterIndex,
  ErrorCodesFilterResult,
};

export { filterErrorCodes, isErrorCodeAnchorHidden } from "./error-codes-filter-runtime.mjs";

export function buildErrorCodesFilterIndex(options?: {
  channel?: DocChannel;
  locale?: Language | string;
}): ErrorCodesFilterIndex;
