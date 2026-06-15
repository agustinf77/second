'use client';

import React, { useState } from 'react';
import { playClick, playHover } from '../utils/audio';

export interface MemoryItem {
  id: string;
  content: string;
  category: 'SHORT' | 'MEDIUM' | 'LONG';
  created_at: string;
  updated_at?: string;
  target_date?: string; // ISO string
  status: 'ACTIVE' | 'ARCHIVED' | 'COMPLETED';
  tags?: string[];
  importance?: 'LOW' | 'MEDIUM' | 'HIGH';
  source?: 'WEB' | 'TELEGRAM';
  notes?: string;
  strength?: number; // 0-100, calculada por la API según decay
  next_review?: string | null;
  review_interval?: number;
  review_count?: number;
}

interface MemoryColumnProps {
  title: string;
  category: 'SHORT' | 'MEDIUM' | 'LONG';
  items: MemoryItem[];
  color: string;
  glowColor: string;
  panelClass: string;
  onAddItem: (content: string, targetDate?: string, tags?: string[]) => void;
  onToggleStatus: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onEditItem?: (id: string, newContent: string, tags?: string[]) => void;
  onTagClick?: (tag: string) => void;
  // Archivo histórico (solo se pasa en el panel VAULT)
  historyCount?: number;
  historyItems?: MemoryItem[] | null;
  historyOpen?: boolean;
  onToggleHistory?: () => void;
}

const AGING_THRESHOLD_MS = 72 * 60 * 60 * 1000;

const formatDate = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })
    : '';

function TagEditor({
  tags,
  onChange,
  color,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
  color: string;
}) {
  const [draft, setDraft] = useState('');

  const commitDraft = () => {
    const tag = draft.trim().toLowerCase().replace(/,/g, '');
    if (tag && !tags.includes(tag)) onChange([...tags, tag]);
    setDraft('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commitDraft();
    } else if (e.key === 'Backspace' && !draft && tags.length > 0) {
      onChange(tags.slice(0, -1));
    }
  };

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', alignItems: 'center' }}>
      {tags.map((tag) => (
        <span
          key={tag}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            border: `1px solid ${color}`,
            color,
            fontFamily: 'var(--font-mono)',
            fontSize: '0.65rem',
            padding: '0.1rem 0.35rem',
            opacity: 0.85,
          }}
        >
          #{tag}
          <button
            type="button"
            onClick={() => onChange(tags.filter((t) => t !== tag))}
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: '0.65rem', padding: 0 }}
            title="Quitar tag"
          >
            ✕
          </button>
        </span>
      ))}
      <input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={commitDraft}
        placeholder="+tag"
        style={{
          background: 'transparent',
          border: 'none',
          outline: 'none',
          color: 'var(--text-secondary)',
          fontFamily: 'var(--font-mono)',
          fontSize: '0.7rem',
          width: '70px',
        }}
      />
    </div>
  );
}

export default function MemoryColumn({
  title,
  category,
  items,
  color,
  glowColor,
  panelClass,
  onAddItem,
  onToggleStatus,
  onDeleteItem,
  onEditItem,
  onTagClick,
  historyCount,
  historyItems,
  historyOpen,
  onToggleHistory,
}: MemoryColumnProps) {
  const [newText, setNewText] = useState('');
  const [newTags, setNewTags] = useState<string[]>([]);
  const [targetDays, setTargetDays] = useState('1'); // Default for Cache
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;

    playClick(900, 0.02);

    const tags = newTags.length > 0 ? newTags : undefined;

    if (category === 'MEDIUM') {
      // Calculate target date based on days from now
      const days = parseInt(targetDays) || 1;
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + days);
      onAddItem(newText, targetDate.toISOString(), tags);
    } else {
      onAddItem(newText, undefined, tags);
    }

    setNewText('');
    setNewTags([]);
  };

  const handleStartEdit = (item: MemoryItem) => {
    playClick(1000, 0.02);
    setEditingId(item.id);
    setEditText(item.content);
    setEditTags(item.tags ?? []);
  };

  const handleSaveEdit = (id: string) => {
    if (onEditItem && editText.trim()) {
      playClick(1100, 0.02);
      onEditItem(id, editText, editTags);
      setEditingId(null);
    }
  };

  // Helper to calculate days countdown for Cache
  const getCountdown = (targetDateStr?: string) => {
    if (!targetDateStr) return '';
    const diffTime = new Date(targetDateStr).getTime() - new Date().getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return `VENCIDO (T + ${Math.abs(diffDays)}d)`;
    if (diffDays === 0) return 'T - HOY';
    return `T - ${diffDays} días`;
  };

  // Envejecimiento: RAM activa sin completar por más de 72hs
  const getAgingDays = (item: MemoryItem): number | null => {
    if (category !== 'SHORT' || item.status !== 'ACTIVE') return null;
    const age = Date.now() - new Date(item.created_at).getTime();
    if (age < AGING_THRESHOLD_MS) return null;
    return Math.floor(age / (24 * 60 * 60 * 1000));
  };

  return (
    <section
      className={`terminal-panel ${panelClass}`}
      style={{ display: 'flex', flexDirection: 'column', minHeight: '400px', flexGrow: 1 }}
    >
      {/* Column Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          padding: '1rem',
          borderBottom: '1px solid var(--border-color)',
          background: 'rgba(0, 0, 0, 0.2)',
        }}
      >
        <span
          style={{
            width: '10px',
            height: '10px',
            borderRadius: '50%',
            backgroundColor: color,
            boxShadow: `0 0 8px ${glowColor}`,
            display: 'inline-block',
          }}
        />
        <h3 style={{ fontSize: '0.95rem', fontFamily: 'var(--font-mono)' }}>{title}</h3>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: 'auto', fontFamily: 'var(--font-mono)' }}>
          [{items.length}]
        </span>
      </div>

      {/* Column Body / Items list */}
      <div
        style={{
          padding: '1.25rem',
          flexGrow: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
          overflowY: 'auto',
          maxHeight: '380px',
        }}
      >
        {items.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', fontStyle: 'italic', fontFamily: 'var(--font-mono)' }}>
            Sector de memoria vacío.
          </p>
        ) : (
          items.map((item) => {
            const agingDays = getAgingDays(item);
            const isAging = agingDays !== null;

            return (
              <div
                key={item.id}
                onMouseEnter={playHover}
                style={{
                  border: `1px ${isAging ? 'dashed' : 'solid'} ${
                    editingId === item.id ? color : isAging ? 'rgba(130, 168, 133, 0.2)' : 'var(--border-color)'
                  }`,
                  background: 'rgba(0, 0, 0, 0.2)',
                  padding: '0.75rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                  position: 'relative',
                  boxShadow: editingId === item.id ? `0 0 10px ${glowColor}` : 'none',
                  filter: isAging ? 'saturate(0.35) brightness(0.85)' : 'none',
                }}
              >
                {editingId === item.id ? (
                  // Edit mode (for Long-term/HDD mostly)
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <textarea
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      style={{
                        background: '#050505',
                        border: `1px solid ${color}`,
                        color: 'var(--text-primary)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.85rem',
                        padding: '0.4rem',
                        resize: 'vertical',
                        width: '100%',
                        outline: 'none',
                      }}
                      rows={2}
                    />
                    <TagEditor tags={editTags} onChange={setEditTags} color={color} />
                    <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                      <button
                        onClick={() => setEditingId(null)}
                        className="cyber-button"
                        style={{ padding: '0.2rem 0.5rem', fontSize: '0.7rem', borderColor: 'var(--text-muted)', color: 'var(--text-muted)' }}
                      >
                        Cancelar
                      </button>
                      <button
                        onClick={() => handleSaveEdit(item.id)}
                        className="cyber-button"
                        style={{ padding: '0.2rem 0.5rem', fontSize: '0.7rem', borderColor: color, color: color }}
                      >
                        Guardar
                      </button>
                    </div>
                  </div>
                ) : (
                  // View mode
                  <>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                      {category === 'SHORT' && (
                        <input
                          type="checkbox"
                          checked={item.status === 'COMPLETED'}
                          onChange={() => {
                            playClick(1000, 0.02);
                            onToggleStatus(item.id);
                          }}
                          style={{
                            marginTop: '3px',
                            cursor: 'pointer',
                            accentColor: 'var(--matrix-green)',
                          }}
                        />
                      )}
                      <span
                        style={{
                          fontSize: '0.85rem',
                          lineHeight: '1.4',
                          textDecoration: item.status === 'COMPLETED' ? 'line-through' : 'none',
                          color: item.status === 'COMPLETED' ? 'var(--text-muted)' : 'var(--text-primary)',
                          wordBreak: 'break-word',
                          fontFamily: category === 'SHORT' ? 'var(--font-sans)' : 'var(--font-mono)',
                        }}
                      >
                        {item.content}
                      </span>
                    </div>

                    {/* Tags chips (click filtra el dashboard) */}
                    {item.tags && item.tags.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                        {item.tags.map((tag) => (
                          <button
                            key={tag}
                            onClick={() => {
                              playClick(950, 0.02);
                              onTagClick?.(tag);
                            }}
                            style={{
                              background: 'none',
                              border: `1px solid ${color}`,
                              color,
                              fontFamily: 'var(--font-mono)',
                              fontSize: '0.65rem',
                              padding: '0.1rem 0.35rem',
                              cursor: 'pointer',
                              opacity: 0.8,
                            }}
                            title={`Filtrar por #${tag}`}
                          >
                            #{tag}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Metadata and action links */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.7rem',
                        fontFamily: 'var(--font-mono)',
                        color: 'var(--text-muted)',
                        marginTop: '0.25rem',
                        borderTop: '1px dashed rgba(0, 255, 65, 0.05)',
                        paddingTop: '0.25rem',
                      }}
                    >
                      {category === 'MEDIUM' && (
                        <span style={{ color, fontWeight: 'bold' }}>
                          {getCountdown(item.target_date)}
                        </span>
                      )}
                      {category === 'LONG' && (
                        <span style={{ color: 'var(--text-muted)' }}>PERSISTENTE</span>
                      )}
                      {category === 'SHORT' && (
                        <span style={{ color: isAging ? '#b8a04a' : undefined }}>
                          {isAging ? `ENVEJECIDA +${agingDays}d` : 'RAM STATE'}
                        </span>
                      )}

                      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                        {item.source === 'TELEGRAM' && (
                          <span title="Capturada vía Telegram" style={{ color: 'var(--text-muted)' }}>📡TG</span>
                        )}
                        {category === 'LONG' && onEditItem && (
                          <button
                            onClick={() => handleStartEdit(item)}
                            style={{ background: 'none', border: 'none', color: '#82a885', cursor: 'pointer', fontSize: '0.7rem' }}
                          >
                            EDITAR
                          </button>
                        )}
                        <button
                          onClick={() => {
                            playClick(600, 0.03);
                            onDeleteItem(item.id);
                          }}
                          style={{ background: 'none', border: 'none', color: 'var(--neon-red)', cursor: 'pointer', fontSize: '0.7rem' }}
                        >
                          BORRAR
                        </button>
                      </div>
                    </div>

                    {/* Barra de fuerza (spaced repetition decay) */}
                    {typeof item.strength === 'number' && (
                      <div
                        title={`SEÑAL: ${item.strength}%`}
                        style={{ height: '2px', background: 'rgba(255, 255, 255, 0.06)' }}
                      >
                        <div
                          style={{
                            height: '100%',
                            width: `${item.strength}%`,
                            background: color,
                            opacity: 0.55,
                            transition: 'width 0.4s ease',
                          }}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Archivo histórico — solo VAULT */}
      {category === 'LONG' && onToggleHistory && (
        <div style={{ borderTop: '1px solid var(--border-color)' }}>
          <button
            onClick={() => {
              playClick(800, 0.02);
              onToggleHistory();
            }}
            style={{
              width: '100%',
              background: 'rgba(0, 0, 0, 0.3)',
              border: 'none',
              color: 'var(--text-secondary)',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.7rem',
              letterSpacing: '0.08em',
              padding: '0.5rem',
              cursor: 'pointer',
            }}
          >
            [ MEMORIA HISTÓRICA: {historyCount ?? 0} REGISTROS ] {historyOpen ? '▲' : '▼'}
          </button>
          {historyOpen && (
            <div
              style={{
                maxHeight: '220px',
                overflowY: 'auto',
                padding: '0.75rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                background: 'rgba(0, 0, 0, 0.35)',
              }}
            >
              {historyItems === null || historyItems === undefined ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', fontFamily: 'var(--font-mono)' }}>
                  DESCIFRANDO ARCHIVO...
                </p>
              ) : historyItems.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', fontFamily: 'var(--font-mono)', fontStyle: 'italic' }}>
                  Sin registros archivados.
                </p>
              ) : (
                historyItems.map((h) => (
                  <div
                    key={h.id}
                    style={{
                      border: '1px dashed rgba(130, 168, 133, 0.2)',
                      padding: '0.5rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.25rem',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.75rem',
                        color: 'var(--text-secondary)',
                        fontFamily: 'var(--font-mono)',
                        wordBreak: 'break-word',
                      }}
                    >
                      {h.content}
                    </span>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.65rem',
                        fontFamily: 'var(--font-mono)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <span>
                        {h.target_date
                          ? `${formatDate(h.target_date)} ✓`
                          : `ARCHIVADO ${formatDate(h.updated_at || h.created_at)}`}
                      </span>
                      <button
                        onClick={() => {
                          playClick(600, 0.03);
                          onDeleteItem(h.id);
                        }}
                        style={{ background: 'none', border: 'none', color: 'var(--neon-red)', cursor: 'pointer', fontSize: '0.65rem' }}
                      >
                        BORRAR
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Column Footer form to add items directly */}
      <form
        onSubmit={handleAddSubmit}
        style={{
          padding: '1rem',
          borderTop: '1px solid var(--border-color)',
          background: 'rgba(0, 0, 0, 0.15)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <input
            type="text"
            placeholder={
              category === 'SHORT'
                ? 'Nueva tarea RAM...'
                : category === 'MEDIUM'
                ? 'Nuevo hito de timeline...'
                : 'Nueva directriz en HDD...'
            }
            value={newText}
            onChange={(e) => {
              setNewText(e.target.value);
              playClick(1200 + Math.random() * 200, 0.01);
            }}
            style={{
              background: '#050505',
              border: '1px solid var(--border-color)',
              color: 'var(--text-primary)',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.8rem',
              padding: '0.4rem',
              flexGrow: 1,
              outline: 'none',
            }}
          />
          {category === 'MEDIUM' && (
            <input
              type="number"
              min="1"
              max="999"
              value={targetDays}
              onChange={(e) => setTargetDays(e.target.value)}
              style={{
                background: '#050505',
                border: '1px solid var(--border-color)',
                color,
                fontFamily: 'var(--font-mono)',
                fontSize: '0.8rem',
                padding: '0.4rem',
                width: '60px',
                textAlign: 'center',
                outline: 'none',
              }}
              title="Días a partir de hoy"
            />
          )}
        </div>
        <TagEditor tags={newTags} onChange={setNewTags} color={color} />
        <button
          type="submit"
          className="cyber-button"
          style={{ width: '100%', borderColor: color, color }}
        >
          {category === 'MEDIUM' ? 'Programar evento' : category === 'LONG' ? 'Sellar en Bóveda' : 'Asignar a RAM'}
        </button>
      </form>
    </section>
  );
}
