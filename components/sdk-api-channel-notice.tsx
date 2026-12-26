/* eslint-disable @next/next/no-html-link-for-pages -- Static Javadoc and pdoc HTML references require full document navigation. */
import channelManifest from "@/docs-channels.json";
import type { DocChannel } from "@/lib/channels";
import type { Language } from "@/lib/i18n";

export function SdkApiChannelNotice({
  locale = "en",
  channel = "stable",
}: {
  locale?: Language;
  channel?: DocChannel;
}) {
  if (channel !== "beta") return null;

  const stableVersion = channelManifest.channels.stable.sdkVersion;
  const betaVersion = channelManifest.channels.beta.sdkVersion;

  return (
    <div
      role="note"
      data-sdk-channel-notice="beta"
      className="my-4 rounded-xl border border-[var(--tb-border)] bg-[var(--tb-soft)] p-4 text-sm text-[var(--tb-muted-on-soft)]"
    >
      {locale === "zh" ? (
        <p className="my-0">
          当前 Beta 通道目标为{" "}
          <strong>
            Beta <code>{betaVersion}</code>
          </strong>
          （Java Beta Javadoc：
          <a href="/docs/sdk-beta/index.html">
            <code>/docs/sdk-beta/index.html</code>
          </a>
          ，Python SDK：
          <a href="/docs/python-sdk/index.html">
            <code>/docs/python-sdk/index.html</code>
          </a>
          ），与{" "}
          <strong>
            Stable <code>{stableVersion}</code>
          </strong>{" "}
          Javadoc（
          <a href="/docs/sdk/index.html">
            <code>/docs/sdk/index.html</code>
          </a>
          ）隔离发布。
        </p>
      ) : locale === "ja" ? (
        <p className="my-0">
          現在の Beta チャンネル対象は{" "}
          <strong>
            Beta <code>{betaVersion}</code>
          </strong>
          （Java Beta Javadoc:{" "}
          <a href="/docs/sdk-beta/index.html">
            <code>/docs/sdk-beta/index.html</code>
          </a>
          、Python SDK:{" "}
          <a href="/docs/python-sdk/index.html">
            <code>/docs/python-sdk/index.html</code>
          </a>
          ）であり、{" "}
          <strong>
            Stable <code>{stableVersion}</code>
          </strong>{" "}
          Javadoc（
          <a href="/docs/sdk/index.html">
            <code>/docs/sdk/index.html</code>
          </a>
          ）とは分離して公開されます。
        </p>
      ) : locale === "ko" ? (
        <p className="my-0">
          현재 Beta 채널 대상은{" "}
          <strong>
            Beta <code>{betaVersion}</code>
          </strong>
          (Java Beta Javadoc:{" "}
          <a href="/docs/sdk-beta/index.html">
            <code>/docs/sdk-beta/index.html</code>
          </a>
          , Python SDK:{" "}
          <a href="/docs/python-sdk/index.html">
            <code>/docs/python-sdk/index.html</code>
          </a>
          )이며,{" "}
          <strong>
            Stable <code>{stableVersion}</code>
          </strong>{" "}
          Javadoc(
          <a href="/docs/sdk/index.html">
            <code>/docs/sdk/index.html</code>
          </a>
          )과 분리되어 게시됩니다.
        </p>
      ) : (
        <p className="my-0">
          This Beta channel tracks{" "}
          <strong>
            Beta <code>{betaVersion}</code>
          </strong>{" "}
          (Java Beta Javadoc:{" "}
          <a href="/docs/sdk-beta/index.html">
            <code>/docs/sdk-beta/index.html</code>
          </a>
          , Python SDK:{" "}
          <a href="/docs/python-sdk/index.html">
            <code>/docs/python-sdk/index.html</code>
          </a>
          ) alongside isolated{" "}
          <strong>
            Stable <code>{stableVersion}</code>
          </strong>{" "}
          Javadoc (
          <a href="/docs/sdk/index.html">
            <code>/docs/sdk/index.html</code>
          </a>
          ).
        </p>
      )}
    </div>
  );
}
