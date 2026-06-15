import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { serializeMemory } from '@/lib/serialize';

export const dynamic = 'force-dynamic';

const MS_PER_DAY = 86400000;

// Lazy check del ciclo de vida: toda CACHE cuya target_date ya pasó se
// consolida como registro histórico (level LONG + status ARCHIVED).
async function archiveExpiredCache() {
  await prisma.memoryNode.updateMany({
    where: {
      level: 'MEDIUM',
      status: 'ACTIVE',
      targetDate: { lt: new Date() },
    },
    data: { level: 'LONG', status: 'ARCHIVED' },
  });
}

// GET /api/memories?q=texto&include=archived&source=TELEGRAM&level=SHORT&status=ACTIVE
// Por defecto devuelve solo memorias no archivadas. El header X-Archived-Count
// siempre informa cuántos registros históricos existen.
export async function GET(request: Request) {
  try {
    await archiveExpiredCache();

    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q')?.trim();
    const includeArchived = searchParams.get('include') === 'archived';
    const source = searchParams.get('source');
    const level = searchParams.get('level');
    const status = searchParams.get('status');

    const where: any = {};
    // Un status explícito gana; si no se pide ninguno, por defecto se ocultan
    // los archivados (salvo include=archived). Antes ambas ramas asignaban a
    // where.status y la segunda pisaba a la primera.
    if (status) where.status = status;
    else if (!includeArchived) where.status = { not: 'ARCHIVED' };
    if (source) where.source = source;
    if (level) where.level = level;
    if (q) {
      where.OR = [
        { content: { contains: q } },
        { notes: { contains: q } },
        { tags: { contains: q } },
      ];
    }

    const [memories, archivedCount] = await Promise.all([
      prisma.memoryNode.findMany({ where, orderBy: { createdAt: 'desc' } }),
      prisma.memoryNode.count({ where: { status: 'ARCHIVED' } }),
    ]);

    return NextResponse.json(memories.map(serializeMemory), {
      headers: { 'X-Archived-Count': String(archivedCount) },
    });
  } catch (error: any) {
    console.error('Error fetching memories:', error);
    return NextResponse.json(
      { error: 'Failed to fetch memories from SQLite', details: error.message },
      { status: 500 }
    );
  }
}

// POST /api/memories - Create a new memory
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { content, category, target_date, metadata, importance, tags, source, notes, linkedIds } = body;

    if (!content) {
      return NextResponse.json({ error: 'Content is required' }, { status: 400 });
    }

    if (!category || !['SHORT', 'MEDIUM', 'LONG'].includes(category)) {
      return NextResponse.json({ error: 'Valid category (level) is required' }, { status: 400 });
    }

    // Convert tags array to comma-separated string
    const tagsString = Array.isArray(tags) ? tags.join(',') : (tags || '');

    const memory = await prisma.memoryNode.create({
      data: {
        content,
        level: category,
        targetDate: target_date ? new Date(target_date) : null,
        metadata: metadata ? JSON.stringify(metadata) : null,
        importance: importance || 'MEDIUM',
        tags: tagsString,
        source: source || 'WEB',
        notes: notes || null,
        linkedIds: linkedIds ? JSON.stringify(linkedIds) : '[]',
        // Spaced repetition: primera revisión mañana
        nextReview: new Date(Date.now() + MS_PER_DAY),
      },
    });

    return NextResponse.json(serializeMemory(memory), { status: 201 });
  } catch (error: any) {
    console.error('Error creating memory:', error);
    return NextResponse.json(
      { error: 'Failed to create memory in SQLite', details: error.message },
      { status: 500 }
    );
  }
}
