import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

export const PT_PER_MM = 72 / 25.4; // ~2.83465 pt por mm

export const SHEET_WIDTH_MM = 330;
export const SHEET_HEIGHT_MM = 480;
export const MARGIN_MM = 6;
export const LABEL_WIDTH_MM = 70;
export const LABEL_HEIGHT_MM = 20;

export interface Label70x20Item {
  id: string;
  sku: string;
  name: string;
  copies?: number;
}

export interface CellPosition {
  index: number;
  col: number;
  row: number;
  xPt: number;
  yPt: number;
  widthPt: number;
  heightPt: number;
}

export interface Layout70x20 {
  cols: number;
  rows: number;
  capacityPerSheet: number;
  gapMm: number;
  marginMm: number;
  cells: CellPosition[];
}

/**
 * Calcula a grade exata da folha 330x480mm com margens de 6mm
 * e etiquetas 70x20mm com o gap configurado pelo operador.
 */
export function calculate70x20Layout(gapMm: number = 2, marginMm: number = MARGIN_MM): Layout70x20 {
  const sheetWidthPt = SHEET_WIDTH_MM * PT_PER_MM;
  const sheetHeightPt = SHEET_HEIGHT_MM * PT_PER_MM;
  const marginPt = marginMm * PT_PER_MM;
  const gapPt = gapMm * PT_PER_MM;
  const labelWidthPt = LABEL_WIDTH_MM * PT_PER_MM;
  const labelHeightPt = LABEL_HEIGHT_MM * PT_PER_MM;

  const utilWidthPt = sheetWidthPt - 2 * marginPt;
  const utilHeightPt = sheetHeightPt - 2 * marginPt;

  const cols = Math.floor((utilWidthPt + gapPt) / (labelWidthPt + gapPt));
  const rows = Math.floor((utilHeightPt + gapPt) / (labelHeightPt + gapPt));

  // Centralização da grade na área útil
  const totalGridWidthPt = cols * labelWidthPt + (cols - 1) * gapPt;
  const totalGridHeightPt = rows * labelHeightPt + (rows - 1) * gapPt;

  const offsetXPt = marginPt + (utilWidthPt - totalGridWidthPt) / 2;
  const offsetYPt = marginPt + (utilHeightPt - totalGridHeightPt) / 2;

  const cells: CellPosition[] = [];
  let index = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const xPt = offsetXPt + c * (labelWidthPt + gapPt);
      // Top-down: r=0 no topo da folha
      const yPt = sheetHeightPt - offsetYPt - (r + 1) * labelHeightPt - r * gapPt;

      cells.push({
        index,
        col: c,
        row: r,
        xPt,
        yPt,
        widthPt: labelWidthPt,
        heightPt: labelHeightPt,
      });
      index++;
    }
  }

  return {
    cols,
    rows,
    capacityPerSheet: cols * rows,
    gapMm,
    marginMm,
    cells,
  };
}

/**
 * Gera o documento PDF com imposição das etiquetas 70x20mm na folha 330x480mm.
 * Inclui:
 * - Linhas demarcatórias no tamanho final (70x20mm) para corte com estilete
 * - Linha 1: SKU em negrito (topo)
 * - Linha 2: Nome do Material (embaixo)
 */
export async function generate70x20ImpositionPdf(
  items: Label70x20Item[],
  gapMm: number = 2,
  marginMm: number = MARGIN_MM
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const layout = calculate70x20Layout(gapMm, marginMm);
  const sheetWidthPt = SHEET_WIDTH_MM * PT_PER_MM;
  const sheetHeightPt = SHEET_HEIGHT_MM * PT_PER_MM;

  // Expande a lista com base nas cópias solicitadas
  const flatLabels: Label70x20Item[] = [];
  for (const item of items) {
    const count = item.copies && item.copies > 0 ? item.copies : 1;
    for (let i = 0; i < count; i++) {
      flatLabels.push(item);
    }
  }

  if (flatLabels.length === 0) {
    throw new Error("Nenhuma etiqueta para imprimir.");
  }

  const totalSheets = Math.ceil(flatLabels.length / layout.capacityPerSheet);

  for (let sheetIdx = 0; sheetIdx < totalSheets; sheetIdx++) {
    const page = pdfDoc.addPage([sheetWidthPt, sheetHeightPt]);
    const startIndex = sheetIdx * layout.capacityPerSheet;
    const sheetLabels = flatLabels.slice(startIndex, startIndex + layout.capacityPerSheet);

    // Carimbo de rodapé técnico (slugline)
    const timestamp = new Date().toLocaleString("pt-BR");
    page.drawText(
      `GraficaOS · Etiquetas 70x20mm · Folha ${sheetIdx + 1}/${totalSheets} · Total: ${flatLabels.length} un · Impresso em ${timestamp}`,
      {
        x: marginMm * PT_PER_MM,
        y: (marginMm / 2) * PT_PER_MM,
        size: 7,
        font: fontRegular,
        color: rgb(0.5, 0.5, 0.5),
      }
    );

    for (let i = 0; i < sheetLabels.length; i++) {
      const cell = layout.cells[i];
      if (!cell) break;
      const label = sheetLabels[i];

      // 1. Moldura de corte retangular para estilete (70 x 20 mm)
      page.drawRectangle({
        x: cell.xPt,
        y: cell.yPt,
        width: cell.widthPt,
        height: cell.heightPt,
        borderWidth: 0.5,
        borderColor: rgb(0, 0, 0),
        color: rgb(1, 1, 1),
      });

      // 2. Linha 1: SKU em Negrito (topo)
      const skuText = label.sku ? label.sku.trim().toUpperCase() : "SEM SKU";
      const skuSize = 11;
      const skuWidth = fontBold.widthOfTextAtSize(skuText, skuSize);
      const skuX = cell.xPt + (cell.widthPt - skuWidth) / 2;
      const skuY = cell.yPt + cell.heightPt - 13;

      page.drawText(skuText, {
        x: Math.max(cell.xPt + 4, skuX),
        y: skuY,
        size: skuSize,
        font: fontBold,
        color: rgb(0, 0, 0),
      });

      // 3. Linha 2: Nome do Material (embaixo)
      let nameText = label.name ? label.name.trim() : "-";
      const maxTextWidth = cell.widthPt - 8;
      let nameSize = 8.5;
      
      // Trunca se muito longo para não transbordar o estilete
      while (fontRegular.widthOfTextAtSize(nameText, nameSize) > maxTextWidth && nameText.length > 5) {
        nameText = nameText.slice(0, -2).trim() + "…";
      }

      const nameWidth = fontRegular.widthOfTextAtSize(nameText, nameSize);
      const nameX = cell.xPt + (cell.widthPt - nameWidth) / 2;
      const nameY = cell.yPt + 7;

      page.drawText(nameText, {
        x: Math.max(cell.xPt + 4, nameX),
        y: nameY,
        size: nameSize,
        font: fontRegular,
        color: rgb(0.2, 0.2, 0.2),
      });
    }
  }

  return await pdfDoc.save();
}

/**
 * Abre o PDF gerado em uma nova aba do navegador para visualização e impressão imediata.
 */
export function openPdfBlobInNewTab(pdfBytes: Uint8Array, filename: string = "etiquetas_70x20mm.pdf") {
  const blob = new Blob([pdfBytes as unknown as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank");
  if (!win) {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}
