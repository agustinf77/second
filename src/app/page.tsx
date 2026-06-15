'use client';

import React, { useEffect, useRef, useState } from 'react';
import styles from './page.module.css';
import MatrixRain from '../components/MatrixRain';
import BootSequence from '../components/BootSequence';
import TerminalConsole from '../components/TerminalConsole';
import MemoryColumn, { MemoryItem } from '../components/MemoryColumn';

// Pre-populated mock data to seed database if empty
const INITIAL_MEMORIES = [
  // Short-Term RAM
  {
    content: 'Llamar al cliente X hoy a las 15h',
    category: 'SHORT',
    status: 'ACTIVE',
    tags: ['trabajo']
  },
  {
    content: 'Comprar café y snacks de recarga',
    category: 'SHORT',
    status: 'ACTIVE'
  },
  {
    content: 'Sincronizar webhook de Telegram bot con NeonCortex API',
    category: 'SHORT',
    status: 'COMPLETED',
    tags: ['neoncortex']
  },
  // Medium-Term Cache
  {
    content: 'Turno médico con oculista',
    category: 'MEDIUM',
    target_date: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
    status: 'ACTIVE',
    tags: ['salud']
  },
  {
    content: 'Vencimiento factura de servidor VPS Cloud',
    category: 'MEDIUM',
    target_date: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
    status: 'ACTIVE',
    tags: ['finanzas']
  },
  {
    content: 'Recital de rock alternativo',
    category: 'MEDIUM',
    target_date: new Date(Date.now() + 12 * 24 * 60 * 60 * 1000).toISOString(),
    status: 'ACTIVE'
  },
  // Long-Term Hard Drive Vault
  {
    content: 'OKR Personal 2026: Aprender Rust, WebAssembly y construir microservicios descentralizados.',
    category: 'LONG',
    status: 'ACTIVE',
    tags: ['objetivos']
  },
  {
    content: 'Historial Clínico Vital: Alergia severa a la penicilina, Grupo sanguíneo O positivo.',
    category: 'LONG',
    status: 'ACTIVE',
    tags: ['salud']
  },
  {
    content: 'Directriz de vida: Mantener el foco en la simplicidad, la modularidad y el minimalismo mental.',
    category: 'LONG',
    status: 'ACTIVE'
  }
];

// Resalta el término buscado dentro del texto del resultado
function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'ig'));
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === q.toLowerCase() ? (
          <mark key={i} style={{ background: 'rgba(0, 255, 65, 0.3)', color: '#ffffff', padding: '0 2px' }}>
            {part}
          </mark>
        ) : (
          part
        )
      )}
    </>
  );
}

const CATEGORY_COLORS: Record<string, string> = {
  SHORT: 'var(--matrix-green)',
  MEDIUM: 'var(--neon-purple)',
  LONG: 'var(--neon-red)',
};

// Extrae tags inline (#tag) del texto de un comando de terminal, devolviendo
// el contenido limpio y la lista de tags (en minúscula, sin duplicados).
function parseInlineTags(text: string): { content: string; tags: string[] } {
  const tags: string[] = [];
  const content = text
    .replace(/#([\wáéíóúüñÁÉÍÓÚÜÑ-]+)/g, (_match, tag) => {
      tags.push(String(tag).toLowerCase());
      return '';
    })
    .replace(/\s{2,}/g, ' ')
    .trim();
  return { content, tags: Array.from(new Set(tags)) };
}

export default function Home() {
  const [booting, setBooting] = useState<boolean>(true);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [time, setTime] = useState<string>('00:00:00');
  const [status, setStatus] = useState<string>('SYSTEM_READY');

  // Archivo histórico (status ARCHIVED): se carga lazy, no en el fetch inicial
  const [archived, setArchived] = useState<MemoryItem[] | null>(null);
  const [archivedCount, setArchivedCount] = useState<number>(0);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const archivedRequested = useRef(false);

  // Búsqueda global y filtro por tag
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [tagFilter, setTagFilter] = useState<string | null>(null);

  // Navegación por tabs en mobile
  const [activeTab, setActiveTab] = useState<'SHORT' | 'MEDIUM' | 'LONG'>('SHORT');

  // Load state from SQLite database on mount
  useEffect(() => {
    const fetchMemories = async () => {
      try {
        const res = await fetch('/api/memories');
        const data = await res.json();
        setArchivedCount(parseInt(res.headers.get('X-Archived-Count') || '0', 10) || 0);

        if (data && data.length > 0) {
          setMemories(data);
        } else if (process.env.NODE_ENV === 'development') {
          // Solo en desarrollo: sembrar la base vacía con datos demo.
          // En producción NO se siembra, así el "segundo cerebro" real arranca vacío.
          setStatus('SEEDING_DATABASE...');
          const seeded: MemoryItem[] = [];
          for (const item of INITIAL_MEMORIES) {
            const postRes = await fetch('/api/memories', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(item),
            });
            const created = await postRes.json();
            seeded.push(created);
          }
          setMemories(seeded);
          setStatus('SEEDING_COMPLETE');
        } else {
          // Producción: base vacía, sin datos demo.
          setMemories([]);
        }
      } catch (error) {
        console.error('Failed to load memories from SQLite API:', error);
        setStatus('DB_OFFLINE');
      }
    };

    fetchMemories();

    // Prevent re-boot loader loops on browser hot-reloads during dev
    const sessionBooted = sessionStorage.getItem('neoncortex_booted');
    if (sessionBooted === 'true') {
      setBooting(false);
    }
  }, []);

  // Digital clock
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setTime(now.toTimeString().split(' ')[0]);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Carga lazy del archivo histórico (al expandir el VAULT o al buscar)
  const loadArchived = async () => {
    if (archivedRequested.current) return;
    archivedRequested.current = true;
    try {
      const res = await fetch('/api/memories?include=archived');
      const data: MemoryItem[] = await res.json();
      const archivedOnly = data.filter((m) => m.status === 'ARCHIVED');
      setArchived(archivedOnly);
      setArchivedCount(archivedOnly.length);
    } catch (error) {
      console.error('Failed to load archived memories:', error);
      archivedRequested.current = false;
    }
  };

  // API HTTP Handlers
  const handleAddItem = async (
    category: 'SHORT' | 'MEDIUM' | 'LONG',
    content: string,
    targetDate?: string,
    tags?: string[]
  ) => {
    try {
      const res = await fetch('/api/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, category, target_date: targetDate, tags }),
      });
      const created = await res.json();
      setMemories((prev) => [created, ...prev]);
      setStatus(`SECTOR_ALLOCATED_${category}`);
    } catch (error) {
      console.error('Error adding memory node:', error);
      setStatus('ALLOCATION_ERROR');
    }
  };

  const handleToggleStatus = async (id: string) => {
    const item = memories.find((m) => m.id === id);
    if (!item) return;

    const nextStatus = item.status === 'COMPLETED' ? 'ACTIVE' : 'COMPLETED';

    try {
      const res = await fetch(`/api/memories/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const updated: MemoryItem = await res.json();

      if (updated.status === 'ARCHIVED') {
        // RAM completada → se consolida en el archivo histórico del VAULT
        setMemories((prev) => prev.filter((m) => m.id !== id));
        setArchived((prev) => (prev === null ? prev : [updated, ...prev]));
        setArchivedCount((prev) => prev + 1);
        setStatus('SECTOR_CONSOLIDATED_VAULT');
      } else {
        setMemories((prev) => prev.map((m) => (m.id === id ? updated : m)));
        setStatus('SECTOR_MUTATED_STATE');
      }
    } catch (error) {
      console.error('Error toggling memory status:', error);
      setStatus('MUTATE_ERROR');
    }
  };

  const handleDeleteItem = async (id: string) => {
    try {
      await fetch(`/api/memories/${id}`, {
        method: 'DELETE',
      });
      const wasArchived = archived?.some((m) => m.id === id);
      setMemories((prev) => prev.filter((m) => m.id !== id));
      setArchived((prev) => (prev === null ? prev : prev.filter((m) => m.id !== id)));
      if (wasArchived) setArchivedCount((prev) => Math.max(0, prev - 1));
      setStatus('SECTOR_DEALLOCATED');
    } catch (error) {
      console.error('Error deleting memory node:', error);
      setStatus('DEALLOCATE_ERROR');
    }
  };

  const handleEditItem = async (id: string, newContent: string, tags?: string[]) => {
    try {
      const res = await fetch(`/api/memories/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: newContent, ...(tags !== undefined ? { tags } : {}) }),
      });
      const updated = await res.json();
      setMemories((prev) => prev.map((m) => (m.id === id ? updated : m)));
      setStatus('SECTOR_VAULT_MODIFIED');
    } catch (error) {
      console.error('Error editing memory node:', error);
      setStatus('VAULT_MODIFY_ERROR');
    }
  };

  // Spaced repetition: el usuario confirma que recuerda la memoria
  const handleReview = async (id: string) => {
    try {
      const res = await fetch(`/api/memories/${id}/review`, { method: 'PATCH' });
      const updated = await res.json();
      setMemories((prev) => prev.map((m) => (m.id === id ? updated : m)));
      setStatus('MEMORY_REINFORCED');
    } catch (error) {
      console.error('Error reviewing memory:', error);
      setStatus('REVIEW_ERROR');
    }
  };

  // Promotion / Consolidation handler
  const handlePromoteItem = async (id: string, category: 'SHORT' | 'MEDIUM' | 'LONG', targetDate?: string) => {
    try {
      const res = await fetch(`/api/memories/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, target_date: targetDate || null }),
      });
      const updated = await res.json();
      setMemories((prev) => prev.map((m) => (m.id === id ? updated : m)));
      setStatus(`SECTOR_CONSOLIDATED_${category}`);
    } catch (error) {
      console.error('Error consolidating memory node:', error);
      setStatus('CONSOLIDATION_ERROR');
    }
  };

  // CLI Command Parser with neural consolidation support (/promote)
  const handleTerminalCommand = (cmdString: string): { success: boolean; message: string } => {
    // Parser for "/ram [text]"  (soporta tags inline: /ram comprar pan #compras)
    if (cmdString.startsWith('/ram ')) {
      const { content, tags } = parseInlineTags(cmdString.substring(5).trim());
      if (!content) return { success: false, message: 'RAM content cannot be empty.' };
      handleAddItem('SHORT', content, undefined, tags.length ? tags : undefined);
      return {
        success: true,
        message: `Node assigned to RAM: "${content}"${tags.length ? ` [${tags.join(', ')}]` : ''}`,
      };
    }

    // Parser for "/cache [days] [text]"  (soporta tags inline)
    if (cmdString.startsWith('/cache ')) {
      const rawArgs = cmdString.substring(7).trim();
      const match = rawArgs.match(/^(\d+)\s+(.+)$/);
      if (!match) return { success: false, message: 'Invalid format. Use: /cache [days] [content]' };

      const days = parseInt(match[1]);
      const { content, tags } = parseInlineTags(match[2].trim());
      if (!content) return { success: false, message: 'Cache content cannot be empty.' };

      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + days);

      handleAddItem('MEDIUM', content, targetDate.toISOString(), tags.length ? tags : undefined);
      return {
        success: true,
        message: `Scheduled in Cache (T-${days}d): "${content}"${tags.length ? ` [${tags.join(', ')}]` : ''}`,
      };
    }

    // Parser for "/hdd [text]"  (soporta tags inline)
    if (cmdString.startsWith('/hdd ')) {
      const { content, tags } = parseInlineTags(cmdString.substring(5).trim());
      if (!content) return { success: false, message: 'Hard Drive content cannot be empty.' };
      handleAddItem('LONG', content, undefined, tags.length ? tags : undefined);
      return {
        success: true,
        message: `Saved in Hard Disk Vault: "${content}"${tags.length ? ` [${tags.join(', ')}]` : ''}`,
      };
    }

    // Neural Consolidation / Promotion:
    // Format: /promote "text search" hdd
    // Format: /promote "text search" cache [days]
    if (cmdString.startsWith('/promote ')) {
      const rawArgs = cmdString.substring(9).trim();
      const hddMatch = rawArgs.match(/^"([^"]+)"\s+hdd$/);
      const cacheMatch = rawArgs.match(/^"([^"]+)"\s+cache\s+(\d+)$/);

      if (hddMatch) {
        const query = hddMatch[1].toLowerCase();
        const found = memories.find((m) => m.content.toLowerCase().includes(query));
        if (!found) return { success: false, message: `No memory found matching "${query}".` };

        handlePromoteItem(found.id, 'LONG');
        return { success: true, message: `Consolidating memory: "${found.content}" -> HARD DISK` };
      } else if (cacheMatch) {
        const query = cacheMatch[1].toLowerCase();
        const days = parseInt(cacheMatch[2]);
        const found = memories.find((m) => m.content.toLowerCase().includes(query));
        if (!found) return { success: false, message: `No memory found matching "${query}".` };

        const targetDate = new Date();
        targetDate.setDate(targetDate.getDate() + days);

        handlePromoteItem(found.id, 'MEDIUM', targetDate.toISOString());
        return { success: true, message: `Consolidating memory: "${found.content}" -> CACHE (T-${days}d)` };
      } else {
        return {
          success: false,
          message: 'Invalid promote format. Use: /promote "text" hdd  OR  /promote "text" cache [days]'
        };
      }
    }

    // Command parser for /help and /clear is handled locally inside TerminalConsole,
    // so if a command reaches here, it is unrecognized.
    return {
      success: false,
      message: `Command unrecognized: "${cmdString}". Type /help to see cognitive directives.`
    };
  };

  const handleBootComplete = () => {
    setBooting(false);
    sessionStorage.setItem('neoncortex_booted', 'true');
    setStatus('COGNITIVE_SYNC_ACTIVE');
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    // Las archivadas no se cargan por defecto: primera búsqueda dispara el fetch
    if (value.trim()) loadArchived();
  };

  const handleToggleHistory = () => {
    setHistoryOpen((prev) => !prev);
    loadArchived();
  };

  // Filter items per category (las ARCHIVED nunca se muestran en columnas)
  const visibleMemories = memories.filter((m) => m.status !== 'ARCHIVED');
  const byTag = (list: MemoryItem[]) =>
    tagFilter ? list.filter((m) => m.tags?.includes(tagFilter)) : list;

  const ramItems = byTag(visibleMemories.filter((m) => m.category === 'SHORT'));
  const cacheItems = byTag(visibleMemories.filter((m) => m.category === 'MEDIUM')).sort((a, b) => {
    return new Date(a.target_date || '').getTime() - new Date(b.target_date || '').getTime();
  });
  const hddItems = byTag(visibleMemories.filter((m) => m.category === 'LONG'));

  // Spaced repetition: memorias con revisión vencida
  const dueReviews = visibleMemories.filter(
    (m) => m.status === 'ACTIVE' && m.next_review && new Date(m.next_review).getTime() <= Date.now()
  );

  // Búsqueda global: activas (ya en cliente) + archivadas (cargadas lazy)
  const q = searchQuery.trim().toLowerCase();
  const searching = q.length > 0;
  const matchesQuery = (m: MemoryItem) =>
    m.content.toLowerCase().includes(q) ||
    (m.notes ?? '').toLowerCase().includes(q) ||
    (m.tags ?? []).some((t) => t.toLowerCase().includes(q)) ||
    (m.source ?? '').toLowerCase() === q ||
    m.category.toLowerCase() === q ||
    m.status.toLowerCase() === q;

  const searchPool = searching ? [...memories, ...(archived ?? [])] : [];
  const searchResults = searchPool.filter(matchesQuery);
  const searchGroups = [
    {
      label: 'RAM ACTIVAS',
      color: 'var(--matrix-green)',
      items: searchResults.filter((m) => m.category === 'SHORT' && m.status !== 'ARCHIVED'),
    },
    {
      label: 'CACHE',
      color: 'var(--neon-purple)',
      items: searchResults.filter((m) => m.category === 'MEDIUM' && m.status !== 'ARCHIVED'),
    },
    {
      label: 'VAULT ACTIVO',
      color: 'var(--neon-red)',
      items: searchResults.filter((m) => m.category === 'LONG' && m.status !== 'ARCHIVED'),
    },
    {
      label: 'HISTORIAL',
      color: 'var(--text-muted)',
      items: searchResults.filter((m) => m.status === 'ARCHIVED'),
    },
  ];

  // Compute live diagnostics stats
  const activeRAMCount = ramItems.filter((r) => r.status === 'ACTIVE').length;
  const ramLoadPercent = Math.min(100, activeRAMCount * 20);
  const activeCacheCount = cacheItems.filter((c) => c.status === 'ACTIVE').length;
  const hddBytes = 148 + hddItems.length * 1.4;

  if (booting) {
    return <BootSequence onComplete={handleBootComplete} />;
  }

  return (
    <main className={`${styles.container} fade-in`}>
      {/* Falling Matrix Code Canvas background */}
      <MatrixRain />

      {/* Header bar */}
      <header className={styles.header}>
        <div className={styles.logoContainer}>
          <div className={`${styles.logoGlitch} glitch-text`} data-text="NEONCORTEX">NEONCORTEX</div>
          <span className={styles.version}>v0.1.0-alpha</span>
        </div>

        {/* Búsqueda global: activas + archivo histórico */}
        <div className={styles.searchBox}>
          <span className={styles.searchIcon}>⌕</span>
          <input
            type="text"
            className={styles.searchInput}
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="BUSCAR EN TODAS LAS MEMORIAS..."
          />
          {searchQuery && (
            <button className={styles.searchClear} onClick={() => setSearchQuery('')} title="Limpiar búsqueda">
              ✕
            </button>
          )}
        </div>

        <div className={styles.statusDisplay}>
          <span className={styles.statusIndicator}></span>
          <span className={`${styles.statusText} terminal-glow`}>{status}</span>
        </div>
        <div className={styles.clock}>{time}</div>
      </header>

      {/* Hero Banner / Diagnostics */}
      <section className={`${styles.diagnostics} terminal-panel`}>
        <div className={styles.gridOverlay}></div>
        <div className={styles.diagContent}>
          <h2 className="terminal-glow">Neural Interface Diagnostics</h2>
          <p className={styles.diagDescription}>
            Sync link active (SQLite base). Monitoring active RAM registers, timeline Cache offsets, and Hard Drive vault nodes. Directives can be allocated via terminal or inline controls, and consolidated using /promote &quot;search text&quot; [cache/hdd].
          </p>
          <div className={styles.diagStats}>
            <div className={styles.statBox} style={{ borderColor: 'var(--matrix-green)' }}>
              <span className={styles.statLabel}>RAM LOAD</span>
              <span className={styles.statValue} style={{ color: 'var(--matrix-green)' }}>{ramLoadPercent}%</span>
            </div>
            <div className={styles.statBox} style={{ borderColor: 'var(--neon-purple)' }}>
              <span className={styles.statLabel}>CACHE EVENTS</span>
              <span className={styles.statValue} style={{ color: 'var(--neon-purple)' }}>{activeCacheCount} ACTIVE</span>
            </div>
            <div className={styles.statBox} style={{ borderColor: 'var(--neon-red)' }}>
              <span className={styles.statLabel}>HDD STORAGE</span>
              <span className={styles.statValue} style={{ color: 'var(--neon-red)' }}>{hddBytes.toFixed(1)} GB</span>
            </div>
            <div className={styles.statBox} style={{ borderColor: 'var(--text-muted)' }}>
              <span className={styles.statLabel}>ARCHIVO</span>
              <span className={styles.statValue} style={{ color: 'var(--text-secondary)' }}>{archivedCount} REGS</span>
            </div>
          </div>
        </div>
      </section>

      {/* Filtro por tag activo */}
      {tagFilter && !searching && (
        <div className={styles.tagFilterBar}>
          <span style={{ color: 'var(--text-secondary)' }}>FILTRO_TAG:</span>
          <span className={styles.tagFilterChip}>#{tagFilter}</span>
          <button className={styles.tagFilterClear} onClick={() => setTagFilter(null)}>
            ✕ LIMPIAR
          </button>
        </div>
      )}

      {searching ? (
        /* Resultados de búsqueda global, agrupados por categoría */
        <section className="terminal-panel" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', flexGrow: 1 }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
            BÚSQUEDA_GLOBAL // {searchResults.length} RESULTADOS
            {archived === null && <span style={{ color: 'var(--text-muted)' }}> · CARGANDO HISTORIAL...</span>}
          </div>

          {searchResults.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', fontStyle: 'italic', fontFamily: 'var(--font-mono)' }}>
              Sin coincidencias en el córtex.
            </p>
          ) : (
            searchGroups.map(
              (group) =>
                group.items.length > 0 && (
                  <div key={group.label}>
                    <h4
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.75rem',
                        color: group.color,
                        marginBottom: '0.5rem',
                        letterSpacing: '0.1em',
                      }}
                    >
                      ▸ {group.label} [{group.items.length}]
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {group.items.map((m) => (
                        <div
                          key={m.id}
                          style={{
                            border: '1px solid var(--border-color)',
                            padding: '0.6rem 0.75rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.3rem',
                            background: 'rgba(0, 0, 0, 0.25)',
                          }}
                        >
                          <span style={{ fontSize: '0.85rem', lineHeight: 1.4, wordBreak: 'break-word' }}>
                            <Highlight text={m.content} query={q} />
                          </span>
                          <div
                            style={{
                              display: 'flex',
                              gap: '0.75rem',
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              fontSize: '0.65rem',
                              fontFamily: 'var(--font-mono)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            <span style={{ color: CATEGORY_COLORS[m.category] }}>● {m.category}</span>
                            <span>{m.status}</span>
                            {m.source === 'TELEGRAM' && <span>📡TG</span>}
                            {m.target_date && (
                              <span>
                                {new Date(m.target_date).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })}
                                {m.status === 'ARCHIVED' && ' ✓'}
                              </span>
                            )}
                            {(m.tags ?? []).map((tag) => (
                              <span key={tag} style={{ color: 'var(--text-secondary)' }}>
                                <Highlight text={`#${tag}`} query={q} />
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )
            )
          )}
        </section>
      ) : (
        <>
          {/* Spaced repetition: revisión pendiente */}
          {dueReviews.length > 0 && (
            <section className="terminal-panel" style={{ borderColor: 'rgba(255, 179, 0, 0.4)' }}>
              <div
                style={{
                  padding: '0.75rem 1rem',
                  borderBottom: '1px solid rgba(255, 179, 0, 0.2)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.8rem',
                  color: 'var(--neon-amber)',
                  letterSpacing: '0.05em',
                }}
              >
                ⟳ REVISIÓN_PENDIENTE // {dueReviews.length} {dueReviews.length === 1 ? 'NODO PERDIENDO' : 'NODOS PERDIENDO'} SEÑAL
              </div>
              <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '240px', overflowY: 'auto' }}>
                {dueReviews.map((m) => (
                  <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                      <span style={{ fontSize: '0.85rem', wordBreak: 'break-word' }}>{m.content}</span>
                      <div style={{ height: '3px', background: 'rgba(255, 255, 255, 0.06)' }}>
                        <div
                          style={{
                            height: '100%',
                            width: `${m.strength ?? 0}%`,
                            background: 'var(--neon-amber)',
                            opacity: 0.7,
                            transition: 'width 0.4s ease',
                          }}
                        />
                      </div>
                    </div>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--neon-amber)', whiteSpace: 'nowrap' }}>
                      {Math.round(m.strength ?? 0)}%
                    </span>
                    <button
                      className="cyber-button"
                      onClick={() => handleReview(m.id)}
                      style={{ borderColor: 'var(--neon-amber)', color: 'var(--neon-amber)', padding: '0.25rem 0.6rem', fontSize: '0.7rem', whiteSpace: 'nowrap' }}
                    >
                      La recuerdo ✓
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Main Memory Dashboard Layout (3 columns / tabs en mobile) */}
          <div className={styles.dashboardGrid}>

            {/* Column A: RAM (SHORT) */}
            <div className={`${styles.colWrap} ${activeTab !== 'SHORT' ? styles.colHiddenMobile : ''}`}>
              <MemoryColumn
                title="01 // RAM (SHORT_TERM)"
                category="SHORT"
                items={ramItems}
                color="var(--matrix-green)"
                glowColor="var(--matrix-green-glow)"
                panelClass=""
                onAddItem={(text, _date, tags) => handleAddItem('SHORT', text, undefined, tags)}
                onToggleStatus={handleToggleStatus}
                onDeleteItem={handleDeleteItem}
                onTagClick={setTagFilter}
              />
            </div>

            {/* Column B: CACHE (MEDIUM) */}
            <div className={`${styles.colWrap} ${activeTab !== 'MEDIUM' ? styles.colHiddenMobile : ''}`}>
              <MemoryColumn
                title="02 // CACHE (MEDIUM_TERM)"
                category="MEDIUM"
                items={cacheItems}
                color="var(--neon-purple)"
                glowColor="var(--neon-purple-glow)"
                panelClass="terminal-panel-purple"
                onAddItem={(text, date, tags) => handleAddItem('MEDIUM', text, date, tags)}
                onToggleStatus={handleToggleStatus}
                onDeleteItem={handleDeleteItem}
                onTagClick={setTagFilter}
              />
            </div>

            {/* Column C: DISCO DURO (LONG) */}
            <div className={`${styles.colWrap} ${styles.vaultWrap} ${activeTab !== 'LONG' ? styles.colHiddenMobile : ''}`}>
              <MemoryColumn
                title="03 // VAULT (LONG_TERM)"
                category="LONG"
                items={hddItems}
                color="var(--neon-red)"
                glowColor="var(--neon-red-glow)"
                panelClass="terminal-panel-red"
                onAddItem={(text, _date, tags) => handleAddItem('LONG', text, undefined, tags)}
                onToggleStatus={handleToggleStatus}
                onDeleteItem={handleDeleteItem}
                onEditItem={handleEditItem}
                onTagClick={setTagFilter}
                historyCount={archivedCount}
                historyItems={archived}
                historyOpen={historyOpen}
                onToggleHistory={handleToggleHistory}
              />
            </div>

          </div>
        </>
      )}

      {/* CLI Command Console */}
      <footer style={{ marginTop: '0.5rem' }}>
        <TerminalConsole onCommand={handleTerminalCommand} />
      </footer>

      {/* Tabs de navegación mobile (RAM | CACHE | VAULT) */}
      <nav className={styles.mobileTabs}>
        <button
          className={`${styles.tabButton} ${activeTab === 'SHORT' ? styles.tabActive : ''}`}
          style={{ color: 'var(--matrix-green)' }}
          onClick={() => setActiveTab('SHORT')}
        >
          RAM
        </button>
        <button
          className={`${styles.tabButton} ${activeTab === 'MEDIUM' ? styles.tabActive : ''}`}
          style={{ color: 'var(--neon-purple)' }}
          onClick={() => setActiveTab('MEDIUM')}
        >
          CACHE
        </button>
        <button
          className={`${styles.tabButton} ${activeTab === 'LONG' ? styles.tabActive : ''}`}
          style={{ color: 'var(--neon-red)' }}
          onClick={() => setActiveTab('LONG')}
        >
          VAULT
        </button>
      </nav>

      {/* Simple global animations stylesheet injected */}
      <style jsx global>{`
        .fade-in {
          animation: fadeIn 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </main>
  );
}
