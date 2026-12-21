import fs from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const MAX_INITIAL_JS_GZIP_KB = 135;
const MAX_INITIAL_CSS_GZIP_KB = 20;

async function fileSizeGzipKb(filePath: string): Promise<number> {
  const buf = await fs.readFile(filePath);
  return gzipSync(buf).length / 1024;
}

function extractAssetRefs(html: string): { js: string[]; css: string[] } {
  const js = new Set<string>();
  const css = new Set<string>();

  for (const m of html.matchAll(/<script[^>]+type="module"[^>]+src="([^"]+)"/g)) {
    if (m[1]) js.add(m[1]);
  }
  for (const m of html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/g)) {
    if (m[1]) js.add(m[1]);
  }
  for (const m of html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)) {
    if (m[1]) css.add(m[1]);
  }

  return { js: [...js], css: [...css] };
}

async function main(): Promise<void> {
  const distDir = path.join(process.cwd(), 'dist');
  const htmlPath = path.join(distDir, 'index.html');
  const html = await fs.readFile(htmlPath, 'utf8');
  const refs = extractAssetRefs(html);

  const errors: string[] = [];

  for (const ref of refs.js) {
    if (/firebase|chart-vendor/i.test(ref)) {
      errors.push(`Lazy-only vendor leaked into initial HTML load: ${ref}`);
    }
  }

  let totalJsGzip = 0;
  console.log('Initial JS chunks:');
  for (const ref of refs.js) {
    const clean = ref.replace(/^\//, '');
    const kb = await fileSizeGzipKb(path.join(distDir, clean));
    totalJsGzip += kb;
    console.log(`  - ${clean}: ${kb.toFixed(2)} kB gzip`);
  }

  let totalCssGzip = 0;
  console.log('Initial CSS chunks:');
  for (const ref of refs.css) {
    const clean = ref.replace(/^\//, '');
    const kb = await fileSizeGzipKb(path.join(distDir, clean));
    totalCssGzip += kb;
    console.log(`  - ${clean}: ${kb.toFixed(2)} kB gzip`);
  }

  console.log(
    `Totals: JS ${totalJsGzip.toFixed(2)} / ${MAX_INITIAL_JS_GZIP_KB} kB gzip, CSS ${totalCssGzip.toFixed(2)} / ${MAX_INITIAL_CSS_GZIP_KB} kB gzip`,
  );

  if (totalJsGzip > MAX_INITIAL_JS_GZIP_KB) {
    errors.push(
      `Initial JS (${totalJsGzip.toFixed(2)} kB gzip) exceeds budget (${MAX_INITIAL_JS_GZIP_KB} kB gzip)`,
    );
  }
  if (totalCssGzip > MAX_INITIAL_CSS_GZIP_KB) {
    errors.push(
      `Initial CSS (${totalCssGzip.toFixed(2)} kB gzip) exceeds budget (${MAX_INITIAL_CSS_GZIP_KB} kB gzip)`,
    );
  }

  for (const required of ['sw.js', 'manifest.webmanifest']) {
    const stat = await fs.stat(path.join(distDir, required)).catch(() => null);
    if (!stat || stat.size === 0) {
      errors.push(`Missing or empty PWA artifact: dist/${required}`);
    }
  }

  if (errors.length > 0) {
    console.error(`Bundle/PWA budget check failed:\n${errors.join('\n')}`);
    process.exit(1);
  }

  console.log('Bundle & PWA budget check passed.');
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
