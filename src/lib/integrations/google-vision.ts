import { env, requireCredentials, useReal } from "@/lib/config";
import { ocrWithGemini } from "./gemini";
import { pickFixture } from "./mocks/ocr-fixtures";
import { ocrWithTesseract } from "./tesseract-fallback";

export interface OcrResult {
  text: string;
  provider: string;
  mocked: boolean;
  fixtureKey?: string;
}

interface VisionTextAnnotation {
  fullTextAnnotation?: { text?: string };
  error?: { message?: string };
}

/**
 * OCR pipeline.
 *
 * Preference:
 * 1. Gemini multimodal OCR (images and PDFs)
 * 2. Google Cloud Vision when USE_REAL_VISION=true
 * 3. Free Tesseract.js (Amharic + English images)
 * 4. Filename-based mock fixtures (hackathon offline demo)
 */
export async function ocr(
  bytes: Uint8Array,
  opts: { mimeType: string; fileName: string }
): Promise<OcrResult> {
  if (useReal.gemini) {
    try {
      return await ocrWithGemini(bytes, opts);
    } catch (error) {
      console.warn(
        "[guday-geday] Gemini OCR failed; trying the next OCR provider.",
        (error as Error).message
      );
    }
  }

  if (useReal.vision) {
    try {
      return await ocrWithGoogleVision(bytes, opts);
    } catch (error) {
      console.warn(
        "[guday-geday] Google Vision failed; trying free Tesseract OCR.",
        (error as Error).message
      );
    }
  }

  try {
    return await ocrWithTesseract(bytes, opts);
  } catch (error) {
    console.warn(
      "[guday-geday] Tesseract OCR failed; using mock fixture.",
      (error as Error).message
    );
    const fixture = pickFixture(opts.fileName);
    return {
      text: fixture.text,
      provider: "mock:google-vision",
      mocked: true,
      fixtureKey: fixture.key,
    };
  }
}

async function ocrWithGoogleVision(
  bytes: Uint8Array,
  opts: { mimeType: string; fileName: string }
): Promise<OcrResult> {
  requireCredentials("Google Cloud Vision", {
    GOOGLE_VISION_API_KEY: env.vision.apiKey,
  });

  const content = Buffer.from(bytes).toString("base64");
  const isPdf = opts.mimeType === "application/pdf";
  const imageContext = { languageHints: ["am", "en"] };

  const endpoint = isPdf
    ? `https://vision.googleapis.com/v1/files:annotate?key=${env.vision.apiKey}`
    : `https://vision.googleapis.com/v1/images:annotate?key=${env.vision.apiKey}`;

  const body = isPdf
    ? {
        requests: [
          {
            inputConfig: { content, mimeType: "application/pdf" },
            features: [{ type: "DOCUMENT_TEXT_DETECTION" }],
            imageContext,
            pages: [1, 2, 3, 4, 5],
          },
        ],
      }
    : {
        requests: [
          {
            image: { content },
            features: [{ type: "DOCUMENT_TEXT_DETECTION" }],
            imageContext,
          },
        ],
      };

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(
      `Google Vision returned ${response.status}: ${await response.text()}`
    );
  }

  const payload = (await response.json()) as {
    responses?: (VisionTextAnnotation & {
      responses?: VisionTextAnnotation[];
    })[];
  };

  const first = payload.responses?.[0];
  if (first?.error?.message) {
    throw new Error(`Google Vision error: ${first.error.message}`);
  }

  const text = isPdf
    ? (first?.responses ?? [])
        .map((page) => page.fullTextAnnotation?.text ?? "")
        .join("\n\n")
        .trim()
    : (first?.fullTextAnnotation?.text ?? "").trim();

  if (!text) {
    throw new Error(
      "Google Vision found no text. The photo may be too blurry or too dark."
    );
  }

  return { text, provider: "google-vision", mocked: false };
}
