import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { randomUUID } from "crypto";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

/**
 * Free Amharic neural speech via Microsoft Edge Read Aloud (no API key).
 *
 * Voices:
 * - am-ET-MekdesNeural (female)
 * - am-ET-AmehaNeural (male)
 */
export async function speakWithEdgeTts(
  text: string,
  opts: { voice?: string } = {}
): Promise<{
  mode: "audio";
  audioBase64: string;
  mimeType: string;
  provider: string;
  mocked: false;
}> {
  const voice = opts.voice || process.env.EDGE_TTS_VOICE || "am-ET-MekdesNeural";
  const dir = path.join(os.tmpdir(), `guday-edge-${randomUUID()}`);
  await fs.mkdir(dir, { recursive: true });

  try {
    const tts = new MsEdgeTTS();
    await tts.setMetadata(
      voice,
      OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
    );

    // Escape XML special characters so user/model text cannot break SSML.
    const safeText = text
      .slice(0, 1200)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");

    const { audioFilePath } = await tts.toFile(dir, safeText);
    tts.close();

    const buffer = await fs.readFile(audioFilePath);
    if (buffer.length < 100) {
      throw new Error("Edge TTS produced an empty audio file");
    }

    return {
      mode: "audio",
      audioBase64: buffer.toString("base64"),
      mimeType: "audio/mpeg",
      provider: `edge-tts:${voice}`,
      mocked: false,
    };
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
