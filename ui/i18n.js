'use strict';
/* Wax — the interface in Spanish. The code writes the interface in English; with Spanish on,
   every text that appears on screen (and its tooltip) is looked up here and replaced, so
   menus, views, dialogs and messages change without touching each one. What isn't in the
   list stays in English. Song, album, artist and playlist names are never translated.
   Loaded last. */

const ES = {
  // Sidebar and window
  'Browse': 'Explorar', 'Radio': 'Radio', 'Your Music': 'Tu música', 'Songs': 'Canciones', 'Albums': 'Álbumes', 'Artists': 'Artistas',
  'Local Files': 'Archivos locales', 'Recently Played': 'Escuchado recientemente', 'Playlists': 'Listas', 'New Playlist': 'Nueva lista',
  'Your Favorites': 'Tus favoritos', 'Your Stats': 'Tus estadísticas', 'Genres': 'Géneros', 'Genres & Moods': 'Géneros y estados de ánimo',
  'New Releases': 'Novedades', 'Overview': 'Inicio', 'Menu': 'Menú', 'Back': 'Atrás', 'Forward': 'Adelante', 'Minimize': 'Minimizar',
  'Maximize': 'Maximizar', 'Restore': 'Restaurar', 'Close': 'Cerrar', 'Drag to change the width': 'Arrastra para cambiar el ancho',
  'Expand the sidebar': 'Expandir la barra lateral', 'Collapse the sidebar': 'Contraer la barra lateral', 'Search': 'Buscar',
  'Search your music': 'Busca en tu música', 'Folders': 'Carpetas', 'Smart playlist': 'Lista inteligente', 'Playlist': 'Lista',
  'Album': 'Álbum', 'Artist': 'Artista', 'Genre': 'Género', 'Created by': 'Creada por', 'You': 'Tú', 'Library': 'Biblioteca',
  // Player bar
  'Play': 'Reproducir', 'Pause': 'Pausa', 'Next': 'Siguiente', 'Previous': 'Anterior', 'Shuffle': 'Aleatorio', 'Repeat': 'Repetir',
  'Repeat one': 'Repetir una', 'Lyrics': 'Letra', 'Play queue': 'Cola de reproducción', 'Play Queue': 'Cola de reproducción',
  'Mute': 'Silenciar', 'Volume': 'Volumen', 'Favorite': 'Favorito', 'Listen Together': 'Escuchar juntos', 'Sleep timer': 'Temporizador',
  'Playback speed': 'Velocidad de reproducción', 'Play on a TV or speaker': 'Reproducir en una TV o parlante', 'Equalizer': 'Ecualizador',
  'Mini player': 'Minirreproductor', 'Now playing (full screen)': 'Reproduciendo ahora (pantalla completa)', 'Now playing': 'Reproduciendo ahora',
  'Shrink cover art': 'Achicar la portada', 'Enlarge cover art': 'Agrandar la portada', 'Signal path': 'Recorrido de la señal',
  'Visualizer': 'Visualizador', 'Album and artist pictures in turn': 'Fotos del álbum y del artista por turnos', 'Close (Esc)': 'Cerrar (Esc)',
  'Next up': 'A continuación', 'Next in queue': 'Siguiente en la cola', 'Clear': 'Vaciar', 'Nothing for now.': 'Nada por ahora.',
  // Views
  'Recently played': 'Escuchado recientemente', 'Recently added': 'Agregado recientemente', 'Rediscover': 'Redescubrir', 'See all': 'Ver todo',
  'Pick an artist and Wax shuffles all of their songs.': 'Elige un artista y Wax mezcla todas sus canciones.', 'Artist radio': 'Radio del artista',
  "You haven't played anything yet.": 'Todavía no escuchaste nada.', 'Music folders': 'Carpetas de música', 'No folders': 'No hay carpetas',
  'Your library is empty': 'Tu biblioteca está vacía', 'Add a folder with your music to start listening.': 'Agrega una carpeta con tu música para empezar a escuchar.',
  'Add folder': 'Agregar carpeta', 'Not found': 'No encontrado', 'The folder may no longer be in your library.': 'Puede que la carpeta ya no esté en tu biblioteca.',
  'No songs match for now': 'Por ahora ninguna canción coincide', 'The playlist fills itself as songs match its rule.': 'La lista se llena sola a medida que las canciones cumplen su regla.',
  "It's a bit empty here": 'Esto está un poco vacío', 'Check the spelling or try different keywords.': 'Revisa la ortografía o prueba con otras palabras.',
  'Search with filters': 'Buscar con filtros', 'Search results for': 'Resultados de búsqueda para', 'No genres': 'No hay géneros',
  'No favorites yet': 'Todavía no hay favoritos', 'No data yet': 'Todavía no hay datos', 'listening time': 'tiempo escuchado', 'plays': 'reproducciones',
  'artists': 'artistas', 'different songs': 'canciones distintas', 'On this day': 'Un día como hoy', 'Last year': 'Último año', 'Last month': 'Último mes',
  'All time': 'Siempre', 'Your top artists': 'Tus artistas más escuchados', 'Your top songs': 'Tus canciones más escuchadas',
  'Your top albums': 'Tus álbumes más escuchados', 'When do you listen?': '¿Cuándo escuchas música?', 'Popular': 'Populares',
  'In your library': 'En tu biblioteca', 'Upcoming': 'Próximamente', 'Nothing new': 'Nada nuevo', 'Singles': 'Sencillos', 'Credits': 'Créditos',
  'Duplicates': 'Duplicados', 'No duplicates': 'No hay duplicados', 'Every song in your library appears only once.': 'Cada canción de tu biblioteca aparece una sola vez.',
  'Library check': 'Revisión de la biblioteca', 'All good.': 'Todo bien.', 'Play your top songs': 'Reproducir tus canciones más escuchadas',
  'Save as playlist': 'Guardar como lista', 'You listened for': 'Escuchaste durante', 'minutes': 'minutos', 'Your top artist': 'Tu artista principal',
  'Top artists': 'Artistas principales', 'Top songs': 'Canciones principales', 'Top genres': 'Géneros principales', 'Album of the year': 'Álbum del año',
  'Your biggest month': 'Tu mes con más música', "You're a": 'Eres', 'Longest streak': 'Racha más larga', 'days in a row': 'días seguidos',
  'New to you': 'Nuevo para ti', 'Night owl': 'Ave nocturna', 'Early bird': 'Madrugador', 'Daytime listener': 'Oyente diurno', 'Evening listener': 'Oyente nocturno',
  'Most of your music happens after dark.': 'La mayor parte de tu música suena de noche.', 'You start the day with music.': 'Empiezas el día con música.',
  'Music keeps your days going.': 'La música te acompaña todo el día.', 'Music is how you wind down.': 'La música es tu forma de relajarte.',
  'January': 'Enero', 'February': 'Febrero', 'March': 'Marzo', 'April': 'Abril', 'May': 'Mayo', 'June': 'Junio', 'July': 'Julio', 'August': 'Agosto',
  'September': 'Septiembre', 'October': 'Octubre', 'November': 'Noviembre', 'December': 'Diciembre',
  // Table headers and sorting
  'Title': 'Título', 'Rating': 'Puntaje', 'Length': 'Duración', 'Year': 'Año', 'Date added': 'Fecha de agregado', 'Added': 'Agregado', 'Filter': 'Filtrar',
  'Key': 'Tonalidad', 'Recently liked': 'Favoritos recientes', 'Most albums': 'Más álbumes', 'Most songs': 'Más canciones', 'Most played': 'Más escuchados',
  'Playlist order': 'Orden de la lista', 'Reverse the order': 'Invertir el orden', 'Library order': 'Orden de la biblioteca', 'Random': 'Aleatorio',
  'Highest rated': 'Mejor calificadas', 'Newest first': 'Más nuevas primero', 'Oldest first': 'Más viejas primero', 'Top rated': 'Mejor calificadas',
  'Never played': 'Nunca escuchadas', 'Lossless': 'Sin pérdida', 'Long songs': 'Canciones largas', 'All': 'Todo',
  // Menus
  'More': 'Más', 'New playlist…': 'Nueva lista…', 'New playlist': 'Nueva lista', 'Add to queue': 'Agregar a la cola', 'Added to the queue': 'Agregado a la cola',
  'Remove from Your Favorites': 'Quitar de Tus favoritos', 'Add to Your Favorites': 'Agregar a Tus favoritos', 'Removed from Your Favorites': 'Quitado de Tus favoritos',
  'Added to Your Favorites': 'Agregado a Tus favoritos', 'Go to song radio': 'Ir a la radio de la canción', 'Go to artist': 'Ir al artista', 'Go to album': 'Ir al álbum',
  'Add to playlist': 'Agregar a una lista', 'Rate': 'Calificar', 'Clear rating': 'Quitar calificación', 'Remove from this playlist': 'Quitar de esta lista',
  'Remove from queue': 'Quitar de la cola', 'Edit info…': 'Editar información…', 'Organize files…': 'Organizar archivos…', 'Rename files from tags…': 'Renombrar archivos desde las etiquetas…',
  'Download lyrics…': 'Descargar letras…', 'Sync lyrics…': 'Sincronizar letra…', 'Show credits': 'Ver créditos', 'Tags from file name…': 'Etiquetas desde el nombre del archivo…',
  'Fix capitalization…': 'Corregir mayúsculas…', 'Copy to folder…': 'Copiar a una carpeta…', 'Copy file path': 'Copiar la ruta del archivo', 'Path copied': 'Ruta copiada',
  'Album added to the queue': 'Álbum agregado a la cola', 'Edit album info…': 'Editar información del álbum…', 'Find album info online…': 'Buscar información del álbum en internet…', 'Album info': 'Información del álbum',
  'Choose the release': 'Elige la edición', 'Other releases': 'Otras ediciones', 'Online info': 'Información en línea', 'Discogs (optional)': 'Discogs (opcional)', 'Personal token': 'Token personal',
  'Album info, covers, credits and new releases come from MusicBrainz, Deezer and Apple Music at once, so when one of them is down the others answer.': 'La información de álbumes, portadas, créditos y novedades viene de MusicBrainz, Deezer y Apple Music a la vez: si uno no responde, responden los otros.',
  'Change cover…': 'Cambiar portada…', 'Embed cover in the files': 'Incrustar la portada en los archivos', 'Playlist added to the queue': 'Lista agregada a la cola',
  'Edit details…': 'Editar detalles…', 'Edit rule…': 'Editar regla…', 'Shuffle again': 'Mezclar de nuevo', 'Keep as a normal playlist': 'Conservar como lista normal',
  'Rename': 'Renombrar', 'Move to folder': 'Mover a una carpeta', 'Out of the folder': 'Fuera de la carpeta', 'New folder…': 'Nueva carpeta…', 'New folder': 'Nueva carpeta',
  'Export as M3U…': 'Exportar como M3U…', 'Delete': 'Eliminar', 'Create': 'Crear', 'Name': 'Nombre', 'Create playlist': 'Crear lista', 'Rename playlist': 'Renombrar lista',
  'Save': 'Guardar', 'Delete playlist?': '¿Eliminar la lista?', 'Scanning your music…': 'Escaneando tu música…', 'New smart playlist…': 'Nueva lista inteligente…',
  'Add music folder…': 'Agregar carpeta de música…', 'New playlist folder': 'Nueva carpeta de listas', 'Find duplicates': 'Buscar duplicados',
  'Import Spotify playlists…': 'Importar listas de Spotify…', 'Import from iTunes or MusicBee…': 'Importar desde iTunes o MusicBee…', 'Sync a device…': 'Sincronizar un dispositivo…',
  'Settings': 'Configuración', 'Exit': 'Salir', 'Refresh library': 'Actualizar la biblioteca', 'Show in Explorer': 'Mostrar en el Explorador', 'Remove folder': 'Quitar carpeta',
  'Play folder': 'Reproducir carpeta', 'Folder added to the queue': 'Carpeta agregada a la cola', 'Move to the Recycle Bin': 'Mover a la Papelera',
  'Play radio': 'Reproducir radio', 'Change photo…': 'Cambiar foto…', 'Choose an image': 'Elige una imagen', 'Edit info': 'Editar información',
  'Folder name': 'Nombre de la carpeta', 'Rename folder': 'Renombrar carpeta', 'Delete folder': 'Eliminar carpeta', 'Delete folder?': '¿Eliminar la carpeta?',
  // Common buttons
  'Cancel': 'Cancelar', 'Done': 'Listo', 'OK': 'Aceptar', 'Remove': 'Quitar', 'Open': 'Abrir', 'Choose…': 'Elegir…', 'Choose a folder…': 'Elige una carpeta…',
  'Copy': 'Copiar', 'Copied': 'Copiado', 'Import': 'Importar', 'Import…': 'Importar…', 'Download': 'Descargar', 'Download…': 'Descargar…', 'Install': 'Instalar',
  'Later': 'Más tarde', 'Undo': 'Deshacer', 'Restart': 'Reiniciar', 'Try again': 'Reintentar', 'Got it': 'Entendido', 'Search again': 'Buscar de nuevo',
  'Add': 'Agregar', 'Send': 'Enviar', 'Sent': 'Enviado', 'Join': 'Unirse', 'Stay': 'Quedarse', 'Leave': 'Salir', 'Discard': 'Descartar', 'Reset': 'Restablecer',
  'Manage': 'Administrar', 'Clean': 'Limpiar', 'Disconnect': 'Desconectar', 'Connect': 'Conectar', 'Update': 'Actualizar', 'Find': 'Buscar', 'Replace': 'Reemplazar',
  'Replace with': 'Reemplazar con', 'Value': 'Valor', 'Fields': 'Campos', 'None.': 'Ninguno.', 'Sync': 'Sincronizar', 'Sync…': 'Sincronizar…', 'Cancelled': 'Cancelado',
  'Wait for the current task to finish (bottom right)': 'Espera a que termine la tarea actual (abajo a la derecha)', 'Nothing found': 'No se encontró nada',
  'Nothing found.': 'No se encontró nada.', 'Nothing found in your music.': 'No se encontró nada en tu música.', 'Nothing yet': 'Nada todavía', 'Off': 'Apagado', 'On': 'Encendido',
  'Custom': 'Personalizado', 'Description': 'Descripción', 'Choose image': 'Elegir imagen', 'Remove image': 'Quitar imagen', 'Edit details': 'Editar detalles',
  'Add an optional description': 'Agrega una descripción opcional', 'Use this image': 'Usar esta imagen', 'Back to automatic': 'Volver a la automática',
  'Choose a file…': 'Elegir un archivo…', 'Cover changed': 'Portada cambiada', 'Photo changed': 'Foto cambiada', 'Back to the automatic image': 'Se volvió a la imagen automática',
  // Lyrics
  'Instrumental': 'Instrumental', 'This song has no lyrics. Enjoy the music.': 'Esta canción no tiene letra. Disfruta la música.',
  'Check your internet connection and try again.': 'Revisa tu conexión a internet y vuelve a intentarlo.', 'No local lyrics': 'No hay letra local', 'No lyrics found': 'No se encontró la letra',
  'Play a song to see its lyrics.': 'Reproduce una canción para ver su letra.', "These lyrics aren't synced.": 'Esta letra no está sincronizada.',
  'Write and sync lyrics…': 'Escribir y sincronizar la letra…', 'Sync or edit the lyrics': 'Sincronizar o editar la letra', 'Searching the lyrics…': 'Buscando la letra…',
  'Local': 'Local', 'Embed': 'Incrustar', 'Sync lyrics': 'Sincronizar letra', 'Edit text': 'Editar texto', 'Sync line': 'Sincronizar línea', 'Sync line ⏎': 'Sincronizar línea ⏎',
  'Play from here': 'Reproducir desde aquí', 'Insert a line below': 'Insertar una línea debajo', 'Remove the line': 'Quitar la línea', 'Save anyway': 'Guardar de todos modos',
  'Some lines have no time': 'Algunas líneas no tienen tiempo', 'That line has no time yet': 'Esa línea todavía no tiene tiempo',
  'Play the song first, then press Enter as each line starts': 'Reproduce la canción y presiona Enter cuando empieza cada línea',
  // Settings
  'Appearance': 'Apariencia', 'Language': 'Idioma', 'English or Spanish. Song, album and artist names stay as they are.': 'Inglés o español. Los nombres de canciones, álbumes y artistas no cambian.', 'Accent color': 'Color de acento', 'Buttons, progress bars and highlights.': 'Botones, barras de progreso y resaltados.',
  'Green': 'Verde', 'Blue': 'Azul', 'Purple': 'Violeta', 'Pink': 'Rosa', 'Red': 'Rojo', 'Orange': 'Naranja', 'Yellow': 'Amarillo', 'Teal': 'Turquesa',
  'Save ratings in the files': 'Guardar las calificaciones en los archivos', 'Detect new music automatically': 'Detectar música nueva automáticamente',
  'Adds whatever you copy, move or delete in your folders to the library, without refreshing by hand.': 'Agrega a la biblioteca lo que copies, muevas o borres en tus carpetas, sin actualizar a mano.',
  'Organize library…': 'Organizar la biblioteca…', 'Import M3U…': 'Importar M3U…', 'Import CSV…': 'Importar CSV…', 'Spotify playlists': 'Listas de Spotify',
  'iTunes and MusicBee': 'iTunes y MusicBee', 'Sync a device': 'Sincronizar un dispositivo',
  'Keep a phone, an SD card or a USB stick up to date with your playlists: only what changed is copied each time.': 'Mantén un teléfono, una tarjeta SD o un pendrive al día con tus listas: cada vez se copia solo lo que cambió.',
  'Import playlists from other players. To export: right-click a playlist.': 'Importa listas de otros reproductores. Para exportar: clic derecho en una lista.',
  'The same song in two formats or several copies.': 'La misma canción en dos formatos o en varias copias.',
  'Albums without a cover, songs without lyrics, year, track number or genre, and fixes for all of them.': 'Álbumes sin portada, canciones sin letra, año, número de pista o género, y cómo arreglarlos.',
  'Playback': 'Reproducción', 'Audio output': 'Salida de audio', 'Device': 'Dispositivo', 'Windows default': 'Predeterminado de Windows', 'Exclusive mode (WASAPI)': 'Modo exclusivo (WASAPI)',
  'Crossfade between songs': 'Fundido entre canciones', 'No crossfade (songs play back to back with no gaps)': 'Sin fundido (las canciones suenan seguidas, sin pausas)',
  'Also crossfade consecutive tracks of the same album': 'También fundir pistas seguidas del mismo álbum',
  'When off, live and concept albums play with no gaps and no fades.': 'Si está apagado, los álbumes en vivo y conceptuales suenan sin pausas ni fundidos.',
  'Normalize volume': 'Normalizar el volumen', 'Make every song play at a similar volume (ReplayGain).': 'Hace que todas las canciones suenen a un volumen parecido (ReplayGain).',
  'Per track': 'Por pista', "Per album (keeps the album's dynamics)": 'Por álbum (conserva la dinámica del álbum)', 'Preamp': 'Preamplificador', 'Prevent clipping': 'Evitar saturación',
  "Never raises the volume beyond the song's peak.": 'Nunca sube el volumen por encima del pico de la canción.', 'Analyze library volume': 'Analizar el volumen de la biblioteca',
  'Save the analysis in the files': 'Guardar el análisis en los archivos', 'Show the quality under the song': 'Mostrar la calidad debajo de la canción',
  'Pick up long files where you left them': 'Retomar los archivos largos donde los dejaste', 'Same artist': 'Mismo artista', 'Same genre': 'Mismo género', 'Same era': 'Misma época',
  'When the list or album ends, keeps playing similar music from your library.': 'Cuando termina la lista o el álbum, sigue con música parecida de tu biblioteca.',
  'Search lyrics online (LRCLIB)': 'Buscar letras en internet (LRCLIB)', "When there's no .lrc next to the song and no lyrics in the tags.": 'Cuando no hay un .lrc junto a la canción ni letra en las etiquetas.',
  'Embed lyrics in the file automatically': 'Incrustar la letra en el archivo automáticamente', 'Download lyrics for the whole library': 'Descargar letras para toda la biblioteca',
  'For every song without lyrics, like LRCGET.': 'Para cada canción sin letra, como LRCGET.', 'Find missing album covers online': 'Buscar en internet las portadas que faltan',
  'For albums without a cover (from Deezer or Apple Music).': 'Para álbumes sin portada (desde Deezer o Apple Music).', 'Find online…': 'Buscar en internet…', 'Save downloaded covers as cover.jpg': 'Guardar las portadas descargadas como cover.jpg',
  "In each album's folder.": 'En la carpeta de cada álbum.', 'Artist photos': 'Fotos de artistas', 'Search for images again': 'Volver a buscar imágenes',
  'In case you added images or something changed.': 'Por si agregaste imágenes o algo cambió.', 'Clean the image cache': 'Limpiar la caché de imágenes',
  'Embed covers in the files': 'Incrustar portadas en los archivos', 'Closing minimizes to the tray': 'Cerrar minimiza a la bandeja', 'Start with Windows': 'Iniciar con Windows',
  'Start minimized': 'Iniciar minimizado', 'Shortcuts': 'Atajos', 'Notify on song change': 'Avisar al cambiar de canción', "Only when Wax isn't in the foreground.": 'Solo cuando Wax no está en primer plano.',
  'Artist and album info': 'Información de artistas y álbumes', 'Sync ♥ with your Loved tracks': 'Sincronizar ♥ con tus Loved tracks',
  'Import your loved tracks': 'Importar tus loved tracks', 'Import your listening history': 'Importar tu historial de escucha',
  'Check for updates automatically': 'Buscar actualizaciones automáticamente', 'Program folder': 'Carpeta del programa', 'Data folder': 'Carpeta de datos',
  'Images': 'Imágenes', 'Add to Start menu': 'Agregar al menú Inicio', 'Desktop shortcut': 'Acceso directo en el escritorio', 'Pinning to the taskbar': 'Anclar a la barra de tareas',
  'Global keyboard shortcuts': 'Atajos de teclado globales', 'Reset shortcuts': 'Restablecer atajos', 'Scrobbling': 'Scrobbling', 'How do I fill it in?': '¿Cómo lo completo?',
  'How do I get it?': '¿Cómo lo consigo?', 'About': 'Acerca de', "What's new": 'Novedades', 'Check for updates': 'Buscar actualizaciones', 'Release page': 'Página de la versión',
  'Headphones': 'Auriculares', 'Crossfeed': 'Crossfeed', 'Mix a little of each channel into the other': 'Mezcla un poco de cada canal en el otro',
  'Light': 'Suave', 'Medium': 'Medio', 'Strong': 'Fuerte', 'Phone remote': 'Control remoto desde el teléfono', 'Show the QR code': 'Mostrar el código QR',
  'Make a new code?': '¿Crear un código nuevo?', 'New code': 'Código nuevo', 'Waveform seek bar': 'Barra de progreso con forma de onda', 'Smart crossfade': 'Fundido inteligente',
  'Show tempo and key in Songs': 'Mostrar tempo y tonalidad en Canciones', 'Analyze tempo and key': 'Analizar tempo y tonalidad', 'Analysis finished': 'Análisis terminado',
  'Tempo and key analysis finished': 'Análisis de tempo y tonalidad terminado', 'The seek bar takes the shape of the song.': 'La barra de progreso toma la forma de la canción.',
  'Volume analysis finished': 'Análisis de volumen terminado', 'Wax will start with Windows': 'Wax se iniciará con Windows', "Wax won't start with Windows": 'Wax no se iniciará con Windows',
  'Images will be looked up again': 'Las imágenes se buscarán de nuevo', 'Flat': 'Plano', 'Bass boost': 'Refuerzo de graves', 'Treble boost': 'Refuerzo de agudos',
  'Electronic': 'Electrónica', 'Acoustic': 'Acústica', 'Vocals': 'Voces', 'Classical': 'Clásica', 'Low volume (loudness)': 'Volumen bajo (loudness)',
  'The audio engine isn\'t available: the equalizer won\'t be applied.': 'El motor de audio no está disponible: el ecualizador no se aplicará.',
  // Signal path
  'File': 'Archivo', 'Decoder': 'Decodificador', 'Sample rate': 'Frecuencia de muestreo', 'Volume leveling': 'Nivelación de volumen', 'Speed': 'Velocidad',
  'Crossfade': 'Fundido', 'Output': 'Salida',
  // Command palette
  'Type a command, a song, an album, an artist…': 'Escribe un comando, una canción, un álbum, un artista…', 'Command': 'Comando', 'Page': 'Página', 'Player': 'Reproductor',
  'Next song': 'Siguiente canción', 'Previous song': 'Canción anterior', 'Turn shuffle off': 'Desactivar aleatorio', 'Turn shuffle on': 'Activar aleatorio',
  'Change repeat': 'Cambiar repetición', 'Song': 'Canción', 'Window': 'Ventana', 'Zoom in': 'Acercar', 'Zoom out': 'Alejar', 'Reset zoom': 'Restablecer zoom',
  'Show or hide lyrics': 'Mostrar u ocultar la letra', 'Go to the playing album': 'Ir al álbum que suena', 'Go to the playing artist': 'Ir al artista que suena',
  'Play on a TV or speaker…': 'Reproducir en una TV o parlante…', '↑↓ to move': '↑↓ para moverte', 'Enter to run': 'Enter para ejecutar', 'Esc to close': 'Esc para cerrar',
  // Sleep timer
  'End of this song': 'Al final de esta canción', 'Turn off the timer': 'Apagar el temporizador', 'Wax will stop at the end of this song': 'Wax se detendrá al final de esta canción',
  'Sleep timer off': 'Temporizador apagado', 'Stops at the end of this song': 'Se detiene al final de esta canción',
  // Cast, sync, import
  'Play on': 'Reproducir en', 'This computer': 'Esta computadora', 'Playing on this computer': 'Reproduciendo en esta computadora', 'Looking on your network…': 'Buscando en tu red…',
  'No TVs or speakers found. They have to be on, and on the same network as this computer.': 'No se encontraron TVs ni parlantes. Tienen que estar encendidos y en la misma red que esta computadora.',
  'The connection to the speaker ended': 'Se cortó la conexión con el parlante', 'Leave Listen Together first: its songs play here': 'Primero sal de Escuchar juntos: sus canciones suenan aquí',
  'Folder on the device': 'Carpeta en el dispositivo', 'The whole library': 'Toda la biblioteca', 'Only lossless files': 'Solo archivos sin pérdida',
  "Remove songs that aren't selected anymore": 'Quitar las canciones que ya no están seleccionadas', 'Format': 'Formato', 'Keep the original files': 'Mantener los archivos originales',
  'Choose the folder on the device': 'Elige la carpeta en el dispositivo', 'Copy to a folder': 'Copiar a una carpeta', 'Destination': 'Destino', 'Choose a destination folder': 'Elige una carpeta de destino',
  'Loved songs → Your Favorites': 'Canciones loved → Tus favoritos', 'Nothing imported': 'No se importó nada', '(the higher count wins)': '(gana el número más alto)',
  "(songs you haven't rated in Wax)": '(canciones que no calificaste en Wax)', 'All in one folder': 'Todo en una carpeta',
  // Tag editor
  'Album artist': 'Artista del álbum', 'Track': 'Pista', 'Disc': 'Disco', 'Year or date': 'Año o fecha', 'Composer': 'Compositor', 'Comment': 'Comentario',
  'Subtitle': 'Subtítulo', 'Grouping': 'Agrupación', 'Lyricist': 'Letrista', 'Conductor': 'Director', 'Arranger': 'Arreglador', 'Producer': 'Productor',
  'Label': 'Sello', 'Publisher': 'Editorial', 'Catalog number': 'Número de catálogo', 'Barcode': 'Código de barras', 'Mood': 'Estado de ánimo',
  'Original date': 'Fecha original', 'Release date': 'Fecha de lanzamiento', 'Encoded by': 'Codificado por', 'Sort title': 'Título para ordenar', 'Sort artist': 'Artista para ordenar',
  'Sort album': 'Álbum para ordenar', 'Sort album artist': 'Artista del álbum para ordenar', 'Fewer fields': 'Menos campos', 'More fields': 'Más campos',
  'Remove this field': 'Quitar este campo', 'Discard the changes?': '¿Descartar los cambios?', "The tags you edited won't be saved.": 'Las etiquetas que editaste no se guardarán.',
  'Leave the editor?': '¿Salir del editor?', 'Number the tracks (in this order)': 'Numerar las pistas (en este orden)', 'Replace text…': 'Reemplazar texto…',
  'Copy the artist to the album artist': 'Copiar el artista al artista del álbum', 'Tags from the file names…': 'Etiquetas desde los nombres de archivo…',
  'Rename the files from the tags…': 'Renombrar los archivos desde las etiquetas…', 'Replace text': 'Reemplazar texto', 'Every field': 'Todos los campos',
  'Regular expression': 'Expresión regular', 'Match case': 'Distinguir mayúsculas', 'Rename the files from the tags': 'Renombrar los archivos desde las etiquetas',
  'Saving tags…': 'Guardando etiquetas…', 'Organize files': 'Organizar archivos', 'Move files': 'Mover archivos', 'Pattern': 'Patrón', 'Presets': 'Preajustes',
  'Save as preset': 'Guardar como preajuste', 'Example:': 'Ejemplo:', 'New cover': 'Portada nueva', '(separate with ;)': '(separa con ;)', 'Other fields in the files': 'Otros campos en los archivos',
  'Choose image…': 'Elegir imagen…', 'Fix capitalization': 'Corregir mayúsculas', 'Tags from the file name': 'Etiquetas desde el nombre del archivo', 'Nothing to change.': 'Nada para cambiar.',
  // Listen Together
  'Host a session': 'Crear una sesión', 'Join a session': 'Unirse a una sesión', 'Start session': 'Iniciar sesión', 'End session': 'Terminar sesión', 'Leave session': 'Salir de la sesión',
  'Your name': 'Tu nombre', 'People': 'Personas', 'Host': 'Anfitrión', 'Up next': 'A continuación', 'Nothing queued.': 'No hay nada en la cola.', 'Invite people': 'Invitar personas',
  'Copy the code': 'Copiar el código', 'Code copied': 'Código copiado', 'In sync': 'Sincronizado', 'Session ended': 'La sesión terminó', 'You left the session': 'Saliste de la sesión',
  'Loading the song…': 'Cargando la canción…', 'Leave the session?': '¿Salir de la sesión?', 'Leave and play': 'Salir y reproducir', 'Add a song': 'Agregar una canción',
  // Updates
  'Checking for updates…': 'Buscando actualizaciones…', 'Downloading the update…': 'Descargando la actualización…', 'Install and restart': 'Instalar y reiniciar',
  'Update installed: restart Wax to use it': 'Actualización instalada: reinicia Wax para usarla', 'No notes for this version.': 'No hay notas para esta versión.', 'See it on GitHub': 'Verla en GitHub',
  // Settings, long descriptions and less common messages
  'Shuffle all': 'Mezclar todo', 'By': 'De', 'Related Artists': 'Artistas relacionados', 'Show 5 more': 'Mostrar 5 más', 'Show only 5 songs': 'Mostrar solo 5 canciones',
  'Show less': 'Mostrar menos', 'Less': 'Menos',
  'Tap the ♥ in the player bar or right-click → "Add to Your Favorites".': 'Toca el ♥ de la barra de reproducción o haz clic derecho → "Agregar a Tus favoritos".',
  'Last 4 weeks': 'Últimas 4 semanas', 'Last 6 months': 'Últimos 6 meses', 'Last 3 months': 'Últimos 3 meses', 'Last 2 years': 'Últimos 2 años',
  'Changes apply instantly. "Pre" lowers or raises everything before equalizing (useful to avoid clipping when boosting bands).': 'Los cambios se aplican al instante. "Pre" baja o sube todo antes de ecualizar (útil para evitar la saturación al subir bandas).',
  'Corrects the sound of your headphones to a neutral target, from the AutoEQ measurements (about 9,000 models). It works with or without the equalizer above.': 'Corrige el sonido de tus auriculares hacia un perfil neutro, con las mediciones de AutoEQ (unos 9.000 modelos). Funciona con o sin el ecualizador de arriba.',
  'For headphones: old stereo records with instruments only on one side stop feeling tiring.': 'Para auriculares: los discos viejos en estéreo con instrumentos de un solo lado dejan de cansar.',
  'No headphones with that name.': 'No hay auriculares con ese nombre.', 'Keep the best copy of each…': 'Conservar la mejor copia de cada una…',
  'Keep the best': 'Conservar la mejor', 'BEST': 'MEJOR',
  'Same artist, same title and the same length (±2 s). The best copy (lossless, or the highest bitrate) is first. Files go to the Recycle Bin, and playlists, favorites and ratings move to the copy you keep.': 'Mismo artista, mismo título y misma duración (±2 s). La mejor copia (sin pérdida o con más bitrate) va primero. Los archivos van a la Papelera, y las listas, los favoritos y las calificaciones pasan a la copia que conservas.',
  'What\'s missing in your files, and how to fix it.': 'Lo que les falta a tus archivos y cómo arreglarlo.', 'Check again': 'Revisar de nuevo',
  'Albums without a cover': 'Álbumes sin portada', 'No image inside the files or in the folder.': 'No hay imagen dentro de los archivos ni en la carpeta.',
  'Find online and embed': 'Buscar en línea e incrustar', 'Covers that aren\'t inside the files': 'Portadas que no están dentro de los archivos',
  'The cover is only an image in the folder: other players and phones won\'t show it.': 'La portada es solo una imagen en la carpeta: otros reproductores y los teléfonos no la mostrarán.',
  'Embed covers': 'Incrustar portadas', 'Songs without lyrics': 'Canciones sin letra',
  'No .lrc next to the file and no lyrics in the tags.': 'No hay .lrc junto al archivo ni letra en las etiquetas.', 'Albums without a year': 'Álbumes sin año',
  'Albums without track numbers': 'Álbumes sin números de pista', 'Albums without a genre': 'Álbumes sin género',
  'Songs without ReplayGain tags': 'Canciones sin etiquetas ReplayGain', 'Analyze…': 'Analizar…', 'Analyze': 'Analizar', 'Stop': 'Detener',
  'Listen to the same music at the same moment with friends. One person hosts and plays songs from their own library; everyone who joins hears them in sync. Wax connects the computers directly, with no other service in between.': 'Escucha la misma música al mismo tiempo con tus amigos. Una persona es el anfitrión y reproduce canciones de su biblioteca; todos los que se unen las oyen sincronizadas. Wax conecta las computadoras directamente, sin ningún servicio en el medio.',
  'Share what you\'re playing. People on your network join with your code. People elsewhere can join too if your router allows it.': 'Comparte lo que escuchas. Las personas de tu red se unen con tu código. También pueden unirse desde otro lugar si tu router lo permite.',
  'Let guests add songs to your queue': 'Permitir que los invitados agreguen canciones a tu cola',
  'Let guests send songs from their own libraries': 'Permitir que los invitados envíen canciones de sus bibliotecas', 'Sound quality': 'Calidad de sonido',
  'Original files': 'Archivos originales', 'Lighter (MP3 320 kbps)': 'Más liviano (MP3 320 kbps)',
  'Lighter sends lossless songs (FLAC, WAV…) about 3 times smaller, with almost no audible difference. Use it when your upload is slow or many people join.': 'Más liviano envía las canciones sin pérdida (FLAC, WAV…) unas 3 veces más chicas, casi sin diferencia audible. Úsalo si tu subida es lenta o se une mucha gente.',
  'Type the code the host gave you, or paste their link.': 'Escribe el código que te dio el anfitrión o pega su enlace.',
  'Type the code the host gave you': 'Escribe el código que te dio el anfitrión', 'artists you played for the first time': 'artistas que escuchaste por primera vez',
  'Releases of the artists in your library that you don\'t have yet (from Deezer and Apple Music).': 'Lanzamientos de los artistas de tu biblioteca que todavía no tienes (de Deezer y Apple Music).',
  'None of your artists released something you don\'t have in this period.': 'Ninguno de tus artistas lanzó algo que no tengas en este período.', 'General': 'General',
  'Sound': 'Sonido', 'Lyrics and images': 'Letra e imágenes', 'Accounts': 'Cuentas', 'Search settings': 'Buscar en la configuración',
  'No setting matches.': 'Ninguna opción coincide.',
  'Wax keeps playing next to the clock. To quit: right-click the icon → Exit.': 'Wax sigue sonando junto al reloj. Para salir: clic derecho en el ícono → Salir.',
  'Opens Wax when you sign in. If you move the Wax folder, open it once from the new place and it updates itself.': 'Abre Wax cuando inicias sesión. Si mueves la carpeta de Wax, ábrelo una vez desde el nuevo lugar y se actualiza solo.',
  'When Windows opens it: minimized, or only in the tray if "Closing minimizes to the tray" is on.': 'Cuando lo abre Windows: minimizado, o solo en la bandeja si está activado que al cerrar se minimice a la bandeja.',
  'A Start menu shortcut makes Wax show up in the Windows search, and from there you can pin it to Start or the taskbar. Keep the Wax folder in a fixed place (not a USB stick) so pins keep working.': 'Un acceso directo en el menú Inicio hace que Wax aparezca en la búsqueda de Windows, y desde ahí puedes anclarlo a Inicio o a la barra de tareas. Deja la carpeta de Wax en un lugar fijo (no en un pendrive) para que sigan funcionando.',
  'A small always-on-top window with the cover and controls.': 'Una ventana pequeña siempre visible con la portada y los controles.',
  'Control Wax from your phone\'s browser (same Wi-Fi): play, pause, skip, volume, stars, the queue and search.': 'Controla Wax desde el navegador del teléfono (misma Wi-Fi): reproducir, pausar, saltar, volumen, estrellas, la cola y la búsqueda.',
  'Your stars also go into the songs\' tags (MP3, FLAC, OGG), so MusicBee, foobar2000, Windows and your phone show them. Stars already in your files are read either way.': 'Tus estrellas también se guardan en las etiquetas de las canciones (MP3, FLAC, OGG), así las muestran MusicBee, foobar2000, Windows y tu teléfono. Las que ya están en tus archivos se leen igual.',
  'Pattern used to rename and move:': 'Patrón para renombrar y mover:', 'Rename only (keep folders)': 'Solo renombrar (conservar carpetas)',
  'Artist \\ Album': 'Artista \\ Álbum', 'Artist \\ Year - Album': 'Artista \\ Año - Álbum', 'Edit patterns…': 'Editar patrones…', 'M3U playlists': 'Listas M3U',
  'Brings your play counts, stars, loved songs and playlists. Pick the library XML: iTunes keeps "iTunes Music Library.xml" in its folder; MusicBee writes one with Preferences → Library → "export the library as iTunes XML".': 'Trae tus reproducciones, estrellas, canciones favoritas y listas. Elige el XML de la biblioteca: iTunes guarda "iTunes Music Library.xml" en su carpeta; MusicBee lo crea en Preferences → Library → "export the library as iTunes XML".',
  'Export them with': 'Expórtalas con', '(one CSV per playlist) and Wax rebuilds them with your files.': '(un CSV por lista) y Wax las rearma con tus archivos.',
  'BPM and key columns (Camelot code) in the Songs list.': 'Columnas de BPM y tonalidad (código Camelot) en la lista de canciones.',
  'Crossfades start where the music ends, not after the silence at the end of a song. Each song is analyzed the first time it plays.': 'El fundido empieza donde termina la música, no después del silencio final. Cada canción se analiza la primera vez que suena.',
  '· Adds BPM and key (with its Camelot code, for mixing) to the songs, and search filters like': '· Agrega BPM y tonalidad (con su código Camelot, para mezclar) a las canciones, y filtros de búsqueda como',
  'or': 'o',
  'FLAC 24/96, MP3 320… Click it to see the signal path, from the file to the device.': 'FLAC 24/96, MP3 320… Haz clic para ver el recorrido de la señal, del archivo al dispositivo.',
  'Audiobooks, podcasts and mixes over 20 minutes start where you stopped. They also keep their own playback speed (the 1× button in the player bar).': 'Los audiolibros, podcasts y mezclas de más de 20 minutos empiezan donde los dejaste. También conservan su propia velocidad (el botón 1× de la barra).',
  'Auto DJ style': 'Estilo del Auto DJ', 'Mix (artist, genre and era)': 'Mezcla (artista, género y época)',
  'The audio engine isn\'t available': 'El motor de audio no está disponible',
  'Wax takes the device for itself: the sound skips the Windows mixer (no system sounds, no Windows volume or effects). Other apps go silent while Wax is open.': 'Wax toma el dispositivo para sí: el sonido no pasa por el mezclador de Windows (sin sonidos del sistema ni volumen o efectos de Windows). Las demás aplicaciones quedan en silencio mientras Wax está abierto.',
  'Writes ReplayGain tags to the analyzed songs that have none, so other players use them too.': 'Escribe etiquetas ReplayGain en las canciones analizadas que no las tienen, para que también las usen otros reproductores.',
  'Write tags…': 'Escribir etiquetas…', 'Save .lrc automatically': 'Guardar .lrc automáticamente', 'Save .lrc': 'Guardar .lrc',
  'When lyrics are found on LRCLIB, saves them next to the song (like LRCGET).': 'Cuando encuentra la letra en LRCLIB, la guarda junto a la canción (como LRCGET).',
  'Uses artist.jpg / folder.jpg from the artist\'s folder; if there isn\'t one, looks it up online.': 'Usa artist.jpg / folder.jpg de la carpeta del artista; si no hay, la busca en línea.',
  'Deletes saved covers and photos of albums and artists that aren\'t in your library anymore, and images you replaced. Your music folders aren\'t touched. It also runs by itself once a week.': 'Borra las portadas y fotos guardadas de álbumes y artistas que ya no están en tu biblioteca, y las imágenes que reemplazaste. No toca tus carpetas de música. También se ejecuta solo una vez por semana.',
  'For albums whose cover is only an image in the folder (or online). It\'s in the library check.': 'Para álbumes cuya portada es solo una imagen en la carpeta (o en línea). Está en la revisión de la biblioteca.',
  'They work even when Wax is minimized. Click a shortcut and press the new combination (Delete to clear it).': 'Funcionan aunque Wax esté minimizado. Haz clic en un atajo y presiona la nueva combinación (Supr para borrarlo).',
  'Play / pause': 'Reproducir / pausar', 'Play / Pause': 'Reproducir / pausar', 'Volume up': 'Subir volumen', 'Volume down': 'Bajar volumen',
  'Favorite (♥)': 'Favorito (♥)', 'Show Wax': 'Mostrar Wax',
  'Paste your token (listenbrainz.org → Settings → User token).': 'Pega tu token (listenbrainz.org → Settings → User token).', 'Connected as': 'Conectado como',
  'A play is scrobbled after 30 seconds and half of the song (or 4 minutes). When offline, plays are queued and sent later.': 'Una reproducción se envía después de 30 segundos y la mitad de la canción (o 4 minutos). Sin conexión, quedan en espera y se envían después.',
  'A play counts after 30 seconds and half of the song (or 4 minutes).': 'Una reproducción cuenta después de 30 segundos y la mitad de la canción (o 4 minutos).',
  'These need your Last.fm API key (above). Popular songs, related artists, bios and tags only need the key; loved tracks and history also need you to connect.': 'Necesitan tu clave de API de Last.fm (arriba). Para canciones populares, artistas relacionados, biografías y etiquetas alcanza con la clave; para favoritas e historial también tienes que conectarte.',
  'Popular songs, related artists, biographies and album descriptions.': 'Canciones populares, artistas relacionados, biografías y descripciones de álbumes.',
  'Marking a song as a favorite also loves it on Last.fm.': 'Al marcar una canción como favorita, también la marca en Last.fm.',
  'Use Last.fm tags as genres': 'Usar las etiquetas de Last.fm como géneros',
  'For songs without a genre in their tags (files are not changed).': 'Para canciones sin género en sus etiquetas (no modifica los archivos).',
  'Adds the songs you loved on Last.fm to Your Favorites.': 'Agrega a Tus favoritos las canciones que marcaste en Last.fm.',
  'Your scrobbles before using Wax, for Your Stats and the play counts.': 'Tus reproducciones anteriores a Wax, para Tus estadísticas y los contadores.',
  'Adds Discogs to album info, credits and artist photos. Needs a personal token (free):': 'Suma Discogs a la información de álbumes, los créditos y las fotos de artistas. Necesita un token personal (gratis):',
  'Show what you listen to on Discord': 'Mostrar en Discord lo que escuchas',
  'Needs the ID of a Discord application of your own (free):': 'Necesita el ID de una aplicación de Discord propia (gratis):', 'Application ID': 'ID de la aplicación',
  'When Wax starts. Updates install in the same place Wax is.': 'Al iniciar Wax. Las actualizaciones se instalan en el mismo lugar donde está.',
  'Library, playlists, settings and image cache:': 'Biblioteca, listas, configuración e imágenes guardadas:', 'Go to': 'Ir a', 'Song radio': 'Radio de la canción',
  'Tags': 'Etiquetas', 'Cover': 'Portada', 'Export': 'Exportar', 'New': 'Nuevo', 'Tools': 'Herramientas', 'Import M3U playlist…': 'Importar lista M3U…',
  'Auto DJ: keeps playing similar music': 'Auto DJ: sigue con música parecida', 'A year ago': 'Hace un año', 'Show': 'Mostrar', 'Hide': 'Ocultar',
  'Add the folders where you keep your music (MP3, FLAC, OGG, OPUS, M4A, WAV).': 'Agrega las carpetas donde guardas tu música (MP3, FLAC, OGG, OPUS, M4A, WAV).',
  'Drag songs onto this playlist in the sidebar, or right-click → "Add to playlist".': 'Arrastra canciones a esta lista en la barra lateral, o haz clic derecho → "Agregar a una lista".',
  'Your files don\'t have a genre in their tags. You can add it with "Edit info" or "Find album info online".': 'Tus archivos no tienen género en sus etiquetas. Puedes agregarlo con "Editar información" o buscando la información del álbum en línea.',
  'Songs inside a CUE sheet can\'t have their own .lrc or embedded lyrics': 'Las canciones de una hoja CUE no pueden tener su propio .lrc ni letra incrustada',
  'Songs inside a CUE sheet can\'t have their own .lrc': 'Las canciones de una hoja CUE no pueden tener su propio .lrc',
  'Songs inside a CUE sheet can\'t have their own lyrics files': 'Las canciones de una hoja CUE no pueden tener sus propios archivos de letra',
  'Songs inside a CUE sheet can\'t be copied one by one': 'Las canciones de una hoja CUE no se pueden copiar de a una',
  'Songs inside a CUE sheet can\'t be edited from Wax': 'Las canciones de una hoja CUE no se pueden editar desde Wax',
  'Show the lyrics on the side': 'Mostrar la letra al costado', 'Show the lyrics large': 'Mostrar la letra en grande',
  'Use at least one Ctrl, Alt or Shift key': 'Usa al menos una tecla Ctrl, Alt o Mayús',
  'Fill in the API key and the shared secret': 'Completa la clave de API y el secreto compartido',
  'Authorize Wax in your browser, then click "I authorized it"': 'Autoriza Wax en tu navegador y luego haz clic en "Ya lo autoricé"', 'I authorized it': 'Ya lo autoricé',
  'Moving files…': 'Moviendo archivos…', 'Give the preset a name': 'Ponle un nombre al patrón',
  'The pattern needs {title} so files keep distinct names': 'El patrón necesita {title} para que los archivos tengan nombres distintos',
  'None of the songs in that playlist are in your library': 'Ninguna canción de esa lista está en tu biblioteca',
  'Everything already matches this pattern': 'Todo coincide ya con este patrón', 'Organize pattern': 'Patrón para organizar', 'Use pattern': 'Usar patrón',
  'Edit smart playlist': 'Editar lista inteligente', 'New smart playlist': 'Nueva lista inteligente',
  'Write what the songs have in common': 'Escribe qué tienen en común las canciones', 'Songs that match': 'Canciones que coinciden', 'Order': 'Orden',
  'At most (songs)': 'Como máximo (canciones)', 'What can I write?': '¿Qué puedo escribir?', 'Imported': 'Importado',
  'A phone that shows up as a drive, an SD card or a USB stick. Each time, only what\'s new or changed is copied, and what Wax put there before and you unselected is removed. Other files are never touched.': 'Un teléfono que aparece como unidad, una tarjeta SD o un pendrive. Cada vez se copia solo lo nuevo o lo que cambió, y se quita lo que Wax puso antes y ya no seleccionas. Nunca toca otros archivos.',
  'Scan the code with your phone\'s camera. The phone has to be on the same Wi-Fi as this computer.': 'Escanea el código con la cámara del teléfono. Tiene que estar en la misma Wi-Fi que esta computadora.',
  'Add the page to your home screen to open it like an app. The code is the key: whoever has it can control Wax. To stop phones that have it, make a new code.': 'Agrega la página a tu pantalla de inicio para abrirla como una aplicación. El código es la llave: quien lo tenga puede controlar Wax. Para cortar el acceso a esos teléfonos, crea un código nuevo.',
  'Edit the song\'s info…': 'Editar la información de la canción…', 'Sync the song\'s lyrics…': 'Sincronizar la letra de la canción…',
  'Remove the song from Your Favorites': 'Quitar la canción de Tus favoritos', 'Add the song to Your Favorites': 'Agregar la canción a Tus favoritos',
  'On, no data for this song yet': 'Activado, todavía sin datos de esta canción',
  'Green: kept as it is · Blue: Wax changes the sound here': 'Verde: queda como está · Azul: Wax modifica el sonido aquí',
  'Importing loved tracks from Last.fm': 'Importando favoritas de Last.fm', 'Importing your Last.fm history': 'Importando tu historial de Last.fm',
  'Add your Last.fm API key first (Settings → Accounts)': 'Primero agrega tu clave de API de Last.fm (Configuración → Cuentas)',
  'Already getting genres from Last.fm (bottom right)': 'Ya se están buscando géneros en Last.fm (abajo a la derecha)',
  'All your songs already have a genre in their tags: Last.fm tags are only used for songs without one': 'Todas tus canciones ya tienen género: las etiquetas de Last.fm solo se usan para las que no tienen',
  'Getting genres from Last.fm': 'Buscando géneros en Last.fm', 'The song that\'s playing can\'t be removed now': 'No se puede quitar ahora la canción que está sonando',
  'Remove the extra copies?': '¿Quitar las copias de más?', 'Remove this copy?': '¿Quitar esta copia?', 'Downloading lyrics': 'Descargando letras',
  'Embedding covers': 'Incrustando portadas', 'Embedding the cover': 'Incrustando la portada',
  'Nothing to write: analyze the library first (Settings → Sound)': 'Nada para escribir: primero analiza la biblioteca (Configuración → Sonido)',
  'Write ReplayGain tags?': '¿Escribir etiquetas ReplayGain?', 'Writing ReplayGain tags': 'Escribiendo etiquetas ReplayGain',
  'Converting and copying': 'Convirtiendo y copiando', 'Copying': 'Copiando', 'Shortcut created on the desktop': 'Acceso directo creado en el escritorio',
  'Wax is in the Start menu: search "Wax" to open or pin it': 'Wax está en el menú Inicio: busca "Wax" para abrirlo o anclarlo',
  'This comes from Last.fm': 'Esto viene de Last.fm',
  'Add your Last.fm API key in Settings → Accounts (it\'s free).': 'Agrega tu clave de API de Last.fm en Configuración → Cuentas (es gratis).',
  'Open Settings': 'Abrir la configuración', 'No related artists': 'No hay artistas relacionados', 'Not in your library · Last.fm': 'No está en tu biblioteca · Last.fm',
  'Download lyrics': 'Descargar letras', 'Getting your Last.fm API key': 'Cómo obtener tu clave de API de Last.fm',
  'It\'s free and takes a minute. You need a Last.fm account (sign up at last.fm if you don\'t have one).': 'Es gratis y lleva un minuto. Necesitas una cuenta de Last.fm (regístrate en last.fm si no tienes).',
  'Leave it empty.': 'Déjalo vacío.', 'If you lose them, your keys are always at': 'Si las pierdes, tus claves están siempre en',
  'Showing Wax on Discord': 'Mostrar Wax en Discord', 'Optional: in': 'Opcional: en', 'Pinning Wax to the taskbar': 'Anclar Wax a la barra de tareas',
  'A portable app pins like any other, as long as Wax.exe stays in the same place.': 'Una aplicación portable se ancla como cualquier otra, siempre que Wax.exe quede en el mismo lugar.',
  'Pin to taskbar': 'Anclar a la barra de tareas',
  'Clicking the pin while Wax is already open (or in the tray) brings the same window back; it never opens a second Wax. If you move the folder later, unpin it, open Wax from the new place and pin it again.': 'Si haces clic en el ícono anclado con Wax ya abierto (o en la bandeja), vuelve la misma ventana; nunca se abre un segundo Wax. Si después mueves la carpeta, desánclalo, abre Wax desde el nuevo lugar y vuelve a anclarlo.',
  'Leave the session you joined first': 'Primero sal de la sesión a la que te uniste',
  'Add your music first: the guests listen to your songs': 'Primero agrega tu música: los invitados escuchan tus canciones',
  'End your own session first': 'Primero termina tu propia sesión', 'Live': 'En vivo', 'Paused here (the session goes on)': 'En pausa aquí (la sesión sigue)',
  'Try the IPv6 code below.': 'Prueba el código IPv6 de abajo.', 'Send to the session': 'Enviar a la sesión', 'Shared by guests': 'Compartidas por invitados',
  'Works from anywhere. Share it only with people you trust.': 'Funciona desde cualquier lugar. Compártelo solo con personas de confianza.',
  'Anywhere else, over IPv6': 'Desde otro lugar, por IPv6',
  'Works when the other person\'s connection has IPv6 too, and your router lets connections in. If one code doesn\'t work, try the other.': 'Funciona si la conexión de la otra persona también tiene IPv6 y tu router deja entrar conexiones. Si un código no funciona, prueba el otro.',
  'Same Wi-Fi or network as you': 'Tu misma Wi-Fi o red', 'Anywhere else (other homes, other countries)': 'Desde otro lugar (otras casas, otros países)',
  'If your system asks whether Wax can use the network, allow it so others can connect.': 'Si el sistema pregunta si Wax puede usar la red, permítelo para que otros puedan conectarse.',
  'Browser': 'Navegador', 'Nobody yet. Share a code to invite people.': 'Todavía no hay nadie. Comparte un código para invitar.',
  'They hear what you play, when you play it. Pause, skip or change songs as usual.': 'Escuchan lo que reproduces, cuando lo reproduces. Pausa, salta o cambia de canción como siempre.',
  'To play a song of your own for everyone, right-click it anywhere in your library and choose': 'Para reproducir una canción tuya para todos, haz clic derecho sobre ella en tu biblioteca y elige',
  'Play one of your songs': 'Reproducir una de tus canciones',
  'Send a song from your own library: everyone hears it when its turn comes.': 'Envía una canción de tu biblioteca: todos la oyen cuando le toca.',
  'Those files were moved again or are gone': 'Esos archivos se movieron de nuevo o ya no están', 'Undo the last organize?': '¿Deshacer la última organización?',
  'You\'re up to date': 'Tienes la última versión',
  'The installer opened: follow it to finish the update': 'Se abrió el instalador: síguelo para terminar la actualización',
  'Your library is empty: nothing is cleaned': 'Tu biblioteca está vacía: no se limpia nada',
  'Nothing to clean: every saved image is in use': 'Nada para limpiar: todas las imágenes guardadas están en uso',
  'The device Windows uses for sound': 'El dispositivo que Windows usa para el sonido', 'Imported from Spotify': 'Importada de Spotify', 'Installed': 'Instalado',
  'Linux package': 'Paquete de Linux',
  'The system installer opens to finish; it asks for your password.': 'Se abre el instalador del sistema para terminar; te pide la contraseña.',
  'Wax restarts with the new version.': 'Wax se reinicia con la nueva versión.',
  'Wax closes, installs the update and opens again.': 'Wax se cierra, instala la actualización y se abre de nuevo.',
  'Pick one from Deezer or Apple Music, or use an image of your own.': 'Elige una de Deezer o Apple Music, o usa una imagen tuya.',
  'Nothing found online. Choose a file of your own.': 'No se encontró nada en línea. Elige un archivo tuyo.',
  'Listen to some music (or import your Last.fm history in Settings).': 'Escucha algo de música (o importa tu historial de Last.fm en Configuración).',
  'In lyrics': 'En las letras', 'Spotify playlists imported': 'Listas de Spotify importadas', 'Copy the missing list': 'Copiar la lista de faltantes',
  'Installing… Wax opens again in a moment.': 'Instalando… Wax se abre de nuevo en un momento.',
  'Write the name of the field and its value': 'Escribe el nombre del campo y su valor',
  'Tracks numbered: save to write them': 'Pistas numeradas: guarda para escribirlas',
  'Titles and album fixed: save to write them': 'Títulos y álbum corregidos: guarda para escribirlos',
  'Write what to find (or check the regular expression)': 'Escribe qué buscar (o revisa la expresión regular)',
  'This song is the host\'s: its lyrics can\'t be edited here': 'Esta canción es del anfitrión: su letra no se puede editar aquí',
  'Compilation (1 = yes)': 'Recopilación (1 = sí)', 'No embedded cover': 'Sin portada incrustada', 'Different covers': 'Portadas distintas',
  'Fields left as "different values" keep each file\'s own.': 'Los campos que quedan en "valores distintos" conservan el de cada archivo.',
  'The covers will be removed': 'Se quitarán las portadas', 'Every file already has that name.': 'Todos los archivos ya tienen ese nombre.',
  'Paste or write the lyrics, one line per line. Times already in [mm:ss.xx] form are kept.': 'Pega o escribe la letra, un verso por línea. Se conservan los tiempos en formato [mm:ss.xx].',
  'Play line': 'Reproducir línea', 'Clear time': 'Borrar tiempo', 'All −0.1 s': 'Todo −0,1 s', 'All +0.1 s': 'Todo +0,1 s',
  'Play the song and press': 'Reproduce la canción y presiona', 'Space': 'Espacio',
};

// Texts with numbers or names in them
const ES_RE = [
  // "2007 • 9 songs, 38 min": each part on its own
  [/^.*•.*$/, m => m.split(/( ?• ?)/).map(x => trEs(x) ?? x).join('')],
  [/^(\d[\d,.]*) songs?, (.+)$/, (m, n, rest) => `${n} ${n === '1' ? 'canción' : 'canciones'}, ${trEs(rest) ?? rest}`],
  [/^(\d+) folders? · (.+)$/, (m, n, rest) => `${n} ${n === '1' ? 'carpeta' : 'carpetas'} · ${trEs(rest) ?? rest}`],
  [/^(\d+) discs?$/, (m, n) => `${n} ${n === '1' ? 'disco' : 'discos'}`],
  [/^(\d+\.) (\d+ plays?)$/, (m, n, rest) => `${n} ${trEs(rest)}`],
  [/^(.+) · (\d+ plays?)$/, (m, a, rest) => `${a} · ${trEs(rest)}`],
  [/^(\d+) plays? on (\d+) days?$/, '$1 reproducciones en $2 días'],
  [/^(.+) Your peak hour: (.+)$/, (m, a, h) => `${trEs(a) ?? a} Tu hora pico: ${h}`],
  [/^· (Single|Album|EP) · (.+)$/, (m, k, d) => `· ${{ Single: 'Sencillo', Album: 'Álbum', EP: 'EP' }[k]} · ${d}`],
  [/^(\d+) songs? with more than one copy · (\d+) extra files?$/, 'Canciones con más de una copia: $1 · Archivos de más: $2'],
  [/^(\d+) of them were analyzed by Wax and can get tags now\.$/, 'Wax ya analizó $1 y pueden recibir etiquetas ahora.'],
  [/^(\d+) of (\d[\d,.]*) songs? analyzed$/, '$1 de $2 canciones analizadas'],
  [/^(\d+) with ReplayGain tags · (\d+) analyzed by Wax$/, '$1 con etiquetas ReplayGain · $2 analizadas por Wax'],
  [/^→ Generate new token\.$/, '→ "Generate new token".'],
  [/^Version (\S+) is available$/, 'La versión $1 está disponible'],
  [/^Update to (\S+)$/, 'Actualizar a $1'],
  [/^Show all (\d+)$/, 'Mostrar todo ($1)'],
  [/^(\d+) minutes$/, '$1 minutos'],
  [/^Undo last organize \((\d+) files\)$/, 'Deshacer la última organización ($1 archivos)'],
  [/^Last synced to$/, 'Última sincronización en'],
  [/^Scan error: (.+)$/, 'Error al escanear: $1'],
  [/^Error: (.+)$/, 'Error: $1'],
  [/^Couldn't save: (.+)$/, 'No se pudo guardar: $1'],
  [/^Couldn't change it: (.+)$/, 'No se pudo cambiar: $1'],
  [/^Couldn't export: (.+)$/, 'No se pudo exportar: $1'],
  [/^Couldn't read the playlist: (.+)$/, 'No se pudo leer la lista: $1'],
  [/^Couldn't save the rating in the file: (.+)$/, 'No se pudo guardar la calificación en el archivo: $1'],
  [/^Couldn't create the shortcut: (.+)$/, 'No se pudo crear el acceso directo: $1'],
  [/^Couldn't save it in the folder: (.+)$/, 'No se pudo guardar en la carpeta: $1'],
  [/^Couldn't check for updates: (.+)$/, 'No se pudo buscar actualizaciones: $1'],
  [/^(\d[\d,.]*) (song|songs)$/, (m, n, w) => `${n} ${w === 'song' ? 'canción' : 'canciones'}`],
  [/^(\d[\d,.]*) (album|albums)$/, (m, n, w) => `${n} ${w === 'album' ? 'álbum' : 'álbumes'}`],
  [/^(\d[\d,.]*) (artist|artists)$/, (m, n, w) => `${n} ${w === 'artist' ? 'artista' : 'artistas'}`],
  [/^(\d[\d,.]*) (folder|folders)$/, (m, n, w) => `${n} ${w === 'folder' ? 'carpeta' : 'carpetas'}`],
  [/^(\d[\d,.]*) (play|plays)$/, (m, n, w) => `${n} ${w === 'play' ? 'reproducción' : 'reproducciones'}`],
  [/^(\d[\d,.]*) (playlist|playlists)$/, (m, n, w) => `${n} ${w === 'playlist' ? 'lista' : 'listas'}`],
  [/^(\d[\d,.]*) (song|songs) · (.+)$/, (m, n, w, rest) => `${n} ${w === 'song' ? 'canción' : 'canciones'} · ${trEs(rest) ?? rest}`],
  [/^(\d+) hr (\d+) min$/, '$1 h $2 min'],
  [/^Playing on (.+)$/, 'Reproduciendo en $1'],
  [/^Wax (\S+) is available$/, 'Wax $1 está disponible'],
  [/^You're on (\S+?)\.?$/, 'Tienes la $1.'],
  [/^Connecting to (.+)…$/, 'Conectando con $1…'],
  [/^Syncing (.+)$/, 'Sincronizando $1'],
  [/^Wax will stop in (\d+) minutes$/, 'Wax se detendrá en $1 minutos'],
  [/^Stops in (\d+) min$/, 'Se detiene en $1 min'],
  [/^(\d+) min$/, '$1 min'],
  [/^Edit info \((\d+)\)…$/, 'Editar información ($1)…'],
  [/^Import from (.+)$/, 'Importar desde $1'],
  [/^Saved as "(.+)"$/, 'Guardada como "$1"'],
  [/^Couldn't play "(.+)"$/, 'No se pudo reproducir "$1"'],
  [/^Picking up at (.+)$/, 'Retomando en $1'],
  [/^Sound: (.+)$/, 'Sonido: $1'],
  [/^Imported: (.+)$/, (m, rest) => `Importado: ${rest.replace(/play counts/, 'reproducciones').replace(/favorites/, 'favoritos').replace(/(\d+) ratings?/, '$1 calificaciones').replace(/(\d+) playlists?/, '$1 listas')}`],
  [/^(\d+) of (\d+) analyzed$/, '$1 de $2 analizadas'],
  [/^Year in music$/, 'Tu año en música'],
  [/^(\d{4}) Wrapped$/, 'Tu $1 en música'],
  [/^(\d+) days? ago$/, (m, n) => `hace ${n} ${n === '1' ? 'día' : 'días'}`],
  [/^(\d+) years? ago$/, (m, n) => `hace ${n} ${n === '1' ? 'año' : 'años'}`],
];

const I18N_SKIP = '.c-title, .lnk, .card .t, .sb-item .nm, .info h1, .hero h1, #np-title, #np-artist, .nf-title, .nf-artist, .nf-album, .nf-lyrics, .lyr, code, input, textarea, select option[data-notr], [contenteditable], .notr';
const I18N_ATTRS = ['title', 'placeholder', 'aria-label'];

function trEs(s) {
  const k = s.trim();
  if (!k || !/[a-z]/i.test(k)) return null;
  let v = ES[k];
  if (v === undefined) {
    for (const [re, f] of ES_RE) {
      const m = k.match(re);
      if (m) { v = typeof f === 'string' ? k.replace(re, f) : f(...m); break; }
    }
  }
  return v === undefined ? null : s.replace(k, v);
}

const I18N = { on: false, obs: null };
function i18nAttrs(x) {
  for (const a of I18N_ATTRS) {
    const cur = x.getAttribute(a);
    if (!cur || cur === x['__es_' + a]) continue;
    const v = trEs(cur);
    if (v != null) { x['__en_' + a] = cur; x['__es_' + a] = v; x.setAttribute(a, v); }
  }
}
function i18nNode(n) {
  if (n.nodeType === 3) {
    const p = n.parentElement;
    if (!p || n.data === n.__es || p.closest(I18N_SKIP)) return;
    const v = trEs(n.data);
    if (v != null) { n.__en = n.data; n.__es = v; n.data = v; }
  } else if (n.nodeType === 1) {
    i18nAttrs(n);
    if (n.matches?.(I18N_SKIP)) return;
    const w = document.createTreeWalker(n, 5 /* text and elements */);
    let x = w.nextNode();
    while (x) {
      if (x.nodeType === 1) i18nAttrs(x); else i18nNode(x);
      x = w.nextNode();
    }
  }
}

// Until it's chosen in Settings, the language of the system
const isSpanish = () => S.prefs.lang ? S.prefs.lang === 'es' : navigator.language.startsWith('es');
function applyLang() {
  const es = isSpanish();
  document.documentElement.lang = es ? 'es' : 'en';
  if (es && !I18N.on) {
    I18N.on = true;
    i18nNode(document.body);
    I18N.obs = new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'characterData') i18nNode(m.target);
        else if (m.type === 'attributes') i18nAttrs(m.target);
        else m.addedNodes.forEach(i18nNode);
      }
    });
    I18N.obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: I18N_ATTRS });
  } else if (!es && I18N.on) {
    // Back to English: what was translated gets its text back, the views are drawn again
    I18N.on = false; I18N.obs?.disconnect();
    const w = document.createTreeWalker(document.body, 5 /* text and elements */);
    let x = w.nextNode();
    while (x) {
      if (x.nodeType === 3) { if (x.__en && x.data === x.__es) x.data = x.__en; }
      else for (const a of I18N_ATTRS) if (x['__en_' + a] && x.getAttribute(a) === x['__es_' + a]) x.setAttribute(a, x['__en_' + a]);
      x = w.nextNode();
    }
    renderSidebar(); rerender();
  }
}

const langPick = () => `<select class="sel" id="set-lang"><option value="en" data-notr ${!isSpanish() ? 'selected' : ''}>English</option><option value="es" data-notr ${isSpanish() ? 'selected' : ''}>Español</option></select>`;
view.addEventListener('change', e => {
  if (e.target.id !== 'set-lang') return;
  S.prefs.lang = e.target.value; savePrefs(); applyLang();
});
// If the settings were read before this script loaded
applyLang();
