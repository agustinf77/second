import prisma from '@/lib/prisma';
import type { MemoryNode } from '@prisma/client';

const MS_PER_DAY = 86400000;
const MAX_REVIEW_INTERVAL_DAYS = 365;

// Memorias activas cuya próxima revisión ya venció, en el mismo orden que usa
// el digest de Telegram (el usuario responde con índices 1-based sobre esta lista).
export function getDueMemories(): Promise<MemoryNode[]> {
  return prisma.memoryNode.findMany({
    where: {
      status: 'ACTIVE',
      nextReview: { lte: new Date() },
    },
    orderBy: [{ nextReview: 'asc' }, { createdAt: 'asc' }],
  });
}

// El usuario confirmó que recuerda la memoria: el intervalo se duplica
// (1 → 2 → 4 → 8...), la fuerza vuelve a 100 y se agenda la próxima revisión.
export function reinforceMemory(memory: MemoryNode): Promise<MemoryNode> {
  const newInterval = Math.min(Math.max(memory.reviewInterval, 1) * 2, MAX_REVIEW_INTERVAL_DAYS);
  return prisma.memoryNode.update({
    where: { id: memory.id },
    data: {
      strength: 100,
      reviewInterval: newInterval,
      reviewCount: memory.reviewCount + 1,
      nextReview: new Date(Date.now() + newInterval * MS_PER_DAY),
    },
  });
}

export function buildDigestMessage(due: MemoryNode[]): string {
  const lines = due.map((m, i) => `${i + 1}. "${m.content}"`);
  return [
    '🧠 NEONCORTEX — Revisión diaria',
    '',
    '¿Recordás esto?',
    ...lines,
    '',
    'Respondé con los números que recordás (ej: "1 3")',
  ].join('\n');
}
