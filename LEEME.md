# River Haxball

Haxball **oficial** adentro de una app con la interfaz de River alrededor: una barra arriba con paneles
que se abren encima del juego (Jugar, Perfiles, Clips, Crear sala y Ajustes). Con los paneles cerrados,
el juego ocupa toda la pantalla. Las salas, el clic en tu nick y el cartel del medio para la SS quedan
igual que en Haxball normal.

## Qué tiene

- **Jugar**: el **próximo partido** del club (lo saca de lo que River Bot publica en la página), entrar con el link
  o el código de la sala, la lista de salas, tus salas recientes (con el nombre de la sala) y tus **favoritas** (la estrella).
- **La rec del partido**: cuando tocás «Rec» en Haxball, se guarda sola en Documentos\River Haxball\Recs y la app
  pregunta: Ofi, Amistoso, Entrenamiento o Solo guardarla. En la PC donde corre River Bot, el bot la sube a #recs y la
  analiza solo; en las demás, la app abre #recs en Discord y la carpeta con la rec para arrastrarla, con el título ya
  copiado. Los entrenamientos se analizan pero no se publican como resultado.
- **Crear sala** (el ícono de la cancha en el riel): una sala hosteada desde tu PC con el script de River Camp.
  Elegís el modo, el nombre, la contraseña y los lugares; se abre una ventanita de Haxball, pasás el captcha y la app te
  da el link para copiar o entrar. La sala vive mientras River Haxball esté abierto (también minimizado o en la bandeja).
  - **Ofis** y **Amis**: equipos bloqueados, la camiseta de River (blanca con la banda roja) del lado que elijas
    (`!river rojo` / `!river azul` para cambiarla en el entretiempo) y la rec de todo el partido.
  - **Trains**: `!armar` reparte equipos parejos por las posiciones del Discord, con un arquero en cada uno; `!afk` te
    saca del reparto.
  - **Sin script**: una sala común.
  - En todos menos Sin script se anuncian los goles con autor, asistencia y km/h, y la rec se graba sola desde el primer
    partido hasta `!rec` o hasta que cerrás la sala; después sale el cartel de la rec con el tipo ya marcado.
  - Para todos: `!ayuda`, `!poss` (posesión) y `!bb` (salir). El que entra primero es admin; si no, `!admin` con la clave
    que te muestra la app (sólo a vos).
  - Haxball deja hostear pocas salas por conexión: la app abre una a la vez.
- **Inicio** (el menú principal, se abre al arrancar y con el escudo de arriba): el Monumental un día de partido (cielo, tribuna roja y blanca haciendo la ola, banderas y papelitos), con sonidos cortitos que se apagan con el parlante. Menú grande a la izquierda, sobre la camiseta blanca, donde la banda roja
  de River marca lo elegido (Jugar, Partido del club, Entrenar, Crear sala, Repeticiones, Clips, Perfil, Ajustes), y atrás la
  **IA del club jugando en vivo** un 3v3 en perspectiva. En el centro, lo útil de cada opción (tus últimas salas para volver con
  un clic, el próximo partido con cuenta regresiva, cómo entrenaste la última vez); a la derecha, resultados y novedades del
  club; abajo, tu perfil y un cartelito. Flechas + Enter, números 1-8, mouse, y Esc para ir a Haxball. Se puede apagar en
  Ajustes → General → «Abrir en el Inicio».
- **Temas Noche, Carbón, Rojo y Claro**: el Inicio es un partido de noche con las luces del estadio (o de día con Claro) y usa los mismos
  colores que el resto de la app. **Letra**: Condensada (estilo de la marca de River, Oswald, libre), River Camp (la propia de la app,
  `fuente/armar_fuente.py`), Barlow, la del sistema o **la tuya** («Cargar mi fuente…»), y elegís dónde usarla; el chat no se toca.
- **En la sala**: controles de admin en español (Auto, Aleatorio, Bloquear, Reiniciar, Empezar, Pausar, Detener, Elegir estadio);
  con **Shift** en el lobby aparecen ★ dar/sacar admin, 🔨 kick y ⊘ ban al lado de cada jugador; **barra arriba a la derecha**
  (menú, grabar, clip, entrenar, perfiles, ajustes); el cartel de **Salir** en español con «No volver a preguntar» (o Ajustes →
  General → «Salir de la sala sin confirmar»); y la **repetición del gol** en una ventanita (Ajustes → Cancha, se puede apagar).
- **Entrenar es Haxball de verdad**: corre el motor y el dibujador de Haxball (los de haxball.com, vía node-haxball) adentro de la app, así la pelota, los rebotes y la extrapolación son iguales a una sala. Con tus teclas y tu extrapolación de Haxball, y ping simulado (50/100/150 ms).
- **Todos los ajustes de Haxball en el panel de River** (Ajustes → Juego, Sonido, Controles y Chat): modo de vista
  (Dinámica, Restringida o zoom 1x a 2.5x), extrapolación, indicadores de chat, colores de equipo, avatares, canvas de baja
  latencia, volumen y cada sonido, altura/opacidad/fondo del chat, y **cambiar las teclas** (agregar, sacar, volver a las de
  Haxball). Se escriben con el formato exacto de Haxball y se aplican recargándolo (si estás en una sala, pregunta antes).
- **Entrenar** (en la barra de arriba y en la de la sala) abre en **Solo**: vos y la pelota en un cuadrado de pasto sin arcos (R te la trae). Si estás en una sala, se sigue viendo en vivo al costado (es el mismo Haxball, achicado), con su chat abajo (Enter escribe allá), y volvés solo cuando te ponen en un equipo.
- **Chat que se desvanece** (Ajustes → Chat): en el partido, los últimos dos mensajes sueltos sobre la cancha; con Enter, el chat entero.
- **Sonidos de la app** (`sonidos.js`, Ajustes → Sonido): al pasar por las salas y los botones, al entrar o salir, al cambiar de equipo y con los mensajes. Se arman con osciladores: no hay archivos.
- **Entrenar con la IA** (Entrenar → «Con la IA»): un partido en tu PC, sin internet, contra la IA de River. Hasta 3 contra 3 (1 contra 1: **Mano a mano**) juega una red que aprendió sola (`ia/modelos/red_1v1.json`, `red_2v2.json`, `red_3v3.json`, `ia/red_jugador.js`): en los niveles bajos reacciona más tarde y se guarda hasta cuál le ganaste.
  Elegís el **mapa** (x5 nOVATO, x5 LHL, x7 HaxArg, x7 LHL, x4/x3/x1-x2 Bazinga), **cuántos juegan** en tu equipo y en el
  rival (1 a 7 cada uno), **tu formación**, **tu puesto** y la **formación rival**; dificultad 1 a 5 o Máximo, 3/5/7
  minutos. La IA es un cerebro táctico que juega por puestos y que se ajustó solo jugando contra sí mismo
  (`analizador/ia/ajustar_ia.js`). La extrapolación funciona como en las salas (ping de ida y vuelta, tus teclas
  pendientes incluidas). Teclas en pantalla, minimapa, zoom con 1/2/3, pausa con Esc.
- **Clips con F9**: mientras estás en una sala, F9 guarda los últimos 30 segundos de la cancha en un MP4 (1280x720,
  en Documentos\River Haxball\Clips; «Mis clips» en Jugar abre la carpeta). Se puede apagar en Ajustes.
- **Festejo de gol con goleador y asistidor**: si la sala anuncia el gol en el chat (la de River Camp siempre), abajo
  del «GOL» aparece quién la metió y quién asistió.
- **Avisos de partido**: una notificación de Windows 30 y 5 minutos antes de cada oficial y amistoso del club;
  a los 5 minutos el ícono de la barra de tareas titila si estás en otra cosa.
- **Barra de tareas de Windows**: clic derecho en River Haxball → **Volver a la última sala**, **Prender River Bot**
  o **Página del club**. El ícono muestra un puntito con el estado de River Bot (verde conectado, amarillo conectando,
  rojo caído) y la miniatura tiene botones para River Bot y la página.
- **Haxball con el estilo de River**: la lista de salas, la sala, el chat, los ajustes, el marcador y todos los cuadros
  de Haxball van con los colores, botones y letras de River Haxball (siguen el tema Noche, Carbón o Rojo). Sin la barra
  de arriba de la página (HaxBall / News / Play / About / Community). Es sólo CSS: todo se clickea y se juega igual.
  De fondo, una cancha de Haxball apenas marcada con la banda roja cruzando por el medio, y los menús quedan en el
  centro de la ventana (no al lado de la barra de River).
- **Bienvenida**: la primera vez que abrís la app, un cartel con tres cosas para arrancar (perfil, salas y clips).
- **Barra de River arriba**: Jugar, Perfiles, Clips, Crear sala, tu perfil y Ajustes (River Bot aparece sólo en la PC donde
  está instalado; si no, está en Ajustes). Los paneles se abren
  debajo, del lado del botón que tocaste (Ajustes y tu perfil, a la derecha); tocando afuera se cierran. El botón de al lado
  de la X agranda el panel a toda la ventana (y queda así hasta que lo achicás). En pantalla completa (F11) la barra se esconde dentro de una sala; en la lista y los menús sigue.
- **Noticias** (a la izquierda de la lista de salas, en pantallas anchas): **River**, los títulos de los diarios de las
  últimas semanas (Google Noticias; al tocar una se abre la nota en el navegador), y **River Camp**, lo último del canal
  #anuncios del Discord (lo publica River Bot; con `NOTICIAS_CHANNEL_ID` se usa otro canal; tocar abre el mensaje).
- **Lista de salas**: pestañas **Todas / Favoritas / Últimas visitadas**, filtros que se combinan (**Salas 24/7** Oficina, Sanguchito, Sindicato del Hax,
  Cuacki, AHA, Kenny Bell, HaxArg, Yeah, Trueno, ÑandutíHax, River | **Modalidad** Futsal, Real Futsal, Real Soccer, Big,
  Classic, Juegan todos | **Formato** 1v1…x7), cada menú con «Todas» y cada opción con cuántas salas hay; las casillas Con clave / Llenas / Vacías arriba, más **Pts ban** (también malos, petes o flotas ban), buscador (tecla **/**), una ★ en cada sala para marcarla favorita, barra de cuánto está llena,
  candado en las que tienen clave y «Pegar link o código» para entrar directo. Al costado: la sala que elegiste con sus
  datos, el próximo partido y los últimos resultados de River Camp, y el server de Discord como en las invitaciones
  (ícono, nombre, en línea, miembros y descripción) con los botones al Discord y a la página del club.
- **Clips**: el ícono de la cámara en la barra (o «Ver» en el cartel después de F9) abre tus clips para verlos ahí mismo,
  con «Últimas 24 h» y «Todos», mostrarlos en la carpeta o borrarlos (van a la papelera).
- **Discord y fotos**: en Perfiles, «Vinculá tu Discord» (sólo lee tu nombre y tu foto, con la app del bot del club),
  en una ventana de la app o con tu navegador (la app escucha 5 minutos en `127.0.0.1:53134`, sólo en tu PC). En el
  Developer Portal de esa app, OAuth2 → Redirects tiene que tener exactamente `http://127.0.0.1:53134/callback`. Cada perfil puede usar
  como foto la de Discord o una tuya: sale en la barra, en los perfiles, en la pantalla de inicio, en las listas de la
  sala y en tu jugador dentro de la cancha (llena casi todo el jugador, con un aro finito del color del equipo). Los del club que escriben **/foto** en el
  Discord comparten la suya: River Bot la publica y River Haxball la pone en su jugador. Sólo cambia lo que ve cada uno
  en su pantalla: a la sala siguen viajando las 2 letras del avatar. Se apaga en Ajustes → Cancha → «Fotos en la cancha».
- **Pantalla de inicio**: la de elegir nick, con el logo de River Haxball, tus perfiles para entrar con un clic y el
  próximo partido del club.
- **Perfiles** (el ícono de la persona en la barra): varios nicks guardados, cada uno con avatar, bandera, extrapolación,
  nota y, si querés, su propia clave de identidad (ver, copiar, generar otra o pegar una). «Usar perfil» lo pone en
  Haxball y lo vuelve a cargar (si estás en una sala, te pregunta antes). Las claves nunca le llegan a la página de Haxball
  salvo la del perfil que usás, que es donde Haxball la guarda siempre. Lista de países: world-countries (ODbL).
- **La sala**: nombre grande con «EN JUEGO» / «ESPERANDO», columnas Rojo / Espectadores / Azul con su color y cuántos
  hay, cada jugador con barritas de ping (verde, amarillo o rojo) y cuadros con el límite de tiempo, de goles y el estadio.
- **Límites de la sala**: en Ajustes → Cancha elegís cómo se ven el tiempo, los goles y el estadio: **Clásico** (como Haxball) o
  **Cuadros**.
- **En el partido**: caja de FPS y ping más clara (el gráfico con barritas blancas y las de paquetes perdidos en rojo;
  doble clic la manda al chat), marcador con letra de River y el nombre de cada uno en el chat con el color de su equipo.
  En pantalla completa (F11) los botones de arriba a la derecha de Haxball se siguen viendo y un cartelito dice cómo salir.
- **Sonidos**: los de Haxball (patadas, goles, la tribuna), como en el juego original.
- **¿Y si pateabas?** (`que_pasaba.js`): al terminar una jugada de «Rejugá tu jugada», la IA la juega 200 veces pateando, 200 pasándola
  y 200 llevándola, desde que tenías la pelota. Sólo dice que una convenía si la diferencia no puede ser suerte.
- **Desafío de la semana** (`desafio.js`, en Entrenar): la misma jugada para todos, cinco intentos en dificultad 4. Cambia los lunes.
- **Ensayar al rival** (`ensayo.js`, en Entrenar): la IA rival juega con lo que se vio de ellos en las recs públicas. Sólo usa los números
  que, medidos en partidos simulados, cambian el juego: `costado` y la formación corrida (por dónde definen), `menteTiro` y `valLejos`
  (desde dónde patean), `tenerla` y `techo` (si la tocan o la llevan). Con pocos tiros no afirma nada.
- **La IA se fija desde dónde pateás**: con 6 tiros o más y de lejos, el arquero rival (sólo la IA de reglas) sale menos. Es lo único que se
  adapta, porque fue lo único que en partidos simulados bajó los goles recibidos (17% en 2.120).
- **La que se entrena** (Tipo de IA, en Entrenar): la red que River IA deja en `%APPDATA%\River IA\para_jugar.json` con su botón «Jugar contra ella».
- **Entrenador que te conoce** (`consejero.js`, en Entrenar → Rutina): compara tus últimos partidos con el resto del club y te
  dice qué ejercicios te convienen. Necesita 3 partidos analizados con tu nick; los que jugaste al arco no cuentan.
- **Ajustes** (un solo panel, con los temas a la izquierda: General, Cancha, Rendimiento, Chat, Clips, Discord, Teclas,
  Avanzado y River Bot)
  - **Cancha → Efectos de River**: **Alta** (fuegos al entrar y festejo con pirotecnia), **Media** (sin pirotecnia: sólo la
    banda de River con «GOL») y **Baja** (sin efectos de River). Los efectos se dibujan en una capa transparente:
    no tapan ningún clic.
  - **Rendimiento → FPS**: **Monitor** (a la par de tu pantalla, lo más seguro), 120, 240, 480 o **Sin límite** (hasta 1.000). Pasar de Monitor
    a más necesita reiniciar la app. Si en esa PC anda peor, vuelve sola a Monitor.
  - **Rendimiento → Motor de la cancha** (carpeta `motor`, la misma de Cero): dibujar con la placa en una sola orden, no repetir
    la física ya calculada, entrar a las salas sin recargar, página liviana, prioridad y memoria. Cada cosa se apaga por separado, y
    si la placa no puede, se dibuja como siempre. **Medir ahora** anota los FPS de cada modo para compararlos en tu PC.
  - **Rendimiento → Escala de resolución**: 100%, 75% o 50% (la misma de los ajustes de Haxball; se aplica al abrir la app).
- **River Bot**: estado y botones para prender, reiniciar, apagar o abrir su ventana.
  Si la app de River Bot no está abierta, «Prender» la abre (con su pantalla de carga) y «Abrir ventana» la abre y muestra la ventana.
  River Haxball la encuentra solo si abriste River Bot alguna vez con doble clic; si no, elegí la carpeta en «Carpeta de River Bot».
- **Discord**: tu perfil muestra «Jugando River Haxball» con el marcador (y el nombre de la sala si querés).
  Para activarlo, una sola vez: discord.com/developers → **New Application** → nombre **River Haxball** →
  copiá el **Application ID** y pegalo en Ajustes → Avanzado → App de Discord. No es secreto y no usa tu cuenta ni el token del bot;
  anda cuando Discord está abierto en la misma PC.
- **El resto de Ajustes**: el **VOS** al lado de tu nick (Chat), **sin anuncios** (prendido de entrada: saca la columna de publicidad de Haxball),
  avisos de partido, **arrancar con Windows** (queda en la bandeja al lado del reloj y avisa de los partidos aunque
  cierres la ventana; para salir del todo, clic derecho en el escudo → Salir), **tema** (Noche, Carbón o Rojo),
  Discord, y en Avanzado tu clave de Haxball, tu nick a mano si hace falta y diagnóstico.
- **Chat**: atajos propios (`atajo = texto`; vienen `/e` → `/extrapolation` y `;vr` → `VAMOS RIVER`)
  y **silenciar** a alguien sólo para vos: en el chat de la sala `/silenciar Nick` y `/desilenciar Nick`
  (esas órdenes no se mandan a la sala). Los silenciados se ven y se sacan en Ajustes → Chat.
- **Tu clave de Haxball** (la «auth» con la que te reconocen las salas con registro de las ligas): verla, copiarla,
  guardar una copia y restaurarla desde esa copia (la de antes queda guardada en Documentos\River Haxball).
  Guardá la copia por si formateás. No se la pases a nadie: con eso pueden entrar como vos.
- **Amigos del club** (Jugar): quién del Discord está jugando y entrar a su sala. Cada uno elige qué mostrar; de fábrica, nada.
- **Teclas y macros** (Ajustes): cambiás las teclas de la app y armás macros, una tecla que manda un mensaje al chat.
- Atajos de fábrica: **F11** pantalla completa · **Esc** cierra el panel · **doble clic en el gráfico de ping** manda al chat
  tu ping, el máximo, los FPS y los paquetes perdidos (para reclamar en un ofi).

## Instalarla

**Lo normal:** bajá el instalador de la última versión en https://github.com/cabrera-ulises/river-haxball/releases
y abrilo. Después la app se actualiza sola: busca versiones nuevas al abrir y cada 6 horas y, si hay, aparece el cartel
«Se detectó una nueva versión de River Haxball (vX.Y.Z). ¿Actualizar ahora?» (nunca en el medio de una sala: espera a
que salgas). «Actualizar ahora» la baja, la instala y vuelve a abrir la app; «Más tarde» la baja igual y la instala al
cerrarla. La versión que tenés se ve abajo del escudo, en la barra de la izquierda.

**Armarla a mano** (para probar cambios antes de publicarlos):

1. Hace falta **Node.js** (ya lo tenés por el analizador de recs).
2. Doble clic en **`armar_app.bat`**. La primera vez baja Electron y tarda unos minutos.
3. En `dist` queda **`River-Haxball-Setup-1.10.0.exe`**: instalalo y te deja el acceso directo en el escritorio.
   Windows puede decir "protegió su PC" porque no está firmada: «Más información» → «Ejecutar de todas formas».

Para probar cambios sin instalar: `probar_app.bat`.


## Lo que falta: necesita un diagnóstico

Cambiarle la cara a las pantallas propias de Haxball (lista de salas, sala, chat), los diseños de pelota,
el avatar con imagen, el estadio alrededor de la cancha necesitan saber
cómo arma y dibuja Haxball la pantalla por dentro. Para eso: entrá a una sala con un partido andando,
Ajustes → Avanzado → «Grabar diagnóstico», y pasá el archivo `diagnostico.html` que queda en Documentos\River Haxball.

## Qué no hace (a propósito)

Nada que te dé ventaja en el juego (macros de jugadas, cambiar la física, etc.): es trampa y los hosts banean.
Los atajos del chat sólo cambian el texto que mandás, como si lo escribieras entero.


## La IA aprende en tu PC
En el menú de Entrenar, **La IA aprende en tu PC** la pone a jugar partidos contra sí misma con prioridad baja
(reemplaza al `.bat` de la noche). Va turnando x1-x2, x3-x4 y x5-x7; lo que aprende queda en los datos de la app
(`ia/cerebro_local.json`) y Entrenar lo usa solo en los tamaños donde le ganó a la IA que vino con la app. Cuando la app
se actualiza con una IA nueva, lo aprendido con la vieja se guarda aparte y empieza de nuevo.

Con **Sumarlo a la IA de River para todos** (prendido de entrada), cuando una tanda mejora se mandan solos esos números
(nada tuyo: un id al azar y números) a la página del club. Todas las noches GitHub (`integrar-ia.yml`) los prueba jugando
contra la IA actual y, si ganan, arma el cerebro nuevo y publica la app: les llega a todos con la actualización.
**Exportar** sigue estando para guardar el archivo a mano.

## Recs que se guardan solas y la cámara de `!ss`

- `recs_solas.js` corre el grabador de Haxball aparte del botón Rec y cada 2 segundos pasa lo nuevo al disco. Quedan los últimos 20 partidos (10 a 100, en Ajustes → Juego → Clips), hasta 30 días, en `Documentos\River Haxball\Recs\Automaticas`. Se ven en Partidos → Grabados solos: mandar a #recs, ver, guardar para siempre.
- Los tiempos de un mismo partido van en la misma rec; si cambia más de la mitad de los que juegan, o se para 10 minutos, empieza otra.
- `!ss` deja arriba de todo una barra con la cámara: la foto de la pantalla entera queda copiada y en `Documentos\River Haxball\SS`.
