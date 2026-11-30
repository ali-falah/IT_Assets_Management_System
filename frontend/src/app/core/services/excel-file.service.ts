import { Injectable } from '@angular/core';
import * as ExcelJS from 'exceljs';

function cellValue(value: ExcelJS.CellValue): any {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    if ('text' in value) return value.text;
    if ('result' in value) return value.result ?? '';
    if ('date' in value) return value.date;
  }
  return value;
}

@Injectable({ providedIn: 'root' })
export class ExcelFileService {
  async readRows(file: File): Promise<any[][]> {
    if (file.size > 10 * 1024 * 1024) {
      throw new Error('Excel files must be 10 MB or smaller.');
    }
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer() as any);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) return [];
    if (worksheet.rowCount > 10_000 || worksheet.columnCount > 100) {
      throw new Error('Excel files are limited to 10,000 rows and 100 columns.');
    }

    const rows: any[][] = [];
    worksheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
      const values: any[] = [];
      for (let column = 1; column <= worksheet.columnCount; column++) {
        values.push(cellValue(row.getCell(column).value));
      }
      rows[rowNumber - 1] = values;
    });
    return rows;
  }

  async downloadTemplate(data: any[][], fileName: string, sheetName: string): Promise<void> {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(sheetName);
    worksheet.addRows(data);
    worksheet.getRow(1).font = { bold: true };
    worksheet.columns.forEach(column => column.width = 25);

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
