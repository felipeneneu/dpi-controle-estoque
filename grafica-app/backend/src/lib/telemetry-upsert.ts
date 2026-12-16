import type { Server as SocketIOServer } from 'socket.io';
import { eq, desc } from 'drizzle-orm';
import { db } from '../db/index.js';
import { machineTelemetry, type NewMachineTelemetry } from '../db/schema.js';
import { newId } from './ids.js';

type TelemetryFields = Omit<NewMachineTelemetry, 'id' | 'machineId' | 'createdAt'>;

/**
 * Atualiza a telemetria atual da máquina (1 linha por máquina) em vez de
 * acumular histórico infinito. Pula a escrita no banco quando nada mudou.
 */
export async function upsertMachineTelemetry(
  machineId: string,
  snap: TelemetryFields,
  io: SocketIOServer,
): Promise<void> {
  const latest = await db
    .select()
    .from(machineTelemetry)
    .where(eq(machineTelemetry.machineId, machineId))
    .orderBy(desc(machineTelemetry.createdAt))
    .limit(1)
    .get();

  const keys = Object.keys(snap) as Array<keyof TelemetryFields>;
  const changed =
    !latest ||
    keys.some((k) => {
      const nextVal = snap[k] ?? null;
      const prevVal = (latest[k] as unknown) ?? null;
      return nextVal !== prevVal;
    });

  let payload: Record<string, unknown> = { machineId, ...snap };

  if (!latest) {
    const id = newId();
    const createdAt = new Date();
    await db.insert(machineTelemetry).values({
      id,
      machineId,
      ...snap,
      createdAt,
    });
    payload = { id, machineId, ...snap, createdAt };
  } else if (changed) {
    const createdAt = new Date();
    await db
      .update(machineTelemetry)
      .set({ ...snap, createdAt })
      .where(eq(machineTelemetry.id, latest.id));
    payload = { ...latest, ...snap, createdAt };
  } else {
    payload = latest;
  }

  io.to('estoque').emit('machine:telemetry', payload);
}
