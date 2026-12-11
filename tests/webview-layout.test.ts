import assert from "node:assert/strict";
import test from "node:test";
import postcss from "postcss";
import { build } from "vite";

test("the Android 12 production stylesheet preserves layout utilities and keeps starter captions off card ranks", async () => {
  const result = await build({ logLevel: "silent", build: { write: false } });
  assert.ok("output" in result, "expected one app bundle");
  let hasFlexUtility = false;
  let hasStarterCaption = false;
  for (const asset of result.output) {
    if (asset.type !== "asset" || !asset.fileName.endsWith(".css")) continue;
    const css = postcss.parse(
      typeof asset.source === "string" ? asset.source : Buffer.from(asset.source).toString(),
    );
    css.walkAtRules("layer", () => assert.fail("WebView 91 skips rules inside CSS cascade layers"));
    css.walkRules((rule) => {
      assert.doesNotMatch(rule.selector, /\.(?:t121-count-starter|club-starter)\s+span\b/,
        "a descendant span selector also recolors or resizes the printed rank");
      if (/\.t121-count-starter\s*>\s*figcaption\b/.test(rule.selector)) hasStarterCaption = true;
      if (/(^|,)\.flex(?:\b|:)/.test(rule.selector)) {
        rule.walkDecls("display", (decl) => {
          if (decl.value === "flex") hasFlexUtility = true;
        });
      }
    });
  }
  assert.ok(hasFlexUtility, "the offline card room needs its flex layout utility");
  assert.ok(hasStarterCaption, "the starter caption needs its own typography");
});
