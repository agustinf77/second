import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { serializeMemory } from '@/lib/serialize';

// PATCH /api/memories/[id] - Update a memory (status, level/category, content, etc.)
export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const id = params.id;
    const body = await request.json();
    const { status, category, content, target_date, metadata, tags, notes, importance, linkedIds } = body;

    // Check if memory exists
    const existing = await prisma.memoryNode.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Memory not found' }, { status: 404 });
    }

    // Prepare update data
    const updateData: any = {};
    if (status) updateData.status = status;
    if (category) updateData.level = category; // Map category to level
    if (content !== undefined) updateData.content = content;
    if (target_date !== undefined) updateData.targetDate = target_date ? new Date(target_date) : null;
    if (metadata !== undefined) updateData.metadata = metadata ? JSON.stringify(metadata) : null;
    if (tags !== undefined) updateData.tags = Array.isArray(tags) ? tags.join(',') : (tags || '');
    if (notes !== undefined) updateData.notes = notes || null;
    if (importance) updateData.importance = importance;
    if (linkedIds !== undefined) updateData.linkedIds = linkedIds ? JSON.stringify(linkedIds) : '[]';

    // Ciclo de vida: una RAM completada se consolida como registro histórico
    // (level LONG + status ARCHIVED) y desaparece del dashboard principal.
    if (status === 'COMPLETED' && existing.level === 'SHORT' && !category) {
      updateData.level = 'LONG';
      updateData.status = 'ARCHIVED';
    }

    const updated = await prisma.memoryNode.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json(serializeMemory(updated));
  } catch (error: any) {
    console.error('Error updating memory:', error);
    return NextResponse.json(
      { error: 'Failed to update memory in SQLite', details: error.message },
      { status: 500 }
    );
  }
}

// DELETE /api/memories/[id] - Delete a memory
export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const id = params.id;

    const existing = await prisma.memoryNode.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Memory not found' }, { status: 404 });
    }

    await prisma.memoryNode.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: `Memory ${id} deleted successfully` });
  } catch (error: any) {
    console.error('Error deleting memory:', error);
    return NextResponse.json(
      { error: 'Failed to delete memory from SQLite', details: error.message },
      { status: 500 }
    );
  }
}
