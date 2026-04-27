// /api/fonts/[filename] (M5)
import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import { getFontPath } from '@/lib/brand-asset-uploader';

const MIME: Record<string, string> = {
  ttf: 'font/ttf',
  otf: 'font/otf',
  woff: 'font/woff',
  woff2: 'font/woff2',
};

interface RouteContext {
  params: Promise<{ filename: string }>;
}

export async function GET(_req: NextRequest, ctx: RouteContext) {
  const { filename: raw } = await ctx.params;
  const filename = decodeURIComponent(raw);
  if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    return new NextResponse('invalid filename', { status: 400 });
  }
  const fp = getFontPath(filename);
  if (!fs.existsSync(fp)) return new NextResponse('not found', { status: 404 });
  const ext = filename.split('.').pop()?.toLowerCase() ?? 'ttf';
  const buf = fs.readFileSync(fp);
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Access-Control-Allow-Origin': '*',  // 字体跨域常需要
    },
  });
}
