# River Haxball

Haxball **oficial** adentro de una app con la interfaz de River alrededor: un riel a la izquierda con paneles
que se abren encima del juego (Jugar, Gráficos, River Bot y Ajustes). Con los paneles cerrados,
el juego ocupa toda la pantalla. Las salas, el clic en tu nick y el cartel del medio para la SS quedan
igual que en Haxball normal.

## Qué tiene

- **Jugar**: el **próximo partido** del club (lo saca de lo que River Bot publica en la página), entrar con el link
  o el código de la sala, la lista de salas, tus salas recientes (con el nombre de la sala) y tus **favoritas** (la estrella).
- **La rec del partido**: cuando tocás «Rec» en Haxball, se guarda sola en Documentos\River Haxball\Recs y la app
  pregunta: Ofi, Amistoso, Entrenamiento o Solo guardarla. En la PC donde corre River Bot, el bot la sube a #recs y la
  analiza solo; en las demás, la app abre #recs en Discord y la carpeta con la rec para arrastrarla, con el título ya
  copiado. Los entrenamientos se analizan pero no se publican como resultado.
- **Avisos de partido**: una notificación de Windows 30 y 5 minutos antes de cada oficial y amistoso del club;
  a los 5 minutos el ícono de la barra de tareas titila si estás en otra cosa.
- **Barra de tareas de Windows**: clic derecho en River Haxball → **Volver a la última sala**, **Prender River Bot**
  o **Página del club**. El ícono muestra un puntito con el estado de River Bot (verde conectado, amarillo conectando,
  rojo caído) y la miniatura tiene botones para River Bot y la página.
- **Sonidos**: los de Haxball (patadas, goles, la tribuna), como en el juego original.
- **Gráficos**
  - Presets: **Competitivo** (FPS ilimitados, sin festejos), **Equilibrado** y **Espectáculo**.
  - **FPS ilimitados** (se aplica al reiniciar la app).
  - **Fuegos artificiales** al entrar a una sala y **festejo de gol** (fuegos y la banda roja con «GOL»).
    Se dibujan en una capa transparente: no tapan ningún clic.
- **River Bot**: estado y botones para prender, reiniciar, apagar o abrir su ventana.
  Si la app de River Bot no está abierta, «Prender» la abre (con su pantalla de carga) y «Abrir ventana» la abre y muestra la ventana.
  River Haxball la encuentra solo si abriste River Bot alguna vez con doble clic; si no, elegí la carpeta en «Carpeta de River Bot».
- **Discord**: tu perfil muestra «Jugando River Haxball» con el marcador (y el nombre de la sala si querés).
  Para activarlo, una sola vez: discord.com/developers → **New Application** → nombre **River Haxball** →
  copiá el **Application ID** y pegalo en Ajustes → Discord. No es secreto y no usa tu cuenta ni el token del bot;
  anda cuando Discord está abierto en la misma PC.
- **Ajustes**: el **VOS** al lado de tu nick, **sin anuncios** (prendido de entrada: saca la columna de publicidad de Haxball),
  avisos de partido, **arrancar con Windows** (queda en la bandeja al lado del reloj y avisa de los partidos aunque
  cierres la ventana; para salir del todo, clic derecho en el escudo → Salir), **tema** (Noche, Carbón o Rojo),
  Discord, tu nick a mano si hace falta y diagnóstico.
- **Chat**: atajos propios (`atajo = texto`; vienen `/e` → `/extrapolation` y `;vr` → `VAMOS RIVER`)
  y **silenciar** a alguien sólo para vos: en el chat de la sala `/silenciar Nick` y `/desilenciar Nick`
  (esas órdenes no se mandan a la sala). Los silenciados se ven y se sacan en Ajustes → Chat.
- **Tu clave de Haxball** (la «auth» con la que te reconocen las salas con registro de las ligas): verla, copiarla,
  guardar una copia y restaurarla desde esa copia (la de antes queda guardada en Documentos\River Haxball).
  Guardá la copia por si formateás. No se la pases a nadie: con eso pueden entrar como vos.
- Atajos: **F11** pantalla completa · **Esc** cierra el panel · **doble clic en el gráfico de ping** manda al chat
  tu ping, el máximo, los FPS y los paquetes perdidos (para reclamar en un ofi).

## Instalarla

1. Hace falta **Node.js** (ya lo tenés por el analizador de recs).
2. Doble clic en **`armar_app.bat`**. La primera vez baja Electron y tarda unos minutos.
3. En `dist` queda **`River Haxball Setup 1.5.0.exe`**: instalalo y te deja el acceso directo en el escritorio.
   Windows puede decir "protegió su PC" porque no está firmada: «Más información» → «Ejecutar de todas formas».

Para probar cambios sin instalar: `probar_app.bat`.


## Lo que falta: necesita un diagnóstico

Cambiarle la cara a las pantallas propias de Haxball (lista de salas, sala, chat), los diseños de pelota,
el avatar con imagen, el estadio alrededor de la cancha necesitan saber
cómo arma y dibuja Haxball la pantalla por dentro. Para eso: entrá a una sala con un partido andando,
Ajustes → «Grabar diagnóstico», y pasá el archivo `diagnostico.html` que queda en Documentos\River Haxball.

## Qué no hace (a propósito)

Nada que te dé ventaja en el juego (macros de jugadas, cambiar la física, etc.): es trampa y los hosts banean.
Los atajos del chat sólo cambian el texto que mandás, como si lo escribieras entero.
