import * as THREE from 'three';

import {
    createPlayerModel,
    disposePlayerModel,
    setPlayerModelSkin,
    setPlayerModelDamageTint
} from '../player/player_model.js';

import {
    getSavedPlayerSkin
} from '../player/player_skin.js';

import {
    createPlayerAnimationController
} from '../player/player_animation.js';

import {
    createHeldItemSystem
} from '../player/held_item.js';

import { createArmorVisualSystem } from '../player/armor_visuals.js';
import {
    getArmorStats,
    mitigateArmorDamage,
    normalizeEquipment
} from '../player/armor_definitions.js';
import { applyPlayerDamage, applyPlayerKnockback } from '../player/player.js';
import {
    computeAttackDamage,
    getCombatAttack,
    getWeaponProfile,
    isCombatAnimation
} from '../combat/combat_definitions.js';

import {
    serializeWorldEdits,
    deserializeWorldEdits
} from '../world/world_saves.js';

import {
    getWorldTime,
    setWorldTime,
    getWeather,
    setWeather
} from '../world/lighting.js';

import {
    isBlockLiquid
} from '../blocks/block_properties.js';

const MULTIPLAYER_SESSION_KEY = 'projectMinecraft.multiplayerSession';
const MULTIPLAYER_SERVER_KEY = 'projectMinecraft.multiplayerServerUrl';
const CLIENT_ID_KEY = 'projectMinecraft.multiplayerClientId';
const PROTOCOL_VERSION = 'pm-mp-3';
const PLAYER_STATE_INTERVAL = 0.1;
const ENVIRONMENT_SYNC_INTERVAL = 4;
const LATENCY_INTERVAL = 3;
const RECONNECT_LIMIT = 10;

function safeParse(value, fallback = null) {
    try { return value ? JSON.parse(value) : fallback; }
    catch { return fallback; }
}

function randomId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return `client-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function getClientId() {
    let id = sessionStorage.getItem(CLIENT_ID_KEY);
    if (!id) {
        id = randomId();
        sessionStorage.setItem(CLIENT_ID_KEY, id);
    }
    return id;
}

function getPlayerName() {
    const keys = [
        'projectMinecraft.playerUsername',
        'project-minecraft-player-username',
        'minecraft.playerUsername',
        'playerUsername'
    ];
    for (const key of keys) {
        const value = localStorage.getItem(key)?.trim();
        if (value) return value.slice(0, 24);
    }
    return 'Player';
}

function getServerWebSocketUrl() {
    const stored = localStorage.getItem(MULTIPLAYER_SERVER_KEY)?.trim() || '';
    const pageIsLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname);
    const storedIsLocal = /^(?:wss?|https?):\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::|\/|$)/i.test(stored);
    let configured = (!pageIsLocal && storedIsLocal ? '' : stored)
        || import.meta.env.VITE_MULTIPLAYER_SERVER_URL?.trim()
        || '';

    if (configured) {
        configured = configured.replace(/\/$/, '');

        // Uma página HTTPS não pode abrir ws:// por mixed content.
        if (location.protocol === 'https:') {
            configured = configured
                .replace(/^ws:/i, 'wss:')
                .replace(/^http:/i, 'wss:')
                .replace(/^https:/i, 'wss:');
        }
        else {
            configured = configured
                .replace(/^https:/i, 'wss:')
                .replace(/^http:/i, 'ws:');
        }

        return configured;
    }

    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${location.host}/api/multiplayer-ws`;
}

function updateNameSprite(sprite, name, health = 20, maxHealth = 20) {
    const canvas = sprite?.userData?.nameCanvas;
    const texture = sprite?.userData?.nameTexture;
    if (!canvas || !texture) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const safeMax = Math.max(1, Number(maxHealth) || 20);
    const safeHealth = THREE.MathUtils.clamp(Number(health) || 0, 0, safeMax);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.fillRect(8, 8, canvas.width - 16, canvas.height - 16);
    ctx.strokeStyle = 'rgba(255,255,255,0.20)';
    ctx.lineWidth = 2;
    ctx.strokeRect(9, 9, canvas.width - 18, canvas.height - 18);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '30px Minecraftia, monospace';
    ctx.fillText(String(name || 'Player').slice(0, 24), canvas.width / 2, 42);

    ctx.font = '22px Minecraftia, monospace';
    ctx.fillStyle = safeHealth <= safeMax * 0.3 ? '#ff6b6b' : '#f5f5f5';
    ctx.fillText(`${Math.ceil(safeHealth)}/${Math.ceil(safeMax)} ❤`, canvas.width / 2, 88);

    texture.needsUpdate = true;
}

function createNameSprite(name, health = 20, maxHealth = 20) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.NearestFilter;
    texture.magFilter = THREE.NearestFilter;

    const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: true,
        depthWrite: false
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.set(0, 2.28, 0);
    sprite.scale.set(2.75, 0.69, 1);
    sprite.userData.nameTexture = texture;
    sprite.userData.nameCanvas = canvas;
    sprite.userData.updateTag = (nextName, nextHealth, nextMaxHealth) => {
        updateNameSprite(sprite, nextName, nextHealth, nextMaxHealth);
    };

    updateNameSprite(sprite, name, health, maxHealth);
    return sprite;
}

function normalizePlayerState(state) {
    if (!state || typeof state !== 'object') return null;
    const p = state.position || {};
    const r = state.rotation || {};
    const motion = state.motion && typeof state.motion === 'object'
        ? state.motion
        : {};
    if (![p.x, p.y, p.z].every(Number.isFinite)) return null;

    const yaw = Number.isFinite(r.y) ? r.y : 0;
    const bodyYawProvided = Number.isFinite(r.bodyY) || Number.isFinite(motion.bodyYaw);
    const bodyYaw = Number.isFinite(r.bodyY)
        ? r.bodyY
        : (Number.isFinite(motion.bodyYaw) ? motion.bodyYaw : yaw);
    const headYawProvided = Number.isFinite(r.headY) || Number.isFinite(motion.headYaw);
    const headYaw = Number.isFinite(r.headY)
        ? r.headY
        : (Number.isFinite(motion.headYaw) ? motion.headYaw : 0);
    const directionProvided = Number.isFinite(motion.forward) || Number.isFinite(motion.strafe);

    return {
        position: new THREE.Vector3(p.x, p.y, p.z),
        yaw,
        pitch: Number.isFinite(r.x) ? r.x : 0,
        bodyYaw,
        bodyYawProvided,
        headYaw,
        headYawProvided,
        health: Number.isFinite(Number(state.health)) ? Math.max(0, Number(state.health)) : 20,
        maxHealth: Number.isFinite(Number(state.maxHealth)) ? Math.max(1, Number(state.maxHealth)) : 20,
        dead: Boolean(state.dead),
        skin: typeof state.skin === 'string' && state.skin ? state.skin : null,
        heldItem: typeof state.heldItem === 'string' && state.heldItem ? state.heldItem : null,
        equipment: normalizeEquipment(state.equipment),
        motion: {
            moving: Boolean(motion.moving),
            sprinting: Boolean(motion.sprinting),
            crouching: Boolean(motion.crouching),
            grounded: motion.grounded !== false,
            swimming: Boolean(motion.swimming),
            gliding: Boolean(motion.gliding),
            underwater: Boolean(motion.underwater),
            velocityY: Number(motion.velocityY) || 0,
            velocityX: Number(motion.velocityX) || 0,
            velocityZ: Number(motion.velocityZ) || 0,
            moveSpeed: Math.max(0, Number(motion.moveSpeed) || 0),
            rawSpeed: Math.max(0, Number(motion.rawSpeed) || 0),
            forward: Number(motion.forward) || 0,
            strafe: Number(motion.strafe) || 0,
            directionProvided,
            action: ['mine', 'attack', 'place'].includes(motion.action)
                ? motion.action
                : null,
            actionSequence: Number.isFinite(motion.actionSequence)
                ? Number(motion.actionSequence)
                : null,
            actionAge: Math.max(0, Number(motion.actionAge) || 0),
            combatAction: isCombatAnimation(motion.combatAction)
                ? motion.combatAction
                : null
        }
    };
}

function normalizeAngle(angle) {
    return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function lerpAngle(current, target, amount) {
    return current + normalizeAngle(target - current) * amount;
}

function createUi() {
    const root = document.createElement('div');
    root.id = 'pm-multiplayer-ui';
    root.innerHTML = `
        <div class="pm-room-toast" id="pm-room-toast">
            <span>MULTIPLAYER</span>
            <strong id="pm-room-toast-code">CRIANDO SALA...</strong>
        </div>
        <div class="pm-chat" id="pm-chat">
            <div class="pm-chat-log" id="pm-chat-log"></div>
            <form class="pm-chat-form" id="pm-chat-form">
                <span>&gt;</span>
                <input id="pm-chat-input" maxlength="180" autocomplete="off" spellcheck="false" aria-label="Chat do jogo">
            </form>
        </div>
        <div class="pm-player-list" id="pm-player-list" aria-hidden="true">
            <div class="pm-player-list-header"><span>PROJECT MINECRAFT</span><strong id="pm-player-list-code">MULTIPLAYER</strong></div>
            <div class="pm-player-list-body" id="pm-player-list-body"></div>
        </div>
        <div class="pm-network-modal" id="pm-network-modal" aria-hidden="true">
            <div class="pm-network-modal-card">
                <span class="pm-eyebrow">MULTIPLAYER</span>
                <h2 id="pm-network-modal-title">CONEXÃO PERDIDA</h2>
                <p id="pm-network-modal-message">Não foi possível manter a conexão com a partida.</p>
                <button id="pm-network-modal-button" type="button">VOLTAR AO SANDBOX</button>
            </div>
        </div>
    `;
    document.body.appendChild(root);

    return {
        root,
        roomToast: root.querySelector('#pm-room-toast'),
        roomToastCode: root.querySelector('#pm-room-toast-code'),
        chat: root.querySelector('#pm-chat'),
        chatLog: root.querySelector('#pm-chat-log'),
        chatForm: root.querySelector('#pm-chat-form'),
        chatInput: root.querySelector('#pm-chat-input'),
        playerList: root.querySelector('#pm-player-list'),
        playerListCode: root.querySelector('#pm-player-list-code'),
        playerListBody: root.querySelector('#pm-player-list-body'),
        modal: root.querySelector('#pm-network-modal'),
        modalTitle: root.querySelector('#pm-network-modal-title'),
        modalMessage: root.querySelector('#pm-network-modal-message'),
        modalButton: root.querySelector('#pm-network-modal-button')
    };
}

export function getMultiplayerLaunchSession() {
    return safeParse(sessionStorage.getItem(MULTIPLAYER_SESSION_KEY), null);
}

export function isMultiplayerLaunch() {
    const session = getMultiplayerLaunchSession();
    return session?.mode === 'host' || session?.mode === 'join';
}

export function getJoinWorldConfiguration() {
    const session = getMultiplayerLaunchSession();
    if (session?.mode !== 'join') return null;
    const world = session.room?.world || session.room || null;
    if (!world?.seed) return null;
    return {
        worldName: world.worldName || 'Mundo Multiplayer',
        seed: String(world.seed),
        gameMode: world.gameMode === 'creative' ? 'creative' : 'survival',
        worldType: world.worldType === 'superflat' ? 'superflat' : 'normal',
        cheatsEnabled: Boolean(world.cheatsEnabled)
    };
}

export function setupMultiplayer({
    scene,
    player,
    renderer,
    blockSystem,
    lighting,
    world,
    onWorldDirty = null,
    getPlayerMotion = null,
    getLookPitch = null
} = {}) {
    const launch = getMultiplayerLaunchSession();
    if (!launch || (launch.mode !== 'host' && launch.mode !== 'join')) {
        return null;
    }

    const ui = createUi();
    const clientId = getClientId();
    const playerName = getPlayerName();
    const playerSkin = getSavedPlayerSkin();
    const remotePlayers = new Map();
    const remotePlayerPromises = new Map();
    const cancelledRemotePlayers = new Set();
    const miningClaims = new Map();
    const combatAuthority = new Map();

    // O HUD consulta este mapa em tempo real para desenhar os outros jogadores
    // no minimapa sem acoplar a UI diretamente ao socket multiplayer.
    scene.userData.multiplayerRemotePlayers = remotePlayers;
    scene.userData.multiplayerClientId = clientId;

    let socket = null;
    let roomCode = launch.code || null;
    let hostId = launch.mode === 'host' ? clientId : null;
    let pvpEnabled = launch.room?.pvp !== false;
    let connected = false;
    let intentionalClose = false;
    let reconnectAttempts = 0;
    let stateTimer = 0;
    let environmentTimer = 0;
    let latencyTimer = 0;
    let currentPing = 0;
    let roomPlayers = [];
    let roomToastTimer = null;
    let reconnectTimer = null;
    let firstStateSent = false;
    let disposed = false;

    const pendingPings = new Map();

    function send(payload) {
        if (!socket || socket.readyState !== WebSocket.OPEN) return false;

        const buffered =
            Math.max(
                0,
                Number(socket.bufferedAmount) || 0
            );

        // Movement snapshots are disposable. Under backpressure it is better
        // to drop a stale state than to build seconds of latency.
        if (
            payload?.type === 'player_state' &&
            buffered > 256 * 1024
        ) {
            return false;
        }

        if (
            buffered > 2 * 1024 * 1024 &&
            (
                payload?.type === 'latency_ping' ||
                payload?.type === 'environment_state'
            )
        ) {
            return false;
        }

        try {
            socket.send(JSON.stringify(payload));
            return true;
        }
        catch {
            return false;
        }
    }

    function isHost() {
        return hostId === clientId;
    }

    function addChatLine(text, kind = 'chat') {
        const line = document.createElement('div');
        line.className = `pm-chat-line ${kind}`;
        line.textContent = text;
        ui.chatLog.appendChild(line);
        while (ui.chatLog.children.length > 40) ui.chatLog.firstElementChild?.remove();
        ui.chatLog.scrollTop = ui.chatLog.scrollHeight;
        ui.chat.classList.add('has-message');
        clearTimeout(ui.chat._fadeTimer);
        ui.chat._fadeTimer = setTimeout(() => {
            if (!document.body.classList.contains('multiplayer-chat-open')) ui.chat.classList.remove('has-message');
        }, 7000);
    }

    function showRoomToast(message = null) {
        if (!ui.roomToast) return;
        ui.roomToastCode.textContent = message || roomCode || 'CONECTANDO...';
        ui.roomToast.classList.add('visible');
        clearTimeout(roomToastTimer);
        roomToastTimer = setTimeout(() => ui.roomToast.classList.remove('visible'), 5200);
    }

    function showNetworkModal(title, message) {
        ui.modalTitle.textContent = title;
        ui.modalMessage.textContent = message;
        ui.modal.classList.add('visible');
        ui.modal.setAttribute('aria-hidden', 'false');
        document.exitPointerLock?.();
    }

    function copyRoomCode() {
        if (!roomCode) return;
        navigator.clipboard?.writeText?.(roomCode).catch(() => {});
        addChatLine('Código da sala copiado.', 'system');
        showRoomToast('CÓDIGO COPIADO');
    }

    function pingBars(ping) {
        const value = Number(ping) || 0;
        if (value <= 0) return 1;
        if (value < 90) return 4;
        if (value < 180) return 3;
        if (value < 350) return 2;
        return 1;
    }

    function renderPlayerList() {
        ui.playerListCode.textContent = 'MULTIPLAYER';
        ui.playerListBody.replaceChildren();

        const players = roomPlayers.length
            ? roomPlayers
            : [{ id: clientId, name: playerName, ping: currentPing, host: isHost() }];

        for (const entry of players) {
            const row = document.createElement('div');
            row.className = 'pm-player-row';
            const left = document.createElement('div');
            left.className = 'pm-player-name';
            const host = entry.host ? '<span class="pm-host-crown">♛</span>' : '';
            left.innerHTML = `${host}<strong></strong><small></small>`;
            left.querySelector('strong').textContent = entry.name || 'Player';
            left.querySelector('small').textContent = entry.id === clientId
                ? 'VOCÊ • ONLINE'
                : (entry.host ? 'HOST • ONLINE' : 'JOGADOR • ONLINE');

            const right = document.createElement('div');
            right.className = 'pm-player-connection';
            const ping = Number(entry.id === clientId ? currentPing : entry.ping) || 0;
            const bars = pingBars(ping);
            right.innerHTML = `<span class="pm-ping-text">${ping ? `${Math.round(ping)} ms` : '—'}</span><span class="pm-ping-bars">${[1,2,3,4].map(i => `<i class="${i <= bars ? 'on' : ''}"></i>`).join('')}</span>`;
            row.append(left, right);
            ui.playerListBody.appendChild(row);
        }
    }

    function injectPausePanel() {
        const footerLabel = document.querySelector('.pause-version span:last-child');
        if (footerLabel) footerLabel.textContent = 'MULTIPLAYER';

        const panel = document.querySelector('.pause-player-panel');
        if (!panel || panel.querySelector('.pause-multiplayer-card')) return;
        const card = document.createElement('div');
        card.className = 'pause-multiplayer-card';
        card.innerHTML = `
            <div class="pause-multiplayer-title"><span>MULTIPLAYER</span><strong id="pause-room-code">${roomCode || 'CONECTANDO...'}</strong></div>
            <div class="pause-multiplayer-stats">
                <span><small>PLAYERS</small><strong id="pause-player-count">1</strong></span>
                <span><small>PVP</small><strong id="pause-pvp-state">${pvpEnabled ? 'ON' : 'OFF'}</strong></span>
                <span><small>PING</small><strong id="pause-ping-state">—</strong></span>
            </div>
            <div class="pause-multiplayer-actions">
                <button id="pause-copy-room" type="button">COPY CODE</button>
                <button id="pause-toggle-pvp" type="button">PVP ${pvpEnabled ? 'OFF' : 'ON'}</button>
            </div>
        `;
        panel.appendChild(card);
        card.querySelector('#pause-copy-room')?.addEventListener('click', copyRoomCode);
        card.querySelector('#pause-toggle-pvp')?.addEventListener('click', () => {
            if (!isHost()) {
                addChatLine('Apenas o host pode alterar o PvP.', 'error');
                return;
            }
            setPvp(!pvpEnabled);
        });
        updatePausePanel();
    }

    function updatePausePanel() {
        document.getElementById('pause-room-code')?.replaceChildren(document.createTextNode(roomCode || 'CONECTANDO...'));
        document.getElementById('pause-player-count')?.replaceChildren(document.createTextNode(String(roomPlayers.length || 1)));
        document.getElementById('pause-pvp-state')?.replaceChildren(document.createTextNode(pvpEnabled ? 'ON' : 'OFF'));
        document.getElementById('pause-ping-state')?.replaceChildren(document.createTextNode(currentPing ? `${Math.round(currentPing)}ms` : '—'));
        const toggle = document.getElementById('pause-toggle-pvp');
        if (toggle) {
            toggle.textContent = `PVP ${pvpEnabled ? 'OFF' : 'ON'}`;
            toggle.disabled = !isHost();
        }
    }

    async function ensureRemotePlayer(id, name, skin = null) {
        if (id === clientId) return null;

        const existing = remotePlayers.get(id);
        if (existing) return existing;

        const pending = remotePlayerPromises.get(id);
        if (pending) return pending;

        cancelledRemotePlayers.delete(id);

        const promise = (async () => {
            const group = new THREE.Group();
            group.name = `remote-player-${id}`;
            group.userData.targetPosition = new THREE.Vector3();
            group.userData.predictedPosition = new THREE.Vector3();
            group.userData.velocity = new THREE.Vector3();
            group.userData.targetYaw = 0;
            group.userData.targetPitch = 0;
            group.userData.currentPitch = 0;
            group.userData.targetHeadYaw = 0;
            group.userData.currentHeadYaw = 0;
            group.userData.lastActionSequence = null;
            group.userData.motion = {
                moving: false,
                sprinting: false,
                crouching: false,
                grounded: true,
                swimming: false,
                underwater: false,
                velocityY: 0,
                velocityX: 0,
                velocityZ: 0,
                moveSpeed: 0,
                rawSpeed: 0,
                forward: 0,
                strafe: 0,
                directionProvided: false,
                action: null,
                actionSequence: null,
                actionAge: 0,
                combatAction: null
            };
            group.userData.initialized = false;
            group.userData.lastPacketAt = 0;

            // Uma skin ausente deve usar a skin padrão, nunca a skin salva
            // deste navegador (que pertence ao jogador local).
            const model = await createPlayerModel({
                name: `remote-model-${id}`,
                skin: skin || '',
                scale: 1,
                castShadow: true,
                receiveShadow: true,
                watchSkinChanges: false
            });

            if (disposed || cancelledRemotePlayers.has(id)) {
                disposePlayerModel(model);
                return null;
            }

            model.rotation.y = Math.PI;
            group.add(model);

            const animation = createPlayerAnimationController({
                worldModel: model,
                handModel: null
            });

            const tag = createNameSprite(name, 20, 20);
            group.add(tag);

            const entry = {
                id,
                name,
                group,
                model,
                tag,
                animation,
                heldItemSystem: null,
                armorSystem: null,
                heldItem: null,
                equipment: normalizeEquipment(null),
                skin: skin || null,
                health: 20,
                maxHealth: 20,
                damageTintTimer: null
            };

            entry.heldItemSystem = createHeldItemSystem({
                worldModel: model,
                handModel: null,
                getHeldItem: () => entry.heldItem
            });
            entry.armorSystem = createArmorVisualSystem({
                model,
                getEquipment: () => entry.equipment
            });

            remotePlayers.set(id, entry);
            scene.add(group);
            return entry;
        })();

        remotePlayerPromises.set(id, promise);

        try {
            return await promise;
        }
        finally {
            if (remotePlayerPromises.get(id) === promise) {
                remotePlayerPromises.delete(id);
            }
        }
    }

    function removeRemotePlayer(id) {
        cancelledRemotePlayers.add(id);
        const entry = remotePlayers.get(id);
        if (!entry) return;
        scene.remove(entry.group);
        if (entry.damageTintTimer) clearTimeout(entry.damageTintTimer);
        entry.tag?.material?.map?.dispose?.();
        entry.tag?.material?.dispose?.();
        entry.heldItemSystem?.dispose?.();
        entry.armorSystem?.dispose?.();
        disposePlayerModel(entry.model);
        remotePlayers.delete(id);
        combatAuthority.delete(id);
    }

    function triggerRemoteAction(id, actionType) {
        if (!id || id === clientId) return;
        const entry = remotePlayers.get(id);
        if (!entry?.animation) return;
        if (actionType === 'place') entry.animation.trigger('place');
        else if (actionType === 'remove' || actionType === 'mine') entry.animation.trigger('mine');
        else if (actionType === 'attack') entry.animation.trigger('attack');
    }

    function flashRemoteDamage(entry, duration = 260) {
        if (!entry?.model) return;

        setPlayerModelDamageTint(entry.model, true);
        if (entry.damageTintTimer) clearTimeout(entry.damageTintTimer);
        entry.damageTintTimer = setTimeout(() => {
            setPlayerModelDamageTint(entry.model, false);
            entry.damageTintTimer = null;
        }, Math.max(80, Number(duration) || 260));
    }

    function updateRemoteState(id, name, rawState) {
        if (id === clientId) return;
        const state = normalizePlayerState(rawState);
        if (!state) return;

        ensureRemotePlayer(id, name, state.skin).then(entry => {
            if (!entry || disposed || cancelledRemotePlayers.has(id)) return;

            if (state.skin && state.skin !== entry.skin) {
                entry.skin = state.skin;
                setPlayerModelSkin(entry.model, state.skin).catch(() => {});
            }

            const now = performance.now();
            const group = entry.group;
            group.visible = true;
            const previousTarget = group.userData.targetPosition;
            const previousAt = group.userData.lastPacketAt;

            if (group.userData.initialized && previousAt > 0) {
                const elapsed = Math.max(0.016, (now - previousAt) / 1000);
                group.userData.velocity
                    .copy(state.position)
                    .sub(previousTarget)
                    .divideScalar(elapsed);

                if (group.userData.velocity.length() > 14) {
                    group.userData.velocity.setLength(14);
                }
            }
            else {
                group.userData.velocity.set(0, 0, 0);
            }

            previousTarget.copy(state.position);

            const horizontalSpeed = Math.hypot(
                group.userData.velocity.x,
                group.userData.velocity.z
            );

            let bodyYaw = state.bodyYaw;

            // Compatibilidade com clientes antigos: se eles ainda não enviarem
            // o yaw do corpo, usa a direção real do deslocamento enquanto andam.
            if (!state.bodyYawProvided && horizontalSpeed > 0.12) {
                bodyYaw = Math.atan2(
                    -group.userData.velocity.x,
                    -group.userData.velocity.z
                );
            }

            const headYaw = state.headYawProvided
                ? state.headYaw
                : THREE.MathUtils.clamp(
                    normalizeAngle(state.yaw - bodyYaw),
                    -0.90,
                    0.90
                );

            group.userData.targetYaw = bodyYaw;
            group.userData.targetPitch = state.pitch;
            if (name) entry.name = name;
            entry.heldItem = state.heldItem;
            entry.equipment = state.equipment;
            entry.health = state.health;
            entry.maxHealth = state.maxHealth;
            entry.tag?.userData?.updateTag?.(name || entry.name, entry.health, entry.maxHealth);
            entry.heldItemSystem?.update?.();
            entry.armorSystem?.update?.();
            group.userData.targetHeadYaw = headYaw;
            group.userData.motion = state.motion;
            group.userData.lastPacketAt = now;

            const sequence = state.motion.actionSequence;
            if (
                Number.isFinite(sequence) &&
                sequence !== group.userData.lastActionSequence
            ) {
                group.userData.lastActionSequence = sequence;

                if (
                    state.motion.action &&
                    state.motion.actionAge <= 0.75
                ) {
                    const animationAction = state.motion.action === 'attack' && state.motion.combatAction
                        ? state.motion.combatAction
                        : state.motion.action;
                    entry.animation?.trigger?.(animationAction);
                }
            }

            if (!group.userData.initialized) {
                group.position.copy(state.position);
                group.rotation.y = bodyYaw;
                group.userData.currentPitch = state.pitch;
                group.userData.currentHeadYaw = headYaw;
                group.userData.initialized = true;
            }
        });
    }

    function applySnapshot(snapshot) {
        if (!snapshot || typeof snapshot !== 'object') return;
        const edits = deserializeWorldEdits(snapshot.worldEdits || {});
        scene.userData.worldEditsByChunk = edits;

        const loaded = scene.userData.loadedTerrainChunks instanceof Set
            ? scene.userData.loadedTerrainChunks
            : new Set();

        for (const [chunkKey, chunkEdits] of edits.entries()) {
            if (!loaded.has(chunkKey)) continue;
            for (const [blockKey, blockType] of chunkEdits.entries()) {
                const [x, y, z] = String(blockKey).split(',').map(Number);
                if (![x, y, z].every(Number.isFinite)) continue;
                blockSystem.applyNetworkBlockState(x, y, z, blockType, { sound: false });
            }
        }

        if (Number.isFinite(snapshot.time)) setWorldTime(lighting, snapshot.time);
        if (snapshot.weather) setWeather(lighting, snapshot.weather);
        if (typeof snapshot.pvp === 'boolean') pvpEnabled = snapshot.pvp;
        onWorldDirty?.();
        updatePausePanel();
        addChatLine('Mundo sincronizado com o host.', 'system');
    }

    function createSnapshot() {
        return {
            worldEdits: serializeWorldEdits(scene),
            time: getWorldTime(lighting),
            weather: getWeather(lighting),
            pvp: pvpEnabled
        };
    }

    function reconcileBlock(action, authoritative) {
        if (!action) return;
        blockSystem.applyNetworkBlockState(
            Number(action.x),
            Number(action.y),
            Number(action.z),
            authoritative || null,
            { sound: false }
        );
    }

    function blockKeyFromAction(action) {
        return `${Number(action?.x)},${Number(action?.y)},${Number(action?.z)}`;
    }

    function registerMiningIntent(intent, authorId) {
        if (!intent || !authorId) return;
        const key = blockKeyFromAction(intent);

        if (intent.type === 'cancel') {
            const existing = miningClaims.get(key);
            if (existing?.authorId === authorId) miningClaims.delete(key);
            return;
        }

        if (intent.type !== 'start') return;
        const startedAt = Number(intent.startedAt) || Date.now();
        const existing = miningClaims.get(key);
        if (!existing || startedAt < existing.startedAt) {
            miningClaims.set(key, { authorId, startedAt });
        }
    }

    function handleBlockRequest(data) {
        if (!isHost() || !data.action) return;
        const action = data.action;
        const current = blockSystem.getBlockStateAt(action.x, action.y, action.z);
        let valid = false;

        if (action.type === 'remove') {
            const claim = miningClaims.get(blockKeyFromAction(action));
            valid = Boolean(current) &&
                (!action.previousType || action.previousType === current) &&
                (!claim || claim.authorId === data.authorId);
        }
        else if (action.type === 'place') {
            valid = (!current || isBlockLiquid(current)) && Boolean(action.blockType);
        }

        if (!valid) {
            send({
                type: 'block_reject',
                targetId: data.authorId,
                action,
                authoritative: current
            });
            return;
        }

        blockSystem.applyNetworkAction(action, { sound: true });
        triggerRemoteAction(data.authorId, action.type);
        miningClaims.delete(blockKeyFromAction(action));
        onWorldDirty?.();
        send({
            type: 'block_commit',
            action,
            authorId: data.authorId,
            requestId: data.requestId
        });
    }

    function setPvp(enabled) {
        if (!isHost()) return;
        pvpEnabled = Boolean(enabled);
        send({ type: 'pvp', enabled: pvpEnabled });
        updatePausePanel();
        addChatLine(`PvP ${pvpEnabled ? 'ativado' : 'desativado'}.`, 'system');
    }

    function findPlayerByName(name) {
        const needle = String(name || '').trim().toLowerCase();
        return roomPlayers.find(entry => String(entry.name || '').toLowerCase() === needle) || null;
    }

    function handleCommand(input) {
        const [commandRaw, ...args] = input.slice(1).trim().split(/\s+/);
        const command = String(commandRaw || '').toLowerCase();

        if (command === 'players') {
            addChatLine(`Jogadores: ${roomPlayers.map(entry => entry.name).join(', ') || playerName}`, 'system');
            return true;
        }
        if (command === 'pvp') {
            if (!isHost()) addChatLine('Apenas o host pode alterar o PvP.', 'error');
            else if (!['on', 'off'].includes(String(args[0] || '').toLowerCase())) addChatLine('Use /pvp on ou /pvp off.', 'system');
            else setPvp(String(args[0]).toLowerCase() === 'on');
            return true;
        }
        if (command === 'kick' || command === 'ban') {
            if (!isHost()) {
                addChatLine('Apenas o host pode remover jogadores.', 'error');
                return true;
            }
            const target = findPlayerByName(args.join(' '));
            if (!target || target.id === clientId) {
                addChatLine('Jogador não encontrado.', 'error');
                return true;
            }
            send({ type: command, targetId: target.id });
            addChatLine(`${target.name} foi ${command === 'ban' ? 'banido da sessão' : 'expulso'}.`, 'system');
            return true;
        }

        if (!isHost()) {
            addChatLine('Apenas o host pode usar comandos de cheats nesta partida.', 'error');
            return true;
        }

        const cheatHandled =
            typeof window.executeCheat === 'function'
                ? window.executeCheat(input)
                : false;

        if (cheatHandled) return true;

        addChatLine(
            'Comando desconhecido. Use /players, /kick, /ban, /pvp ou um comando permitido do jogo.',
            'error'
        );
        return true;
    }

    function openChat(initialValue = '') {
        document.body.classList.add('multiplayer-chat-open');
        ui.chat.classList.add('open', 'has-message');
        ui.chatInput.value = initialValue;
        document.exitPointerLock?.();
        setTimeout(() => ui.chatInput.focus(), 0);
    }

    function closeChat({ restorePointer = true } = {}) {
        document.body.classList.remove('multiplayer-chat-open');
        ui.chat.classList.remove('open');
        ui.chatInput.blur();
        if (restorePointer && !document.body.classList.contains('pause-open')) {
            renderer?.domElement?.requestPointerLock?.();
        }
    }

    function handleMessage(event) {
        let data;
        try { data = JSON.parse(event.data); }
        catch { return; }

        if (data.type === 'room_joined') {
            connected = true;
            reconnectAttempts = 0;
            if (reconnectTimer) {
                clearTimeout(reconnectTimer);
                reconnectTimer = null;
            }
            roomCode = data.code;
            hostId = data.hostId;
            pvpEnabled = data.pvp !== false;
            showRoomToast(isHost() ? 'PARTIDA CRIADA' : 'CONECTADO');
            injectPausePanel();
            updatePausePanel();
            addChatLine(isHost()
                ? 'Partida criada. O código está disponível no menu de pausa.'
                : 'Você entrou na partida.', 'system');
            return;
        }

        if (data.type === 'room_state') {
            roomCode = data.code || roomCode;
            hostId = data.hostId || hostId;
            pvpEnabled = data.pvp !== false;
            roomPlayers = Array.isArray(data.players) ? data.players : [];
            renderPlayerList();
            updatePausePanel();
            return;
        }

        if (data.type === 'system') {
            if (data.event === 'player_joined') {
                addChatLine(`${data.player?.name || 'Player'} entrou na partida.`, 'system');
                // Reenvia a skin no próximo estado para quem acabou de entrar.
                firstStateSent = false;
            }
            if (data.event === 'player_left') {
                addChatLine(`${data.player?.name || 'Player'} saiu da partida.`, 'system');
                removeRemotePlayer(data.player?.id);
            }
            return;
        }

        if (data.type === 'chat') {
            addChatLine(`<${data.name || 'Player'}> ${data.text}`, 'chat');
            return;
        }

        if (data.type === 'player_state') {
            updateRemoteState(data.playerId, data.name, data.state);
            return;
        }

        if (data.type === 'combat_request') {
            if (isHost()) validateAndCommitCombat(data.request, data.authorId);
            return;
        }

        if (data.type === 'combat_commit') {
            applyCombatCommit(data);
            return;
        }

        if (data.type === 'mining_intent') {
            if (isHost()) registerMiningIntent(data.intent, data.authorId);
            return;
        }

        if (data.type === 'block_request') {
            handleBlockRequest(data);
            return;
        }

        if (data.type === 'block_commit') {
            blockSystem.applyNetworkAction(data.action, { sound: data.authorId !== clientId });
            triggerRemoteAction(data.authorId, data.action?.type);
            onWorldDirty?.();
            return;
        }

        if (data.type === 'block_reject') {
            reconcileBlock(data.action, data.authoritative);
            addChatLine('Uma alteração de bloco foi corrigida pelo host.', 'system');
            return;
        }

        if (data.type === 'snapshot_request') {
            if (isHost()) send({ type: 'world_snapshot', targetId: data.requesterId, snapshot: createSnapshot() });
            return;
        }

        if (data.type === 'world_snapshot') {
            applySnapshot(data.snapshot);
            return;
        }

        if (data.type === 'host_changed') {
            hostId = data.hostId;
            addChatLine(`${data.hostName || 'Outro jogador'} agora é o host.`, 'system');
            showRoomToast(isHost() ? 'VOCÊ AGORA É O HOST' : `${data.hostName || 'PLAYER'} É O NOVO HOST`);
            renderPlayerList();
            updatePausePanel();
            return;
        }

        if (data.type === 'pvp') {
            pvpEnabled = Boolean(data.enabled);
            addChatLine(`PvP ${pvpEnabled ? 'ativado' : 'desativado'} pelo host.`, 'system');
            updatePausePanel();
            return;
        }

        if (data.type === 'environment_state' && !isHost()) {
            if (Number.isFinite(data.state?.time)) setWorldTime(lighting, data.state.time);
            if (data.state?.weather) setWeather(lighting, data.state.weather);
            return;
        }

        if (data.type === 'player_ping') {
            const playerEntry = roomPlayers.find(entry => entry.id === data.playerId);
            if (playerEntry) {
                playerEntry.ping = Number(data.ping) || 0;
                renderPlayerList();
            }
            return;
        }

        if (data.type === 'latency_pong') {
            const started = pendingPings.get(data.token);
            if (started) {
                pendingPings.delete(data.token);
                currentPing = performance.now() - started;
                send({ type: 'set_ping', ping: currentPing });
                updatePausePanel();
                renderPlayerList();
            }
            return;
        }

        if (data.type === 'removed') {
            intentionalClose = true;
            showNetworkModal(data.reason === 'ban' ? 'VOCÊ FOI BANIDO' : 'VOCÊ FOI EXPULSO', data.message || 'Você foi removido da partida.');
            return;
        }

        if (data.type === 'error') {
            if (data.code === 'VERSION_MISMATCH') showNetworkModal('VERSÃO INCOMPATÍVEL', 'A partida usa uma versão diferente do multiplayer.');
            else if (data.code === 'BANNED') showNetworkModal('VOCÊ FOI BANIDO', data.message);
            else if (data.code === 'KICK_COOLDOWN') showNetworkModal('AGUARDE PARA VOLTAR', data.message);
            else showNetworkModal('NÃO FOI POSSÍVEL ENTRAR', data.message || 'A sala não está disponível.');
        }
    }

    function connect() {
        if (disposed) return;

        if (
            socket &&
            (
                socket.readyState === WebSocket.OPEN ||
                socket.readyState === WebSocket.CONNECTING
            )
        ) {
            return;
        }

        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }

        const url = getServerWebSocketUrl();
        try {
            socket = new WebSocket(url);
        }
        catch {
            scheduleReconnect();
            return;
        }

        socket.addEventListener('open', () => {
            send({ type: 'hello', clientId, name: playerName, version: PROTOCOL_VERSION });
            if (launch.mode === 'host' && roomCode && reconnectAttempts > 0) {
                send({ type: 'join_room', code: roomCode });
            }
            else if (launch.mode === 'host') {
                send({
                    type: 'create_room',
                    pvp: pvpEnabled,
                    world: {
                        id: world?.id || launch.worldId || '',
                        worldName: world?.worldName || 'Mundo Multiplayer',
                        seed: world?.seed || scene.userData.worldSeed || 'default',
                        gameMode: world?.gameMode || player.userData.gameMode || 'survival',
                        worldType: world?.worldType === 'superflat' ? 'superflat' : 'normal',
                        cheatsEnabled: Boolean(world?.cheatsEnabled)
                    }
                });
            }
            else {
                send({ type: 'join_room', code: roomCode || launch.code });
            }
        });

        socket.addEventListener('message', handleMessage);
        socket.addEventListener('close', () => {
            connected = false;
            if (!intentionalClose && !disposed) scheduleReconnect();
        });
        socket.addEventListener('error', () => {});
    }

    function scheduleReconnect() {
        if (
            intentionalClose ||
            disposed ||
            reconnectTimer
        ) {
            return;
        }

        reconnectAttempts += 1;

        if (
            reconnectAttempts >
            RECONNECT_LIMIT
        ) {
            showNetworkModal(
                'CONEXÃO COM A PARTIDA PERDIDA',
                'Não foi possível reconectar ao servidor multiplayer.'
            );
            return;
        }

        addChatLine(
            `Reconectando... tentativa ${reconnectAttempts}/${RECONNECT_LIMIT}`,
            'system'
        );

        const delay =
            Math.min(
                10000,
                700 *
                    1.55 **
                        Math.max(
                            0,
                            reconnectAttempts -
                                1
                        )
            ) +
            Math.random() * 350;

        reconnectTimer =
            setTimeout(
                () => {
                    reconnectTimer = null;
                    connect();
                },
                delay
            );
    }

    function submitChat(text) {
        const value = String(text || '').trim();
        if (!value) return true;
        if (value.startsWith('/')) {
            handleCommand(value);
            return true;
        }

        if (!connected || !send({ type: 'chat', text: value })) {
            addChatLine(
                'Mensagem não enviada: conexão multiplayer indisponível.',
                'error'
            );
            return false;
        }

        return true;
    }

    function getCombatSnapshot(id) {
        if (id === clientId) {
            return {
                id: clientId,
                position: player.position,
                heldItem: String(scene.userData.inventorySystem?.getSelectedStack?.()?.type || ''),
                equipment: scene.userData.inventorySystem?.getEquipment?.() || normalizeEquipment(null)
            };
        }
        const entry = remotePlayers.get(id);
        if (!entry) return null;
        return {
            id,
            position: entry.group?.position,
            heldItem: entry.heldItem || '',
            equipment: entry.equipment || normalizeEquipment(null)
        };
    }

    function isAttackAllowedForWeapon(profile, attackId) {
        if (!profile || !attackId) return false;
        const allowed = new Set([
            ...(profile.combo || []),
            profile.sprint,
            profile.crouch,
            profile.air
        ].filter(Boolean));
        return allowed.has(attackId);
    }

    function applyCombatCommit(commit) {
        if (!commit?.targetId) return;

        const damage = Math.max(0, Number(commit.damage) || 0);
        if (damage <= 0) return;

        if (commit.targetId === clientId) {
            const attacker = getCombatSnapshot(commit.authorId);
            const attack = getCombatAttack(commit.attackId);

            applyPlayerDamage(
                player,
                damage,
                commit.projectile ? 'projectile' : 'pvp',
                {
                    bypassArmor: true,
                    attackerId: commit.authorId || null,
                    attackId: commit.attackId || null,
                    projectile: commit.projectile || null
                }
            );

            if (attacker?.position) {
                const direction = new THREE.Vector3()
                    .subVectors(player.position, attacker.position)
                    .setY(0);

                if (direction.lengthSq() > 0.0001) {
                    applyPlayerKnockback(
                        player,
                        direction,
                        Math.max(
                            0.25,
                            Number(commit.knockback) ||
                            Number(attack?.knockback) ||
                            0.55
                        )
                    );
                }
            }
            return;
        }

        const remoteTarget = remotePlayers.get(commit.targetId);
        if (!remoteTarget) return;

        remoteTarget.health = Math.max(0, (Number(remoteTarget.health) || 20) - damage);
        remoteTarget.tag?.userData?.updateTag?.(
            remoteTarget.name,
            remoteTarget.health,
            remoteTarget.maxHealth
        );
        flashRemoteDamage(remoteTarget);
    }

    function validateAndCommitCombat(request, authorId) {
        if (!isHost() || !pvpEnabled) return false;

        const targetId =
            String(
                request?.targetId ||
                ''
            );

        if (
            !targetId ||
            targetId === authorId
        ) {
            return false;
        }

        const attacker =
            getCombatSnapshot(
                authorId
            );

        const target =
            getCombatSnapshot(
                targetId
            );

        if (
            !attacker?.position ||
            !target?.position
        ) {
            return false;
        }

        const now =
            performance.now();

        const sequence =
            Number(
                request?.sequence
            ) || 0;

        const previous =
            combatAuthority.get(
                authorId
            );

        const projectile =
            String(
                request?.projectile ||
                ''
            ).toLowerCase();

        if (
            projectile ===
            'arrow'
        ) {
            if (
                String(attacker.heldItem) !==
                'bow'
            ) {
                return false;
            }

            if (
                previous &&
                now - previous.at <
                    140
            ) {
                return false;
            }

            const distance =
                attacker.position
                    .distanceTo(
                        target.position
                    );

            if (
                !Number.isFinite(
                    distance
                ) ||
                distance > 80
            ) {
                return false;
            }

            const power =
                THREE.MathUtils.clamp(
                    Number(
                        request?.power
                    ) || 0,
                    0.08,
                    1
                );

            const rawDamage =
                Math.max(
                    1,
                    Math.round(
                        2 +
                        power * 7
                    )
                );

            const stats =
                getArmorStats(
                    target.equipment
                );

            const damage =
                Math.max(
                    1,
                    Math.ceil(
                        mitigateArmorDamage(
                            rawDamage,
                            stats
                        )
                    )
                );

            const commit = {
                type:
                    'combat_commit',
                targetId,
                authorId,
                attackId:
                    'bow_arrow',
                projectile:
                    'arrow',
                sequence,
                damage,
                rawDamage,
                knockback:
                    0.42 +
                    power * 0.38
            };

            combatAuthority.set(
                authorId,
                {
                    at:
                        now,
                    sequence
                }
            );

            applyCombatCommit(
                commit
            );

            send(
                commit
            );

            return true;
        }

        const attackId =
            String(
                request?.attackId ||
                ''
            );

        if (
            !isCombatAnimation(
                attackId
            )
        ) {
            return false;
        }

        const attack =
            getCombatAttack(
                attackId
            );

        const profile =
            getWeaponProfile(
                attacker?.heldItem,
                {
                    allowFallback:
                        true
                }
            );

        if (
            !attack ||
            !isAttackAllowedForWeapon(
                profile,
                attackId
            )
        ) {
            return false;
        }

        if (previous) {
            if (
                sequence &&
                sequence ===
                    previous.sequence
            ) {
                return false;
            }

            if (
                now -
                    previous.at <
                180
            ) {
                return false;
            }
        }

        const distance =
            attacker.position
                .distanceTo(
                    target.position
                );

        if (
            !Number.isFinite(
                distance
            ) ||
            distance >
                attack.reach +
                    1.35
        ) {
            return false;
        }

        const rawDamage =
            computeAttackDamage(
                attacker.heldItem,
                attackId
            );

        const stats =
            getArmorStats(
                target.equipment
            );

        const damage =
            Math.max(
                1,
                Math.ceil(
                    mitigateArmorDamage(
                        rawDamage,
                        stats
                    )
                )
            );

        const commit = {
            type:
                'combat_commit',
            targetId,
            authorId,
            attackId,
            sequence,
            damage,
            rawDamage
        };

        combatAuthority.set(
            authorId,
            {
                at:
                    now,
                sequence
            }
        );

        applyCombatCommit(
            commit
        );

        send(
            commit
        );

        return true;
    }

    function requestCombatHit(request) {
        if (!pvpEnabled || !request?.targetId || !request?.attackId) return false;
        if (isHost()) return validateAndCommitCombat(request, clientId);
        return send({
            type: 'combat_request',
            request: {
                targetId: String(request.targetId),
                attackId: String(request.attackId),
                sequence: Number(request.sequence) || 0
            }
        });
    }

    function requestProjectileHit(request) {
        if (
            !pvpEnabled ||
            !request?.targetId ||
            String(request?.projectile || '') !== 'arrow'
        ) {
            return false;
        }

        const payload = {
            targetId:
                String(
                    request.targetId
                ),
            projectile:
                'arrow',
            power:
                THREE.MathUtils.clamp(
                    Number(
                        request.power
                    ) || 0,
                    0.08,
                    1
                ),
            sequence:
                Math.floor(
                    performance.now() *
                    10
                )
        };

        if (isHost()) {
            return validateAndCommitCombat(
                payload,
                clientId
            );
        }

        return send({
            type:
                'combat_request',
            request:
                payload
        });
    }

    function sendMiningIntent(intent) {
        if (!intent || !roomCode) return;
        if (isHost()) registerMiningIntent(intent, clientId);
        send({
            type: 'mining_intent',
            intent
        });
    }

    function sendBlockAction(action) {
        if (!action || !roomCode) return;
        send({
            type: 'block_action',
            action,
            requestId: randomId()
        });
        if (isHost() && action.type === 'remove') {
            miningClaims.delete(blockKeyFromAction(action));
        }
        onWorldDirty?.();
    }

    function update(delta) {
        const safeDelta = Math.max(0, Math.min(Number(delta) || 0, 0.05));
        const now = performance.now();

        for (const entry of remotePlayers.values()) {
            const group = entry.group;
            if (!group.userData.initialized) continue;

            const packetAge = Math.max(0, now - group.userData.lastPacketAt);

            if (packetAge > 4500) {
                group.visible = false;
                continue;
            }

            const predictionTime = Math.min(packetAge / 1000, 0.18);
            const predicted = group.userData.predictedPosition
                .copy(group.userData.targetPosition)
                .addScaledVector(group.userData.velocity, predictionTime);

            const distance = group.position.distanceTo(predicted);
            if (distance > 7) {
                group.position.copy(predicted);
            }
            else {
                const positionAlpha = 1 - Math.exp(-14 * safeDelta);
                group.position.lerp(predicted, positionAlpha);
            }

            const rotationAlpha = 1 - Math.exp(-16 * safeDelta);
            group.rotation.y = lerpAngle(
                group.rotation.y,
                group.userData.targetYaw,
                rotationAlpha
            );

            const lookAlpha = 1 - Math.exp(-18 * safeDelta);
            group.userData.currentPitch = lerpAngle(
                group.userData.currentPitch,
                group.userData.targetPitch,
                lookAlpha
            );
            group.userData.currentHeadYaw = lerpAngle(
                group.userData.currentHeadYaw,
                group.userData.targetHeadYaw,
                lookAlpha
            );

            const motion = group.userData.motion || {};
            const horizontalSpeed = Math.hypot(
                group.userData.velocity.x,
                group.userData.velocity.z
            );
            const moving = Boolean(motion.moving) || horizontalSpeed > 0.12;
            const forward = motion.directionProvided
                ? Number(motion.forward) || 0
                : (moving ? 1 : 0);
            const strafe = motion.directionProvided
                ? Number(motion.strafe) || 0
                : 0;

            entry.armorSystem?.update?.();
            entry.animation?.update?.({
                delta: safeDelta,
                time: now / 1000,
                moving,
                sprinting: Boolean(motion.sprinting),
                crouching: Boolean(motion.crouching),
                grounded: motion.grounded !== false,
                swimming: Boolean(motion.swimming || motion.gliding),
                underwater: Boolean(motion.underwater),
                velocityY: Number(motion.velocityY) || group.userData.velocity.y || 0,
                moveSpeed: Math.max(Number(motion.moveSpeed) || 0, horizontalSpeed),
                rawMoveSpeed: Math.max(Number(motion.rawSpeed) || 0, horizontalSpeed),
                lookPitch: group.userData.currentPitch || 0,
                headYaw: group.userData.currentHeadYaw || 0,
                forward,
                strafe,
                heldItem: entry.heldItem || ''
            });
        }

        if (!connected) return;

        stateTimer += delta;
        environmentTimer += delta;
        latencyTimer += delta;

        if (stateTimer >= PLAYER_STATE_INTERVAL) {
            stateTimer = 0;
            const motion = typeof getPlayerMotion === 'function'
                ? (getPlayerMotion() || {})
                : {};
            const state = {
                position: {
                    x: player.position.x,
                    y: player.position.y,
                    z: player.position.z
                },
                rotation: {
                    x: typeof getLookPitch === 'function'
                        ? Number(getLookPitch()) || 0
                        : player.rotation.x,
                    y: player.rotation.y,
                    z: player.rotation.z,
                    bodyY: Number.isFinite(motion.bodyYaw)
                        ? motion.bodyYaw
                        : player.rotation.y,
                    headY: Number.isFinite(motion.headYaw)
                        ? motion.headYaw
                        : 0
                },
                heldItem: String(scene.userData.inventorySystem?.getSelectedStack?.()?.type || '') || null,
                equipment: scene.userData.inventorySystem?.getEquipment?.() || normalizeEquipment(null),
                health: Number(player.userData.health) || 0,
                maxHealth: Number(player.userData.maxHealth) || 20,
                dead: Boolean(player.userData.isDead),
                motion: {
                    moving: Boolean(motion.moving ?? player.userData.isMoving),
                    sprinting: Boolean(motion.sprinting ?? player.userData.isSprinting),
                    crouching: Boolean(motion.crouching ?? player.userData.isCrouching),
                    grounded: motion.grounded ?? player.userData.isGrounded ?? true,
                    swimming: Boolean(motion.swimming ?? player.userData.isSwimming),
                    gliding: Boolean(motion.gliding ?? player.userData.isGliding),
                    underwater: Boolean(motion.underwater ?? player.userData.isUnderwater),
                    velocityY: Number(motion.velocityY ?? player.userData.velocityY) || 0,
                    velocityX: Number(motion.velocityX) || 0,
                    velocityZ: Number(motion.velocityZ) || 0,
                    moveSpeed: Number(motion.speed) || 0,
                    rawSpeed: Number(motion.rawSpeed) || 0,
                    forward: Number(motion.forward) || 0,
                    strafe: Number(motion.strafe) || 0,
                    bodyYaw: Number.isFinite(motion.bodyYaw)
                        ? motion.bodyYaw
                        : player.rotation.y,
                    headYaw: Number.isFinite(motion.headYaw)
                        ? motion.headYaw
                        : 0,
                    action: motion.action || null,
                    actionSequence: Number.isFinite(motion.actionSequence)
                        ? motion.actionSequence
                        : null,
                    actionAge: Number(motion.actionAge) || 0,
                    combatAction: isCombatAnimation(motion.combatAction)
                        ? motion.combatAction
                        : null
                }
            };
            if (!firstStateSent) {
                state.skin = playerSkin || null;
                firstStateSent = true;
            }
            send({ type: 'player_state', state });
        }

        if (isHost() && environmentTimer >= ENVIRONMENT_SYNC_INTERVAL) {
            environmentTimer = 0;
            send({
                type: 'environment_state',
                state: {
                    time: getWorldTime(lighting),
                    weather: getWeather(lighting)
                }
            });
        }

        if (latencyTimer >= LATENCY_INTERVAL) {
            latencyTimer = 0;
            const token = randomId();
            pendingPings.set(token, performance.now());
            send({ type: 'latency_ping', token });
        }
    }

    function dispose() {
        disposed = true;
        intentionalClose = true;
        clearTimeout(roomToastTimer);
        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
        pendingPings.clear();
        if (socket?.readyState === WebSocket.OPEN) socket.close(1000, 'leaving');
        for (const id of Array.from(remotePlayers.keys())) removeRemotePlayer(id);
        if (scene.userData.multiplayerRemotePlayers === remotePlayers) {
            delete scene.userData.multiplayerRemotePlayers;
            delete scene.userData.multiplayerClientId;
        }
        ui.root.remove();
    }

    ui.chatForm.addEventListener('submit', event => {
        event.preventDefault();

        const sent =
            submitChat(
                ui.chatInput.value
            );

        if (!sent) {
            ui.chatInput.focus();
            return;
        }

        ui.chatInput.value = '';
        closeChat({ restorePointer: true });
    });

    ui.modalButton.addEventListener('click', () => {
        sessionStorage.removeItem(MULTIPLAYER_SESSION_KEY);
        window.location.href = '../sandbox/index.html';
    });

    window.addEventListener('keydown', event => {
        const wantsChat =
            event.key === 'Enter' ||
            event.key === 't' ||
            event.key === 'T' ||
            event.key === '/';

        if (wantsChat && !event.repeat) {
            if (document.body.classList.contains('multiplayer-chat-open')) return;
            if (document.body.classList.contains('pause-open') || document.body.classList.contains('inventory-open')) return;
            const target = event.target;
            if (
                target instanceof HTMLInputElement ||
                target instanceof HTMLTextAreaElement ||
                target?.isContentEditable
            ) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            openChat(event.key === '/' ? '/' : '');
            return;
        }

        if (event.key === 'Escape' && document.body.classList.contains('multiplayer-chat-open')) {
            event.preventDefault();
            event.stopImmediatePropagation();
            closeChat({ restorePointer: true });
            return;
        }

        if (event.key === 'Tab') {
            event.preventDefault();
            ui.playerList.classList.add('visible');
            ui.playerList.setAttribute('aria-hidden', 'false');
            renderPlayerList();
        }
    }, true);

    window.addEventListener('keyup', event => {
        if (event.key !== 'Tab') return;
        event.preventDefault();
        ui.playerList.classList.remove('visible');
        ui.playerList.setAttribute('aria-hidden', 'true');
    }, true);

    connect();
    injectPausePanel();

    return {
        update,
        dispose,
        sendBlockAction,
        sendMiningIntent,
        requestCombatHit,
        requestProjectileHit,
        isChatOpen: () => document.body.classList.contains('multiplayer-chat-open'),
        isHost,
        getRoomCode: () => roomCode,
        getPvpEnabled: () => pvpEnabled,
        getPing: () => currentPing,
        getPlayers: () => roomPlayers.slice(),
        copyRoomCode,
        addChatLine
    };
}
