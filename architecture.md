# EL CLUB DE LA PELEA — Arquitectura

## Stack
- React 19 + Tailwind 4 + framer-motion + wouter (cliente, `client/src`).
- Express + tRPC (servidor, `server`), Drizzle ORM + MySQL gestionada (`drizzle/schema.ts`).
- Motor de reglas puro en `shared/quiz/engine.ts` (sin I/O), probado con vitest en `server/quiz/engine.test.ts`.
- Definiciones compartidas: `shared/quiz/types.ts`, `shared/quiz/categories.ts` (25 categorías).

## Sincronización entre vistas
- Toda la partida vive en `games.state` (JSON) en la base de datos. Cada acción del moderador es una mutación tRPC que carga el estado, aplica una transición pura del motor y guarda el estado.
- Vista de TV (`/tv/:id`) y Vista de control (`/control/:id`) consultan `game.get` cada 1,5 s; los temporizadores se calculan en cliente a partir de marcas de tiempo absolutas del servidor, por lo que ambas pantallas muestran el mismo conteo.
- Expiración del temporizador: se aplica en el servidor al consultar el juego (con una gracia de 400 ms), de forma idempotente.
- Concurrencia de pulsadores: cada `game.buzz` lee el estado y solo el primer cambio de estado ganado persiste (los demás reciben aviso "otro jugador pulsó primero").

## Tablas
- `categories`: 25 sembradas en el arranque (idempotente por slug).
- `questions`: banco; `isDemo` marca preguntas de demostración; `uid` único; `multiplier` para preguntas especiales.
- `games`: partida con `state` JSON, `code` de 6 caracteres, `status` lobby/playing/finished, ganador.
- `game_log`: historial por pregunta respondida (jugador, categoría, pregunta, intentos, puntos, comodines).
- `app_settings`: clave/valor (PIN de administración, valores por defecto de configuración).

## Flujo de partida
lobby → (start) materialización/sorteo de cinco categorías → tablero 5×5 → question (buzz/answering/robo) → resolved → siguiente turno → … → round_end → siguiente ronda → finale → finished (con desempate si hay empate).

### Categorías y selección de preguntas
- `GameSettings.categoryMode` es `manual` o `automatic`; en manual `roundCategories` guarda cinco IDs por ronda.
- `GameState.categoryHistory` registra las cinco categorías efectivamente materializadas en cada ronda, incluyendo sorteos automáticos, para mantener la rotación aun después de recargar.
- El servidor elige cada pregunta por la pareja exacta `categoryId + difficulty`, excluye `usedQuestionIds` y prioriza preguntas reales sobre DEMO. Solo si se agota una combinación se permite reutilización controlada, sin duplicar otra casilla del tablero.
- La TV recibe el mismo estado que el control y muestra una animación local sincronizada al cambio de ronda sobre categorías ya persistidas; no depende de datos inventados ni de una fase efímera.

## Diseño visual
Estilos candidatos:
1. Escenario de TV nocturno con neones rojos y polvo dorado (p≈0.07)
2. Brutalismo editorial en rojo y negro, tipografía gigante (p≈0.05)
3. Interfaz holográfica tipo videojuego futurista (p≈0.04)

Elegido: **1. Escenario de TV nocturno**.

- **Movimiento**: Neón nocturno / set de concurso televisivo (NBC prime time).
- **Principios**: negro absoluto como escenario; luz roja como foco; oro solo para logros; densidad baja, un foco por pantalla.
- **Filosofía de color**: el negro es el telón, el rojo la adrenalina de la pelea, el dorado la victoria. Fondos con radial-gradients rojos y viñeta negra simulan focos.
- **Layout**: asimétrico en control (acciones abajo, marcador lateral); en TV escenario centrado tipo plató con marcador en franja inferior y categoría en la esquina.
- **Elementos firma**: franjas diagonales rojas tipo "warning tape" en encabezados; brillo dorado en puntuaciones; grano/humo con degradados radiales.
- **Interacción**: pulsaciones con escala y destello; botones "rojo fuego" principales, contornos dorados secundarios.
- **Animación**: framer-motion; entrada con slide+blur, sorteo de categorías con giros rápidos y desaceleración, confeti dorado en la victoria, pulso de neón en el turno actual.
- **Tipografía**: Anton (display, mayúsculas, condensada) + Barlow Condensed / Barlow (texto).
- **Esencia**: "La noche del conocimiento, con sangre de estadio" — eléctrico, competitivo, teatral.
- **Voz**: retadora y festiva. Ej: "¿Quién se atreve?" / "¡AL TABLERO!"
- **Logotipo**: "EL CLUB DE LA PELEA" en Anton con un cinturón de boxeo estilizado (oro) entre "LA" y "PELEA"; ROJO PELEA #C8102E.
- **Color firma**: Rojo Pelea #C8102E.
