import { NextResponse } from 'next/server';
import { sendMessage } from '@/lib/telegram';
import { buildDigestMessage, getDueMemories } from '@/lib/review';

export const dynamic = 'force-dynamic';

// GET /api/cron/review-digest - Digest diario de spaced repetition vía Telegram.
// Pensado para Vercel Cron (ver vercel.json, corre 9am UTC). Protegido con
// CRON_SECRET (Vercel lo manda como "Authorization: Bearer <secret>").
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const chatId = Number(process.env.TELEGRAM_CHAT_ID);
  if (!chatId) {
    return NextResponse.json(
      { error: 'TELEGRAM_CHAT_ID is not configured' },
      { status: 500 }
    );
  }

  try {
    const due = await getDueMemories();
    if (due.length === 0) {
      return NextResponse.json({ ok: true, sent: false, due: 0 });
    }

    await sendMessage(chatId, buildDigestMessage(due));
    return NextResponse.json({ ok: true, sent: true, due: due.length });
  } catch (error: any) {
    console.error('Error sending review digest:', error);
    return NextResponse.json(
      { error: 'Failed to send review digest', details: error.message },
      { status: 500 }
    );
  }
}
