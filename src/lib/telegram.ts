export async function sendMessage(chatId: number, text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.error('TELEGRAM_BOT_TOKEN is not configured; message not sent.');
    return;
  }
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      console.error(
        `Telegram sendMessage failed (${response.status} ${response.statusText}): ${detail}`
      );
    }
  } catch (error) {
    // Atrapamos errores de red para que un fallo de Telegram no derribe
    // el webhook ni el cron de digest (ni propague un unhandled rejection).
    console.error('Telegram sendMessage network error:', error);
  }
}

export function validateWebhookSecret(request: Request): boolean {
  const secret = request.headers.get('X-Telegram-Bot-Api-Secret-Token');
  return !!process.env.TELEGRAM_WEBHOOK_SECRET && secret === process.env.TELEGRAM_WEBHOOK_SECRET;
}
