// ============================================
// grid-split-server (M3.1) — 服务端 grid 切片
// 用 sharp.extract 切一张 rows×cols 的大图为多张 dataURI
// 给 multi-view / mark-edit 等 server actions 用
// ============================================

import 'server-only';
import sharp from 'sharp';

/**
 * 把一张 rows×cols 的网格图切成多张 webp dataURI
 * @param imageDataUri base64 data URI(可以是 png/jpg/webp)
 * @param rows 行数
 * @param cols 列数
 * @param expectedCount 期望切片数(< rows*cols 时丢弃尾部空格)
 */
export async function splitGridImage(
  imageDataUri: string,
  rows: number,
  cols: number,
  expectedCount: number,
): Promise<string[]> {
  const m = imageDataUri.match(/^data:[^;]+;base64,(.+)$/);
  const buf = Buffer.from(m ? m[1] : imageDataUri, 'base64');
  const meta = await sharp(buf).metadata();
  const totalW = meta.width ?? 0;
  const totalH = meta.height ?? 0;
  if (!totalW || !totalH) throw new Error('grid-split: image has no width/height');

  const cellW = Math.floor(totalW / cols);
  const cellH = Math.floor(totalH / rows);

  const out: string[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (out.length >= expectedCount) return out;
      const piece = await sharp(buf)
        .extract({ left: c * cellW, top: r * cellH, width: cellW, height: cellH })
        .webp({ quality: 90 })
        .toBuffer();
      out.push(`data:image/webp;base64,${piece.toString('base64')}`);
    }
  }
  return out;
}
