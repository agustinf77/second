# ⬛ NEONCORTEX

> *A persistent second brain. Cyberpunk aesthetic. Three tiers of memory.*

```
███╗   ██╗███████╗ ██████╗ ███╗   ██╗ ██████╗ ██████╗ ██████╗ ████████╗███████╗██╗  ██╗
████╗  ██║██╔════╝██╔═══██╗████╗  ██║██╔════╝██╔═══██╗██╔══██╗╚══██╔══╝██╔════╝╚██╗██╔╝
██╔██╗ ██║█████╗  ██║   ██║██╔██╗ ██║██║     ██║   ██║██████╔╝   ██║   █████╗   ╚███╔╝ 
██║╚██╗██║██╔══╝  ██║   ██║██║╚██╗██║██║     ██║   ██║██╔══██╗   ██║   ██╔══╝   ██╔██╗ 
██║ ╚████║███████╗╚██████╔╝██║ ╚████║╚██████╗╚██████╔╝██║  ██║   ██║   ███████╗██╔╝ ██╗
╚═╝  ╚═══╝╚══════╝ ╚═════╝ ╚═╝  ╚═══╝ ╚═════╝ ╚═════╝ ╚═╝  ╚═╝   ╚═╝   ╚══════╝╚═╝  ╚═╝
```

---

## Qué es esto

NeonCortex es una app web de gestión de memoria personal. La idea es simple: tu cerebro trabaja con distintos tipos de memoria según el horizonte temporal. Esta app replica esa arquitectura.

Los datos se persisten en una base de datos SQLite local. Podés agregar información desde la interfaz web o (próximamente) desde un bot de Telegram con clasificación automática por IA.

---

## Los tres módulos de memoria

### 🟢 RAM — Corto Plazo
Tareas inmediatas, recordatorios efímeros. Expiran en 24–72 hs.  
Funciona como una lista de tareas clásica: tick y listo.

### 🟣 CACHE — Mediano Plazo
Eventos e hitos de los próximos ~15 días.  
Cada entrada muestra una cuenta regresiva: `T - 5 días`, `T - HOY`, `VENCIDO`.

### 🔴 VAULT — Largo Plazo
Información persistente que no cambia a menudo.  
OKRs personales, historial médico, valores. Requiere confirmación manual para editar.

---

## Terminal CLI

La app tiene una consola de comandos en el pie de página:

```
/ram <texto>                        → Asignar a RAM
/cache <días> <texto>               → Programar en Cache
/hdd <texto>                        → Sellar en el Vault
/promote "<búsqueda>" hdd           → Consolidar memoria → LONG
/promote "<búsqueda>" cache <días>  → Consolidar memoria → MEDIUM
/help                               → Ver comandos disponibles
/clear                              → Limpiar consola
```

---

## Stack

| Capa | Tecnología |
|---|---|
| Framework | Next.js 14 (App Router) |
| Lenguaje | TypeScript |
| Base de datos | SQLite vía Prisma ORM |
| Estilos | CSS Modules + Variables CSS globales |
| Audio | Web Audio API |

---

## Instalación

```bash
# 1. Clonar el repositorio
git clone https://github.com/agustinf77/second.git
cd second

# 2. Instalar dependencias
npm install

# 3. Configurar la base de datos
echo 'DATABASE_URL="file:./prisma/dev.db"' > .env
npx prisma db push

# 4. Levantar el servidor de desarrollo
npm run dev
```

Abrí [http://localhost:3000](http://localhost:3000). La primera vez que cargue sin datos en la DB, se auto-sembrará con ejemplos.

---

## API

```
GET    /api/memories                 → Memorias activas (excluye archivadas)
       ?q=texto                      → Búsqueda en content/notes/tags
       ?include=archived             → Incluir el archivo histórico
       ?source=TELEGRAM&level=&status=  → Filtros adicionales
POST   /api/memories                 → Crear memoria
PATCH  /api/memories/:id             → Actualizar (status, contenido, categoría, fecha, tags, notas)
DELETE /api/memories/:id             → Eliminar
PATCH  /api/memories/:id/review      → Confirmar revisión (spaced repetition)
POST   /api/telegram                 → Webhook del bot (clasificación con Gemini)
GET    /api/cron/review-digest       → Digest diario de revisión vía Telegram
```

El campo `category` en la API (`SHORT | MEDIUM | LONG`) mapea al campo `level` en la base de datos.

---

## Features

- **Ciclo de vida biológico** — nada se borra solo: las RAM completadas y las CACHE vencidas se consolidan en la *memoria histórica* del Vault (botón `[ MEMORIA HISTÓRICA ]`). Las RAM sin completar envejecen visualmente a las 72 hs.
- **Spaced repetition** — cada memoria tiene una *fuerza* que decae (curva de Ebbinghaus). El panel ámbar de *Revisión pendiente* y el digest diario del bot piden confirmar lo que recordás; cada confirmación duplica el intervalo.
- **Búsqueda global** — input en el header, en tiempo real, sobre activas + archivadas, con resultados agrupados y highlight.
- **Tags** — chips al crear/editar; click en un tag filtra todo el dashboard.
- **Mobile** — tabs `RAM | CACHE | VAULT` en pantallas chicas, dos columnas en tablet.
- **Bot de Telegram + Gemini** — mandale texto libre al bot y lo clasifica solo (requiere configurar credenciales, ver `.env.example`).
- **Auth single-user** — NextAuth con Google y whitelist de email; inactiva hasta setear `NEXTAUTH_SECRET`.

---

## Roadmap

- [ ] Credenciales externas: bot de Telegram, Gemini API key, Google OAuth (código ya implementado, ver `.env.example`)
- [ ] Migración a PostgreSQL (Neon/Supabase) + deploy en Vercel
- [ ] Modo exportación (JSON / Markdown)

---

<div align="center">
  <sub>Built with 🖤 and too much caffeine</sub>
</div>
