import { AssetLabelService } from './asset-label.service';

describe('AssetLabelService HTML escaping', () => {
  it('escapes asset and organisation fields in generated print HTML', () => {
    const service = new AssetLabelService();
    const html = service.generatePrintHtml({
      name: '<img src=x onerror=alert(1)>',
      serialNumber: '"><script>alert(1)</script>',
      categoryName: '<b>Laptop</b>',
      locationName: '<svg onload=alert(1)>',
      orgName: '<script>alert(1)</script>'
    }, 'standard', '', '');

    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<svg onload');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });
});
