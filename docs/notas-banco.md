# Notas: banco definitivo de 1.500 preguntas (pedido 2026-12-26 21:03)

Directorio de trabajo: /home/ubuntu/bank_build (fuera del repo). checkpoints: tablero 5x5 = a5cb6fd.

Pipeline:
1. plan.py -> tasks.json: 25 categorías × 5 dificultades, 12 por celda, 600 Bolivia / 900 internacional (override dict; Bolivia 60; no-Bolivia suman 540). Mitologia solo 5 Bolivia.
2. generate.py (gpt-6-luna, effort low, 8 por bloque, WORKERS=3 porque el proxy limita concurrencia ~3-4; max 4096 tokens salida). Salidas en gen/<slug>-<diff>.json. Validación: cuota, 4 opciones únicas, correcta en opciones, internacional no menciona Bolivia.
3. verify.py (gpt-6.1-sol, effort high): verdict ok|fix|reject -> verified/<archivo>.json con reviewStatus verificada/observada + verdict. ERRORES: content None si salida truncada; si falla, usar bloques más chicos o revisar.
4. refill.py: regenera rechazos (importa generate y verify; ya tienen guard __main__).
5. /home/ubuntu/clubpelea/scripts/loadBank.ts (npx tsx, DATABASE_URL env presente): consolida, dedupe exacto + casi (Jaccard>0.6 mismo answer misma categoría), baraja opciones, carga en paquetes de 150 con verificación por paquete; --dry escribe consolidated.json.
6. Esquema: questions.context enum(bolivia,internacional) nullable, reviewStatus enum(pendiente,verificada,observada) default pendiente, reviewNotes varchar512 (migración 0003 aplicada).
7. Admin: pestañas Resumen (SummaryTab) y Revisión (ReviewTab); repo.bankSummary(), repo.reviewQueue(); routers catalog.summary, catalog.reviewQueue({pin}).
Pendiente: import.ts soportar columna contexto; desactivar DEMO tras carga; informe final docs/informe-banco.md desde la BD; reportes: rechazos listados en consolidated.json.
