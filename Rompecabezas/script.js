/* ====================================================================
   ROMPECABEZAS DE AMOR — LÓGICA DEL JUEGO
   ====================================================================
   Cómo funciona, en resumen:
   1. Se carga la imagen del rompecabezas (ver IMAGE_SRC más abajo).
   2. La imagen se corta en N filas x M columnas usando background-position
      y background-size, sin necesidad de cortar archivos de imagen reales.
   3. Cada pieza se vuelve arrastrable (mouse y touch) y se coloca sobre
      el tablero en su celda correspondiente.
   4. Cuando todas las piezas están en su celda correcta, se considera
      el rompecabezas resuelto: aparece el botón "Finalizar".
   5. Al pulsar "Finalizar" se muestra la animación romántica con el
      mensaje "TE AMO" y corazones flotantes.
   ==================================================================== */

(() => {
  "use strict";

  /* ==================================================================
     ⭐ CONFIGURACIÓN PRINCIPAL — AQUÍ SE CAMBIA LA IMAGEN ⭐
     ==================================================================
     Reemplaza el valor de IMAGE_SRC por la ruta de tu propia imagen.
     Ejemplos válidos:
       const IMAGE_SRC = "imagenes/nuestra-foto.jpg";
       const IMAGE_SRC = "foto-pareja.png";
     La imagen debe estar en la misma carpeta del proyecto (o indicar
     la ruta relativa correcta). Se recomienda una imagen cuadrada o
     rectangular de buena resolución para que las piezas luzcan nítidas.
     ================================================================== */
  const IMAGE_SRC = "snoopy.jpg"; // 👈 CAMBIA ESTA LÍNEA

  /* Número de filas y columnas del rompecabezas.
     3 x 3 = 9 piezas. Puedes ajustarlo si quieres más o menos piezas. */
  const ROWS = 3;
  const COLS = 3;

  /* ==================================================================
     REFERENCIAS AL DOM
     ================================================================== */
  const boardEl = document.getElementById("puzzleBoard");
  const trayEl = document.getElementById("pieceTray");
  const finishBtn = document.getElementById("finishButton");
  const hintText = document.getElementById("hintText");
  const completionGlow = document.getElementById("completionGlow");

  const loveOverlay = document.getElementById("loveOverlay");
  const loveMessage = document.getElementById("loveMessage");
  const overlayHeartsEl = document.getElementById("overlayHearts");
  const closeOverlayBtn = document.getElementById("closeOverlay");

  const ambientBackground = document.getElementById("ambientBackground");

  /* Estado del juego */
  let totalPieces = ROWS * COLS;
  let placedCount = 0;
  let isPuzzleSolved = false;
  let imageAspectRatio = 1; // alto/ancho real de la imagen, se recalcula al cargarla

  /* ==================================================================
     FONDO AMBIENTAL DE CORAZONES (decoración, no interactivo)
     ================================================================== */
  function createAmbientHearts() {
    const HEART_COUNT = 14;
    const symbols = ["❤", "❥"];

    for (let i = 0; i < HEART_COUNT; i++) {
      const heart = document.createElement("span");
      heart.className = "ambient-heart";
      heart.textContent = symbols[i % symbols.length];

      const left = Math.random() * 100;
      const duration = 14 + Math.random() * 12; // entre 14s y 26s
      const delay = Math.random() * 18;
      const size = 0.9 + Math.random() * 1.3;
      const drift = (Math.random() * 60 - 30).toFixed(0) + "px";

      heart.style.left = `${left}%`;
      heart.style.fontSize = `${size}rem`;
      heart.style.animationDuration = `${duration}s`;
      heart.style.animationDelay = `${delay}s`;
      heart.style.setProperty("--drift", drift);

      ambientBackground.appendChild(heart);
    }
  }

  /* ==================================================================
     CARGA DE LA IMAGEN REAL: detecta su relación de aspecto
     para que el tablero y las piezas respeten las proporciones
     originales (sin estirar ni aplastar la imagen).
     ================================================================== */
  function loadImageAspectRatio() {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0) {
          imageAspectRatio = img.naturalHeight / img.naturalWidth;
        }
        resolve();
      };
      img.onerror = () => {
        // Si la imagen aún no existe (placeholder no reemplazado),
        // se sigue con una relación 1:1 para no romper el layout.
        resolve();
      };
      img.src = IMAGE_SRC;
    });
  }

  /* Aplica la relación de aspecto real al tablero, fijando su alto
     en función del ancho disponible. */
  function applyBoardAspectRatio() {
    boardEl.style.aspectRatio = `1 / ${imageAspectRatio}`;
    boardEl.style.setProperty("--board-ratio", imageAspectRatio);
  }

  /* ==================================================================
     CONSTRUCCIÓN DEL TABLERO (celdas objetivo)
     ================================================================== */
  function buildBoard() {
    boardEl.style.gridTemplateColumns = `repeat(${COLS}, 1fr)`;
    boardEl.style.gridTemplateRows = `repeat(${ROWS}, 1fr)`;
    applyBoardAspectRatio();
    boardEl.innerHTML = "";

    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const cell = document.createElement("div");
        cell.className = "board-cell";
        cell.dataset.row = row;
        cell.dataset.col = col;
        cell.dataset.index = row * COLS + col;

        // La celda acepta soltar piezas (drag & drop nativo, para escritorio)
        cell.addEventListener("dragover", handleCellDragOver);
        cell.addEventListener("dragleave", handleCellDragLeave);
        cell.addEventListener("drop", handleCellDrop);

        boardEl.appendChild(cell);
      }
    }
  }

  /* ==================================================================
     CREACIÓN DE LAS PIEZAS Y MEZCLA EN LA BANDEJA
     ================================================================== */
  function buildPieces() {
    trayEl.innerHTML = "";

    const pieceData = [];
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        pieceData.push({ row, col, index: row * COLS + col });
      }
    }

    // Mezclar el orden con el que las piezas aparecen en la bandeja
    shuffleArray(pieceData);

    pieceData.forEach((data) => {
      const piece = createPieceElement(data.row, data.col, data.index);
      trayEl.appendChild(piece);
    });
  }

  /* Crea un elemento <div> que representa una pieza individual */
  function createPieceElement(row, col, correctIndex) {
    const piece = document.createElement("div");
    piece.className = "puzzle-piece";
    piece.draggable = true;

    piece.dataset.correctIndex = correctIndex;
    piece.dataset.row = row;
    piece.dataset.col = col;

    applyPieceVisuals(piece, row, col);
    sizePieceForTray(piece);

    // --- Drag & drop nativo (ratón) ---
    piece.addEventListener("dragstart", handlePieceDragStart);
    piece.addEventListener("dragend", handlePieceDragEnd);

    // --- Soporte táctil (móvil / tablet) ---
    piece.addEventListener("touchstart", handleTouchStart, { passive: false });

    return piece;
  }

  /* Aplica el recorte visual de la imagen (background-position/size).
     Usa ancho y alto independientes (--piece-w / --piece-h) para que
     imágenes rectangulares NO se vean estiradas ni distorsionadas. */
  function applyPieceVisuals(piece, row, col) {
    piece.style.backgroundImage = `url('${IMAGE_SRC}')`;
    piece.style.backgroundPosition = `calc(var(--piece-w, 100px) * ${-col}) calc(var(--piece-h, 100px) * ${-row})`;
    piece.style.backgroundSize = `calc(var(--piece-w, 100px) * ${COLS}) calc(var(--piece-h, 100px) * ${ROWS})`;
  }

  /* Define el tamaño de una pieza mientras está en la bandeja
     (más pequeña que en el tablero, para que entren varias por fila).
     El alto se calcula a partir de la relación de aspecto real de la
     imagen, así que las piezas nunca se ven aplastadas o estiradas. */
  function sizePieceForTray(piece) {
    const trayWidth = 76; // px, ancho visual de cada pieza en la bandeja
    const trayHeight = trayWidth * imageAspectRatio;

    piece.style.setProperty("--piece-w", `${trayWidth}px`);
    piece.style.setProperty("--piece-h", `${trayHeight}px`);
    piece.style.width = `${trayWidth}px`;
    piece.style.height = `${trayHeight}px`;

    const row = Number(piece.dataset.row);
    const col = Number(piece.dataset.col);
    piece.style.backgroundPosition = `calc(${trayWidth}px * ${-col}) calc(${trayHeight}px * ${-row})`;
    piece.style.backgroundSize = `calc(${trayWidth}px * ${COLS}) calc(${trayHeight}px * ${ROWS})`;
  }

  /* Ajusta el tamaño de una pieza ya colocada para que coincida
     exactamente con el tamaño real de una celda del tablero */
  function sizePieceForBoard(piece) {
    const cellWidth = boardEl.clientWidth / COLS;
    const cellHeight = boardEl.clientHeight / ROWS;

    piece.style.setProperty("--piece-w", `${cellWidth}px`);
    piece.style.setProperty("--piece-h", `${cellHeight}px`);
    piece.style.width = "100%";
    piece.style.height = "100%";

    const row = Number(piece.dataset.row);
    const col = Number(piece.dataset.col);
    piece.style.backgroundPosition = `calc(${cellWidth}px * ${-col}) calc(${cellHeight}px * ${-row})`;
    piece.style.backgroundSize = `calc(${cellWidth}px * ${COLS}) calc(${cellHeight}px * ${ROWS})`;
  }

  /* ==================================================================
     UTILIDAD: mezclar un array (Fisher–Yates)
     ================================================================== */
  function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }

  /* ==================================================================
     DRAG & DROP — RATÓN (API nativa de HTML5)
     ================================================================== */
  let draggedPiece = null;

  function handlePieceDragStart(event) {
    if (this.classList.contains("is-placed") && isPuzzleSolved) {
      event.preventDefault();
      return;
    }
    draggedPiece = this;
    this.classList.add("is-dragging");
    event.dataTransfer.effectAllowed = "move";
    // Firefox requiere setData para habilitar el arrastre correctamente
    event.dataTransfer.setData("text/plain", this.dataset.correctIndex);
  }

  function handlePieceDragEnd() {
    this.classList.remove("is-dragging");
    draggedPiece = null;
  }

  function handleCellDragOver(event) {
    event.preventDefault();
    if (this.classList.contains("is-filled")) return;
    this.classList.add("drag-over");
    event.dataTransfer.dropEffect = "move";
  }

  function handleCellDragLeave() {
    this.classList.remove("drag-over");
  }

  function handleCellDrop(event) {
    event.preventDefault();
    this.classList.remove("drag-over");

    if (this.classList.contains("is-filled") || !draggedPiece) return;

    placePieceOnCell(draggedPiece, this);
  }

  /* ==================================================================
     SOPORTE TÁCTIL — MÓVIL / TABLET
     Reimplementa un arrastre simple usando una pieza "fantasma"
     que sigue al dedo, ya que la API HTML5 drag&drop no funciona
     de forma fiable en touch.
     ================================================================== */
  let touchGhost = null;
  let touchSourcePiece = null;

  function handleTouchStart(event) {
    if (this.classList.contains("is-placed") && isPuzzleSolved) return;

    event.preventDefault();
    touchSourcePiece = this;
    this.classList.add("is-dragging");

    // Crear elemento fantasma que sigue al dedo
    touchGhost = document.createElement("div");
    touchGhost.className = "drag-ghost";
    const rect = this.getBoundingClientRect();
    touchGhost.style.width = `${rect.width}px`;
    touchGhost.style.height = `${rect.height}px`;
    touchGhost.style.backgroundImage = this.style.backgroundImage;
    touchGhost.style.backgroundPosition = this.style.backgroundPosition;
    touchGhost.style.backgroundSize = this.style.backgroundSize;
    document.body.appendChild(touchGhost);

    moveGhostTo(event.touches[0].clientX, event.touches[0].clientY, rect);

    document.addEventListener("touchmove", handleTouchMove, { passive: false });
    document.addEventListener("touchend", handleTouchEnd);
  }

  function moveGhostTo(x, y, rect) {
    touchGhost.style.left = `${x - rect.width / 2}px`;
    touchGhost.style.top = `${y - rect.height / 2}px`;
  }

  function handleTouchMove(event) {
    if (!touchGhost) return;
    event.preventDefault();
    const touch = event.touches[0];
    const rect = touchGhost.getBoundingClientRect();
    moveGhostTo(touch.clientX, touch.clientY, rect);

    // Resaltar la celda bajo el dedo, si corresponde
    clearAllDragOverHighlights();
    const target = elementUnderTouch(touch.clientX, touch.clientY);
    if (target && target.classList.contains("board-cell") && !target.classList.contains("is-filled")) {
      target.classList.add("drag-over");
    }
  }

  function handleTouchEnd(event) {
    document.removeEventListener("touchmove", handleTouchMove);
    document.removeEventListener("touchend", handleTouchEnd);

    if (!touchGhost || !touchSourcePiece) return cleanupTouchDrag();

    const lastTouch = event.changedTouches[0];
    const target = elementUnderTouch(lastTouch.clientX, lastTouch.clientY);

    clearAllDragOverHighlights();

    if (target && target.classList.contains("board-cell") && !target.classList.contains("is-filled")) {
      placePieceOnCell(touchSourcePiece, target);
    }

    cleanupTouchDrag();
  }

  function cleanupTouchDrag() {
    if (touchSourcePiece) touchSourcePiece.classList.remove("is-dragging");
    if (touchGhost) touchGhost.remove();
    touchGhost = null;
    touchSourcePiece = null;
  }

  function elementUnderTouch(x, y) {
    if (touchGhost) touchGhost.style.display = "none";
    const el = document.elementFromPoint(x, y);
    if (touchGhost) touchGhost.style.display = "";
    return el;
  }

  function clearAllDragOverHighlights() {
    document.querySelectorAll(".board-cell.drag-over").forEach((cell) => {
      cell.classList.remove("drag-over");
    });
  }

  /* ==================================================================
     COLOCAR UNA PIEZA EN UNA CELDA Y VALIDAR
     ================================================================== */
  function placePieceOnCell(piece, cell) {
    const pieceIndex = Number(piece.dataset.correctIndex);
    const cellIndex = Number(cell.dataset.index);

    // Si la celda ya tiene una pieza distinta, no la sobreescribimos.
    if (cell.classList.contains("is-filled")) return;

    // Mover la pieza físicamente al DOM de la celda
    cell.appendChild(piece);
    cell.classList.add("is-filled");
    piece.classList.remove("is-dragging");
    piece.draggable = false;
    sizePieceForBoard(piece);

    if (pieceIndex === cellIndex) {
      // Colocación correcta
      piece.classList.add("is-placed", "is-correct");
      placedCount++;
      checkForCompletion();
    } else {
      // Colocación incorrecta: se permite reintentar.
      // Tras un breve instante, la pieza regresa a la bandeja.
      piece.classList.add("is-incorrect");
      setTimeout(() => {
        returnPieceToTray(piece, cell);
      }, 420);
    }
  }

  /* Devuelve una pieza mal colocada a la bandeja de piezas */
  function returnPieceToTray(piece, cell) {
    cell.classList.remove("is-filled");
    piece.classList.remove("is-incorrect");
    piece.draggable = true;
    sizePieceForTray(piece);
    trayEl.appendChild(piece);
  }

  /* ==================================================================
     DETECCIÓN AUTOMÁTICA DE FINALIZACIÓN
     ================================================================== */
  function checkForCompletion() {
    if (placedCount < totalPieces || isPuzzleSolved) return;

    isPuzzleSolved = true;
    hintText.textContent = "¡Lo lograste! Cada pieza encontró su lugar.";

    completionGlow.classList.add("is-active");

    // Pequeño retraso para que el brillo se aprecie antes del botón
    setTimeout(() => {
      finishBtn.hidden = false;
      if (typeof finishBtn.scrollIntoView === "function") {
        finishBtn.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 500);
  }

  /* ==================================================================
     ANIMACIÓN ROMÁNTICA FINAL ("TE AMO" + corazones)
     ================================================================== */
  function showLoveOverlay() {
    loveOverlay.classList.add("is-visible");
    loveOverlay.setAttribute("aria-hidden", "false");

    // Reinicia la animación del mensaje cada vez que se abre
    loveMessage.classList.remove("is-animating");
    requestAnimationFrame(() => {
      loveMessage.classList.add("is-animating");
    });

    spawnBurstHearts();
  }

  function hideLoveOverlay() {
    loveOverlay.classList.remove("is-visible");
    loveOverlay.setAttribute("aria-hidden", "true");
    overlayHeartsEl.innerHTML = "";
  }

  /* Genera una ráfaga de corazones que suben por la pantalla */
  function spawnBurstHearts() {
    overlayHeartsEl.innerHTML = "";
    const HEART_COUNT = 24;

    for (let i = 0; i < HEART_COUNT; i++) {
      const heart = document.createElement("span");
      heart.className = "burst-heart";
      heart.textContent = "❤";

      const left = Math.random() * 100;
      const delay = Math.random() * 1.8;
      const duration = 2.6 + Math.random() * 1.8;
      const size = 1 + Math.random() * 1.4;

      heart.style.left = `${left}%`;
      heart.style.animationDelay = `${delay}s`;
      heart.style.animationDuration = `${duration}s`;
      heart.style.fontSize = `${size}rem`;

      overlayHeartsEl.appendChild(heart);
    }
  }

  /* ==================================================================
     EVENTOS GLOBALES
     ================================================================== */
  finishBtn.addEventListener("click", showLoveOverlay);
  closeOverlayBtn.addEventListener("click", hideLoveOverlay);

  // Permite cerrar el overlay con la tecla Escape (accesibilidad)
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && loveOverlay.classList.contains("is-visible")) {
      hideLoveOverlay();
    }
  });

  // Reajusta el tamaño visual de las piezas ya colocadas si la ventana cambia
  window.addEventListener("resize", () => {
    document.querySelectorAll(".board-cell.is-filled .puzzle-piece").forEach((piece) => {
      sizePieceForBoard(piece);
    });
  });

  /* ==================================================================
     INICIALIZACIÓN
     ================================================================== */
  function init() {
    createAmbientHearts();
    loadImageAspectRatio().then(() => {
      buildBoard();
      buildPieces();
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
