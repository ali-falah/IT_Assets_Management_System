import { TestBed } from '@angular/core/testing';
import * as ExcelJS from 'exceljs';
import { ExcelFileService } from './excel-file.service';

describe('ExcelFileService', () => {
  let service: ExcelFileService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [ExcelFileService] });
    service = TestBed.inject(ExcelFileService);
  });

  it('reads worksheet rows with ExcelJS', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Assets');
    sheet.addRow(['Name', 'Serial']);
    sheet.addRow(['Laptop', 'SN-1']);
    const buffer = await workbook.xlsx.writeBuffer();
    const file = new File([buffer as BlobPart], 'assets.xlsx');

    const rows = await service.readRows(file);
    expect(rows[0]).toEqual(['Name', 'Serial']);
    expect(rows[1]).toEqual(['Laptop', 'SN-1']);
  });
});
