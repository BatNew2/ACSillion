import { readdir } from 'node:fs/promises';
import path from 'node:path';

const EXT = /\.(jpe?g|png|webp)$/i;

/** Lists which photo files exist in public/photos, so the client never requests a missing one. */
export async function GET() {
  let files: string[] = [];
  try {
    files = (await readdir(path.join(process.cwd(), 'public', 'photos'))).filter((f) => EXT.test(f)).sort();
  } catch {
    files = [];
  }
  return Response.json({ files });
}
