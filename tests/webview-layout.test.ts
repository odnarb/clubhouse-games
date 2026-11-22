import assert from "node:assert/strict";
import test from "node:test";
import postcss from "postcss";
import { build } from "vite";

test("the production stylesheet exposes practice layout utilities to Android 12 WebView", async () => {
  const result = await build({ logLevel: "silent", build: { write: false } });
  assert.ok("output" in result, "expected one app bundle");
  let hasFlexUtility = false;
  for (const asset of result.output) {
    if (asset.type !== "asset" || !asset.fileName.endsWith(".css")) continue;
    const css = postcss.parse(
      typeof asset.source === "string" ? asset.source : Buffer.from(asset.source).toString(),
    );
    css.walkAtRules("layer", () => assert.fail("WebView 91 skips rules inside CSS cascade layers"));
    css.walkRules((rule) => {
      if (/(^|,)\.flex(?:\b|:)/.test(rule.selector)) {
        rule.walkDecls("display", (decl) => {
          if (decl.value === "flex") hasFlexUtility = true;
        });
      }
    });
  }
  assert.ok(hasFlexUtility, "the offline card room needs its flex layout utility");
});
