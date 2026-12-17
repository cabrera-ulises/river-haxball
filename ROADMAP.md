# River Haxball vs HaxOfi: qué falta y en qué orden

## Dónde estamos
River Haxball es el Haxball **oficial** con la interfaz de River alrededor. Tiene más club que HaxOfi: próximo
partido, recs que se suben solas, sala con script, avisos, noticias, perfiles con Discord y clips F9. Pero la cancha
la dibuja Haxball, así que todo lo "de juego" de HaxOfi no se puede hacer: 3D, estela de la pelota, minimapa, cámara,
extrapolación, indicador de último toque, teclas en pantalla y estadio.

## La apuesta: un cliente propio (node-haxball) con nuestro dibujador
node-haxball (el mismo que usa el analizador) se conecta a cualquier sala como un jugador normal y da el estado de
la cancha en cada cuadro. Con eso dibujamos nosotros, en un canvas propio. El Haxball oficial queda como
"modo clásico" por si algo falla.

### Etapa 1 — cancha propia (lo que hace sentir "esto no es el navegador")
- Dibujador 2D con: grosor de bordes, colores de equipo, avatar o foto de Discord en el disco, halo y flecha del
  jugador propio, **estela de la pelota**, **indicador de último toque**, aviso de patada, modo daltónico.
- **Cámara**: zoom con presets por tecla (1/2/3), seguir pelota o jugador y suavizado.
- **HUD**: FPS y ping, teclas apretadas en pantalla, minimapa (se puede mover).
- **Predicción local** del jugador propio (se siente con menos lag) y extrapolación de los demás.
- Ajustes nuevos en el panel que ya existe, con secciones: Video, Cancha, Pelota, Cámara, HUD, Sonido, Controles.

### Etapa 2 — que se vea mejor que HaxOfi
- Escena de gol: cámara al arco, festejo con goleador y asistidor (ya lo tenemos, pasarlo a la cancha propia),
  repetición instantánea del gol.
- Estadio de River: tribuna, banda roja, carteles LED con el próximo partido y bengalas en el gol (apagables).
- Temas: los 3 actuales más un editor de colores. Marcador con escudo y estilos.
- Controles reasignables y **macros de chat** por tecla.
- Modo streamer: oculta links y claves de las salas.

### Etapa 3 — lo que HaxOfi no tiene (lo nuestro)
- **Jugar contra la IA de River** (`analizador/ia`) con dificultad de 1 al máximo, en una sala local sin internet.
- **Modo entrenamiento con lujos en vivo**: hacés un ole, RF o falseo y la app te lo nombra al instante (los mismos
  detectores del analizador).
- **Repeticiones con lujos marcados** en la barra de tiempo, y saltar directo a cada gol o lujo.
- Tu **carrera y estadísticas** del club adentro de la app (las de `/perfil`, por páginas).

## Orden de trabajo
1. Prototipo: un solo panel "Probar cancha nueva" que entra a una sala con node-haxball y dibuja lo básico (discos,
   pelota, arcos y teclas). Si se juega bien (sin tirones, con el ping igual al oficial), sigue la etapa 1 entera.
2. Etapa 1 → versión 2.0. Etapa 2 y 3 se van sumando en 2.x.
