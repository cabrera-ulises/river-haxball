# River Haxball

Haxball **oficial** adentro de una app con la interfaz de River alrededor: un riel a la izquierda con paneles
que se abren encima del juego (Jugar, Hinchada, Gráficos, River Bot y Ajustes). Con los paneles cerrados,
el juego ocupa toda la pantalla. Las salas, el clic en tu nick y el cartel del medio para la SS quedan
igual que en Haxball normal.

## Qué tiene

- **Jugar**: entrar con el link o el código de la sala, la lista de salas y tus salas recientes.
- **Hinchada**
  - Las canciones van **mezcladas y en bucle**: suenan todas sin repetirse y después se vuelven a mezclar.
  - **Transiciones**: una canción baja mientras la próxima sube (de 0 a 8 segundos, se elige en el panel).
  - **Subir canciones desde la app**: botón «Agregar» o arrastrando los archivos al panel.
    Para sacar una, el tachito (va a la papelera de reciclaje).
  - **Efectos**: sonido de **gol** (suena solo cuando mete tu equipo) y de **bienvenida** (al entrar a una sala).
    Mientras suena un efecto la canción baja, y cuando termina vuelve a subir despacio.
    Se suben igual: «Agregar» o arrastrando el archivo encima del efecto.
- **Gráficos**
  - Presets: **Competitivo** (FPS ilimitados, sin festejos), **Equilibrado** y **Espectáculo**.
  - **FPS ilimitados** (se aplica al reiniciar la app).
  - **Fuegos artificiales** al entrar a una sala y **festejo de gol** (fuegos y la banda roja con «¡GOL DE RIVER!»).
    Se dibujan en una capa transparente: no tapan ningún clic.
- **River Bot**: estado y botones para prender, reiniciar, apagar o abrir su ventana.
  Si la app de River Bot no está abierta, «Prender» la abre.
- **Ajustes**: el **VOS** al lado de tu nick, tu nick a mano si hace falta, atajos y diagnóstico.
- Atajos: **F7** pausa · **F8** siguiente · **F9** efecto de gol · **F11** pantalla completa · **Esc** cierra el panel.

## Instalarla

1. Hace falta **Node.js** (ya lo tenés por el analizador de recs).
2. Doble clic en **`armar_app.bat`**. La primera vez baja Electron y tarda unos minutos.
3. En `dist` queda **`River Haxball Setup 1.1.0.exe`**: instalalo y te deja el acceso directo en el escritorio.
   Windows puede decir "protegió su PC" porque no está firmada: «Más información» → «Ejecutar de todas formas».

Para probar cambios sin instalar: `probar_app.bat`.

Las canciones y los efectos quedan en **Documentos\River Haxball** (canciones, efectos\gol, efectos\bienvenida).

## Lo que falta: necesita un diagnóstico

Cambiarle la cara a las pantallas propias de Haxball (lista de salas, sala, chat), los diseños de pelota,
el avatar con imagen, el estadio alrededor de la cancha y el «uuu» cuando pega en el palo necesitan saber
cómo arma y dibuja Haxball la pantalla por dentro. Para eso: entrá a una sala con un partido andando,
Ajustes → «Grabar diagnóstico», y pasá el archivo `diagnostico.html` que queda en Documentos\River Haxball.

## Qué no hace (a propósito)

Nada que te dé ventaja en el juego (macros de jugadas, cambiar la física, etc.): es trampa y los hosts banean.
