import { describe, expect, it } from 'vitest';
import { desktopPlatform } from './flags';

describe('desktopPlatform', () => {
  it('reconhece o sistema pelo WebView', () => {
    expect(desktopPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/131.0')).toBe('windows');
    expect(desktopPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit')).toBe(
      'macos',
    );
    expect(desktopPlatform('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit')).toBe('linux');
    expect(desktopPlatform('desconhecido')).toBeUndefined();
  });
});
