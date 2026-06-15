import type { MemoryNode } from '@prisma/client';

const MS_PER_DAY = 86400000;

// Decay rate por categoría (curva del olvido de Ebbinghaus)
export const DECAY_RATES: Record<string, number> = {
  SHORT: 0.5, // decae rápido, es efímero
  MEDIUM: 0.2, // decae moderado
  LONG: 0.05, // decae muy lento, casi permanente
};

// La fuerza decae desde el último refuerzo. Como nextReview = últimoRefuerzo +
// reviewInterval días, el último refuerzo se deriva sin guardar otro campo.
export function computeStrength(memory: MemoryNode): number {
  const decayRate = DECAY_RATES[memory.level] ?? DECAY_RATES.MEDIUM;
  const lastReinforced = memory.nextReview
    ? new Date(memory.nextReview.getTime() - memory.reviewInterval * MS_PER_DAY)
    : memory.createdAt;
  const daysElapsed = Math.max(0, (Date.now() - lastReinforced.getTime()) / MS_PER_DAY);
  const decayed = memory.strength * Math.exp(-decayRate * daysElapsed);
  return Math.max(0, Math.min(100, decayed));
}

function safeJsonParse(value: string | null, fallback: unknown) {
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

// Forma pública de una memoria: la API expone `category` (no `level`) y fechas ISO.
export function serializeMemory(m: MemoryNode) {
  return {
    id: m.id,
    content: m.content,
    category: m.level,
    created_at: m.createdAt.toISOString(),
    updated_at: m.updatedAt.toISOString(),
    target_date: m.targetDate ? m.targetDate.toISOString() : undefined,
    status: m.status,
    metadata: safeJsonParse(m.metadata, undefined),
    importance: m.importance,
    tags: m.tags ? m.tags.split(',').filter(Boolean) : [],
    source: m.source,
    notes: m.notes || undefined,
    linkedIds: safeJsonParse(m.linkedIds, []),
    strength: Math.round(computeStrength(m) * 10) / 10,
    next_review: m.nextReview ? m.nextReview.toISOString() : null,
    review_interval: m.reviewInterval,
    review_count: m.reviewCount,
  };
}

export type SerializedMemory = ReturnType<typeof serializeMemory>;
