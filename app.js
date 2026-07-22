(() => {
  'use strict';

  const MAX_PLAYERS = 6;
  const CONTROLS_HEIGHT = 52;
  const DB_NAME = 'gridplayer-db';
  const DB_VERSION = 1;
  const STORE_NAME = 'videos';

  const setupModal = document.getElementById('setup-modal');
  const playerCountInput = document.getElementById('player-count');
  const startBtn = document.getElementById('start-btn');
  const grid = document.getElementById('grid');
  const emptyState = document.getElementById('empty-state');
  const emptyAddBtn = document.getElementById('empty-add-btn');
  const controls = document.getElementById('controls');
  const playAllBtn = document.getElementById('play-all-btn');
  const muteAllBtn = document.getElementById('mute-all-btn');
  const addBtn = document.getElementById('add-btn');
  const offlineToast = document.getElementById('offline-toast');

  let players = [];
  let nextId = 1;
  let db = null;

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

  function getColumns(count) {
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
      return;
    }

    emptyState.classList.add('hidden');
    grid.classList.remove('hidden');

    const cols = getColumns(count);
    const rows = Math.ceil(count / cols);

    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    grid.style.gridTemplateRows = `repeat(${rows}, 1fr)`;

    updateControlsState();
  }

  function updateControlsState() {
    const count = players.length;
    playAllBtn.disabled = count === 0;
    muteAllBtn.disabled = count === 0;
    addBtn.disabled = count >= MAX_PLAYERS;
    if (count >= MAX_PLAYERS) {
      addBtn.title = `Maximum ${MAX_PLAYERS} players`;
    } else {
      addBtn.title = '';
    }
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

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-btn';
    deleteBtn.title = 'Remove player';
    deleteBtn.textContent = '✕';

    cell.appendChild(fileWrapper);
    cell.appendChild(video);
    cell.appendChild(deleteBtn);

    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      loadVideo(id, file);
    });

    deleteBtn.addEventListener('click', () => removePlayer(id));

    return cell;
  }

  function loadVideo(id, file) {
    const player = players.find(p => p.id === id);
    if (!player) return;

    const cell = document.querySelector(`.player-cell[data-id="${id}"]`);
    const video = cell.querySelector('video');
    const fileWrapper = cell.querySelector('.file-input-wrapper');

    if (player.blobUrl) {
      URL.revokeObjectURL(player.blobUrl);
    }

    const blobUrl = URL.createObjectURL(file);
    player.blobUrl = blobUrl;
    player.fileName = file.name;

    video.src = blobUrl;
    video.classList.add('visible');
    fileWrapper.style.display = 'none';

    dbPut({ id, name: file.name, type: file.type, lastModified: file.lastModified, blob: file });
  }

  function addPlayer(fileEntry) {
    if (players.length >= MAX_PLAYERS) return;

    const id = nextId++;
    const cell = createPlayerCell(id);
    grid.appendChild(cell);

    const player = { id, blobUrl: null, fileName: null };
    players.push(player);

    if (fileEntry) {
      loadVideo(id, fileEntry);
    }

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
    updateGrid();
  }

  // --- Global Controls ---

  function getAllVideos() {
    return Array.from(grid.querySelectorAll('video'));
  }

  function togglePlayAll() {
    const videos = getAllVideos();
    const anyPaused = videos.some(v => v.paused);

    videos.forEach(v => {
      if (anyPaused) {
        v.play().catch(() => {});
      } else {
        v.pause();
      }
    });

    playAllBtn.textContent = anyPaused ? 'Pause All' : 'Play All';
    playAllBtn.classList.toggle('active', anyPaused);
  }

  function toggleMuteAll() {
    const videos = getAllVideos();
    const anyUnmuted = videos.some(v => !v.muted);

    videos.forEach(v => {
      v.muted = anyUnmuted;
    });

    muteAllBtn.textContent = anyUnmuted ? 'Unmute All' : 'Mute All';
    muteAllBtn.classList.toggle('active', anyUnmuted);
  }

  // --- Setup ---

  async function init() {
    await openDB();

    const saved = await dbGetAll();

    if (saved.length > 0) {
      setupModal.classList.add('hidden');
      for (const entry of saved) {
        if (entry.id >= nextId) nextId = entry.id + 1;
        const player = addPlayer();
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

    await dbClear();
    setupModal.classList.add('hidden');

    for (let i = 0; i < clamped; i++) {
      addPlayer();
    }
    updateGrid();
  }

  // --- Events ---

  startBtn.addEventListener('click', startNewSession);

  playerCountInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') startNewSession();
  });

  emptyAddBtn.addEventListener('click', async () => {
    const count = players.length + 1;
    await dbClear();
    for (let i = 0; i < count; i++) {
      addPlayer();
    }
    updateGrid();
  });

  playAllBtn.addEventListener('click', togglePlayAll);
  muteAllBtn.addEventListener('click', toggleMuteAll);
  addBtn.addEventListener('click', () => addPlayer());

  let resizeTimeout;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(updateGrid, 100);
  });

  // --- PWA ---

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // --- Offline toast ---

  function updateOnlineStatus() {
    offlineToast.classList.toggle('hidden', navigator.onLine);
  }
  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);
  updateOnlineStatus();

  // --- Boot ---

  init();
})();
