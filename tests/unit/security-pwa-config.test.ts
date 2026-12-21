import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

interface HeaderRule {
  source: string;
  headers: Array<{ key: string; value: string }>;
}

interface FirebaseJson {
  firestore?: { rules?: string };
  hosting?: { headers?: HeaderRule[]; rewrites?: Array<{ source: string; destination: string }> };
}

describe('security headers & firestore rules baseline', () => {
  it('enforces strict CSP, HSTS, and PWA caching headers in firebase.json', async () => {
    const raw = await fs.readFile(path.join(process.cwd(), 'firebase.json'), 'utf8');
    const cfg = JSON.parse(raw) as FirebaseJson;

    expect(cfg.firestore?.rules).toBe('firestore.rules');
    const globalRule = cfg.hosting?.headers?.find((h) => h.source === '**');
    expect(globalRule).toBeDefined();

    const map = new Map(globalRule?.headers.map((h) => [h.key, h.value]) ?? []);
    const csp = map.get('Content-Security-Policy') ?? '';

    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("font-src 'self'");

    expect(map.get('Strict-Transport-Security')).toContain('max-age=');
    expect(map.get('X-Content-Type-Options')).toBe('nosniff');
    expect(map.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(map.get('Permissions-Policy')).toBeDefined();

    const swRule = cfg.hosting?.headers?.find((h) => h.source === '/sw.js');
    expect(
      swRule?.headers.some((h) => h.key === 'Cache-Control' && h.value.includes('no-cache')),
    ).toBe(true);

    const assetsRule = cfg.hosting?.headers?.find((h) => h.source === '/assets/**');
    expect(
      assetsRule?.headers.some((h) => h.key === 'Cache-Control' && h.value.includes('immutable')),
    ).toBe(true);
  });

  it('keeps firestore.rules hardened with allowlist, append-only attempts, and default deny', async () => {
    const rules = await fs.readFile(path.join(process.cwd(), 'firestore.rules'), 'utf8');

    expect(rules).toContain("rules_version = '2'");
    expect(rules).toContain('match /allowlist/{email}');
    expect(rules).toContain('allow write: if false');
    expect(rules).toContain('match /families/{familyId}');
    expect(rules).toContain('match /profiles/{profileId}');
    expect(rules).toContain("profileId != 'default'");
    expect(rules).toContain('match /attempts/{attemptId}');
    expect(rules).toContain('allow update: if false;');
    expect(rules).toContain('allow delete: if isFamilyMember(familyId);');
    expect(rules).toContain('match /redeemLog/{redeemId}');
    expect(rules).toContain("hasOnly(['paid'])");
    expect(rules).toContain('match /{document=**}');
  });
});
