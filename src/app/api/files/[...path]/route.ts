import { readUpload } from "@/lib/db/store";
import { handle, notFound } from "@/lib/http";

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
  pdf: "application/pdf",
};

/**
 * Serves files from the local upload folder for previews and errand proof
 * photos. Access is not scoped per user yet — acceptable while the store is a
 * local dev folder, but it must become a signed Supabase Storage URL before
 * anyone's real ID photo is in here.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> }
): Promise<Response> {
  return handle(async () => {
    const { path } = await context.params;
    const storagePath = path.join("/");
    const extension = storagePath.split(".").pop()?.toLowerCase() ?? "";

    try {
      const bytes = await readUpload(storagePath);
      return new Response(new Uint8Array(bytes), {
        headers: {
          "Content-Type": CONTENT_TYPES[extension] ?? "application/octet-stream",
          "Cache-Control": "private, max-age=300",
        },
      });
    } catch {
      return notFound("File not found.");
    }
  });
}
