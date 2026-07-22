(() => {
  'use strict';

  const MAX_PLAYERS = 6;
  const CONTROLS_HEIGHT = 52;
  const DB_NAME = 'gridplayer-db';
  const DB_VERSION = 1;
  const STORE_NAME = 'videos';

  const LAYOUT_PRESETS = {
    1: [{ cols: 1, rows: 1, label: '1×1' }],
    2: [{ cols: 2, rows: 1, label: '1×2' }, { cols: 1, rows: 2, label: '2×1' }],
    3: [{ cols: 3, rows: 1, label: '1×3' }, { cols: 1, rows: 3, label: '3×1' }],
    4: [{ cols: 2, rows: 2, label: '2×2' }, { cols: 4, rows: 1, label: '1×4' }],
    5: [{ cols: 3, rows: 2, label: '3×2' }, { cols: 5, rows: 1, label: '1×5' }],
    6: [{ cols: 3, rows: 2, label: '3×2' }, { cols: 2, rows: 3, label: '2×3' }],
  };

  const setupModal = document.getElementById('setup-modal');
  const playerCountInput = document.getElementById('player-count');
  const startBtn = document.getElementById('start-btn');
  const grid = document.getElementById('grid');
  const emptyState = document.getElementById('empty-state');
  const emptyAddBtn = document.getElementById('empty-add-btn');
  const playAllBtn = document.getElementById('play-all-btn');
  const muteAllBtn = document.getElementById('mute-all-btn');
  const layoutSelect = document.getElementById('layout-select');
  const fitBtn = document.getElementById('fit-btn');
  const clearBtn = document.getElementById('clear-btn');
  const playerCountDisplay = document.getElementById('player-count-display');
  const addBtn = document.getElementById('add-btn');
  const offlineToast = document.getElementById('offline-toast');

  let players = [];
  let nextId = 1;
  let db = null;
  let currentLayout = 'auto';
  let currentFit = 'contain';

  // --- IndexedDB ---

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const d = e.target.result;
        if (!d.objectStoreNames.contains(STORE_NAME)) {
          d.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = (e) => { db = e.target.result; resolve(db); };
      req.onerror = (e) => reject(e.target.error);
    });
  }

  function dbPut(entry) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  function dbDelete(id) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  function dbClear() {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  function dbGetAll() {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = (e) => reject(e.target.error);
    });
  }

  // --- Grid Layout ---

  function getAutoColumns(count) {
    if (count <= 1) return 1;

    const vw = window.innerWidth;
    const vh = window.innerHeight - CONTROLS_HEIGHT;

    let bestCols = 1;
    let bestScore = Infinity;

    for (let cols = 1; cols <= count; cols++) {
      const rows = Math.ceil(count / cols);
      const cellW = vw / cols;
      const cellH = vh / rows;
      const cellRatio = cellW / cellH;
      const score = Math.abs(cellRatio - 16 / 9);
      if (score < bestScore) {
        bestScore = score;
        bestCols = cols;
      }
    }
    return bestCols;
  }

  function updateGrid() {
    const count = players.length;

    if (count === 0) {
      grid.classList.add('hidden');
      emptyState.classList.remove('hidden');
      playAllBtn.disabled = true;
      muteAllBtn.disabled = true;
      layoutSelect.disabled = true;
      fitBtn.disabled = true;
      clearBtn.disabled = true;
      playerCountDisplay.classList.add('hidden');
      return;
    }

    emptyState.classList.add('hidden');
    grid.classList.remove('hidden');

    let cols, rows;

    if (currentLayout === 'auto') {
      cols = getAutoColumns(count);
      rows = Math.ceil(count / cols);
    } else {
      const preset = JSON.parse(currentLayout);
      cols = preset.cols;
      rows = preset.rows;
    }

    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    grid.style.gridTemplateRows = `repeat(${rows}, 1fr)`;

    updateControlsState();
  }

  function updateControlsState() {
    const count = players.length;
    playAllBtn.disabled = count === 0;
    muteAllBtn.disabled = count === 0;
    layoutSelect.disabled = count === 0;
    fitBtn.disabled = count === 0;
    clearBtn.disabled = count === 0;
    addBtn.disabled = count >= MAX_PLAYERS;

    if (count >= MAX_PLAYERS) {
      addBtn.title = `Maximum ${MAX_PLAYERS} players`;
    } else {
      addBtn.title = '';
    }

    playerCountDisplay.textContent = `${count} / ${MAX_PLAYERS}`;
    playerCountDisplay.classList.toggle('hidden', count === 0);
  }

  function updateLayoutOptions() {
    const count = players.length;
    const saved = layoutSelect.value;

    layoutSelect.innerHTML = '<option value="auto">Layout: Auto</option>';

    if (count > 0 && LAYOUT_PRESETS[count]) {
      LAYOUT_PRESETS[count].forEach((preset) => {
        const opt = document.createElement('option');
        opt.value = JSON.stringify({ cols: preset.cols, rows: preset.rows });
        opt.textContent = `Layout: ${preset.label}`;
        layoutSelect.appendChild(opt);
      });
    }

    if (saved && Array.from(layoutSelect.options).some(o => o.value === saved)) {
      layoutSelect.value = saved;
    } else {
      layoutSelect.value = 'auto';
      currentLayout = 'auto';
    }
  }

  function syncControlsState() {
    const videos = getAllVideos();
    if (videos.length === 0) return;

    const anyPaused = videos.some(v => v.paused);
    playAllBtn.textContent = anyPaused ? 'Play All' : 'Pause All';
    playAllBtn.classList.toggle('active', !anyPaused);

    const anyUnmuted = videos.some(v => !v.muted);
    muteAllBtn.textContent = anyUnmuted ? 'Unmute All' : 'Mute All';
    muteAllBtn.classList.toggle('active', anyUnmuted);
  }

  // --- Players ---

  function createPlayerCell(id) {
    const cell = document.createElement('div');
    cell.className = 'player-cell';
    cell.dataset.id = id;

    const fileWrapper = document.createElement('div');
    fileWrapper.className = 'file-input-wrapper';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'video/*';

    const label = document.createElement('div');
    label.className = 'file-label';
    label.innerHTML = '<div class="icon">+</div><span>Select video</span>';

    fileWrapper.appendChild(fileInput);
    fileWrapper.appendChild(label);

    const video = document.createElement('video');
    video.controls = true;
    video.loop = true;
    video.playsInline = true;

    const toolbar = document.createElement('div');
    toolbar.className = 'toolbar';

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-btn';
    deleteBtn.title = 'Remove player';
    deleteBtn.textContent = '✕';

    const replaceBtn = document.createElement('button');
    replaceBtn.className = 'replace-btn';
    replaceBtn.title = 'Replace video';
    replaceBtn.textContent = '↻';

    toolbar.appendChild(deleteBtn);
    toolbar.appendChild(replaceBtn);

    const filename = document.createElement('div');
    filename.className = 'filename';

    const spinner = document.createElement('div');
    spinner.className = 'spinner';

    const errorMsg = document.createElement('div');
    errorMsg.className = 'error-msg';
    errorMsg.innerHTML = '<div class="error-icon">⚠</div><span class="error-text"></span>';

    cell.appendChild(fileWrapper);
    cell.appendChild(video);
    cell.appendChild(toolbar);
    cell.appendChild(filename);
    cell.appendChild(spinner);
    cell.appendChild(errorMsg);

    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      loadVideo(id, file);
      e.target.value = '';
    });

    replaceBtn.addEventListener('click', () => {
      const input = cell.querySelector('.file-input-wrapper input[type="file"]');
      input.click();
    });

    deleteBtn.addEventListener('click', () => removePlayer(id));

    video.addEventListener('play', syncControlsState);
    video.addEventListener('pause', syncControlsState);
    video.addEventListener('volumechange', syncControlsState);

    video.addEventListener('waiting', () => {
      if (video.classList.contains('visible')) {
        spinner.classList.add('visible');
      }
    });

    video.addEventListener('canplay', () => {
      spinner.classList.remove('visible');
    });

    video.addEventListener('error', () => {
      spinner.classList.remove('visible');
      const err = video.error;
      if (err && video.src && video.classList.contains('visible')) {
        const errorText = errorMsg.querySelector('.error-text');
        const reasons = {
          [MediaError.MEDIA_ERR_ABORTED]: 'Load aborted',
          [MediaError.MEDIA_ERR_NETWORK]: 'Network error',
          [MediaError.MEDIA_ERR_DECODE]: 'Decode error',
          [MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED]: 'Format not supported',
        };
        const reason = reasons[err.code] || 'Unknown error';
        const detail = err.message ? ` (${err.message})` : '';
        errorText.textContent = `${reason}${detail}`;
        errorMsg.classList.add('visible');
      }
    });

    cell.addEventListener('dblclick', (e) => {
      if (e.target.closest('.toolbar') || e.target.closest('.file-input-wrapper')) return;
      toggleFullscreen(cell, video);
    });

    cell.addEventListener('dragover', (e) => {
      e.preventDefault();
      cell.classList.add('drag-over');
    });

    cell.addEventListener('dragleave', () => {
      cell.classList.remove('drag-over');
    });

    cell.addEventListener('drop', (e) => {
      e.preventDefault();
      cell.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith('video/')) {
        loadVideo(id, file);
      }
    });

    return cell;
  }

  function loadVideo(id, file) {
    const player = players.find(p => p.id === id);
    if (!player) return;

    const cell = document.querySelector(`.player-cell[data-id="${id}"]`);
    const video = cell.querySelector('video');
    const fileWrapper = cell.querySelector('.file-input-wrapper');
    const filename = cell.querySelector('.filename');
    const errorMsg = cell.querySelector('.error-msg');
    const spinner = cell.querySelector('.spinner');

    if (player.blobUrl) {
      URL.revokeObjectURL(player.blobUrl);
    }

    errorMsg.classList.remove('visible');
    spinner.classList.add('visible');

    const blobUrl = URL.createObjectURL(file);
    player.blobUrl = blobUrl;
    player.fileName = file.name;

    video.src = blobUrl;
    video.classList.add('visible');
    if (currentFit === 'cover') video.classList.add('cover');
    fileWrapper.style.display = 'none';

    filename.textContent = file.name;
    filename.classList.add('show');
    setTimeout(() => filename.classList.remove('show'), 2000);

    dbPut({ id, name: file.name, type: file.type, lastModified: file.lastModified, blob: file });
  }

  function addPlayer(fileEntry, restoreId) {
    if (players.length >= MAX_PLAYERS) return;

    const id = restoreId != null ? restoreId : nextId++;
    if (id >= nextId) nextId = id + 1;
    const cell = createPlayerCell(id);
    grid.appendChild(cell);

    const player = { id, blobUrl: null, fileName: null };
    players.push(player);

    if (fileEntry) {
      loadVideo(id, fileEntry);
    }

    updateLayoutOptions();
    updateGrid();
    return player;
  }

  function removePlayer(id) {
    const idx = players.findIndex(p => p.id === id);
    if (idx === -1) return;

    const player = players[idx];
    if (player.blobUrl) {
      URL.revokeObjectURL(player.blobUrl);
    }

    const cell = document.querySelector(`.player-cell[data-id="${id}"]`);
    if (cell) cell.remove();

    players.splice(idx, 1);
    dbDelete(id);
    updateLayoutOptions();
    updateGrid();
    syncControlsState();
  }

  function clearAll() {
    players.forEach(p => {
      if (p.blobUrl) URL.revokeObjectURL(p.blobUrl);
    });
    players = [];
    grid.innerHTML = '';
    nextId = 1;
    currentLayout = 'auto';
    layoutSelect.value = 'auto';
    dbClear();
    updateLayoutOptions();
    updateGrid();
  }

  // --- Global Controls ---

  function getAllVideos() {
    return Array.from(grid.querySelectorAll('video'));
  }

  function togglePlayAll() {
    const videos = getAllVideos();
    if (videos.length === 0) return;

    const anyPaused = videos.some(v => v.paused);

    videos.forEach(v => {
      if (anyPaused) {
        v.play().catch(() => {});
      } else {
        v.pause();
      }
    });
  }

  function toggleMuteAll() {
    const videos = getAllVideos();
    if (videos.length === 0) return;

    const anyUnmuted = videos.some(v => !v.muted);

    videos.forEach(v => {
      v.muted = anyUnmuted;
    });
  }

  function toggleObjectFit() {
    currentFit = currentFit === 'contain' ? 'cover' : 'contain';
    fitBtn.textContent = currentFit === 'contain' ? 'Cover' : 'Contain';
    fitBtn.title = currentFit === 'contain' ? 'Switch to cover (fill cell)' : 'Switch to contain (show full video)';

    const videos = getAllVideos();
    videos.forEach(v => {
      v.classList.toggle('cover', currentFit === 'cover');
    });
  }

  function toggleFullscreen(cell, video) {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      cell.requestFullscreen().catch(() => {});
    }
  }

  // --- Drag and drop on grid (auto-fill empty cells) ---

  function setupGridDragDrop() {
    grid.addEventListener('dragover', (e) => {
      e.preventDefault();
    });

    grid.addEventListener('drop', (e) => {
      e.preventDefault();
      const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('video/'));
      if (files.length === 0) return;

      const emptyCells = players.filter(p => !p.blobUrl);
      files.forEach((file, i) => {
        if (i < emptyCells.length) {
          loadVideo(emptyCells[i].id, file);
        }
      });
    });
  }

  // --- Keyboard shortcuts ---

  function setupKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;

      switch (e.key.toLowerCase()) {
        case ' ':
          e.preventDefault();
          togglePlayAll();
          break;
        case 'm':
          toggleMuteAll();
          break;
        case 'n':
          addPlayer();
          break;
        case 'l': {
          const opts = Array.from(layoutSelect.options);
          const idx = opts.findIndex(o => o.value === layoutSelect.value);
          const next = (idx + 1) % opts.length;
          layoutSelect.value = opts[next].value;
          layoutSelect.dispatchEvent(new Event('change'));
          break;
        }
        case 'c':
          if (fitBtn.disabled) return;
          toggleObjectFit();
          break;
      }
    });
  }

  // --- Setup ---

  async function init() {
    await openDB();
    setupGridDragDrop();
    setupKeyboard();

    const saved = await dbGetAll();

    if (saved.length > 0) {
      setupModal.classList.add('hidden');
      saved.sort((a, b) => a.id - b.id);
      for (const entry of saved) {
        const player = addPlayer(null, entry.id);
        loadVideo(player.id, new File([entry.blob], entry.name, { type: entry.type, lastModified: entry.lastModified }));
      }
      updateGrid();
    }
  }

  async function startNewSession() {
    const count = parseInt(playerCountInput.value, 10) || 1;
    const clamped = Math.max(1, Math.min(MAX_PLAYERS, count));

    players.forEach(p => {
      if (p.blobUrl) URL.revokeObjectURL(p.blobUrl);
    });
    players = [];
    grid.innerHTML = '';
    nextId = 1;
    currentLayout = 'auto';

    await dbClear();
    setupModal.classList.add('hidden');

    for (let i = 0; i < clamped; i++) {
      addPlayer();
    }
    layoutSelect.value = 'auto';
    updateGrid();
  }

  // --- Events ---

  startBtn.addEventListener('click', startNewSession);

  playerCountInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') startNewSession();
  });

  emptyAddBtn.addEventListener('click', () => {
    addPlayer();
    updateGrid();
  });

  playAllBtn.addEventListener('click', togglePlayAll);
  muteAllBtn.addEventListener('click', toggleMuteAll);
  addBtn.addEventListener('click', () => addPlayer());
  fitBtn.addEventListener('click', toggleObjectFit);
  clearBtn.addEventListener('click', () => {
    clearAll();
  });

  layoutSelect.addEventListener('change', () => {
    currentLayout = layoutSelect.value;
    updateGrid();
  });

  let resizeRaf;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(updateGrid);
  });

  // --- PWA ---

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // --- Offline toast ---

  offlineToast.addEventListener('click', () => {
    offlineToast.classList.add('hidden');
  });

  // --- Boot ---

  init();
})();
