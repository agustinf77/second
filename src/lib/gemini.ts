import { GoogleGenerativeAI } from '@google/generative-ai';

const CLASSIFICATION_PROMPT = `
Sos un sistema de clasificación de memoria personal.
Analizá el siguiente mensaje y devolvé ÚNICAMENTE un JSON con esta estructura, sin markdown ni texto extra:

{
  "category": "SHORT" | "MEDIUM" | "LONG",
  "content": "texto limpio y conciso de la memoria",
  "target_date": "ISO 8601 string o null",
  "importance": "LOW" | "MEDIUM" | "HIGH"
}

Reglas:
- SHORT: tareas inmediatas, recordatorios de hoy o mañana, cosas efímeras (24-72hs)
- MEDIUM: eventos con fecha concreta en los próximos ~15 días (turnos, vencimientos, eventos)
- LONG: información persistente, objetivos, datos personales, sin fecha de expiración

Para MEDIUM, inferí la target_date a partir de hoy: {TODAY}.
Si el mensaje dice "en 5 días", calculá la fecha exacta.
Si no hay fecha clara, devolvé target_date: null.

Mensaje:
`;

export interface ClassificationResult {
  category: 'SHORT' | 'MEDIUM' | 'LONG';
  content: string;
  target_date: string | null;
  importance: 'LOW' | 'MEDIUM' | 'HIGH';
}

// Modelo configurable por env var (GEMINI_MODEL), con un default actual.
// Los nombres de modelo de Gemini se deprecan con el tiempo; si el default
// deja de existir, basta con setear GEMINI_MODEL en Vercel sin tocar código.
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

// Lazy init para que el build no requiera la API key configurada.
let genAI: GoogleGenerativeAI | null = null;

function getClient(): GoogleGenerativeAI {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured');
  }
  if (!genAI) {
    genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  }
  return genAI;
}

export async function classifyMemory(text: string): Promise<ClassificationResult> {
  const model = getClient().getGenerativeModel({ model: GEMINI_MODEL });
  const today = new Date().toISOString().split('T')[0];
  const prompt = CLASSIFICATION_PROMPT.replace('{TODAY}', today) + text;
  const result = await model.generateContent(prompt);
  const raw = result.response.text().trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  const parsed = JSON.parse(raw) as ClassificationResult;

  if (!['SHORT', 'MEDIUM', 'LONG'].includes(parsed.category)) {
    throw new Error(`Gemini returned an invalid category: ${parsed.category}`);
  }
  if (!parsed.content?.trim()) {
    parsed.content = text;
  }
  if (!['LOW', 'MEDIUM', 'HIGH'].includes(parsed.importance)) {
    parsed.importance = 'MEDIUM';
  }
  return parsed;
}
