import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { classifyMemory } from '@/lib/gemini';
import { sendMessage, validateWebhookSecret } from '@/lib/telegram';
import { buildDigestMessage, getDueMemories, reinforceMemory } from '@/lib/review';

export const dynamic = 'force-dynamic';

const MS_PER_DAY = 86400000;

const CATEGORY_LABELS: Record<string, string> = {
  SHORT: '🟢 RAM (corto plazo)',
  MEDIUM: '🟣 CACHE (mediano plazo)',
  LONG: '🔴 VAULT (largo plazo)',
};

// Una respuesta tipo "1 3" confirma por índice las memorias del digest de
// revisión (mismo orden que getDueMemories, que es el que usa el digest).
async function handleReviewReply(chatId: number, text: string): Promise<void> {
  const due = await getDueMemories();
  if (due.length === 0) {
    await sendMessage(chatId, 'No hay revisiones pendientes en este momento.');
    return;
  }

  const indices = Array.from(new Set(
    text.split(/[\s,]+/).map(Number).filter((n) => n >= 1 && n <= due.length)
  ));

  if (indices.length === 0) {
    await sendMessage(chatId, `Números fuera de rango. Hay ${due.length} memorias pendientes de revisión.`);
    return;
  }

  const reinforced: string[] = [];
  for (const i of indices) {
    const updated = await reinforceMemory(due[i - 1]);
    reinforced.push(`✓ "${updated.content}" → próxima revisión en ${updated.reviewInterval} días`);
  }

  await sendMessage(chatId, `🧠 ${reinforced.length} memoria(s) reforzada(s):\n${reinforced.join('\n')}`);
}

export async function POST(request: Request) {
  if (!validateWebhookSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const message = body?.message;

  if (!message?.text || !message?.chat?.id) {
    return NextResponse.json({ ok: true });
  }

  const chatId: number = message.chat.id;
  const text: string = message.text.trim();

  try {
    if (text === '/review') {
      const due = await getDueMemories();
      await sendMessage(
        chatId,
        due.length > 0 ? buildDigestMessage(due) : 'No hay revisiones pendientes. 🧠✨'
      );
      return NextResponse.json({ ok: true });
    }

    if (text.startsWith('/')) {
      await sendMessage(
        chatId,
        'NeonCortex activo. Mandame cualquier cosa que quieras recordar y la clasifico automáticamente.\n\n/review — ver memorias pendientes de revisión'
      );
      return NextResponse.json({ ok: true });
    }

    if (/^[\d\s,]+$/.test(text)) {
      await handleReviewReply(chatId, text);
      return NextResponse.json({ ok: true });
    }

    const classification = await classifyMemory(text);

    await prisma.memoryNode.create({
      data: {
        content: classification.content,
        level: classification.category,
        targetDate: classification.target_date ? new Date(classification.target_date) : null,
        importance: classification.importance,
        source: 'TELEGRAM',
        nextReview: new Date(Date.now() + MS_PER_DAY),
      },
    });

    const label = CATEGORY_LABELS[classification.category];
    let confirmMsg = `✅ Guardado en ${label}\n"${classification.content}"`;

    if (classification.category === 'MEDIUM' && classification.target_date) {
      const diffDays = Math.ceil(
        (new Date(classification.target_date).getTime() - Date.now()) / MS_PER_DAY
      );
      confirmMsg += `\nT - ${diffDays} días`;
    }

    await sendMessage(chatId, confirmMsg);
  } catch (error) {
    console.error('Error processing Telegram message:', error);
    await sendMessage(chatId, '❌ Error al procesar el mensaje. Intentá de nuevo.');
  }

  return NextResponse.json({ ok: true });
}
