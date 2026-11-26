import { describe, it, expect } from 'vitest';
import { matchItemByFilename, extractBobinaSerial } from '../../src/lib/sku-matcher.js';
import type { StockItem } from '../../src/db/schema.js';

describe('sku-matcher', () => {
  const mockItems: StockItem[] = [
    {
      id: 'item-1',
      name: 'DP100GTS Brilho 1,06 M',
      category: 'PAPER_MEDIA',
      subType: null,
      unit: 'm',
      width: 1.06,
      code: '0130',
      currentQuantity: 0,
      minQuantity: 50,
      imageUrl: null,
      label: null,
      status: 'AVAILABLE',
      createdAt: new Date(),
    },
    {
      id: 'item-2',
      name: 'RP400 Brilho 1,27 M',
      category: 'PAPER_MEDIA',
      subType: null,
      unit: 'm',
      width: 1.27,
      code: '0152',
      currentQuantity: 0,
      minQuantity: 50,
      imageUrl: null,
      label: null,
      status: 'AVAILABLE',
      createdAt: new Date(),
    },
    {
      id: 'item-3',
      name: 'Vinil Adesivo Especial',
      category: 'PAPER_MEDIA',
      subType: null,
      unit: 'm',
      width: 1.37,
      code: 'VINIL-ESP-01',
      currentQuantity: 0,
      minQuantity: 50,
      imageUrl: null,
      label: null,
      status: 'AVAILABLE',
      createdAt: new Date(),
    },
  ];

  it('deve extrair serial BOB-XXXX com diferentes delimitadores', () => {
    expect(extractBobinaSerial('12345_Cliente_BOB-1042_arte.pdf')).toBe('BOB-1042');
    expect(extractBobinaSerial('BOB1042_banner.tif')).toBe('BOB-1042');
    expect(extractBobinaSerial('[BOB-9988] Arquivo.pdf')).toBe('BOB-9988');
    expect(extractBobinaSerial('Arquivo_sem_bobina.pdf')).toBeNull();
  });

  it('deve encontrar item quando o código SKU estiver no nome do arquivo', () => {
    const res1 = matchItemByFilename('54321 - Loja X - [0130] - 100un.pdf', mockItems);
    expect(res1).not.toBeNull();
    expect(res1?.item.id).toBe('item-1');
    expect(res1?.token).toBe('0130');

    const res2 = matchItemByFilename('Item_VINIL-ESP-01_final.pdf', mockItems);
    expect(res2).not.toBeNull();
    expect(res2?.item.id).toBe('item-3');

    const res3 = matchItemByFilename('0152_placa.pdf', mockItems);
    expect(res3).not.toBeNull();
    expect(res3?.item.id).toBe('item-2');
  });

  it('deve retornar null quando o nome do arquivo NÃO contiver o SKU', () => {
    const res = matchItemByFilename('54321 - Loja X - Banner Promocional.pdf', mockItems);
    expect(res).toBeNull();
  });

  it('não deve fazer falso positivo com substring acidental de números', () => {
    // Ex: "10130" não deve casar com "0130"
    const res = matchItemByFilename('Pedido_10130_arte.pdf', mockItems);
    expect(res).toBeNull();
  });
});
