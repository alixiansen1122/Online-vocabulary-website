import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { imageryTermKey, normalizeImageryEntry } from "../src/imagery.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BOOK_FILE = path.join(ROOT, "src", "data", "bbdc-yszch.json");
const OUTPUT_FILE = path.join(ROOT, "src", "data", "word-imagery.json");

const API_KEY = process.env.IMAGERY_API_KEY || process.env.OPENAI_API_KEY || "";
const BASE_URL = (process.env.IMAGERY_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
const MODEL = process.env.IMAGERY_MODEL || "gpt-4o-mini";
const BATCH_SIZE = Math.max(1, Number.parseInt(process.env.IMAGERY_BATCH_SIZE || "20", 10));
const CONCURRENCY = Math.max(1, Number.parseInt(process.env.IMAGERY_CONCURRENCY || "3", 10));
const LIMIT = Math.max(0, Number.parseInt(process.env.IMAGERY_LIMIT || "0", 10));
const OVERWRITE = process.env.IMAGERY_OVERWRITE === "1";

const SYSTEM_PROMPT = `你是一位精通英语词源、认知语义学与中文教学的词汇专家。
你的任务是为英语单词提炼精准、有画面感的“核心象意”，帮助学习者一眼贯通该词的各个中文释义。

请严格遵守以下规则：
1. 返回严格 JSON 对象，键为输入单词的小写原形，值为 {"core": "...", "detail": "..."}。
2. core（必填，10~28字）：用一句话写出这个词最核心的物理画面、动作意象或底层逻辑。
3. detail（选填，不超过80字）：
   - 多义词/抽象词：简明写出核心象意如何一步步引申到各个中文义项，用“→”和“；”连接。
   - 构词透明词（如 hydrosphere）：写出词根组合画面。
   - 纯具象单义词：可留空字符串 "" 或给一句极简视觉场景，严禁牵强附会。
4. 绝对禁止谐音梗、拆分字母编造假词源、空洞套话。
5. 只输出 JSON，不要包含 Markdown 代码块或任何额外解释。`;

function extractJsonObject(raw) {
  const text = String(raw || "").trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Model output did not contain a valid JSON object");
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

async function requestBatch(batch) {
  const userPrompt = JSON.stringify(
    batch.map((word) => ({
      term: word.term,
      pos: word.pos || "",
      meaning: word.meaning || "",
    })),
    null,
    2,
  );

  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `请为以下单词生成核心象意：\n${userPrompt}` },
      ],
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`API ${response.status}: ${body.slice(0, 300)}`);
  }

  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content;
  const parsed = extractJsonObject(content);
  const results = {};
  for (const word of batch) {
    const key = imageryTermKey(word.term);
    const rawEntry = parsed[key] ?? parsed[word.term];
    const normalized = normalizeImageryEntry(rawEntry);
    if (normalized?.core) {
      results[key] = {
        core: normalized.core,
        ...(normalized.detail ? { detail: normalized.detail } : {}),
      };
    }
  }
  return results;
}

async function saveOutput(store) {
  const sorted = Object.fromEntries(
    Object.entries(store).sort(([a], [b]) => a.localeCompare(b)),
  );
  await writeFile(OUTPUT_FILE, `${JSON.stringify(sorted, null, 2)}\n`, "utf8");
}

async function main() {
  if (!API_KEY) {
    console.error("缺少 API Key：请先设置环境变量 IMAGERY_API_KEY（或 OPENAI_API_KEY）。");
    console.error("示例（PowerShell）：");
    console.error('  $env:IMAGERY_API_KEY="sk-..."');
    console.error('  $env:IMAGERY_BASE_URL="https://api.openai.com/v1"');
    console.error('  $env:IMAGERY_MODEL="gpt-4o-mini"');
    console.error("  $env:IMAGERY_LIMIT=40   # 可选：先试跑 40 个词");
    console.error("  npm run imagery:generate");
    process.exit(1);
  }

  const book = JSON.parse(await readFile(BOOK_FILE, "utf8"));
  let existing = {};
  try {
    existing = JSON.parse(await readFile(OUTPUT_FILE, "utf8"));
  } catch {
    existing = {};
  }

  const uniqueWords = [];
  const seen = new Set();
  for (const chapter of book.chapters || []) {
    for (const word of chapter.words || []) {
      const key = imageryTermKey(word.term);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      if (!OVERWRITE && existing[key]?.core) continue;
      uniqueWords.push(word);
    }
  }

  const targets = LIMIT > 0 ? uniqueWords.slice(0, LIMIT) : uniqueWords;
  if (targets.length === 0) {
    console.log("所有单词均已存在象意，无需生成（如需重新生成请设置 IMAGERY_OVERWRITE=1）。");
    return;
  }

  const batches = [];
  for (let index = 0; index < targets.length; index += BATCH_SIZE) {
    batches.push(targets.slice(index, index + BATCH_SIZE));
  }

  console.log(`准备生成 ${targets.length} 个单词的象意，共 ${batches.length} 批（每批 ${BATCH_SIZE} 词，并发 ${CONCURRENCY}，模型 ${MODEL}）...`);

  let cursor = 0;
  let generatedCount = 0;
  let writeChain = Promise.resolve();

  async function worker() {
    while (cursor < batches.length) {
      const batchIndex = cursor;
      cursor += 1;
      const batch = batches[batchIndex];
      try {
        const result = await requestBatch(batch);
        const count = Object.keys(result).length;
        Object.assign(existing, result);
        generatedCount += count;
        writeChain = writeChain.then(() => saveOutput(existing));
        await writeChain;
        console.log(`[${batchIndex + 1}/${batches.length}] 已写入 ${count}/${batch.length} 词（累计新增 ${generatedCount} 词）`);
      } catch (error) {
        console.error(`[${batchIndex + 1}/${batches.length}] 批次失败：${error.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batches.length) }, () => worker()));
  console.log(`完成！当前共有 ${Object.keys(existing).length} 个单词具备预置象意。`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
