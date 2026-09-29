import {
    listWorldSaves,
    setActiveWorld,
    deleteWorldSave,
    importLegacyWorldIfNeeded
} from '../game/world/world_saves.js';

const MULTIPLAYER_SESSION_KEY = 'projectMinecraft.multiplayerSession';
const MULTIPLAYER_SERVER_KEY = 'projectMinecraft.multiplayerServerUrl';
const PROTOCOL_VERSION = 'pm-mp-3';

const screens = {
    mode: document.getElementById('mode-screen'),
    singleplayer: document.getElementById('singleplayer-screen'),
    multiplayer: document.getElementById('multiplayer-screen')
};

const pageTitle = document.getElementById('page-title');
const backButton = document.getElementById('back-button');
const singleplayerCard = document.getElementById('singleplayer-card');
const multiplayerCard = document.getElementById('multiplayer-card');
const hostChoice = document.getElementById('host-choice');
const joinChoice = document.getElementById('join-choice');
const multiplayerChoice = document.getElementById('multiplayer-choice');
const hostPane = document.getElementById('host-pane');
const joinPane = document.getElementById('join-pane');
const singleWorldList = document.getElementById('single-world-list');
const hostWorldList = document.getElementById('host-world-list');
const singleSaveCount = document.getElementById('single-save-count');
const newSingleWorld = document.getElementById('new-single-world');
const newHostWorld = document.getElementById('new-host-world');
const roomCodeInput = document.getElementById('room-code');
const joinRoomButton = document.getElementById('join-room-button');
const joinStatus = document.getElementById('join-status');
const lanList = document.getElementById('lan-list');
const refreshLanButton = document.getElementById('refresh-lan');
const toast = document.getElementById('sandbox-toast');
const toastTitle = document.getElementById('toast-title');
const toastMessage = document.getElementById('toast-message');

let currentScreen = 'mode';
let currentMultiplayerPane = 'choice';
let toastTimer = null;
let discoveredRooms = [];
let roomRefreshTimer = null;

function navigateWithLoader(url, title = 'CARREGANDO') {
    if (window.ProjectMinecraftLoader?.navigate) {
        window.ProjectMinecraftLoader.navigate(url, {
            title,
            subtitle: 'PROJECT MINECRAFT',
            delay: 500
        });
        return;
    }
    window.location.href = url;
}

function showToast(title, message) {
    if (!toast) return;
    toastTitle.textContent = title;
    toastMessage.textContent = message;
    toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('visible'), 2600);
}

function setScreen(name) {
    currentScreen = name;
    for (const [key, element] of Object.entries(screens)) {
        element?.classList.toggle('active', key === name);
    }

    if (name === 'mode') pageTitle.textContent = 'SANDBOX';
    if (name === 'singleplayer') pageTitle.textContent = 'SINGLEPLAYER';
    if (name === 'multiplayer') pageTitle.textContent = 'MULTIPLAYER';
}

function setMultiplayerPane(name) {
    currentMultiplayerPane = name;
    multiplayerChoice.style.display = name === 'choice' ? '' : 'none';
    hostPane.classList.toggle('active', name === 'host');
    joinPane.classList.toggle('active', name === 'join');

    clearInterval(roomRefreshTimer);
    roomRefreshTimer = null;

    if (name === 'join') {
        refreshLanRooms();
        roomRefreshTimer = setInterval(() => {
            if (currentScreen === 'multiplayer' && currentMultiplayerPane === 'join') {
                refreshLanRooms({ silent: true });
            }
        }, 8000);
    }
}

function formatDate(timestamp) {
    if (!timestamp) return 'NUNCA JOGADO';
    try {
        return new Intl.DateTimeFormat('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        }).format(new Date(timestamp));
    }
    catch {
        return 'SAVE LOCAL';
    }
}

function worldRow(world, actionLabel, onAction, allowDelete = false) {
    const row = document.createElement('article');
    row.className = 'world-row';

    const thumb = document.createElement('div');
    thumb.className = 'world-thumb';

    const main = document.createElement('div');
    main.className = 'world-main';
    const name = document.createElement('strong');
    name.textContent = world.worldName || 'Novo Mundo';
    const meta = document.createElement('div');
    meta.className = 'world-meta';
    const values = [
        String(world.gameMode || 'survival').toUpperCase(),
        world.worldType === 'superflat' ? 'SUPERPLANO' : 'NORMAL',
        `SEED ${String(world.seed || '').slice(0, 14)}`,
        formatDate(world.lastPlayedAt || world.updatedAt)
    ];
    for (const value of values) {
        const span = document.createElement('span');
        span.textContent = value;
        meta.appendChild(span);
    }
    main.append(name, meta);

    const actions = document.createElement('div');
    actions.className = 'world-actions';
    const play = document.createElement('button');
    play.className = 'world-button primary';
    play.type = 'button';
    play.textContent = actionLabel;
    play.addEventListener('click', event => {
        event.stopPropagation();
        onAction(world);
    });
    actions.appendChild(play);

    if (allowDelete) {
        const remove = document.createElement('button');
        remove.className = 'world-button danger';
        remove.type = 'button';
        remove.textContent = 'EXCLUIR';
        remove.addEventListener('click', event => {
            event.stopPropagation();
            if (!window.confirm(`Excluir o mundo “${world.worldName}”? Esta ação não pode ser desfeita.`)) return;
            deleteWorldSave(world.id);
            renderWorlds();
            showToast('SAVE EXCLUÍDO', `${world.worldName} foi removido.`);
        });
        actions.appendChild(remove);
    }

    row.append(thumb, main, actions);
    row.addEventListener('dblclick', () => onAction(world));
    return row;
}

function emptyState(title, message) {
    const element = document.createElement('div');
    element.className = 'empty-state';
    const strong = document.createElement('strong');
    strong.textContent = title;
    const span = document.createElement('span');
    span.textContent = message;
    element.append(strong, span);
    return element;
}

function launchSingleplayer(world) {
    setActiveWorld(world.id);
    sessionStorage.removeItem(MULTIPLAYER_SESSION_KEY);
    navigateWithLoader(`../game/game.html?world=${encodeURIComponent(world.id)}`, 'CARREGANDO MUNDO');
}

async function launchHost(world) {
    try {
        await fetchRooms();
    }
    catch {
        showToast(
            'SERVIDOR MULTIPLAYER OFFLINE',
            'Inicie o projeto pelo comando de desenvolvimento para abrir o servidor da partida.'
        );
        return;
    }

    setActiveWorld(world.id);
    sessionStorage.setItem(MULTIPLAYER_SESSION_KEY, JSON.stringify({
        mode: 'host',
        worldId: world.id,
        createdAt: Date.now(),
        protocol: PROTOCOL_VERSION
    }));
    navigateWithLoader(`../game/game.html?world=${encodeURIComponent(world.id)}&multiplayer=host`, 'CRIANDO PARTIDA');
}

function renderWorlds() {
    importLegacyWorldIfNeeded();
    const worlds = listWorldSaves();
    singleSaveCount.textContent = String(worlds.length);

    singleWorldList.replaceChildren();
    hostWorldList.replaceChildren();

    if (!worlds.length) {
        singleWorldList.appendChild(emptyState('NENHUM MUNDO SALVO', 'Crie seu primeiro mundo Sandbox. Ele aparecerá aqui automaticamente.'));
        hostWorldList.appendChild(emptyState('NENHUM MUNDO PARA HOSPEDAR', 'Crie um mundo novo para iniciar uma partida multiplayer.'));
        return;
    }

    for (const world of worlds) {
        singleWorldList.appendChild(worldRow(world, 'JOGAR', launchSingleplayer, true));
        hostWorldList.appendChild(worldRow(world, 'HOSPEDAR', launchHost, false));
    }
}

function getServerBaseUrl() {
    const stored = localStorage.getItem(MULTIPLAYER_SERVER_KEY)?.trim() || '';
    const pageIsLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname);
    const storedIsLocal = /^(?:wss?|https?):\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::|\/|$)/i.test(stored);
    const configured = (!pageIsLocal && storedIsLocal ? '' : stored)
        || import.meta.env.VITE_MULTIPLAYER_SERVER_URL?.trim()
        || '';

    if (configured) {
        const httpUrl = configured
            .replace(/^ws:/i, location.protocol === 'https:' ? 'https:' : 'http:')
            .replace(/^wss:/i, 'https:')
            .replace(/\/$/, '');

        // Se a variável apontar para a Function WebSocket da Vercel, o diretório
        // de salas vive ao lado dela em /api/rooms.
        if (/\/api\/multiplayer-ws$/i.test(httpUrl)) {
            return httpUrl.replace(/\/multiplayer-ws$/i, '');
        }

        // Relays dedicados antigos continuam expondo /rooms na raiz.
        return httpUrl;
    }

    // Em desenvolvimento o Vite faz proxy de /api/rooms para :8787.
    // Em produção esta mesma URL é uma Vercel Function.
    return `${location.origin}/api`;
}

async function fetchRooms() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
        const startedAt = performance.now();
        const response = await fetch(`${getServerBaseUrl()}/rooms`, {
            cache: 'no-store',
            signal: controller.signal
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();
        const directoryPing = Math.max(1, Math.round(performance.now() - startedAt));
        return Array.isArray(payload.rooms)
            ? payload.rooms.map(room => ({ ...room, directoryPing }))
            : [];
    }
    finally {
        clearTimeout(timeout);
    }
}

function renderLanRooms(rooms) {
    lanList.replaceChildren();
    discoveredRooms = rooms;

    if (!rooms.length) {
        lanList.appendChild(emptyState('NENHUMA PARTIDA ONLINE', 'Crie uma sala multiplayer ou peça o código de uma partida ativa.'));
        return;
    }

    for (const room of rooms) {
        const code = normalizeRoomCode(room.code);
        const row = document.createElement('article');
        row.className = 'lan-row';
        row.tabIndex = 0;
        row.setAttribute('role', 'button');
        row.setAttribute('aria-label', `Entrar em ${room.worldName || 'Mundo Multiplayer'}, sala ${code}`);

        const copy = document.createElement('div');
        copy.className = 'lan-room-copy';

        const title = document.createElement('strong');
        title.textContent = room.worldName || 'Mundo Multiplayer';

        const codeLine = document.createElement('span');
        codeLine.className = 'lan-room-code';
        codeLine.textContent = code || String(room.code || '').toUpperCase();

        const meta = document.createElement('span');
        meta.className = 'lan-room-meta';
        const hostName = room.hostName ? `HOST ${room.hostName} • ` : '';
        meta.textContent = `${hostName}${room.players || 0} JOGADORES • ${room.directoryPing || 0} ms • ${room.version || PROTOCOL_VERSION}`;

        copy.append(title, codeLine, meta);

        const actions = document.createElement('div');
        actions.className = 'lan-actions';

        const badge = document.createElement('span');
        badge.className = 'lan-badge';
        badge.textContent = room.lan ? 'LOCAL' : 'ONLINE';

        const enter = document.createElement('button');
        enter.type = 'button';
        enter.className = 'lan-enter';
        enter.textContent = 'ENTRAR';
        enter.addEventListener('click', event => {
            event.stopPropagation();
            roomCodeInput.value = code;
            joinRoom(code);
        });

        actions.append(badge, enter);
        row.append(copy, actions);

        const enterRoom = () => {
            roomCodeInput.value = code;
            joinRoom(code);
        };
        row.addEventListener('click', enterRoom);
        row.addEventListener('keydown', event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            enterRoom();
        });

        lanList.appendChild(row);
    }
}

async function refreshLanRooms({ silent = false } = {}) {
    if (!silent) joinStatus.textContent = 'PROCURANDO PARTIDAS ONLINE...';
    try {
        const rooms = await fetchRooms();
        renderLanRooms(rooms);
        if (!silent) {
            joinStatus.textContent = rooms.length
                ? `${rooms.length} PARTIDA(S) ONLINE ENCONTRADA(S)`
                : 'SERVIDOR ONLINE • NENHUMA SALA ATIVA';
        }
    }
    catch {
        if (!silent || !discoveredRooms.length) renderLanRooms([]);
        if (!silent) joinStatus.textContent = 'SERVIDOR MULTIPLAYER OFFLINE';
    }
}

function normalizeRoomCode(value) {
    const clean = String(value || '')
        .toUpperCase()
        .replace(/\s+/g, '')
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 7);
    return clean.length > 3 ? `${clean.slice(0, 3)}-${clean.slice(3)}` : clean;
}

async function joinRoom(codeValue) {
    const code = normalizeRoomCode(codeValue);
    roomCodeInput.value = code;
    if (!/^[A-Z0-9]{3}-[A-Z0-9]{3,4}$/.test(code)) {
        showToast('CÓDIGO INVÁLIDO', 'Digite um código no formato TRV-J89K.');
        return;
    }

    joinRoomButton.disabled = true;
    joinStatus.textContent = 'LOCALIZANDO SALA...';

    try {
        let rooms = discoveredRooms;
        let room = rooms.find(entry => String(entry.code).toUpperCase() === code);

        if (!room) {
            rooms = await fetchRooms();
            discoveredRooms = rooms;
            room = rooms.find(entry => String(entry.code).toUpperCase() === code);
        }

        if (!room) throw new Error('ROOM_NOT_FOUND');
        if (room.version && room.version !== PROTOCOL_VERSION) throw new Error('VERSION_MISMATCH');

        sessionStorage.setItem(MULTIPLAYER_SESSION_KEY, JSON.stringify({
            mode: 'join',
            code,
            room,
            createdAt: Date.now(),
            protocol: PROTOCOL_VERSION
        }));

        const params = new URLSearchParams({
            multiplayer: 'join',
            room: code,
            seed: String(room.world?.seed || room.seed || 'default'),
            mode: room.world?.gameMode === 'creative' ? 'creative' : 'survival',
            cheats: room.world?.cheatsEnabled ? '1' : '0',
            worldType: room.world?.worldType === 'superflat' ? 'superflat' : 'normal'
        });

        navigateWithLoader(`../game/game.html?${params.toString()}`, 'ENTRANDO NA PARTIDA');
    }
    catch (error) {
        joinStatus.textContent = error.message === 'VERSION_MISMATCH' ? 'VERSÃO INCOMPATÍVEL' : 'SALA NÃO ENCONTRADA';
        showToast('MULTIPLAYER', error.message === 'VERSION_MISMATCH' ? 'A sala usa outra versão do multiplayer.' : 'Não foi possível encontrar essa sala.');
        joinRoomButton.disabled = false;
    }
}

singleplayerCard.addEventListener('click', () => setScreen('singleplayer'));
multiplayerCard.addEventListener('click', () => {
    setScreen('multiplayer');
    setMultiplayerPane('choice');
});
hostChoice.addEventListener('click', () => setMultiplayerPane('host'));
joinChoice.addEventListener('click', () => setMultiplayerPane('join'));
newSingleWorld.addEventListener('click', () => navigateWithLoader('../create_world/index.html?scope=single', 'CRIANDO NOVO MUNDO'));
newHostWorld.addEventListener('click', () => navigateWithLoader('../create_world/index.html?scope=multi', 'CRIANDO MUNDO MULTIPLAYER'));
joinRoomButton.addEventListener('click', () => joinRoom(roomCodeInput.value));
refreshLanButton.addEventListener('click', refreshLanRooms);
roomCodeInput.addEventListener('input', () => { roomCodeInput.value = normalizeRoomCode(roomCodeInput.value); });
roomCodeInput.addEventListener('keydown', event => { if (event.key === 'Enter') joinRoom(roomCodeInput.value); });

backButton.addEventListener('click', () => {
    if (currentScreen === 'multiplayer' && currentMultiplayerPane !== 'choice') {
        setMultiplayerPane('choice');
        return;
    }
    if (currentScreen !== 'mode') {
        clearInterval(roomRefreshTimer);
        roomRefreshTimer = null;
        setScreen('mode');
        return;
    }
    navigateWithLoader('../menu/index.html', 'VOLTANDO AO MENU');
});

document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    backButton.click();
});

renderWorlds();

const initialScreen = new URLSearchParams(window.location.search).get('screen');
if (initialScreen === 'single') {
    setScreen('singleplayer');
}
else if (initialScreen === 'multiplayer') {
    setScreen('multiplayer');
    setMultiplayerPane('choice');
}
else {
    setScreen('mode');
}
