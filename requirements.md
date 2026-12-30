# EL CLUB DE LA PELEA — Requisitos del producto

Juego de concursos de conocimientos tipo programa de TV, para jugar entre amigos y familiares. Experiencia completa: competencia, estrategia, sorteos, puntuaciones, animaciones y sonidos. No es una web informativa ni un cuestionario simple.

## Identidad visual
- Negro principal, rojo intenso secundario, dorado para puntuaciones y victorias.
- Estética cinematográfica de programa de concursos; tipografía moderna y contundente.
- Animaciones fluidas, fondos con iluminación y profundidad, interfaz limpia.
- "EL CLUB DE LA PELEA" protagonista.

## Pantalla principal
Menú: Nueva partida, Continuar partida, Estadísticas, Configuración, Administración de preguntas.

## Configuración de partida
- Modalidad individual o por equipos (2–10 participantes).
- Registro de nombres; equipos manuales o aleatorios.
- Cantidad de rondas, tiempo de respuesta.
- Selección de categorías manual (exactamente cinco por ronda, configurable de forma independiente) o sorteo automático.
- Activar/desactivar comodines, apuestas y robo de preguntas.

## Categorías
25 categorías fijas (Fútbol, Otros deportes, Cine, Series y televisión, Música internacional, Música latina, Cultura general, Historia, Geografía, Ciencia, Tecnología, Videojuegos, Anime y animación, Farándula, Celebridades, Bolivia, Gastronomía, Animales y naturaleza, Automóviles, Literatura y arte, Marcas y publicidad, Lógica y acertijos, Redes sociales e internet, Mitología, Conocimientos variados). El administrador puede crear más.

## Sorteo de categorías
- En modo automático, al materializar cada ronda se sortean cinco categorías diferentes con animación atractiva.
- El sorteo prioriza categorías que todavía no aparecieron en la partida y solo reutiliza cuando ya no quedan cinco nuevas.
- En modo manual, el moderador configura exactamente cinco categorías para cada ronda antes de crear la partida.
- Las categorías materializadas y el historial del sorteo se guardan dentro del estado persistido de `games.state`.

## Banco de preguntas
- Arquitectura para 1.500+ preguntas. Campos: id único, categoría, dificultad, enunciado, respuesta correcta, alternativas, explicación opcional, fuente, tipo, multiplicador, imagen (visuales).
- Puntos: Fácil 100, Media 200, Difícil 300, Experto 500.
- El banco real se cargará después con paquetes verificados. Solo se incluyen unas pocas preguntas claramente marcadas como DEMO para probar el flujo. La app muestra la cantidad real de preguntas.
- Cada tablero materializa 25 preguntas reales, una por combinación categoría × dificultad; se excluyen preguntas ya usadas en la partida y solo se reutiliza una combinación agotada mediante fallback controlado.

## Sistemas de respuesta
- Respuestas por turnos o por pulsadores (el primero que pulsa responde).
- Tipos: opción múltiple, verdadero/falso, abierta, visual.
- En respuestas abiertas/visuales el moderador valida correcto/incorrecto.

## Sistema de robo
- Al responder mal, los demás pueden robar; el primero que pulsa responde.
- El sistema controla quién ya participó. Puntos según regla (completos o mitad). Máximo de robos configurable.

## Comodines (usos limitados y configurables)
- Duplicar puntos, Eliminar dos respuestas incorrectas, Cambiar pregunta, Robar pregunta, Congelar temporalmente los puntos de un rival (N preguntas).

## Apuestas y preguntas especiales
- Arriesgar puntos antes de responder (si acierta gana la apuesta, si falla la pierde).
- Multiplicadores por pregunta especial (campo del banco) y ronda relámpago (mitad de tiempo, x2).

## Marcador
Nombres, puntuaciones, posiciones, turno actual, comodines disponibles; se actualiza automáticamente.

## Gran final
Clasificación completa, anuncio del ganador, animación especial, puntuaciones finales, desempate (muerte súbita entre empatados) y nueva partida.

## Panel administrativo (acceso discreto con PIN)
Añadir, editar, eliminar preguntas; crear categorías; importar CSV/JSON; consultar cantidad real; detectar duplicados; consultar estadísticas.

## Arquitectura
Base de datos persistente: participantes, equipos, partidas, rondas, preguntas, categorías, puntuaciones, historial, comodines usados. El progreso no se pierde con recargas. Modular y ampliable.

## Dos vistas
- Vista de TV: pantallas grandes, pregunta visible, categoría, temporizador, marcador, animaciones.
- Vista de control: en teléfonos, selección de preguntas, pulsadores, validación, administración de turnos.
- La TV presenta el tablero y la pregunta en composición 16:9; el control mantiene las acciones táctiles y ambas vistas se sincronizan por el estado persistido.

## Calidad
Todo botón funciona; nada simulado como real; flujo completo verificable: iniciar partida, registrar jugadores, sortear categorías, responder, actualizar puntuaciones y finalizar.
