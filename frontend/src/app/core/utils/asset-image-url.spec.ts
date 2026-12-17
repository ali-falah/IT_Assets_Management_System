import { resolveAssetImageUrl } from './asset-image-url';

describe('resolveAssetImageUrl', () => {
  it('prefixes backend-relative private file paths with the API base', () => {
    expect(resolveAssetImageUrl('/files/content/assets/image.png')).toBe('/api/files/content/assets/image.png');
  });

  it('keeps absolute and data URLs unchanged', () => {
    expect(resolveAssetImageUrl('https://cdn.example.com/image.png')).toBe('https://cdn.example.com/image.png');
    expect(resolveAssetImageUrl('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
    expect(resolveAssetImageUrl(null)).toBe('');
  });
});
