import assert from "node:assert/strict";
import test from "node:test";
import { decodeHashAnchor, extractHashHrefFromTarget } from "../lib/hash-anchor.mjs";

test("decodeHashAnchor strips leading # and decodes valid URI-encoded anchors", () => {
  assert.equal(decodeHashAnchor(""), "");
  assert.equal(decodeHashAnchor("#"), "");
  assert.equal(decodeHashAnchor("#exit-code-6"), "exit-code-6");
  assert.equal(decodeHashAnchor("exit-code-6"), "exit-code-6");
  assert.equal(decodeHashAnchor("#shortcut-command-palette-open"), "shortcut-command-palette-open");
  assert.equal(decodeHashAnchor("#hello%20world"), "hello world");
  assert.equal(decodeHashAnchor("#%E5%BF%AB%E6%8D%B7%E9%94%AE"), "快捷键");
  assert.equal(decodeHashAnchor("##nested"), "#nested");
});

test("decodeHashAnchor falls back to trimmed string for malformed percent-encoding", () => {
  assert.equal(decodeHashAnchor("#bad%ZZsequence"), "bad%ZZsequence");
  assert.equal(decodeHashAnchor("#%E0%A4%A"), "%E0%A4%A");
  assert.equal(decodeHashAnchor("%"), "%");
});

test("extractHashHrefFromTarget extracts valid hash hrefs and ignores non-anchor or empty targets", () => {
  assert.equal(extractHashHrefFromTarget(null), null);
  assert.equal(extractHashHrefFromTarget(undefined), null);
  assert.equal(extractHashHrefFromTarget("not-an-element"), null);
  assert.equal(extractHashHrefFromTarget({}), null);

  const nonLinkTarget = {
    closest() {
      return null;
    },
  };
  assert.equal(extractHashHrefFromTarget(nonLinkTarget), null);

  const emptyHashLinkTarget = {
    closest(selector) {
      assert.equal(selector, 'a[href^="#"]');
      return {
        getAttribute(name) {
          return name === "href" ? "#" : null;
        },
      };
    },
  };
  assert.equal(extractHashHrefFromTarget(emptyHashLinkTarget), null);

  const missingHrefLinkTarget = {
    closest() {
      return {
        getAttribute() {
          return null;
        },
      };
    },
  };
  assert.equal(extractHashHrefFromTarget(missingHrefLinkTarget), null);

  const nonHashHrefLinkTarget = {
    closest() {
      return {
        getAttribute() {
          return "/docs/en/reference/error-codes";
        },
      };
    },
  };
  assert.equal(extractHashHrefFromTarget(nonHashHrefLinkTarget), null);

  const validHashLinkTarget = {
    closest(selector) {
      assert.equal(selector, 'a[href^="#"]');
      return {
        getAttribute(name) {
          return name === "href" ? "#plugin_artifact_hash_mismatch" : null;
        },
      };
    },
  };
  assert.equal(extractHashHrefFromTarget(validHashLinkTarget), "#plugin_artifact_hash_mismatch");
});
