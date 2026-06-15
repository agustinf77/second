'use client';

import React, { useEffect, useRef } from 'react';

export default function MatrixRain() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle resizing
    const resizeCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // Characters definition (Matrix glyphs)
    const katakana = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ1234567890XYZ:+-*<>|';
    const alphabet = katakana.split('');

    const fontSize = 14;
    let columns = Math.floor(canvas.width / fontSize);

    // Initial drops y-positions + último glifo dibujado por columna (para la cola verde)
    let rainDrops: number[] = Array(columns).fill(1);
    const lastChars: string[] = Array(columns).fill('');

    // Handle columns count on resize
    const handleResizeColumns = () => {
      const newColumns = Math.floor(canvas.width / fontSize);
      if (newColumns > columns) {
        const diff = newColumns - columns;
        for (let i = 0; i < diff; i++) {
          rainDrops.push(Math.floor(Math.random() * -100)); // Start offscreen
          lastChars.push('');
        }
      }
      columns = newColumns;
    };
    window.addEventListener('resize', handleResizeColumns);

    const draw = () => {
      // Capa negra semitransparente: crea el efecto de estela que se desvanece.
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(5, 5, 5, 0.08)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.font = `${fontSize}px monospace`;

      for (let i = 0; i < rainDrops.length; i++) {
        const x = i * fontSize;
        const y = rainDrops[i] * fontSize;

        // Repinta el glifo líder anterior (una fila más arriba) en verde plano,
        // así solo el carácter que está bajando ahora queda brillante. Eso forma
        // la cola verde que luego la capa de fade va atenuando.
        if (lastChars[i]) {
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#00ff41';
          ctx.fillText(lastChars[i], x, y - fontSize);
        }

        // El glifo que desciende: blanco brillante con un glow verde fuerte.
        const text = alphabet[Math.floor(Math.random() * alphabet.length)];
        ctx.shadowColor = '#00ff41';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, x, y);
        lastChars[i] = text;

        // Reinicia la gota al tope una vez que sale de pantalla, con delay aleatorio.
        if (y > canvas.height && Math.random() > 0.975) {
          rainDrops[i] = 0;
          lastChars[i] = '';
        }

        rainDrops[i]++;
      }

      ctx.shadowBlur = 0;
    };

    const interval = setInterval(draw, 120); // Caída lenta y contemplativa (antes 33ms)

    return () => {
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('resize', handleResizeColumns);
      clearInterval(interval);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        zIndex: -1,
        pointerEvents: 'none',
        opacity: 0.12, // Algo más marcado, manteniendo legibilidad del contenido
      }}
    />
  );
}
