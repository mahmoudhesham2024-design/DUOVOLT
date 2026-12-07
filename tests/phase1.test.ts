import { describe, expect, it } from 'vitest';
import en from '../src/locales/en.json';
import ar from '../src/locales/ar.json';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

describe('Phase 1 — Foundation Integrity', () => {
  it('maintains 100% key parity between en.json and ar.json', () => {
    const enKeys = collectKeys(en as Record<string, unknown>);
    const arKeys = collectKeys(ar as Record<string, unknown>);
    expect(arKeys).toEqual(enKeys);
  });

  it('uses neutral public theme display names without exposing personal names (AUD-008)', () => {
    const serialized = JSON.stringify({ en, ar }).toLowerCase();
    expect(serialized).not.toContain('saeed');
    expect(serialized).not.toContain('سعيد');
    expect(serialized).not.toContain('project owner');
  });

  it('contains all three distinct themes in both locales', () => {
    expect(en.themes.telemetry.name).toBeTruthy();
    expect(en.themes.atelier.name).toBeTruthy();
    expect(en.themes.neutral.name).toBeTruthy();
    expect(ar.themes.telemetry.name).toBeTruthy();
    expect(ar.themes.atelier.name).toBeTruthy();
    expect(ar.themes.neutral.name).toBeTruthy();
  });
});
