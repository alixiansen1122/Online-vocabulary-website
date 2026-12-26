import { parseWordBookText } from "./features/import/parseWordBook.js";

export async function extractPdfText(file,reading=false) {
  const [pdfjsLib, pdfWorkerModule] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.mjs?url"),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerModule.default;

  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjsLib.getDocument({ data });
  try {
    const pdf = await task.promise;
    const pages = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      if(reading)pages.push(content.items.map(item=>item.str).join(" "));
      else pages.push(`${content.items.map((item) => item.str).join("\n")}\n-- ${pageNumber} of ${pdf.numPages} --`);
    }

    return pages.join("\n\n");
  } finally {
    await task.destroy();
  }
}

export async function extractDocxText(file) {
  const { default: mammoth } = await import("mammoth/mammoth.browser");
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value;
}

export async function runImport(createWorker, request, fallback) {
  if (typeof Worker === "undefined") return fallback();
  let worker;
  try {
    worker = createWorker();
    const response = await new Promise(resolve => {
      worker.onmessage = ({ data }) => resolve(data);
      worker.onerror = worker.onmessageerror = () => resolve(null);
      try { worker.postMessage(request); } catch { resolve(null); }
    });
    if (!response) return fallback();
    if (response.error) throw new Error(response.error);
    return response.book;
  } catch (error) {
    if (!worker) return fallback();
    throw error;
  } finally {
    worker?.terminate();
  }
}

export async function importWordBookFromFile(file) {
  const name = file.name || "导入词书";
  const lowerName = name.toLowerCase();
  if (lowerName.endsWith(".docx")) {
    return runImport(
      () => new Worker(new URL("./features/import/docx.worker.js", import.meta.url), { type: "module" }),
      { file, name },
      async () => parseWordBookText(await extractDocxText(file), name),
    );
  }
  if (lowerName.endsWith(".pdf")) {
    const text = await extractPdfText(file);
    return runImport(
      () => new Worker(new URL("./features/import/text.worker.js", import.meta.url), { type: "module" }),
      { text, name },
      () => parseWordBookText(text, name),
    );
  }
  throw new Error("目前支持 PDF 和 Word .docx 文件。");
}
