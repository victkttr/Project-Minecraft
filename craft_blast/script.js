import * as THREE from 'three';
import {
    createPlayerModel,
    updatePlayerModel,
    disposePlayerModel,
    getPlayerModelParts,
    resetPlayerModelPose
} from '../game/player/player_model.js';

const BOARD_ROWS = 9;
const BOARD_COLS = 9;
const MAX_MOVES = 32;
const SCORE_PER_TILE = 85;
const MISSION_MOVE_BONUS = 8;
const MISSION_SCORE_BONUS = 1200;

/* PERSONALIZAÇÃO DE MÍDIA
   - backgroundVideo: vídeo de fundo do jogo
   - backgroundMusic: música de fundo (deixe '' para desativar)
   - SOUND_PATHS: efeitos sonoros usados em clique, match e especiais */
const MEDIA_CONFIG = {
    backgroundVideo: '/assets/video/forest.mp4',
    backgroundMusic: '/audio/hub/ost.mp3'
};

// Irregular board inspired by mobile match-3 layouts.
const BOARD_MASK = [
    [0,1,1,1,1,1,1,1,0],
    [0,1,1,1,1,1,1,1,0],
    [1,1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1,1],
    [0,1,1,1,1,1,1,1,0],
    [0,1,1,1,0,1,1,1,0]
];

const ITEM_CATALOG = {
    diamond: { name: 'Diamante', texture: '/assets/item/diamond.png', color: '#8df6ff' },
    emerald: { name: 'Esmeralda', texture: '/assets/item/emerald.png', color: '#64f38a' },
    gold: { name: 'Ouro', texture: '/assets/item/gold_ingot.png', color: '#ffd75a' },
    iron: { name: 'Ferro', texture: '/assets/item/iron_ingot.png', color: '#e8e9e4' },
    redstone: { name: 'Redstone', texture: '/assets/item/redstone.png', color: '#ef5046' },
    lapis: { name: 'Lápis-Lazúli', texture: '/assets/item/lapis_lazuli.png', color: '#5187f1' },
    amethyst: { name: 'Ametista', texture: '/assets/item/amethyst_shard.png', color: '#b98cff' }
};

const MINERAL_POOL = Object.keys(ITEM_CATALOG);

const SPECIALS = {
    row: { label: 'Tridente horizontal', icon: '/assets/item/trident.png', tag: '↔' },
    col: { label: 'Tridente vertical', icon: '/assets/item/trident.png', tag: '↕' },
    bomb: { label: 'TNT', icon: '/textures/block/tnt_side.png', tag: '3x3' },
    cross: { label: 'Estrela do Nether', icon: '/assets/item/nether_star.png', tag: '+' },
    color: { label: 'Foguete', icon: '/assets/item/firework_rocket.png', tag: 'ALL' }
};

const SOUND_PATHS = {
    click: ['/audio/hub/switch.wav'],
    swap: ['/sounds/random/click.ogg'],
    match: [
        '/sounds/block/amethyst/break1.ogg',
        '/sounds/block/amethyst/break2.ogg',
        '/sounds/block/amethyst/break3.ogg'
    ],
    special: ['/sounds/random/glass1.ogg', '/sounds/random/glass2.ogg', '/sounds/random/glass3.ogg'],
    blast: ['/sounds/dig/stone1.ogg', '/sounds/dig/stone3.ogg', '/sounds/dig/stone4.ogg']
};

const state = {
    board: [],
    selected: null,
    locked: false,
    score: 0,
    moves: MAX_MOVES,
    bestCombo: 1,
    missionIndex: 1,
    missionsCompleted: 0,
    objectives: [],
    specialsCreated: { row: 0, col: 0, bomb: 0, cross: 0, color: 0 },
    comboEvents: 0,
    gameOver: false,
    audioEnabled: true,
    selectedBooster: null,
    specialInventory: { shuffle: 3, row: 0, bomb: 0, cross: 0, color: 0 },
    messageTimer: null,
    spawnedKeys: new Set(),
    avatar: {
        renderer: null,
        scene: null,
        camera: null,
        model: null,
        resizeObserver: null,
        frame: 0,
        elapsed: 0,
        action: 'idle',
        actionTime: 0,
        actionDuration: 0,
        baseRotationY: -0.08
    }
};

const el = {
    titleScreen: document.getElementById('title-screen'),
    gameScreen: document.getElementById('game-screen'),
    startButton: document.getElementById('start-button'),
    rulesButton: document.getElementById('rules-button'),
    rulesStrip: document.getElementById('rules-strip'),
    board: document.getElementById('board'),
    boardFrame: document.getElementById('board-frame'),
    boardMessage: document.getElementById('board-message'),
    gameStage: document.getElementById('game-stage'),
    fxLayer: document.getElementById('fx-layer'),
    movesValue: document.getElementById('moves-value'),
    scoreValue: document.getElementById('score-value'),
    comboValue: document.getElementById('combo-value'),
    objectiveList: document.getElementById('objective-list'),
    missionLabel: document.getElementById('mission-label'),
    missionChip: document.getElementById('mission-chip'),
    stars: [...document.querySelectorAll('.mission-star')],
    avatarCanvas: document.getElementById('avatar-canvas'),
    soundButton: document.getElementById('sound-button'),
    restartButton: document.getElementById('restart-button'),
    bgmAudio: document.getElementById('bgm-audio'),
    backgroundVideoSource: document.getElementById('background-video-source'),
    boosterButtons: [...document.querySelectorAll('[data-booster]')],
    boosterBadges: Object.fromEntries([...document.querySelectorAll('[data-booster-count]')].map(node => [node.dataset.boosterCount, node])),
    helpButton: document.getElementById('help-button'),
    tutorialOverlay: document.getElementById('tutorial-overlay'),
    tutorialCloseButton: document.getElementById('tutorial-close-button'),
    resultOverlay: document.getElementById('result-overlay'),
    resultTitle: document.getElementById('result-title'),
    resultText: document.getElementById('result-text'),
    finalScore: document.getElementById('final-score'),
    finalMissions: document.getElementById('final-missions'),
    playAgainButton: document.getElementById('play-again-button'),
    backTitleButton: document.getElementById('back-title-button')
};

function randomChoice(array) {
    return array[Math.floor(Math.random() * array.length)];
}

function shuffled(array) {
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function posKey(row, col) {
    return `${row}:${col}`;
}

function parseKey(key) {
    const [row, col] = key.split(':').map(Number);
    return { row, col };
}

function isInside(row, col) {
    return row >= 0 && row < BOARD_ROWS && col >= 0 && col < BOARD_COLS;
}

function isActive(row, col) {
    return isInside(row, col) && Boolean(BOARD_MASK[row][col]);
}

function isAdjacent(a, b) {
    return isActive(a.row, a.col) && isActive(b.row, b.col) && Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;
}

function item(kind) {
    return ITEM_CATALOG[kind] || ITEM_CATALOG.diamond;
}

function createRandomTile() {
    return {
        kind: randomChoice(MINERAL_POOL),
        special: null
    };
}

function cloneTile(tile) {
    return tile ? { kind: tile.kind, special: tile.special || null } : null;
}

function playFx(group, options = {}) {
    if (!state.audioEnabled) return null;
    const paths = SOUND_PATHS[group];
    if (!paths?.length) return null;
    const audio = new Audio(randomChoice(paths));
    audio.volume = Math.max(0, Math.min(1, options.volume ?? 0.42));
    audio.playbackRate = options.pitch ?? 1;
    audio.currentTime = 0;
    audio.play().catch(() => {});
    return audio;
}

function setupMedia() {
    if (el.backgroundVideoSource) {
        el.backgroundVideoSource.src = MEDIA_CONFIG.backgroundVideo;
        const video = document.getElementById('background-video');
        video?.load();
    }

    if (el.bgmAudio) {
        el.bgmAudio.src = MEDIA_CONFIG.backgroundMusic || '';
        el.bgmAudio.volume = 0.38;
        if (MEDIA_CONFIG.backgroundMusic && state.audioEnabled) {
            el.bgmAudio.play().catch(() => {});
        }
    }
}

function syncBgm() {
    if (!el.bgmAudio) return;
    if (!MEDIA_CONFIG.backgroundMusic || !state.audioEnabled) {
        el.bgmAudio.pause();
        return;
    }
    el.bgmAudio.play().catch(() => {});
}

function renderBoosterCounts() {
    for (const [key, node] of Object.entries(el.boosterBadges)) {
        if (!node) continue;
        node.textContent = String(state.specialInventory[key] || 0);
    }
    el.boosterButtons.forEach(button => {
        const key = button.dataset.booster;
        const count = state.specialInventory[key] || 0;
        button.classList.toggle('selected', state.selectedBooster === key);
        button.classList.toggle('disabled', count <= 0);
    });
}

function grantMissionReward() {
    const reward = randomChoice(['row', 'bomb', 'cross', 'color']);
    state.specialInventory[reward] += 1;
    return reward;
}

function rewardLabel(type) {
    const names = { row: 'Tridente', bomb: 'TNT', cross: 'Estrela do Nether', color: 'Foguete' };
    return names[type] || 'Especial';
}

function showTutorial(open) {
    el.tutorialOverlay?.classList.toggle('hidden', !open);
}

function showMessage(text, duration = 760) {
    clearTimeout(state.messageTimer);
    el.boardMessage.textContent = text;
    el.boardMessage.classList.add('show');
    state.messageTimer = setTimeout(() => el.boardMessage.classList.remove('show'), duration);
}

function flashScreen() {
    const flash = document.createElement('div');
    flash.className = 'screen-flash';
    el.fxLayer.appendChild(flash);
    setTimeout(() => flash.remove(), 260);
}

function shakeBoard() {
    el.boardFrame.classList.remove('shake');
    void el.boardFrame.offsetWidth;
    el.boardFrame.classList.add('shake');
    setTimeout(() => el.boardFrame.classList.remove('shake'), 300);
}

function stagePointForTile(row, col) {
    const button = el.board.querySelector(`.tile[data-row="${row}"][data-col="${col}"]`);
    if (!button) return null;
    const tileRect = button.getBoundingClientRect();
    const stageRect = el.gameStage.getBoundingClientRect();
    return {
        x: tileRect.left - stageRect.left + tileRect.width / 2,
        y: tileRect.top - stageRect.top + tileRect.height / 2
    };
}

function spawnPixels(row, col, kind, count = 5, power = 1) {
    const origin = stagePointForTile(row, col);
    if (!origin) return;
    const data = item(kind);
    for (let i = 0; i < count; i += 1) {
        const particle = document.createElement('i');
        particle.className = 'pixel-particle';
        const angle = Math.random() * Math.PI * 2;
        const distance = (26 + Math.random() * 44) * power;
        particle.style.left = `${origin.x}px`;
        particle.style.top = `${origin.y}px`;
        particle.style.setProperty('--p-color', data.color);
        particle.style.setProperty('--p-size', `${4 + Math.round(Math.random() * 5)}px`);
        particle.style.setProperty('--p-x', `${Math.cos(angle) * distance}px`);
        particle.style.setProperty('--p-y', `${Math.sin(angle) * distance - 10}px`);
        particle.style.setProperty('--p-r', `${Math.round((Math.random() - 0.5) * 220)}deg`);
        particle.style.setProperty('--p-time', `${500 + Math.round(Math.random() * 260)}ms`);
        el.fxLayer.appendChild(particle);
        setTimeout(() => particle.remove(), 900);
    }
}

function spawnSpecialIcon(row, col, special) {
    const origin = stagePointForTile(row, col);
    const data = SPECIALS[special];
    if (!origin || !data) return;
    const img = document.createElement('img');
    img.src = data.icon;
    img.alt = '';
    img.className = 'fx-icon';
    img.style.left = `${origin.x}px`;
    img.style.top = `${origin.y}px`;
    el.fxLayer.appendChild(img);
    setTimeout(() => img.remove(), 700);
}

function setAvatarAction(action, duration = 0.82) {
    const avatar = state.avatar;
    avatar.action = action;
    avatar.actionTime = 0;
    avatar.actionDuration = duration;
}

function hasInitialMatchAt(board, row, col) {
    const kind = board[row][col]?.kind;
    if (!kind) return false;
    const horizontal = isActive(row, col - 1) && isActive(row, col - 2)
        && board[row][col - 1]?.kind === kind && board[row][col - 2]?.kind === kind;
    const vertical = isActive(row - 1, col) && isActive(row - 2, col)
        && board[row - 1]?.[col]?.kind === kind && board[row - 2]?.[col]?.kind === kind;
    return horizontal || vertical;
}

function buildBoard() {
    const board = Array.from({ length: BOARD_ROWS }, () => Array(BOARD_COLS).fill(null));
    for (let row = 0; row < BOARD_ROWS; row += 1) {
        for (let col = 0; col < BOARD_COLS; col += 1) {
            if (!isActive(row, col)) continue;
            let guard = 0;
            do {
                board[row][col] = createRandomTile();
                guard += 1;
            } while (hasInitialMatchAt(board, row, col) && guard < 36);
        }
    }
    return board;
}

function generatePlayableBoard() {
    let guard = 0;
    do {
        state.board = buildBoard();
        guard += 1;
    } while (!hasPossibleMove() && guard < 36);
}

function swapTiles(a, b) {
    const temp = state.board[a.row][a.col];
    state.board[a.row][a.col] = state.board[b.row][b.col];
    state.board[b.row][b.col] = temp;
}

function snapshotSpecialCount(type) {
    if (type === 'special') {
        return Object.values(state.specialsCreated).reduce((sum, value) => sum + value, 0);
    }
    return state.specialsCreated[type] || 0;
}

function createObjectives() {
    const difficulty = Math.min(8, state.missionIndex - 1);
    const kinds = shuffled(MINERAL_POOL).slice(0, 2);
    const objectives = kinds.map((kind, index) => ({
        id: `collect-${kind}-${state.missionIndex}`,
        type: 'collect',
        kind,
        title: item(kind).name,
        icon: item(kind).texture,
        target: 8 + difficulty + index * 2,
        current: 0
    }));

    const challenge = randomChoice(['score', 'special', 'bomb', 'cross', 'combo']);
    if (challenge === 'score') {
        objectives.push({
            id: `score-${state.missionIndex}`,
            type: 'score',
            title: 'Pontuação',
            icon: '/assets/item/experience_bottle.png',
            target: 2100 + difficulty * 260,
            baseline: state.score
        });
    }
    else if (challenge === 'combo') {
        objectives.push({
            id: `combo-${state.missionIndex}`,
            type: 'combo',
            title: 'Cascata',
            icon: '/assets/item/firework_rocket.png',
            target: 1,
            baseline: state.comboEvents
        });
    }
    else {
        const specialType = challenge === 'special' ? 'special' : challenge;
        objectives.push({
            id: `${specialType}-${state.missionIndex}`,
            type: specialType,
            title: specialType === 'bomb' ? 'TNT' : specialType === 'cross' ? 'Estrela do Nether' : 'Poderes',
            icon: specialType === 'bomb' ? SPECIALS.bomb.icon : specialType === 'cross' ? SPECIALS.cross.icon : SPECIALS.row.icon,
            target: specialType === 'special' ? 2 : 1,
            baseline: snapshotSpecialCount(specialType)
        });
    }
    return objectives;
}

function objectiveCurrent(objective) {
    if (objective.type === 'collect') return objective.current;
    if (objective.type === 'score') return Math.max(0, state.score - objective.baseline);
    if (objective.type === 'combo') return Math.max(0, state.comboEvents - objective.baseline);
    if (objective.type === 'special') return Math.max(0, snapshotSpecialCount('special') - objective.baseline);
    return Math.max(0, (state.specialsCreated[objective.type] || 0) - objective.baseline);
}

function objectiveComplete(objective) {
    return objectiveCurrent(objective) >= objective.target;
}

function completedObjectives() {
    return state.objectives.filter(objectiveComplete).length;
}

function allObjectivesComplete() {
    return completedObjectives() === state.objectives.length;
}

function renderStats() {
    el.movesValue.textContent = String(state.moves);
    el.scoreValue.textContent = String(state.score);
    el.comboValue.textContent = `x${Math.max(1, state.bestCombo)}`;
    el.missionLabel.textContent = `MISSÃO ${state.missionIndex}`;
    el.missionChip.textContent = `CRAFT BLAST • MISSÃO ${state.missionIndex}`;
}

function renderObjectives() {
    el.objectiveList.innerHTML = '';
    const completeCount = completedObjectives();
    el.stars.forEach((star, index) => star.classList.toggle('filled', index < completeCount));

    for (const objective of state.objectives) {
        const current = Math.min(objectiveCurrent(objective), objective.target);
        const remaining = Math.max(0, objective.target - current);
        const article = document.createElement('article');
        article.className = `objective-card${objectiveComplete(objective) ? ' complete' : ''}`;
        article.title = `${objective.title}: ${current}/${objective.target}`;
        article.innerHTML = `
            <img src="${objective.icon}" alt="${objective.title}">
            <strong>${objectiveComplete(objective) ? '✓' : remaining}</strong>
            <small>${objective.title}</small>
        `;
        el.objectiveList.appendChild(article);
    }
}

function renderBoard(matched = new Set()) {
    el.board.innerHTML = '';
    for (let row = 0; row < BOARD_ROWS; row += 1) {
        for (let col = 0; col < BOARD_COLS; col += 1) {
            if (!isActive(row, col)) continue;
            const tile = state.board[row][col];
            if (!tile) continue;
            const data = item(tile.kind);
            const key = posKey(row, col);
            const button = document.createElement('button');
            button.type = 'button';
            button.className = `tile${tile.special ? ' special' : ''}${matched.has(key) ? ' matched' : ''}${state.spawnedKeys.has(key) ? ' spawned' : ''}`;
            button.dataset.row = String(row);
            button.dataset.col = String(col);
            button.style.gridRow = String(row + 1);
            button.style.gridColumn = String(col + 1);
            if (state.selected?.row === row && state.selected?.col === col) button.classList.add('selected');
            button.innerHTML = `
                <span class="tile-inner">
                    <img class="tile-item" src="${data.texture}" alt="${data.name}">
                    ${tile.special ? `<img class="special-icon" src="${SPECIALS[tile.special].icon}" alt="${SPECIALS[tile.special].label}"><span class="special-tag">${SPECIALS[tile.special].tag}</span>` : ''}
                </span>
            `;
            el.board.appendChild(button);
        }
    }
    state.spawnedKeys.clear();
}

function renderAll() {
    renderStats();
    renderObjectives();
    renderBoosterCounts();
    renderBoard();
}

function findMatchData() {
    const matchedKeys = new Set();
    const rowRuns = [];
    const colRuns = [];

    const pushRun = (orientation, kind, cells) => {
        if (!kind || cells.length < 3) return;
        cells.forEach(cell => matchedKeys.add(posKey(cell.row, cell.col)));
        (orientation === 'row' ? rowRuns : colRuns).push({ orientation, kind, length: cells.length, cells: [...cells] });
    };

    for (let row = 0; row < BOARD_ROWS; row += 1) {
        let runKind = null;
        let cells = [];
        for (let col = 0; col <= BOARD_COLS; col += 1) {
            const kind = col < BOARD_COLS && isActive(row, col) ? state.board[row][col]?.kind : null;
            if (kind && kind === runKind) {
                cells.push({ row, col });
            }
            else {
                pushRun('row', runKind, cells);
                runKind = kind;
                cells = kind ? [{ row, col }] : [];
            }
        }
    }

    for (let col = 0; col < BOARD_COLS; col += 1) {
        let runKind = null;
        let cells = [];
        for (let row = 0; row <= BOARD_ROWS; row += 1) {
            const kind = row < BOARD_ROWS && isActive(row, col) ? state.board[row][col]?.kind : null;
            if (kind && kind === runKind) {
                cells.push({ row, col });
            }
            else {
                pushRun('col', runKind, cells);
                runKind = kind;
                cells = kind ? [{ row, col }] : [];
            }
        }
    }

    return { matchedKeys, rowRuns, colRuns };
}

function chooseAnchor(run, pivot) {
    return run.cells.find(cell => pivot && cell.row === pivot.row && cell.col === pivot.col)
        || run.cells[Math.floor(run.cells.length / 2)];
}

function decideSpecialCreates(matchData, pivot) {
    const creations = [];
    const addFromRun = run => {
        const anchor = chooseAnchor(run, pivot);
        if (run.length === 4) creations.push({ ...anchor, kind: run.kind, special: run.orientation === 'row' ? 'row' : 'col' });
        else if (run.length === 5) creations.push({ ...anchor, kind: run.kind, special: 'bomb' });
        else if (run.length >= 6) creations.push({ ...anchor, kind: run.kind, special: 'color' });
    };
    matchData.rowRuns.forEach(addFromRun);
    matchData.colRuns.forEach(addFromRun);

    const overlaps = new Map();
    for (const run of [...matchData.rowRuns, ...matchData.colRuns]) {
        for (const cell of run.cells) {
            const key = posKey(cell.row, cell.col);
            overlaps.set(key, (overlaps.get(key) || 0) + 1);
        }
    }
    for (const [key, count] of overlaps.entries()) {
        if (count < 2) continue;
        const cell = parseKey(key);
        const kind = state.board[cell.row][cell.col]?.kind;
        if (kind) creations.push({ ...cell, kind, special: 'cross' });
    }

    const priority = { row: 1, col: 1, bomb: 2, color: 3, cross: 4 };
    const dedup = new Map();
    for (const creation of creations) {
        const key = posKey(creation.row, creation.col);
        const previous = dedup.get(key);
        if (!previous || priority[creation.special] > priority[previous.special]) dedup.set(key, creation);
    }
    return [...dedup.values()];
}

function addSpecialEffect(row, col, set) {
    const tile = state.board[row]?.[col];
    if (!tile?.special) return;

    if (tile.special === 'row') {
        for (let c = 0; c < BOARD_COLS; c += 1) if (isActive(row, c)) set.add(posKey(row, c));
    }
    else if (tile.special === 'col') {
        for (let r = 0; r < BOARD_ROWS; r += 1) if (isActive(r, col)) set.add(posKey(r, col));
    }
    else if (tile.special === 'bomb') {
        for (let r = row - 1; r <= row + 1; r += 1) {
            for (let c = col - 1; c <= col + 1; c += 1) {
                if (isActive(r, c)) set.add(posKey(r, c));
            }
        }
    }
    else if (tile.special === 'cross') {
        for (let c = 0; c < BOARD_COLS; c += 1) if (isActive(row, c)) set.add(posKey(row, c));
        for (let r = 0; r < BOARD_ROWS; r += 1) if (isActive(r, col)) set.add(posKey(r, col));
    }
    else if (tile.special === 'color') {
        for (let r = 0; r < BOARD_ROWS; r += 1) {
            for (let c = 0; c < BOARD_COLS; c += 1) {
                if (isActive(r, c) && state.board[r][c]?.kind === tile.kind) set.add(posKey(r, c));
            }
        }
    }
}

function gatherClearSet(baseKeys) {
    const clear = new Set([...baseKeys].filter(key => {
        const { row, col } = parseKey(key);
        return isActive(row, col);
    }));
    const queue = [...clear];
    const visited = new Set();

    while (queue.length) {
        const key = queue.shift();
        if (visited.has(key)) continue;
        visited.add(key);
        const { row, col } = parseKey(key);
        const tile = state.board[row]?.[col];
        if (!tile?.special) continue;
        const previousSize = clear.size;
        addSpecialEffect(row, col, clear);
        if (clear.size > previousSize) {
            for (const candidate of clear) if (!visited.has(candidate)) queue.push(candidate);
        }
    }
    return clear;
}

function collapseBoard() {
    state.spawnedKeys.clear();
    for (let col = 0; col < BOARD_COLS; col += 1) {
        const activeRows = [];
        for (let row = 0; row < BOARD_ROWS; row += 1) if (isActive(row, col)) activeRows.push(row);
        const survivors = [];
        for (let i = activeRows.length - 1; i >= 0; i -= 1) {
            const tile = state.board[activeRows[i]][col];
            if (tile) survivors.push(tile);
        }
        for (let i = activeRows.length - 1, index = 0; i >= 0; i -= 1, index += 1) {
            const row = activeRows[i];
            if (survivors[index]) state.board[row][col] = survivors[index];
            else {
                state.board[row][col] = createRandomTile();
                state.spawnedKeys.add(posKey(row, col));
            }
        }
    }
}

function collectProgress(removals) {
    for (const objective of state.objectives) {
        if (objective.type === 'collect') objective.current += removals[objective.kind] || 0;
    }
}

function trackSpecials(creations) {
    for (const creation of creations) state.specialsCreated[creation.special] += 1;
}

async function advanceMission() {
    state.locked = true;
    state.missionsCompleted += 1;
    state.score += MISSION_SCORE_BONUS;
    state.moves = MAX_MOVES;
    const reward = grantMissionReward();
    renderStats();
    renderBoosterCounts();
    showMessage(`MISSÃO ${state.missionIndex} COMPLETA!`, 1100);
    playFx('special', { volume: 0.60, pitch: 1.25 });
    flashScreen();
    await wait(680);

    showMessage(`+${MISSION_SCORE_BONUS} PONTOS • ${rewardLabel(reward)}`, 1000);
    await wait(820);

    state.missionIndex += 1;
    state.objectives = createObjectives();
    state.bestCombo = Math.max(1, state.bestCombo);
    renderStats();
    renderObjectives();
    renderBoosterCounts();
    showMessage(`MOVIMENTOS RESTAURADOS`, 850);
    await wait(280);
    state.locked = false;
}

async function resolveBoard(initialPivot = null, initialSpecialKeys = []) {
    let chain = 0;
    let carry = new Set(initialSpecialKeys);
    let anyAction = false;

    while (true) {
        const matches = findMatchData();
        const base = new Set([...matches.matchedKeys, ...carry]);
        if (base.size === 0) break;

        anyAction = true;
        chain += 1;
        state.bestCombo = Math.max(state.bestCombo, chain);
        if (chain === 2) state.comboEvents += 1;

        const creations = matches.matchedKeys.size ? decideSpecialCreates(matches, initialPivot) : [];
        trackSpecials(creations);
        const protectedKeys = new Set(creations.map(create => posKey(create.row, create.col)));
        const clear = gatherClearSet(base);

        let specialTriggered = false;
        for (const key of clear) {
            const { row, col } = parseKey(key);
            if (state.board[row]?.[col]?.special) specialTriggered = true;
        }

        renderBoard(clear);
        for (const key of clear) {
            const { row, col } = parseKey(key);
            const tile = state.board[row]?.[col];
            if (tile) spawnPixels(row, col, tile.kind, specialTriggered ? 6 : 4, specialTriggered ? 1.25 : 1);
        }

        playFx(specialTriggered ? 'special' : 'match', {
            volume: specialTriggered ? 0.58 : 0.42,
            pitch: Math.min(1.35, 0.92 + chain * 0.08)
        });
        if (specialTriggered) {
            shakeBoard();
            if (chain >= 2) flashScreen();
        }
        await wait(240);

        const removals = {};
        let removedCount = 0;
        for (const key of clear) {
            if (protectedKeys.has(key)) continue;
            const { row, col } = parseKey(key);
            const tile = state.board[row]?.[col];
            if (!tile) continue;
            removals[tile.kind] = (removals[tile.kind] || 0) + 1;
            state.board[row][col] = null;
            removedCount += 1;
        }

        for (const creation of creations) {
            state.board[creation.row][creation.col] = { kind: creation.kind, special: creation.special };
            spawnSpecialIcon(creation.row, creation.col, creation.special);
        }

        collectProgress(removals);
        state.score += removedCount * SCORE_PER_TILE * chain;
        renderStats();
        renderObjectives();

        if (removedCount > 0) {
            if (chain >= 3) showMessage('MEGA BLAST!', 820);
            else if (chain === 2) showMessage('COMBO!', 650);
        }

        collapseBoard();
        carry = new Set();
        initialPivot = null;
        renderBoard();
        await wait(220);
    }

    if (anyAction && allObjectivesComplete()) {
        await advanceMission();
    }

    if (state.moves <= 0 && !state.gameOver) finishGame();
}

function hasPossibleMove() {
    for (let row = 0; row < BOARD_ROWS; row += 1) {
        for (let col = 0; col < BOARD_COLS; col += 1) {
            if (!isActive(row, col) || !state.board[row][col]) continue;
            const current = { row, col };
            const neighbors = [{ row: row + 1, col }, { row, col: col + 1 }];
            for (const neighbor of neighbors) {
                if (!isActive(neighbor.row, neighbor.col) || !state.board[neighbor.row][neighbor.col]) continue;
                swapTiles(current, neighbor);
                const valid = findMatchData().matchedKeys.size > 0;
                swapTiles(current, neighbor);
                if (valid) return true;
            }
        }
    }
    return false;
}

async function useSelectedBoosterOn(cell) {
    const booster = state.selectedBooster;
    if (!booster || booster === 'shuffle') return false;
    if ((state.specialInventory[booster] || 0) <= 0) return false;

    state.locked = true;
    state.specialInventory[booster] -= 1;
    state.selectedBooster = null;
    state.board[cell.row][cell.col].special = booster;
    renderBoosterCounts();
    renderBoard();
    spawnSpecialIcon(cell.row, cell.col, booster);
    playFx('special', { volume: 0.50, pitch: 1.18 });
    await wait(120);
    await resolveBoard(null, [posKey(cell.row, cell.col)]);
    state.locked = false;
    return true;
}

async function handleTileClick(event) {
    if (state.locked || state.gameOver) return;
    const button = event.target.closest('.tile');
    if (!button) return;

    const cell = { row: Number(button.dataset.row), col: Number(button.dataset.col) };
    const tile = state.board[cell.row][cell.col];
    playFx('click', { volume: 0.16, pitch: 1.04 });

    if (state.selectedBooster && state.selectedBooster !== 'shuffle') {
        await useSelectedBoosterOn(cell);
        return;
    }

    if (!state.selected) {
        state.selected = cell;
        renderBoard();
        return;
    }

    if (state.selected.row === cell.row && state.selected.col === cell.col) {
        state.selected = null;
        renderBoard();
        return;
    }

    if (!isAdjacent(state.selected, cell)) {
        if (tile?.special) {
            state.locked = true;
            state.selected = null;
            state.moves = Math.max(0, state.moves - 1);
            renderStats();
            await resolveBoard(null, [posKey(cell.row, cell.col)]);
            state.locked = false;
            renderBoard();
            return;
        }
        state.selected = cell;
        renderBoard();
        return;
    }

    state.locked = true;
    const first = { ...state.selected };
    const second = { ...cell };
    const firstTile = cloneTile(state.board[first.row][first.col]);
    const secondTile = cloneTile(state.board[second.row][second.col]);
    state.selected = null;

    swapTiles(first, second);
    playFx('swap', { volume: 0.22, pitch: 1.1 });
    renderBoard();

    const specialKeys = [];
    if (firstTile?.special) specialKeys.push(posKey(second.row, second.col));
    if (secondTile?.special) specialKeys.push(posKey(first.row, first.col));
    const validMove = findMatchData().matchedKeys.size > 0 || specialKeys.length > 0;

    if (!validMove) {
        await wait(165);
        swapTiles(first, second);
        renderBoard();
        showMessage('SEM MATCH', 520);
        state.locked = false;
        return;
    }

    state.moves = Math.max(0, state.moves - 1);
    renderStats();
    await resolveBoard(second, specialKeys);

    if (!state.gameOver && state.moves <= 0) {
        finishGame();
    }
    else if (!state.gameOver && !hasPossibleMove()) {
        showMessage('EMBARALHANDO...', 700);
        await wait(380);
        generatePlayableBoard();
        renderBoard();
    }
    state.locked = false;
}

async function useShuffleBooster() {
    if (state.locked || state.gameOver || state.specialInventory.shuffle <= 0) return;
    state.locked = true;
    state.specialInventory.shuffle -= 1;
    state.selectedBooster = null;
    renderBoosterCounts();
    playFx('special', { volume: 0.34, pitch: 1.1 });
    showMessage('EMBARALHANDO!', 600);
    await wait(260);
    generatePlayableBoard();
    renderBoard();
    state.locked = false;
}

function startGame() {
    state.score = 0;
    state.moves = MAX_MOVES;
    state.bestCombo = 1;
    state.missionIndex = 1;
    state.missionsCompleted = 0;
    state.selected = null;
    state.locked = false;
    state.gameOver = false;
    state.selectedBooster = null;
    state.specialInventory = { shuffle: 3, row: 0, bomb: 0, cross: 0, color: 0 };
    state.specialsCreated = { row: 0, col: 0, bomb: 0, cross: 0, color: 0 };
    state.comboEvents = 0;
    state.objectives = createObjectives();
    generatePlayableBoard();
    renderBoosterCounts();
    el.resultOverlay.classList.add('hidden');
    el.titleScreen.classList.remove('active');
    el.gameScreen.classList.add('active');
    renderAll();
    setAvatarAction('idle', 0);
    resizeAvatar();
}

function backToTitle() {
    state.gameOver = false;
    el.resultOverlay.classList.add('hidden');
    el.gameScreen.classList.remove('active');
    el.titleScreen.classList.add('active');
}

function finishGame() {
    state.gameOver = true;
    state.locked = false;
    el.finalScore.textContent = String(state.score);
    el.finalMissions.textContent = String(state.missionsCompleted);
    el.resultTitle.textContent = 'Fim dos movimentos';
    el.resultText.textContent = `Você concluiu ${state.missionsCompleted} missão${state.missionsCompleted === 1 ? '' : 'ões'} e manteve ${state.score} pontos na sequência.`;
    el.resultOverlay.classList.remove('hidden');
    playFx('click', { volume: 0.28, pitch: 0.74 });
}

/* Avatar bust / mascot */
async function setupAvatar() {
    const avatar = state.avatar;
    avatar.scene = new THREE.Scene();
    avatar.camera = new THREE.PerspectiveCamera(29, 1, 0.01, 20);
    avatar.camera.position.set(0, 1.08, 3.15);
    avatar.camera.lookAt(0, 1.12, 0);

    avatar.renderer = new THREE.WebGLRenderer({
        canvas: el.avatarCanvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance'
    });
    avatar.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    avatar.renderer.setClearColor(0x000000, 0);
    avatar.renderer.outputColorSpace = THREE.SRGBColorSpace;
    avatar.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    avatar.renderer.toneMappingExposure = 1.04;

    const hemi = new THREE.HemisphereLight(0xe8f1ff, 0x20304a, 2.25);
    avatar.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 3.1);
    key.position.set(3, 5, 4);
    avatar.scene.add(key);
    const fill = new THREE.DirectionalLight(0xffd7bd, 1.0);
    fill.position.set(-3, 2.5, 2.5);
    avatar.scene.add(fill);
    const rim = new THREE.DirectionalLight(0x8ad9ff, 0.72);
    rim.position.set(2, 3, -4);
    avatar.scene.add(rim);

    avatar.model = await createPlayerModel({
        name: 'craft-blast-mascot',
        scale: 1.36,
        castShadow: false,
        receiveShadow: false,
        watchSkinChanges: true
    });
    avatar.model.rotation.y = avatar.baseRotationY;
    avatar.model.position.set(0, -0.42, 0);
    avatar.scene.add(avatar.model);

    avatar.resizeObserver = new ResizeObserver(resizeAvatar);
    avatar.resizeObserver.observe(el.avatarCanvas);
    resizeAvatar();
    animateAvatar();
}

function resizeAvatar() {
    const avatar = state.avatar;
    if (!avatar.renderer || !avatar.camera || !el.avatarCanvas) return;
    const rect = el.avatarCanvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    avatar.renderer.setSize(width, height, false);
    avatar.camera.aspect = width / height;
    avatar.camera.updateProjectionMatrix();
}

function applyIdlePose(parts, rig, time) {
    rig.position.set(0, 0, 0);
    rig.rotation.set(0, Math.sin(time * 0.85) * 0.014, 0);

    // One calm mascot pose only: arms resting near the waist.
    parts.body.rotation.y = Math.sin(time * 0.75) * 0.018;
    parts.head.rotation.y = Math.sin(time * 0.55) * 0.045;
    parts.head.rotation.x = Math.sin(time * 0.48) * 0.018;

    parts.rightArm.rotation.x = -0.12;
    parts.leftArm.rotation.x = -0.12;
    parts.rightArm.rotation.z = 0.42;
    parts.leftArm.rotation.z = -0.42;
    parts.rightArm.rotation.y = -0.12;
    parts.leftArm.rotation.y = 0.12;
}

function applyClapPose(parts, rig, time) {
    // No jumping: all movement is upper-body only.
    rig.position.set(0, 0, 0);
    rig.rotation.set(0, Math.sin(time * 5.2) * 0.018, 0);
    const clap = (Math.sin(time * 17.5) + 1) / 2;
    const z = 0.24 + clap * 0.55;
    const x = -0.92 - clap * 0.12;
    parts.rightArm.rotation.x = x;
    parts.leftArm.rotation.x = x;
    parts.rightArm.rotation.z = -z;
    parts.leftArm.rotation.z = z;
    parts.rightArm.rotation.y = -0.16;
    parts.leftArm.rotation.y = 0.16;
    parts.body.rotation.y = Math.sin(time * 6) * 0.035;
    parts.head.rotation.y = Math.sin(time * 7) * 0.04;
    parts.head.rotation.x = -0.025;
}

function animateAvatar() {
    const avatar = state.avatar;
    let last = performance.now();

    const tick = now => {
        const delta = Math.min((now - last) / 1000, 0.05);
        last = now;
        avatar.elapsed += delta;
        avatar.actionTime += delta;

        if (avatar.model) {
            updatePlayerModel(avatar.model, {
                delta,
                time: avatar.elapsed,
                moving: false,
                sprinting: false,
                crouching: false,
                grounded: true,
                lookPitch: 0,
                lookYaw: 0
            });

            const parts = getPlayerModelParts(avatar.model);
            const rig = avatar.model.userData?.rig;
            if (parts && rig) {
                resetPlayerModelPose(avatar.model);
                applyIdlePose(parts, rig, avatar.elapsed);
                rig.position.y = 0;
            }

            avatar.model.position.set(0, -0.60, 0);
            avatar.model.rotation.y += (avatar.baseRotationY - avatar.model.rotation.y) * 0.09;
        }

        if (avatar.action !== 'idle' && avatar.actionDuration > 0 && avatar.actionTime >= avatar.actionDuration) {
            avatar.action = 'idle';
            avatar.actionTime = 0;
            avatar.actionDuration = 0;
        }

        avatar.renderer?.render(avatar.scene, avatar.camera);
        avatar.frame = requestAnimationFrame(tick);
    };

    cancelAnimationFrame(avatar.frame);
    avatar.frame = requestAnimationFrame(tick);
}

function destroyAvatar() {
    const avatar = state.avatar;
    cancelAnimationFrame(avatar.frame);
    avatar.resizeObserver?.disconnect();
    if (avatar.model) disposePlayerModel(avatar.model);
    avatar.renderer?.dispose();
}

el.startButton.addEventListener('click', () => {
    playFx('click', { volume: 0.24 });
    startGame();
    syncBgm();
});
el.rulesButton.addEventListener('click', () => {
    playFx('click', { volume: 0.20 });
    el.rulesStrip.classList.toggle('open');
    el.rulesStrip.setAttribute('aria-hidden', el.rulesStrip.classList.contains('open') ? 'false' : 'true');
});
el.board.addEventListener('click', handleTileClick);
el.restartButton.addEventListener('click', startGame);
el.playAgainButton.addEventListener('click', startGame);
el.backTitleButton.addEventListener('click', backToTitle);
el.boosterButtons.forEach(button => {
    button.addEventListener('click', async () => {
        const booster = button.dataset.booster;
        if (!booster || (state.specialInventory[booster] || 0) <= 0 || state.locked || state.gameOver) return;
        playFx('click', { volume: 0.20 });
        if (booster === 'shuffle') {
            await useShuffleBooster();
            return;
        }
        state.selectedBooster = state.selectedBooster === booster ? null : booster;
        renderBoosterCounts();
        showMessage(state.selectedBooster ? `SELECIONE UMA PEÇA PARA USAR ${rewardLabel(booster).toUpperCase()}` : 'ESPECIAL CANCELADO', 760);
    });
});
el.soundButton.addEventListener('click', () => {
    state.audioEnabled = !state.audioEnabled;
    el.soundButton.classList.toggle('muted', !state.audioEnabled);
    el.soundButton.textContent = state.audioEnabled ? '♪' : '×';
    el.soundButton.setAttribute('aria-label', state.audioEnabled ? 'Som ligado' : 'Som desligado');
    syncBgm();
    if (state.audioEnabled) playFx('click', { volume: 0.18 });
});
el.helpButton?.addEventListener('click', () => {
    playFx('click', { volume: 0.18 });
    showTutorial(true);
});
el.tutorialCloseButton?.addEventListener('click', () => showTutorial(false));
el.tutorialOverlay?.addEventListener('click', event => {
    if (event.target === el.tutorialOverlay) showTutorial(false);
});

document.addEventListener('keydown', event => {
    if (event.key === 'Escape') showTutorial(false);
});

window.addEventListener('beforeunload', destroyAvatar);
window.addEventListener('resize', resizeAvatar);

setupMedia();
setupAvatar();
