import test from "node:test";
import assert from "node:assert/strict";
import {
  createImageryEntry,
  imageryHasContent,
  imageryTermKey,
  mergeImageries,
  normalizeImageries,
  normalizeImageryEntry,
  resolveWordImagery,
} from "./imagery.js";

test("normalizes string and object imagery entries safely", () => {
  assert.deepEqual(normalizeImageryEntry("  用手抓握  "), {
    core: "用手抓握",
    detail: "",
    updatedAt: 0,
  });
  assert.deepEqual(
    normalizeImageryEntry({ core: "  核心画面 ", detail: " 延伸说明\r\n第二行 ", updatedAt: 42 }),
    { core: "核心画面", detail: "延伸说明\n第二行", updatedAt: 42 },
  );
  assert.equal(normalizeImageryEntry("   "), null);
  assert.equal(normalizeImageryEntry({ core: "", detail: "" }), null);
  assert.equal(imageryHasContent(null), false);
});

test("merges cloud and local imageries by newest updatedAt", () => {
  const older = createImageryEntry("旧象意", "", 100);
  const newer = createImageryEntry("新象意", "延伸", 200);
  assert.equal(mergeImageries({ w1: older }, { w1: newer }).w1.core, "新象意");
  assert.equal(mergeImageries({ w1: newer }, { w1: older }).w1.core, "新象意");
});

test("resolves custom imagery over preset and falls back to preset by normalized term", () => {
  const presets = {
    handle: { core: "用手抓握", detail: "把手；处理" },
    "carbon dioxide": { core: "二氧化碳" },
  };
  const word = { id: "bbdc-handle", term: "  Handle " };

  const fallback = resolveWordImagery(word, {}, presets);
  assert.equal(fallback.isCustom, false);
  assert.equal(fallback.entry?.core, "用手抓握");
  assert.equal(fallback.preset?.core, "用手抓握");

  const custom = createImageryEntry("我的手握画面", "自定义延伸", 500);
  const overridden = resolveWordImagery(word, { "bbdc-handle": custom }, presets);
  assert.equal(overridden.isCustom, true);
  assert.equal(overridden.entry?.core, "我的手握画面");
  assert.equal(overridden.preset?.core, "用手抓握");

  assert.equal(imageryTermKey("  Carbon   Dioxide "), "carbon dioxide");
  assert.deepEqual(normalizeImageries({ " ": "skip", ok: "有效" }), {
    ok: { core: "有效", detail: "", updatedAt: 0 },
  });
});
