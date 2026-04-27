// ============================================
// /api/images/[filename] (M2.2)
// 默认返回原图;?size=thumb 256px webp;?size=preview 1024px webp
// ============================================

import { NextRequest, NextResponse } from 'next/server';
import {
  readImageBuffer,
  getThumbBuffer,
  getPreviewBuffer,
  mimeForFile,
} from '@/lib/image-pipeline';

interface RouteContext {
  params: Promise<{ filename: string }>;
}

export async function GET(req: NextRequest, ctx: RouteContext) {
  const { filename: rawFilename } = await ctx.params;
  const filename = decodeURIComponent(rawFilename);

  // 防止路径穿越
  if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    return new NextResponse('invalid filename', { status: 400 });
  }

  const size = req.nextUrl.searchParams.get('size'); // 'thumb' | 'preview' | null

  let buffer: Buffer | null = null;
  let mime: string;

  if (size === 'thumb') {
    buffer = await getThumbBuffer(filename);
    mime = 'image/webp';
  } else if (size === 'preview') {
    buffer = await getPreviewBuffer(filename);
    mime = 'image/webp';
  } else {
    buffer = readImageBuffer(filename);
    mime = mimeForFile(filename);
  }

  if (!buffer) {
    return new NextResponse('not found', { status: 404 });
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': mime,
      // 长期缓存(filename 含 hash,内容不变)
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Length': String(buffer.length),
    },
  });
}
