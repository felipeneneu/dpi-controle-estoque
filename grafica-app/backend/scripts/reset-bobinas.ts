import { eq, and, isNotNull } from 'drizzle-orm';
import { db } from '../src/db/index.js';
import { bobinas, mimakiTestJobs, stockItems } from '../src/db/schema.js';

async function resetBobinas() {
  console.log('=== INICIANDO RESET GERAL DE BOBINAS ===');

  // 1. Desvincular de mimaki_test_jobs para manter integridade referencial
  const testJobsUpdated = await db
    .update(mimakiTestJobs)
    .set({ bobinaId: null })
    .where(isNotNull(mimakiTestJobs.bobinaId))
    .run();
  console.log(`[1/3] Vínculos em mimaki_test_jobs desvinculados: ${testJobsUpdated.rowsAffected ?? 0}`);

  // 2. Apagar todas as bobinas da tabela bobinas
  const bobinasDeleted = await db.delete(bobinas).run();
  console.log(`[2/3] Bobinas apagadas do banco de dados: ${bobinasDeleted.rowsAffected ?? 0}`);

  // 3. Zerar o saldo disponível das mídias em rolo (unidade 'm')
  const stockItemsUpdated = await db
    .update(stockItems)
    .set({
      currentQuantity: 0,
      status: 'OUT_OF_STOCK',
    })
    .where(
      and(
        eq(stockItems.category, 'PAPER_MEDIA'),
        eq(stockItems.unit, 'm')
      )
    )
    .run();
  console.log(`[3/3] Itens de mídia em rolo atualizados com saldo 0m: ${stockItemsUpdated.rowsAffected ?? 0}`);

  console.log('=== RESET DE BOBINAS CONCLUÍDO COM SUCESSO! ===');
  console.log('O estoque físico de rolos agora está zerado para criação manual um por um.');
}

resetBobinas().catch((err) => {
  console.error('Erro ao executar reset de bobinas:', err);
  process.exit(1);
});
