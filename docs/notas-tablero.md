# Notas: cambio a tablero fijo 5x5 (pedido 2026-12-26 19:52)

- 5 columnas (5 categorías por ronda) x 5 filas: fácil 100, medio 200, difícil 300, muy difícil 400 (NUEVO "muy_dificil"), experto 500.
- Elección libre de casilla por el dueño del turno. Casilla usada = marcada y deshabilitada. No doble uso.
- Quitar fases drawing / select_category (sorteo y elección de categoría). Mantener: categorías, banco, estadísticas, admin, comodines, apuestas, robo, desempate, 2 vistas.
- Regla de fin de ronda: tablero sin casillas jugables o turnos por participante alcanzados (nuevo setting turnsPerPlayer 1-5, default 5).
- Celdas sin pregunta (falta dificultad en banco) => "sin pregunta", deshabilitadas, no inventar.
- Clave checkpoint anterior: 874f51b. Proyecto: /home/ubuntu/clubpelea. PIN admin 2001. DB MySQL gestionada (DATABASE_URL). Tests: server/quiz/engine.test.ts, scripts/e2e.mjs. Dev: webdev.config runtime/dev-commands.
- Fondo imágenes: /manus-storage/public/async-images/KLNH4XbWpIRpFURqQNUHQS/image-1.webp y image-2.webp
