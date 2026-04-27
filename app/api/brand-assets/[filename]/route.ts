// /api/brand-assets/[filename] (M5)
import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import { getBrandAssetPath } from '@/lib/brand-asset-uploader';
import { mimeForFile } from '@/lib/image-pipeline';

interface RouteContext {
  params: Promise<{ filename: string }>;
}

export async function GET(_req: NextRequest, ctx: RouteContext) {
  const { filename: raw } = await ctx.params;
  const filename = decodeURIComponent(raw);
  if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    return new NextResponse('invalid filename', { status: 400 });
  }
  const fp = getBrandAssetPath(filename);
  if (!fs.existsSync(fp)) return new NextResponse('not found', { status: 404 });
  const buf = fs.readFileSync(fp);
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      'Content-Type': mimeForFile(filename),
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
