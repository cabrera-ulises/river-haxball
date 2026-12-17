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

## Hecho (17/12) — primer paso de la cancha propia: modo **Entrenar**
Botón «Entrenar» en la barra → nuestra cancha en la misma ventana, en el lugar de Haxball (canvas propio) y un partido local contra la IA de River
(1v1, 3v3 o 5v5; dificultad 1-5 o Máximo; 3/5/7 min). Física real de Haxball (node-haxball sandbox) a 60 cuadros/s,
sin internet. Ya tiene: marcador de River con reloj y alargue, estela de la pelota, quién la tocó último, halo propio,
teclas en pantalla, minimapa, FPS, nombres, zoom 1 (toda la cancha) / 2 / 3, cámara que sigue y mira hacia la pelota,
festejo de GOL con el autor, pausa con Esc, revancha. Los ajustes se recuerdan. Probado en Electron de verdad.
Es la base de la etapa 1: el mismo dibujador sirve para entrar a salas reales.

## Lo que mostró Uli de HaxOfi (17/12) y qué hacemos con cada cosa
| HaxOfi | Nosotros | Plan |
|---|---|---|
| **Repeticiones con estadísticas**: posesión, xG, remates, pases y precisión, pases clave, atajadas, momento del partido (barras por minuto), mapa de calor, dónde estuvo la pelota, figura | El analizador ya calcula casi todo eso (y además los lujos) | **Siguiente**: visor de recs en la app con la cancha propia + panel de estadísticas del analizador + lujos marcados en la barra de tiempo. Es lo que más rápido nos pone arriba |
| **Comunidad**: publicar e instalar marcadores, pelotas, camisetas y mapas (populares, tendencia, recientes, likes, descargas) | Nada | Cuando exista la cancha propia en salas reales: marcador, pelota y camiseta personalizables, primero los del club |
| **Jugar ranked** 1v1 / 3v3 / RS con ELO, nivel y XP, monedas, tienda, ladder, equipamiento | Ranking del club en `/perfil` | Ladder del club en la app (sin servidor propio de partidos); ranked con matchmaking necesita servidor, queda para después |
| **Partido esports**: modalidad, jugadores por equipo, dos tiempos, minutos, gol de oro, alargue, cierre por diferencia, equipos y camisetas | Crear sala con Ofis/Amis/Trains | Sumar a «Crear sala» dos tiempos, gol de oro, alargue y cierre por diferencia (va en el script de `anfitrion.js`) |
| **Salas**: distancia en km, filtro por país, salas verificadas, crear sala con token | Filtros por liga, modalidad y formato | Sumar distancia y país (Haxball da lat/long de cada sala) |
| **Amigos** en línea en la barra lateral | Perfiles con Discord | Amigos = miembros del club conectados (lo sabe River Bot) |
| Perfiles con avatar, bandera, extrapolación y nota | Ya lo tenemos | — |
| Volumen rápido arriba, panel de clips con «Clipear» | Clips F9 y visor | Botón de volumen en la barra |

## Orden de trabajo
1. Prototipo: un solo panel "Probar cancha nueva" que entra a una sala con node-haxball y dibuja lo básico (discos,
   pelota, arcos y teclas). Si se juega bien (sin tirones, con el ping igual al oficial), sigue la etapa 1 entera.
2. Etapa 1 → versión 2.0. Etapa 2 y 3 se van sumando en 2.x.
