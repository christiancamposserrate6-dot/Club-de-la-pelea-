# Paquetes de preguntas — EL CLUB DE LA PELEA

El banco se carga desde **Administración de preguntas → Importar CSV/JSON**. Las preguntas importadas se guardan como **verificadas** (no DEMO) y se suman al contador real del banco. La app incluye por ahora solo unas 30 preguntas marcadas como **DEMO** para probar el flujo; no cuentan como banco real.

## Columnas CSV

```csv
categoria,dificultad,contexto,enunciado,respuesta,opciones,explicacion,fuente,tipo,multiplicador
Fútbol,facil,¿Cuántos jugadores tiene cada equipo en cancha?,11,9|10|11|12,,Reglas IFAB,multiple,1
Historia,media,La Muralla China fue construida por una sola dinastía.,Falso,,,,verdadero_falso,1
Bolivia,experto,¿En qué año se fundó la ciudad de Potosí?,1545,,Fundada por los españoles en 1545,Wikipedia,abierta,1
```

| Columna | Valores |
| --- | --- |
| categoria | Nombre de la categoría (se crea automáticamente si no existe). Los 25 slugs base: `futbol`, `otros-deportes`, `cine`, `series-television`, `musica-internacional`, `musica-latina`, `cultura-general`, `historia`, `geografia`, `ciencia`, `tecnologia`, `videojuegos`, `anime-animacion`, `farandula`, `celebridades`, `bolivia`, `gastronomia`, `animales-naturaleza`, `automoviles`, `literatura-arte`, `marcas-publicidad`, `logica-acertijos`, `redes-internet`, `mitologia`, `conocimientos-variados` |
| dificultad | `facil` (100), `media` (200), `dificil` (300), `experto` (500) |
| opciones | Separadas con `|`. Obligatorias en `multiple`; la respuesta debe ser una de ellas. |
| tipo | `multiple`, `verdadero_falso`, `abierta`, `visual` (requiere `imagen`) |
| multiplicador | 1–10 (2+ convierte la pregunta en pregunta especial) |
| contexto | Opcional. `Bolivia` o `Internacional` (vacío = sin contexto). En la categoría «Bolivia» se infiere `Bolivia`. |
| fuente | Fuente de verificación (obligatoria en paquetes reales por política editorial) |

## JSON

```json
[{ "categoria": "Cine", "dificultad": "media", "enunciado": "…", "respuesta": "…", "opciones": ["A","B","C","D"], "fuente": "…", "tipo": "multiple" }]
```

## Recomendaciones para llegar a 1.500+ preguntas

Preparar paquetes por categoría (≈60 por categoría) mezclando dificultades, con fuente verificable. Importar primero con **Revisar sin importar** (dry-run) para detectar filas con errores, luego revisar **Duplicados** y finalmente importar. Cada importación crea `uid` únicos; el motor de partidas nunca repite una pregunta dentro de la misma partida.
