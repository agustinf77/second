'use client';

import React, { useState } from 'react';

export default function LoginPage() {
  const [passphrase, setPassphrase] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passphrase || loading) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/access/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passphrase }),
      });
      if (res.ok) {
        const params = new URLSearchParams(window.location.search);
        const from = params.get('from');
        // Solo aceptamos rutas internas para no redirigir a sitios externos.
        window.location.href = from && from.startsWith('/') ? from : '/';
        return;
      }
      const data = await res.json().catch(() => ({}));
      setError(data?.error || 'Acceso denegado');
    } catch {
      setError('Error de red. Reintentá.');
    }
    setLoading(false);
  };

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg-dark, #050805)',
        fontFamily: 'var(--font-mono, monospace)',
        padding: '1rem',
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="terminal-panel"
        style={{
          width: '100%',
          maxWidth: '420px',
          border: '1px solid var(--border-color, #1f3a1f)',
          background: 'rgba(5, 10, 5, 0.85)',
          padding: '2rem 1.75rem',
          boxShadow: '0 0 25px rgba(0, 255, 65, 0.08)',
        }}
      >
        <div
          style={{
            color: 'var(--matrix-green, #00ff41)',
            fontWeight: 'bold',
            letterSpacing: '2px',
            fontSize: '1.3rem',
            marginBottom: '0.35rem',
          }}
        >
          NEONCORTEX
        </div>
        <div style={{ color: '#82a885', fontSize: '0.8rem', marginBottom: '1.5rem' }}>
          ACCESO RESTRINGIDO // INGRESE CLAVE DE ENLACE COGNITIVO
        </div>

        <label htmlFor="passphrase" style={{ display: 'block', color: '#82a885', fontSize: '0.72rem', marginBottom: '0.4rem' }}>
          CLAVE
        </label>
        <input
          id="passphrase"
          type="password"
          autoFocus
          autoComplete="current-password"
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
          placeholder="••••••••••••"
          style={{
            width: '100%',
            background: '#070a07',
            border: `1px solid ${error ? 'var(--neon-red, #ff003c)' : 'var(--border-color, #1f3a1f)'}`,
            color: 'var(--matrix-green, #00ff41)',
            fontFamily: 'var(--font-mono, monospace)',
            fontSize: '1rem',
            padding: '0.65rem 0.75rem',
            outline: 'none',
            marginBottom: '0.75rem',
            boxSizing: 'border-box',
          }}
        />

        {error && (
          <div style={{ color: 'var(--neon-red, #ff003c)', fontSize: '0.78rem', marginBottom: '0.75rem' }}>
            ⚠ {error}
          </div>
        )}

        <button
          type="submit"
          className="cyber-button"
          disabled={loading || !passphrase}
          style={{
            width: '100%',
            background: 'rgba(0, 255, 65, 0.08)',
            border: '1px solid var(--matrix-green, #00ff41)',
            color: 'var(--matrix-green, #00ff41)',
            fontFamily: 'var(--font-mono, monospace)',
            fontWeight: 'bold',
            letterSpacing: '1px',
            padding: '0.7rem',
            cursor: loading || !passphrase ? 'not-allowed' : 'pointer',
            opacity: loading || !passphrase ? 0.5 : 1,
            marginTop: '0.25rem',
          }}
        >
          {loading ? 'VERIFICANDO...' : 'ESTABLECER ENLACE'}
        </button>
      </form>
    </main>
  );
}
