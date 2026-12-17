/**
 * Sliding Puzzle 3x3 — "Reach Beyond / Beyond Reach" (qPoint)
 *
 * Logica:
 * - Griglia 3x3: 8 tessere (ID 0..7) + 1 spazio vuoto (ID 8).
 * - Mescolamento all'avvio tramite mosse casuali valide a partire dallo stato risolto,
 *   così il puzzle è sempre risolvibile e non parte mai già risolto.
 * - Movimento toccando/cliccando (o trascinando leggermente) una tessera adiacente
 *   allo spazio vuoto, oppure usando le frecce direzionali da tastiera.
 * - Al completamento: inserisce la 9ª tessera, rimuove le linee tra le tessere,
 *   attiva il glow arancione (~1,5 s), salva sessionStorage.puzzleSolved = "true"
 *   e passa ad album.html con una dissolvenza.
 */
(function () {
  "use strict";

  var GRID_SIZE = 3;
  var TOTAL_CELLS = GRID_SIZE * GRID_SIZE;
  var EMPTY_ID = TOTAL_CELLS - 1; // 8
  var SHUFFLE_MOVES = 14;
  var MIN_MANHATTAN = 5;
  var STORAGE_KEY = "puzzleSolved";

  var boardEl = document.getElementById("puzzle-board");
  var statusEl = document.getElementById("puzzle-status");
  if (!boardEl) return;

  // Stato della griglia: state[posizione] = idTessera
  var state = [];
  var emptyPos = EMPTY_ID;
  var isLocked = false;
  var tiles = new Map();
  var missingTileEl = null;

  /**
   * Restituisce gli indici di griglia ortogonalmente adiacenti a `pos`.
   */
  function getNeighbors(pos) {
    var row = Math.floor(pos / GRID_SIZE);
    var col = pos % GRID_SIZE;
    var neighbors = [];

    if (row > 0) neighbors.push(pos - GRID_SIZE);
    if (row < GRID_SIZE - 1) neighbors.push(pos + GRID_SIZE);
    if (col > 0) neighbors.push(pos - 1);
    if (col < GRID_SIZE - 1) neighbors.push(pos + 1);

    return neighbors;
  }

  /**
   * Verifica se tutte le tessere si trovano nella posizione finale.
   */
  function isSolved(currentState) {
    for (var i = 0; i < TOTAL_CELLS; i++) {
      if (currentState[i] !== i) return false;
    }
    return true;
  }

  /**
   * Calcola la distanza di Manhattan totale delle tessere dalla posizione risolta.
   */
  function getManhattanDistance(currentState) {
    var dist = 0;
    for (var pos = 0; pos < TOTAL_CELLS; pos++) {
      var tileId = currentState[pos];
      if (tileId === EMPTY_ID) continue;
      var curRow = Math.floor(pos / GRID_SIZE);
      var curCol = pos % GRID_SIZE;
      var targetRow = Math.floor(tileId / GRID_SIZE);
      var targetCol = tileId % GRID_SIZE;
      dist += Math.abs(curRow - targetRow) + Math.abs(curCol - targetCol);
    }
    return dist;
  }

  /**
   * Inizializza e mescola lo stato partendo dalla configurazione risolta
   * con mosse casuali valide (evitando di annullare subito la mossa precedente),
   * mantenendo una difficoltà leggera e veloce da risolvere.
   */
  function shuffleState() {
    state = [];
    for (var i = 0; i < TOTAL_CELLS; i++) {
      state.push(i);
    }
    emptyPos = EMPTY_ID;

    var prevEmptyPos = -1;
    for (var step = 0; step < SHUFFLE_MOVES; step++) {
      var candidates = getNeighbors(emptyPos).filter(function (n) {
        return n !== prevEmptyPos;
      });
      var nextPos = candidates[Math.floor(Math.random() * candidates.length)];

      state[emptyPos] = state[nextPos];
      state[nextPos] = EMPTY_ID;
      prevEmptyPos = emptyPos;
      emptyPos = nextPos;
    }

    // Garanzia che il puzzle non parta mai già risolto né troppo banale
    var guard = 0;
    while ((isSolved(state) || getManhattanDistance(state) < MIN_MANHATTAN) && guard < 20) {
      var extra = getNeighbors(emptyPos).filter(function (n) {
        return n !== prevEmptyPos;
      });
      var pick = extra[Math.floor(Math.random() * extra.length)];
      state[emptyPos] = state[pick];
      state[pick] = EMPTY_ID;
      prevEmptyPos = emptyPos;
      emptyPos = pick;
      guard++;
    }
  }

  /**
   * Crea gli elementi DOM delle 8 tessere + la 9ª tessera nascosta per il finale.
   */
  function buildBoard() {
    boardEl.innerHTML = "";
    tiles.clear();

    for (var tileId = 0; tileId < EMPTY_ID; tileId++) {
      var origRow = Math.floor(tileId / GRID_SIZE);
      var origCol = tileId % GRID_SIZE;

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "puzzle-tile";
      btn.dataset.tileId = String(tileId);
      btn.style.backgroundPosition =
        origCol * 50 + "% " + origRow * 50 + "%";

      attachTileEvents(btn, tileId);
      tiles.set(tileId, btn);
      boardEl.appendChild(btn);
    }

    // Tessera mancante (angolo in basso a destra, id = 8)
    missingTileEl = document.createElement("div");
    missingTileEl.className = "puzzle-tile puzzle-tile--missing";
    missingTileEl.setAttribute("aria-hidden", "true");
    missingTileEl.style.backgroundPosition = "100% 100%";
    missingTileEl.style.transform = "translate3d(200%, 200%, 0)";
    boardEl.appendChild(missingTileEl);
  }

  /**
   * Aggiorna posizione visiva e attributi di accessibilità di ogni tessera.
   */
  function renderPositions() {
    for (var pos = 0; pos < TOTAL_CELLS; pos++) {
      var tileId = state[pos];
      if (tileId === EMPTY_ID) continue;

      var tileEl = tiles.get(tileId);
      var row = Math.floor(pos / GRID_SIZE);
      var col = pos % GRID_SIZE;
      var movable = isAdjacent(pos, emptyPos);

      tileEl.style.transform =
        "translate3d(" + col * 100 + "%, " + row * 100 + "%, 0)";
      tileEl.dataset.pos = String(pos);
      tileEl.dataset.movable = movable ? "true" : "false";
      tileEl.setAttribute(
        "aria-label",
        "Tile " +
          (tileId + 1) +
          ", row " +
          (row + 1) +
          " column " +
          (col + 1) +
          (movable ? ", movable" : "")
      );
    }
  }

  function isAdjacent(posA, posB) {
    var rowA = Math.floor(posA / GRID_SIZE);
    var colA = posA % GRID_SIZE;
    var rowB = Math.floor(posB / GRID_SIZE);
    var colB = posB % GRID_SIZE;
    return Math.abs(rowA - rowB) + Math.abs(colA - colB) === 1;
  }

  /**
   * Prova a far scorrere la tessera `tileId` nello spazio vuoto se adiacente.
   */
  function tryMoveTile(tileId) {
    if (isLocked) return;

    var pos = state.indexOf(tileId);
    if (pos === -1 || !isAdjacent(pos, emptyPos)) return;

    state[emptyPos] = tileId;
    state[pos] = EMPTY_ID;
    emptyPos = pos;

    renderPositions();

    if (isSolved(state)) {
      handleSolved();
    }
  }

  /**
   * Collega tocco/click e swipe leggero sulla singola tessera.
   */
  function attachTileEvents(btn, tileId) {
    var startX = 0;
    var startY = 0;
    var swiped = false;

    btn.addEventListener("pointerdown", function (e) {
      if (isLocked) return;
      startX = e.clientX;
      startY = e.clientY;
      swiped = false;
    });

    btn.addEventListener("pointerup", function (e) {
      if (isLocked) return;
      var dx = e.clientX - startX;
      var dy = e.clientY - startY;
      var dist = Math.hypot(dx, dy);

      if (dist >= 16) {
        var pos = state.indexOf(tileId);
        if (pos !== -1 && isAdjacent(pos, emptyPos)) {
          var rowDiff = Math.floor(emptyPos / GRID_SIZE) - Math.floor(pos / GRID_SIZE);
          var colDiff = (emptyPos % GRID_SIZE) - (pos % GRID_SIZE);
          // Verifica che lo swipe sia nella direzione dello spazio vuoto
          if (dx * colDiff + dy * rowDiff > 10) {
            swiped = true;
            tryMoveTile(tileId);
          }
        }
      }
    });

    btn.addEventListener("click", function () {
      if (swiped) {
        swiped = false;
        return;
      }
      tryMoveTile(tileId);
    });
  }

  /**
   * Supporto opzionale da tastiera con le frecce direzionali
   * (muove la tessera adiacente verso lo spazio vuoto).
   */
  document.addEventListener("keydown", function (e) {
    if (isLocked) return;
    var emptyRow = Math.floor(emptyPos / GRID_SIZE);
    var emptyCol = emptyPos % GRID_SIZE;
    var targetPos = -1;

    switch (e.key) {
      case "ArrowUp":
        if (emptyRow < GRID_SIZE - 1) targetPos = emptyPos + GRID_SIZE;
        break;
      case "ArrowDown":
        if (emptyRow > 0) targetPos = emptyPos - GRID_SIZE;
        break;
      case "ArrowLeft":
        if (emptyCol < GRID_SIZE - 1) targetPos = emptyPos + 1;
        break;
      case "ArrowRight":
        if (emptyCol > 0) targetPos = emptyPos - 1;
        break;
      default:
        return;
    }

    if (targetPos !== -1) {
      e.preventDefault();
      tryMoveTile(state[targetPos]);
    }
  });

  /**
   * Sequenza al completamento del puzzle:
   * 1) Inserisce la tessera mancante
   * 2) Fa sparire le linee tra le tessere e accende il glow arancione (~1,5 s)
   * 3) Salva il flag in sessionStorage e dissolve verso album.html
   */
  function handleSolved() {
    isLocked = true;

    if (statusEl) {
      statusEl.textContent = "Puzzle completed. Opening the album.";
    }

    try {
      sessionStorage.setItem(STORAGE_KEY, "true");
    } catch (err) {
      // Ignora eventuali restrizioni su storage privato
    }

    // Attende la fine dell'ultima animazione di scorrimento (180 ms)
    window.setTimeout(function () {
      boardEl.classList.add("is-inserting");

      window.setTimeout(function () {
        boardEl.classList.add("is-solved");

        // Mantiene il glow arancione per circa 1,5 s prima della dissolvenza
        window.setTimeout(function () {
          document.body.classList.add("is-leaving");

          window.setTimeout(function () {
            window.location.href = "album.html";
          }, 420);
        }, 1500);
      }, 220);
    }, 180);
  }

  shuffleState();
  buildBoard();
  renderPositions();
})();
