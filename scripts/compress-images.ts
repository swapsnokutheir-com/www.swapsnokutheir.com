import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

interface CompressResult {
  filePath: string;
  originalSize: number;
  compressedSize: number;
  savedBytes: number;
  savedPercent: number;
  skipped?: boolean;
  reason?: string;
}

const TARGET_DIRECTORIES = [
  path.resolve(process.cwd(), 'public'),
  path.resolve(process.cwd(), 'src/assets'),
];

const SUPPORTED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const MAX_DIMENSION = 2048; // Max width/height to prevent oversized payload while preserving ultra-high DPI luxury fidelity
const JPEG_QUALITY = 82;
const PNG_QUALITY = 84;
const WEBP_QUALITY = 82;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getAllImageFiles(dirPath: string): string[] {
  if (!fs.existsSync(dirPath)) return [];
  const results: string[] = [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...getAllImageFiles(fullPath));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (SUPPORTED_EXTENSIONS.has(ext)) {
        results.push(fullPath);
      }
    }
  }

  return results;
}

async function compressImage(filePath: string): Promise<CompressResult> {
  const stat = fs.statSync(filePath);
  const originalSize = stat.size;

  // Skip tiny files (< 5KB) to prevent degradation or headers inflation
  if (originalSize < 5 * 1024) {
    return {
      filePath,
      originalSize,
      compressedSize: originalSize,
      savedBytes: 0,
      savedPercent: 0,
      skipped: true,
      reason: 'File size < 5KB',
    };
  }

  const ext = path.extname(filePath).toLowerCase();
  const tempPath = `${filePath}.tmp_${Date.now()}`;

  try {
    const pipeline = sharp(filePath, { failOnError: false });
    const metadata = await pipeline.metadata();

    // Check if resizing is beneficial without upscaling
    let transformer = pipeline.rotate(); // Auto-rotate based on EXIF
    if (metadata.width && metadata.height) {
      if (metadata.width > MAX_DIMENSION || metadata.height > MAX_DIMENSION) {
        transformer = transformer.resize({
          width: metadata.width > metadata.height ? MAX_DIMENSION : undefined,
          height: metadata.height >= metadata.width ? MAX_DIMENSION : undefined,
          fit: 'inside',
          withoutEnlargement: true,
        });
      }
    }

    if (ext === '.jpg' || ext === '.jpeg') {
      transformer = transformer.jpeg({
        quality: JPEG_QUALITY,
        progressive: true,
        mozjpeg: true,
        chromaSubsampling: '4:2:0',
      });
    } else if (ext === '.png') {
      transformer = transformer.png({
        quality: PNG_QUALITY,
        compressionLevel: 9,
        palette: true,
      });
    } else if (ext === '.webp') {
      transformer = transformer.webp({
        quality: WEBP_QUALITY,
        effort: 6,
      });
    }

    await transformer.toFile(tempPath);

    const newStat = fs.statSync(tempPath);
    const compressedSize = newStat.size;

    // Only keep compressed file if it's actually smaller
    if (compressedSize < originalSize) {
      fs.renameSync(tempPath, filePath);
      const savedBytes = originalSize - compressedSize;
      const savedPercent = Number(((savedBytes / originalSize) * 100).toFixed(1));
      return {
        filePath,
        originalSize,
        compressedSize,
        savedBytes,
        savedPercent,
      };
    } else {
      // Clean up temp file
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      return {
        filePath,
        originalSize,
        compressedSize: originalSize,
        savedBytes: 0,
        savedPercent: 0,
        skipped: true,
        reason: 'Already well-optimized',
      };
    }
  } catch (error) {
    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    return {
      filePath,
      originalSize,
      compressedSize: originalSize,
      savedBytes: 0,
      savedPercent: 0,
      skipped: true,
      reason: error instanceof Error ? error.message : 'Compression failed',
    };
  }
}

async function main() {
  console.log('='.repeat(70));
  console.log('SWAPNO KUTHEIR — High-Resolution Image Compression Studio (Sharp)');
  console.log('Target directories:', TARGET_DIRECTORIES.map((d) => path.relative(process.cwd(), d)).join(', '));
  console.log('='.repeat(70));

  const allFiles: string[] = [];
  for (const dir of TARGET_DIRECTORIES) {
    allFiles.push(...getAllImageFiles(dir));
  }

  console.log(`Found ${allFiles.length} image files to inspect.\n`);

  const results: CompressResult[] = [];
  let totalOriginal = 0;
  let totalCompressed = 0;

  for (let i = 0; i < allFiles.length; i++) {
    const file = allFiles[i];
    const relPath = path.relative(process.cwd(), file);
    process.stdout.write(`[${i + 1}/${allFiles.length}] Compressing: ${relPath}... `);

    const res = await compressImage(file);
    results.push(res);
    totalOriginal += res.originalSize;
    totalCompressed += res.compressedSize;

    if (res.skipped) {
      console.log(`⏩ Skipped (${res.reason || 'Not needed'})`);
    } else {
      console.log(
        `✅ Saved ${formatBytes(res.savedBytes)} (-${res.savedPercent}%) [${formatBytes(
          res.originalSize
        )} ➔ ${formatBytes(res.compressedSize)}]`
      );
    }
  }

  const totalSaved = totalOriginal - totalCompressed;
  const totalPercent = totalOriginal > 0 ? ((totalSaved / totalOriginal) * 100).toFixed(1) : '0';

  console.log('\n' + '='.repeat(70));
  console.log('COMPRESSION SUMMARY REPORT');
  console.log('='.repeat(70));
  console.log(`Total original payload  : ${formatBytes(totalOriginal)}`);
  console.log(`Total compressed payload: ${formatBytes(totalCompressed)}`);
  console.log(`Total bandwidth saved   : ${formatBytes(totalSaved)} (-${totalPercent}%)`);
  console.log('All processed images preserved exact paths and aspect ratios.');
  console.log('='.repeat(70));
}

main().catch((err) => {
  console.error('Fatal compression error:', err);
  process.exit(1);
});
