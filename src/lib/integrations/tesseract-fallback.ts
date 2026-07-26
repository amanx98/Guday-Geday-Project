import path from "path";
import { createWorker } from "tesseract.js";
import type { OcrResult } from "./google-vision";

/**
 * Free OCR fallback (Amharic + English).
 *
 * Used when Google Vision is off or fails. Accuracy on phone photos is lower
 * than Vision, so the reader UI still lets the user edit the extracted text.
 *
 * Next.js can break tesseract.js path resolution (it may look under C:\ROOT\...),
 * so we pin workerPath/corePath to real files under the project node_modules.
 */
export async function ocrWithTesseract(
  bytes: Uint8Array,
  opts: { mimeType: string; fileName: string }
): Promise<OcrResult> {
  if (opts.mimeType === "application/pdf") {
    throw new Error(
      "Tesseract cannot read PDFs directly. Upload a photo (JPEG/PNG/WebP) or enable Google Vision for PDFs."
    );
  }

  const workerPath = path.join(
    process.cwd(),
    "node_modules",
    "tesseract.js",
    "src",
    "worker-script",
    "node",
    "index.js"
  );
  const corePath = path.join(
    process.cwd(),
    "node_modules",
    "tesseract.js-core"
  );

  const worker = await createWorker(["amh", "eng"], 1, {
    workerPath,
    corePath,
    // Keep logs quiet in the Next.js server console.
    logger: () => undefined,
  });

  try {
    const {
      data: { text },
    } = await worker.recognize(Buffer.from(bytes));
    const cleaned = text.replace(/\u000c/g, "").trim();
    if (!cleaned) {
      throw new Error(
        "Tesseract found no text. Try a clearer, flatter photo with better light."
      );
    }

    return {
      text: cleaned,
      provider: "tesseract:amh+eng",
      mocked: false,
    };
  } finally {
    await worker.terminate();
  }
}
