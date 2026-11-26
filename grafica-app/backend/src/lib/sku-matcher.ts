import type { StockItem } from '../db/schema.js';

export interface SkuMatchResult {
  item: StockItem;
  matchedBy: 'code' | 'bobinaSerial';
  token: string;
}

/**
 * Extrai serial de bobina padrão BOB-XXXX do nome do arquivo.
 */
export function extractBobinaSerial(filename: string): string | null {
  const match = filename.match(/(?:^|[\s\-_#[\](])(BOB[-_]?[A-Z0-9]{3,8})(?:$|[\s\-_#[\])])/i);
  if (!match) return null;
  let raw = match[1]!.toUpperCase().replace('_', '-');
  if (!raw.includes('-')) {
    raw = raw.replace(/^BOB([A-Z0-9]+)/i, 'BOB-$1');
  }
  return raw;
}

/**
 * Remove extensões comuns de arquivo de impressão.
 */
function cleanFilenameBase(filename: string): string {
  return filename.replace(/\.(pdf|tif|tiff|eps|jpg|jpeg|png)$/i, '');
}

/**
 * Verifica se o nome do arquivo contém explicitamente o SKU cadastrado (stock_items.code).
 * Regra: Apenas debita automaticamente se encontrar correspondência explícita no nome do arquivo.
 */
export function matchItemByFilename(
  filename: string,
  items: StockItem[],
): SkuMatchResult | null {
  if (!filename || !items || items.length === 0) return null;

  const base = cleanFilenameBase(filename);

  // Ordena por comprimento decrescente do código para priorizar códigos mais específicos
  const itemsWithCode = items
    .filter((i): i is StockItem & { code: string } => typeof i.code === 'string' && i.code.trim().length > 0)
    .sort((a, b) => b.code.length - a.code.length);

  for (const item of itemsWithCode) {
    const code = item.code.trim();
    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Delimitadores aceitos: início/fim de string, espaços, underlines, hífens, colchetes, parênteses
    const pattern = new RegExp(`(?:^|[\\s\\-_#\\[\\](])${escaped}(?:$|[\\s\\-_#\\[\\])])`, 'i');
    if (pattern.test(base)) {
      return {
        item,
        matchedBy: 'code',
        token: code,
      };
    }
  }

  return null;
}
