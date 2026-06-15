import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { reinforceMemory } from '@/lib/review';
import { serializeMemory } from '@/lib/serialize';

// PATCH /api/memories/[id]/review - El usuario confirma que recuerda la memoria.
// Duplica el intervalo de revisión, resetea la fuerza a 100 y agenda la próxima.
export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const existing = await prisma.memoryNode.findUnique({
      where: { id: params.id },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Memory not found' }, { status: 404 });
    }

    const updated = await reinforceMemory(existing);
    return NextResponse.json(serializeMemory(updated));
  } catch (error: any) {
    console.error('Error reviewing memory:', error);
    return NextResponse.json(
      { error: 'Failed to review memory', details: error.message },
      { status: 500 }
    );
  }
}
