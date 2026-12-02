import PDFDocument from 'pdfkit';

export interface DocumentTemplateContent {
  headerTitle?: string;
  headerTag?: string;
  deliveryTitle?: string;
  deliveryIntro?: string;
  deliveryAckText?: string;
  policyTitle?: string;
  policyBody?: string;
  acknowledgmentTitle?: string;
  acknowledgmentText?: string;
  footerText?: string;
  itRepresentativeName?: string;
  previewEmployeeName?: string;
}

export interface DocumentSnapshot {
  deliveryDate: string;
  deliveryDateText: string;
  employeeName: string;
  employeeId: string;
  department: string;
  serialNumber: string;
  assetName: string;
  manufacturer: string;
  hardwareType: string;
  model: string;
  deviceName: string;
  chargerIncluded: string;
  assignedTo: string;
  accessories: string;
  itRepresentative: string;
  companyName: string;
}

function valueOrDash(value?: string | null): string {
  const text = (value || '').trim();
  return text || '—';
}

function replaceTokens(
  text: string | undefined,
  data: DocumentSnapshot,
): string {
  return (text || '').replace(
    /\{\{\s*([a-z_]+)\s*\}\}/gi,
    (_match, key: string) => {
      const values: Record<string, string> = {
        company_name: data.companyName,
        delivery_date: data.deliveryDateText,
        employee_name: data.employeeName,
        employee_id: data.employeeId,
        department: data.department,
        serial_number: data.serialNumber,
        asset_name: data.assetName,
        manufacturer: data.manufacturer,
        hardware_type: data.hardwareType,
        model: data.model,
        device_name: data.deviceName,
        charger_included: data.chargerIncluded,
        assigned_to: data.assignedTo,
        accessories: data.accessories,
        it_representative: data.itRepresentative,
      };
      return values[key.toLowerCase()] ?? '';
    },
  );
}

export async function renderDeliveryPdf(
  content: DocumentTemplateContent,
  snapshot: DocumentSnapshot,
  logo?: Buffer | null,
  signature?: Buffer | null,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 42, bottom: 50, left: 50, right: 50 },
      bufferPages: true,
      info: {
        Title: content.headerTitle || 'IT Asset Delivery Confirmation',
        Author: snapshot.companyName || 'ICCEnergy',
        Subject: `Asset delivery confirmation for ${snapshot.employeeName}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk) =>
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)),
    );
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const left = 50;
    const right = 50;
    const contentWidth = pageWidth - left - right;
    const bottomLimit = doc.page.height - 70;
    let y = 45;

    const ensureSpace = (height: number) => {
      if (y + height > bottomLimit) {
        doc.addPage();
        y = 50;
      }
    };

    if (logo && logo.length > 0) {
      try {
        doc.image(logo, left, y, { fit: [90, 42] });
      } catch {
        // Ignore a malformed logo; the document still renders.
      }
    }

    const titleX = logo && logo.length > 0 ? left + 105 : left;
    doc
      .font('Helvetica-Bold')
      .fontSize(15)
      .fillColor('#0f172a')
      .text(replaceTokens(content.headerTitle, snapshot), titleX, y, {
        width: contentWidth - (logo ? 105 : 0) - 135,
      });
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#64748b')
      .text(
        replaceTokens(content.headerTag, snapshot),
        pageWidth - right - 120,
        y + 2,
        { width: 120, align: 'right' },
      );

    y += 55;
    doc
      .moveTo(left, y)
      .lineTo(pageWidth - right, y)
      .lineWidth(1)
      .strokeColor('#cbd5e1')
      .stroke();
    y += 18;

    doc
      .font('Helvetica-Bold')
      .fontSize(17)
      .fillColor('#0f172a')
      .text(replaceTokens(content.deliveryTitle, snapshot), left, y, {
        width: contentWidth - 150,
      });
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#334155')
      .text(
        `Date: ${snapshot.deliveryDateText}`,
        pageWidth - right - 150,
        y + 3,
        { width: 150, align: 'right' },
      );
    y += 25;

    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#334155')
      .text(replaceTokens(content.deliveryIntro, snapshot), left, y, {
        width: contentWidth,
        lineGap: 2,
      });
    y = doc.y + 12;

    const fieldLabelWidth = 155;
    const fieldValueWidth = contentWidth - fieldLabelWidth;
    const tableRows: Array<[string, string]> = [
      ['Manufacturer', valueOrDash(snapshot.manufacturer)],
      ['Hardware Type', valueOrDash(snapshot.hardwareType)],
      ['Brand/Model', valueOrDash(snapshot.model)],
      ['Serial Number', valueOrDash(snapshot.serialNumber)],
      ['Device Name', valueOrDash(snapshot.deviceName)],
      ['Power Charger Included', snapshot.chargerIncluded],
      ['Assigned To', valueOrDash(snapshot.assignedTo)],
      ['Employee ID', valueOrDash(snapshot.employeeId)],
      ['Department', valueOrDash(snapshot.department)],
      ['Other', valueOrDash(snapshot.accessories)],
    ];

    for (const [label, value] of tableRows) {
      const textHeight = doc.heightOfString(value, {
        width: fieldValueWidth - 12,
      });
      const rowHeight = Math.max(23, textHeight + 12);
      ensureSpace(rowHeight);
      doc
        .rect(left, y, fieldLabelWidth, rowHeight)
        .fillAndStroke('#f8fafc', '#e2e8f0');
      doc
        .rect(left + fieldLabelWidth, y, fieldValueWidth, rowHeight)
        .fillAndStroke('#ffffff', '#e2e8f0');
      doc
        .font('Helvetica-Bold')
        .fontSize(8)
        .fillColor('#475569')
        .text(label, left + 6, y + 7, { width: fieldLabelWidth - 12 });
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#0f172a')
        .text(value, left + fieldLabelWidth + 6, y + 6, {
          width: fieldValueWidth - 12,
        });
      y += rowHeight;
    }

    y += 14;
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#334155')
      .text(replaceTokens(content.deliveryAckText, snapshot), left, y, {
        width: contentWidth,
        lineGap: 2,
      });
    y = doc.y + 16;

    const signatureLine = (
      label: string,
      value?: string,
      signatureImage?: Buffer | null,
    ) => {
      const hasImage = !!signatureImage && signatureImage.length > 0;
      ensureSpace(36);
      doc
        .font('Helvetica-Bold')
        .fontSize(8)
        .fillColor('#475569')
        .text(label, left, y, { width: 135 });
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#0f172a')
        .text(value || '', left + 140, y, { width: contentWidth - 140 });
      if (hasImage) {
        try {
          // Signature sits on the line without adding height, so pagination is unchanged.
          doc.image(signatureImage, left + 140, y + 4, {
            fit: [150, 20],
          });
        } catch {
          // Ignore a malformed signature; the line still renders.
        }
      }
      y += 15;
      doc
        .moveTo(left + 140, y)
        .lineTo(pageWidth - right, y)
        .lineWidth(0.7)
        .strokeColor('#94a3b8')
        .stroke();
      y += 12;
    };

    signatureLine('Employee Name', snapshot.employeeName);
    signatureLine('Employee Signature');
    signatureLine('Date', snapshot.deliveryDateText);
    y += 6;
    signatureLine(
      'IT Department Representative Name',
      snapshot.itRepresentative,
    );
    signatureLine('IT Department Representative Signature', '', signature);
    signatureLine('Date');

    doc.addPage();
    y = 50;
    doc
      .font('Helvetica-Bold')
      .fontSize(14)
      .fillColor('#0f172a')
      .text(replaceTokens(content.policyTitle, snapshot), left, y, {
        width: contentWidth,
      });
    y = doc.y + 12;

    const policyLines = replaceTokens(content.policyBody, snapshot).split('\n');
    for (const rawLine of policyLines) {
      const line = rawLine.trim();
      if (!line) {
        y += 4;
        continue;
      }
      if (/^\d+\./.test(line)) {
        ensureSpace(18);
        doc
          .font('Helvetica-Bold')
          .fontSize(10)
          .fillColor('#334155')
          .text(line, left, y, { width: contentWidth });
        y = doc.y + 3;
      } else if (line.startsWith('- ')) {
        ensureSpace(15);
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor('#475569')
          .text(`• ${line.slice(2)}`, left + 10, y, {
            width: contentWidth - 10,
            lineGap: 1,
          });
        y = doc.y + 2;
      } else {
        ensureSpace(15);
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor('#475569')
          .text(line, left, y, { width: contentWidth, lineGap: 2 });
        y = doc.y + 2;
      }
    }

    y += 14;
    ensureSpace(100);
    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .fillColor('#0f172a')
      .text(replaceTokens(content.acknowledgmentTitle, snapshot), left, y, {
        width: contentWidth,
      });
    y = doc.y + 8;
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#334155')
      .text(replaceTokens(content.acknowledgmentText, snapshot), left, y, {
        width: contentWidth,
        lineGap: 2,
      });
    y = doc.y + 18;

    signatureLine('Employee Name', snapshot.employeeName);
    signatureLine('Employee Signature');
    signatureLine('Date', snapshot.deliveryDateText);
    y += 6;
    signatureLine(
      'IT Department Representative Name',
      snapshot.itRepresentative,
    );
    signatureLine('IT Department Representative Signature', '', signature);
    signatureLine('Date', snapshot.deliveryDateText);

    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index++) {
      doc.switchToPage(index);
      doc.page.margins.bottom = 0;
      const footerY = doc.page.height - 34;
      doc
        .moveTo(left, footerY - 8)
        .lineTo(pageWidth - right, footerY - 8)
        .lineWidth(0.5)
        .strokeColor('#cbd5e1')
        .stroke();
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#64748b')
        .text(replaceTokens(content.footerText, snapshot), left, footerY, {
          width: contentWidth - 60,
          lineBreak: false,
          ellipsis: true,
        });
      doc.text(
        `Page ${index + 1} of ${range.count}`,
        pageWidth - right - 55,
        footerY,
        {
          width: 55,
          align: 'right',
        },
      );
    }

    doc.end();
  });
}
