const MAX_IMAGERIES = 15000;
const MAX_CORE_LENGTH = 240;
const MAX_DETAIL_LENGTH = 1000;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function cleanLine(value, maxLength) {
  return String(value || "")
    .replace(/\r\n?/g, "\n")
    .trim()
    .slice(0, maxLength);
}

export function imageryTermKey(term) {
  return String(term || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function normalizeImageryEntry(value) {
  if (typeof value === "string") {
    const core = cleanLine(value, MAX_CORE_LENGTH);
    return core ? { core, detail: "", updatedAt: 0 } : null;
  }
  if (!isRecord(value)) return null;
  const core = cleanLine(value.core ?? value.summary ?? value.text ?? "", MAX_CORE_LENGTH);
  const detail = cleanLine(value.detail ?? value.extension ?? "", MAX_DETAIL_LENGTH);
  if (!core && !detail) return null;
  const updatedAt = Number.isFinite(Number(value.updatedAt)) ? Math.max(0, Math.round(Number(value.updatedAt))) : 0;
  return { core, detail, updatedAt };
}

export function createImageryEntry(core, detail = "", updatedAt = Date.now()) {
  const normalizedCore = cleanLine(core, MAX_CORE_LENGTH);
  const normalizedDetail = cleanLine(detail, MAX_DETAIL_LENGTH);
  if (!normalizedCore && !normalizedDetail) return null;
  return {
    core: normalizedCore,
    detail: normalizedDetail,
    updatedAt: Number.isFinite(Number(updatedAt)) ? Math.max(0, Math.round(Number(updatedAt))) : Date.now(),
  };
}

export function imageryHasContent(value) {
  return Boolean(normalizeImageryEntry(value));
}

export function normalizeImageries(value) {
  if (!isRecord(value)) return {};
  const result = {};
  for (const [key, entry] of Object.entries(value)) {
    if (Object.keys(result).length >= MAX_IMAGERIES) break;
    const cleanKey = String(key || "").trim().slice(0, 180);
    if (!cleanKey) continue;
    const normalized = normalizeImageryEntry(entry);
    if (normalized) result[cleanKey] = normalized;
  }
  return result;
}

export function mergeImageries(cloudValue, localValue) {
  const cloud = normalizeImageries(cloudValue);
  const local = normalizeImageries(localValue);
  const merged = { ...cloud };
  for (const [key, localEntry] of Object.entries(local)) {
    const cloudEntry = merged[key];
    if (!cloudEntry || localEntry.updatedAt >= cloudEntry.updatedAt) {
      merged[key] = localEntry;
    }
  }
  return merged;
}

export function resolveWordImagery(word, customImageries, presetImageries) {
  if (!word) return { entry: null, preset: null, isCustom: false };
  const customRaw = isRecord(customImageries) ? customImageries[word.id] : null;
  const custom = normalizeImageryEntry(customRaw);
  const key = imageryTermKey(word.term);
  const presetRaw = isRecord(presetImageries) ? presetImageries[key] : null;
  const preset = normalizeImageryEntry(presetRaw);
  if (custom) {
    return { entry: custom, preset, isCustom: true };
  }
  return { entry: preset, preset, isCustom: false };
}
