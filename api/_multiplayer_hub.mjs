import crypto from 'node:crypto';
import Redis from 'ioredis';

const PROTOCOL_VERSION = 'pm-mp-3';
const ROOM_TTL_SECONDS = 6 * 60 * 60;
const MEMBER_STALE_MS = 45_000;
const EVENT_CHANNEL = 'project-minecraft:multiplayer:v3:events';
const ROOM_INDEX_KEY = 'project-minecraft:multiplayer:v3:rooms';
const INSTANCE_ID = crypto.randomUUID();

const localClients = new Set();
let subscriberStarted = false;
let subscriber = null;

function getRedisUrl() {
    const preferredKeys = [
        'REDIS_URL',
        'Redis_REDIS_URL',
        'REDIS_REDIS_URL'
    ];

    for (const key of preferredKeys) {
        const value = process.env[key]?.trim();
        if (value) return { key, value };
    }

    // Integrações da Vercel podem aplicar um prefixo customizado, por exemplo
    // `Redis_REDIS_URL`. Aceitamos qualquer variável que termine em REDIS_URL
    // como fallback, sem exigir configuração manual adicional no projeto.
    for (const [key, rawValue] of Object.entries(process.env)) {
        if (!/(^|_)REDIS_URL$/i.test(key)) continue;
        const value = String(rawValue || '').trim();
        if (value) return { key, value };
    }

    return null;
}

function createRedisClient() {
    const redisConfig = getRedisUrl();
    if (!redisConfig) return null;

    const { key, value: url } = redisConfig;
    console.info(`[Multiplayer/Redis] Usando variável de ambiente: ${key}`);

    const client = new Redis(url, {
        maxRetriesPerRequest: null,
        enableReadyCheck: true,
        retryStrategy(times) {
            return Math.min(times * 200, 5000);
        }
    });

    client.on('error', error => {
        console.error('[Multiplayer/Redis]', error?.message || error);
    });

    return client;
}

export const redis = createRedisClient();

function roomKey(code) {
    return `project-minecraft:multiplayer:v3:room:${code}`;
}

function membersKey(code) {
    return `${roomKey(code)}:members`;
}

function bansKey(code) {
    return `${roomKey(code)}:bans`;
}

function kicksKey(code) {
    return `${roomKey(code)}:kicks`;
}

function safeParse(value, fallback = null) {
    try {
        return value ? JSON.parse(value) : fallback;
    }
    catch {
        return fallback;
    }
}

function sanitizeText(value, max = 160) {
    return String(value || '')
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .trim()
        .slice(0, max);
}

function makeRoomCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = crypto.randomBytes(7);
    let result = '';

    for (let i = 0; i < 7; i += 1) {
        if (i === 3) result += '-';
        result += alphabet[bytes[i] % alphabet.length];
    }

    return result;
}

function send(client, payload) {
    if (!client?.ws || client.ws.readyState !== 1) return false;

    const buffered = Math.max(0, Number(client.ws.bufferedAmount) || 0);
    if (payload?.type === 'player_state' && buffered > 256 * 1024) return false;
    if (buffered > 2 * 1024 * 1024 && (payload?.type === 'player_ping' || payload?.type === 'environment_state')) return false;

    try {
        client.ws.send(JSON.stringify(payload));
        return true;
    }
    catch {
        return false;
    }
}

function closeClient(client, code = 1000, reason = '') {
    if (!client?.ws || client.ws.readyState > 1) return;
    try {
        client.ws.close(code, String(reason || '').slice(0, 100));
    }
    catch {}
}

function deliverEnvelope(envelope) {
    if (!envelope || envelope.origin === INSTANCE_ID) return;

    for (const client of localClients) {
        if (envelope.roomCode && client.roomCode !== envelope.roomCode) continue;
        if (envelope.targetId && client.clientId !== envelope.targetId) continue;
        if (envelope.exceptId && client.clientId === envelope.exceptId) continue;

        send(client, envelope.payload);

        if (envelope.closeAfter && client.clientId === envelope.targetId) {
            closeClient(
                client,
                Number(envelope.closeAfter.code) || 4001,
                envelope.closeAfter.reason || 'removed'
            );
        }
    }
}

async function ensureSubscriber() {
    if (!redis || subscriberStarted) return;
    subscriberStarted = true;

    subscriber = redis.duplicate();
    subscriber.on('error', error => {
        console.error('[Multiplayer/Redis subscriber]', error?.message || error);
    });
    subscriber.on('message', (_channel, message) => {
        const envelope = safeParse(message, null);
        if (envelope) deliverEnvelope(envelope);
    });

    try {
        await subscriber.subscribe(EVENT_CHANNEL);
    }
    catch (error) {
        subscriberStarted = false;
        console.error('[Multiplayer] Falha ao iniciar pub/sub:', error?.message || error);
    }
}

async function publishEnvelope(envelope) {
    const fullEnvelope = {
        ...envelope,
        origin: INSTANCE_ID,
        at: Date.now()
    };

    // Entrega imediata aos sockets que caíram nesta mesma Function.
    for (const client of localClients) {
        if (fullEnvelope.roomCode && client.roomCode !== fullEnvelope.roomCode) continue;
        if (fullEnvelope.targetId && client.clientId !== fullEnvelope.targetId) continue;
        if (fullEnvelope.exceptId && client.clientId === fullEnvelope.exceptId) continue;

        send(client, fullEnvelope.payload);

        if (fullEnvelope.closeAfter && client.clientId === fullEnvelope.targetId) {
            closeClient(
                client,
                Number(fullEnvelope.closeAfter.code) || 4001,
                fullEnvelope.closeAfter.reason || 'removed'
            );
        }
    }

    if (!redis) return;
    try {
        await redis.publish(EVENT_CHANNEL, JSON.stringify(fullEnvelope));
    }
    catch (error) {
        console.error('[Multiplayer] Falha ao publicar evento:', error?.message || error);
    }
}

async function publishRoom(roomCode, payload, exceptId = null) {
    return publishEnvelope({ roomCode, payload, exceptId });
}

async function sendToClient(roomCode, targetId, payload, closeAfter = null) {
    return publishEnvelope({ roomCode, targetId, payload, closeAfter });
}

async function loadRoom(code) {
    if (!redis || !code) return null;
    return safeParse(await redis.get(roomKey(code)), null);
}

async function saveRoom(room) {
    if (!redis || !room?.code) return;
    const code = room.code;
    const pipeline = redis.multi();
    pipeline.set(roomKey(code), JSON.stringify(room), 'EX', ROOM_TTL_SECONDS);
    pipeline.zadd(ROOM_INDEX_KEY, room.createdAt || Date.now(), code);
    pipeline.expire(membersKey(code), ROOM_TTL_SECONDS);
    pipeline.expire(bansKey(code), ROOM_TTL_SECONDS);
    pipeline.expire(kicksKey(code), ROOM_TTL_SECONDS);
    await pipeline.exec();
}

async function deleteRoom(code) {
    if (!redis || !code) return;
    await redis
        .multi()
        .del(roomKey(code))
        .del(membersKey(code))
        .del(bansKey(code))
        .del(kicksKey(code))
        .zrem(ROOM_INDEX_KEY, code)
        .exec();
}

function publicMember(member, room) {
    return {
        id: member.clientId,
        name: member.name,
        joinedAt: member.joinedAt,
        ping: Number(member.ping) || 0,
        host: room.hostId === member.clientId
    };
}

async function normalizeRoomState(code) {
    const room = await loadRoom(code);
    if (!room) return null;

    const raw = await redis.hgetall(membersKey(code));
    const now = Date.now();
    const active = [];
    const stale = [];

    for (const [clientId, serialized] of Object.entries(raw)) {
        const member = safeParse(serialized, null);
        if (!member) {
            stale.push({ clientId, name: 'Player' });
            continue;
        }

        if (now - (Number(member.lastSeen) || 0) > MEMBER_STALE_MS) {
            stale.push(member);
            continue;
        }

        active.push(member);
    }

    if (stale.length) {
        await redis.hdel(membersKey(code), ...stale.map(member => member.clientId));
    }

    if (!active.length) {
        // Mantém uma pequena janela para reconexão da Function/cliente. Só remove
        // quando todos os membros já passaram do timeout de presença.
        await deleteRoom(code);
        return {
            room: null,
            members: [],
            stale,
            hostChanged: null
        };
    }

    let hostChanged = null;
    if (!active.some(member => member.clientId === room.hostId)) {
        active.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
        room.hostId = active[0].clientId;
        hostChanged = active[0];
        await saveRoom(room);
    }
    else {
        // Renova TTL enquanto a sala estiver viva.
        await saveRoom(room);
    }

    return {
        room,
        members: active,
        stale,
        hostChanged
    };
}

function roomStatePayload(state) {
    if (!state?.room) return null;
    return {
        type: 'room_state',
        code: state.room.code,
        pvp: state.room.pvp,
        hostId: state.room.hostId,
        world: state.room.world,
        players: state.members.map(member => publicMember(member, state.room))
    };
}

async function broadcastNormalizedState(code) {
    const state = await normalizeRoomState(code);
    if (!state?.room) return null;

    for (const stale of state.stale) {
        await publishRoom(code, {
            type: 'system',
            event: 'player_left',
            player: {
                id: stale.clientId,
                name: stale.name || 'Player'
            },
            reason: 'timeout'
        });
    }

    if (state.hostChanged) {
        await publishRoom(code, {
            type: 'host_changed',
            hostId: state.room.hostId,
            hostName: state.hostChanged.name || 'Player'
        });
    }

    const payload = roomStatePayload(state);
    await publishRoom(code, payload);
    return state;
}

async function createRoomForClient(client, data) {
    if (!redis) return { error: 'Redis não configurado no servidor multiplayer.' };

    let code = null;
    let created = false;

    for (let attempt = 0; attempt < 12 && !created; attempt += 1) {
        code = makeRoomCode();
        const exists = await redis.exists(roomKey(code));
        created = !exists;
    }

    if (!created || !code) return { error: 'Não foi possível gerar um código de sala.' };

    const now = Date.now();
    const room = {
        code,
        version: client.version || PROTOCOL_VERSION,
        createdAt: now,
        hostId: client.clientId,
        pvp: data.pvp !== false,
        world: {
            id: sanitizeText(data.world?.id, 100),
            worldName: sanitizeText(data.world?.worldName, 40) || 'Mundo Multiplayer',
            seed: sanitizeText(data.world?.seed, 180) || 'default',
            gameMode: data.world?.gameMode === 'creative' ? 'creative' : 'survival',
            worldType: data.world?.worldType === 'superflat' ? 'superflat' : 'normal',
            cheatsEnabled: Boolean(data.world?.cheatsEnabled)
        }
    };

    const member = {
        clientId: client.clientId,
        connectionId: client.connectionId,
        name: client.name,
        joinedAt: now,
        ping: 0,
        lastSeen: now
    };

    await saveRoom(room);
    await redis.hset(membersKey(code), client.clientId, JSON.stringify(member));
    await redis.expire(membersKey(code), ROOM_TTL_SECONDS);

    client.roomCode = code;
    return { room, member, reconnect: false };
}

async function joinRoomForClient(client, codeValue) {
    if (!redis) return { error: 'Redis não configurado no servidor multiplayer.' };

    const code = sanitizeText(codeValue, 10).toUpperCase();
    const room = await loadRoom(code);
    if (!room) return { error: 'Sala não encontrada ou já encerrada.', code: 'ROOM_NOT_FOUND' };

    if (room.version !== client.version) {
        return {
            error: 'VERSÃO INCOMPATÍVEL',
            code: 'VERSION_MISMATCH',
            roomVersion: room.version
        };
    }

    if (await redis.sismember(bansKey(code), client.clientId)) {
        return { error: 'Você foi banido desta sessão.', code: 'BANNED' };
    }

    const kickUntil = Number(await redis.zscore(kicksKey(code), client.clientId)) || 0;
    if (kickUntil > Date.now()) {
        return {
            error: `Você foi expulso. Tente novamente em ${Math.ceil((kickUntil - Date.now()) / 1000)}s.`,
            code: 'KICK_COOLDOWN'
        };
    }
    if (kickUntil) await redis.zrem(kicksKey(code), client.clientId);

    const serializedExisting = await redis.hget(membersKey(code), client.clientId);
    const existing = safeParse(serializedExisting, null);
    const now = Date.now();
    const reconnect = Boolean(existing && now - (existing.lastSeen || 0) <= MEMBER_STALE_MS);

    const member = {
        clientId: client.clientId,
        connectionId: client.connectionId,
        name: client.name,
        joinedAt: existing?.joinedAt || now,
        ping: Number(existing?.ping) || 0,
        lastSeen: now
    };

    await redis.hset(membersKey(code), client.clientId, JSON.stringify(member));
    await saveRoom(room);
    client.roomCode = code;

    return { room, member, reconnect };
}

async function touchMember(client, patch = {}) {
    if (!redis || !client?.roomCode || !client.clientId) return null;

    const key = membersKey(client.roomCode);
    const existing = safeParse(await redis.hget(key, client.clientId), null);
    if (!existing || existing.connectionId !== client.connectionId) return null;

    const member = {
        ...existing,
        ...patch,
        clientId: client.clientId,
        connectionId: client.connectionId,
        name: client.name,
        lastSeen: Date.now()
    };

    await redis.hset(key, client.clientId, JSON.stringify(member));
    await redis.expire(key, ROOM_TTL_SECONDS);
    return member;
}

async function removeMember(client, reason = 'left') {
    if (!redis || !client?.roomCode || !client.clientId) return;

    const code = client.roomCode;
    const key = membersKey(code);
    const existing = safeParse(await redis.hget(key, client.clientId), null);

    // Uma conexão antiga pode fechar depois de uma reconexão. Nesse caso ela não
    // pode remover a presença da conexão nova.
    if (!existing || existing.connectionId !== client.connectionId) return;

    await redis.hdel(key, client.clientId);

    await publishRoom(code, {
        type: 'system',
        event: 'player_left',
        player: publicMember(existing, { hostId: null }),
        reason
    });

    client.roomCode = null;
    await broadcastNormalizedState(code);
}

async function handleJoined(client, joined) {
    const room = joined.room;

    send(client, {
        type: 'room_joined',
        code: room.code,
        hostId: room.hostId,
        pvp: room.pvp,
        world: room.world,
        isHost: room.hostId === client.clientId
    });

    if (!joined.reconnect) {
        await publishRoom(room.code, {
            type: 'system',
            event: 'player_joined',
            player: publicMember(joined.member, room)
        }, client.clientId);
    }

    const state = await broadcastNormalizedState(room.code);

    if (state?.room?.hostId !== client.clientId) {
        await sendToClient(room.code, state.room.hostId, {
            type: 'snapshot_request',
            requesterId: client.clientId
        });
    }
}

async function handleMessage(client, rawMessage) {
    let data;
    try {
        data = JSON.parse(rawMessage.toString());
    }
    catch {
        return;
    }
    if (!data || typeof data !== 'object') return;

    if (data.type === 'hello') {
        client.clientId = sanitizeText(data.clientId, 80) || crypto.randomUUID();
        client.name = sanitizeText(data.name, 24) || 'Player';
        client.version = sanitizeText(data.version, 24) || PROTOCOL_VERSION;
        send(client, {
            type: 'hello',
            protocol: PROTOCOL_VERSION,
            clientId: client.clientId
        });
        return;
    }

    if (!client.clientId) {
        send(client, {
            type: 'error',
            code: 'HELLO_REQUIRED',
            message: 'Identidade multiplayer não inicializada.'
        });
        return;
    }

    if ((data.type === 'create_room' || data.type === 'join_room') && !redis) {
        send(client, {
            type: 'error',
            code: 'SERVER_CONFIG',
            message: 'Multiplayer da Vercel sem Redis. Conecte uma integração Redis ao projeto.'
        });
        return;
    }

    if (data.type === 'create_room') {
        const joined = await createRoomForClient(client, data);
        if (joined.error) {
            send(client, { type: 'error', code: 'CREATE_ROOM_FAILED', message: joined.error });
            return;
        }
        await handleJoined(client, joined);
        return;
    }

    if (data.type === 'join_room') {
        const joined = await joinRoomForClient(client, data.code);
        if (joined.error) {
            send(client, {
                type: 'error',
                code: joined.code || 'ROOM_NOT_FOUND',
                message: joined.error,
                roomVersion: joined.roomVersion
            });
            return;
        }

        // Derruba uma conexão antiga do mesmo clientId que ainda esteja nesta instância.
        for (const other of localClients) {
            if (other !== client && other.clientId === client.clientId && other.roomCode === joined.room.code) {
                closeClient(other, 4000, 'reconnected');
            }
        }

        await handleJoined(client, joined);
        return;
    }

    const room = client.roomCode ? await loadRoom(client.roomCode) : null;
    if (!room) return;

    const isHost = room.hostId === client.clientId;

    if (data.type === 'chat') {
        const text = sanitizeText(data.text, 180);
        if (!text) return;
        await touchMember(client);
        await publishRoom(room.code, {
            type: 'chat',
            playerId: client.clientId,
            name: client.name,
            text,
            at: Date.now()
        });
        return;
    }

    if (data.type === 'player_state') {
        await publishRoom(room.code, {
            type: 'player_state',
            playerId: client.clientId,
            name: client.name,
            state: data.state && typeof data.state === 'object' ? data.state : {}
        }, client.clientId);
        return;
    }

    if (data.type === 'set_ping') {
        const ping = Math.max(0, Math.min(9999, Number(data.ping) || 0));
        await touchMember(client, { ping });
        await publishRoom(room.code, {
            type: 'player_ping',
            playerId: client.clientId,
            ping
        }, client.clientId);
        await broadcastNormalizedState(room.code);
        return;
    }

    if (data.type === 'latency_ping') {
        send(client, { type: 'latency_pong', token: data.token });
        return;
    }

    if (data.type === 'combat_request') {
        if (!room.pvp || isHost) return;
        await sendToClient(room.code, room.hostId, {
            type: 'combat_request',
            request: data.request && typeof data.request === 'object' ? data.request : {},
            authorId: client.clientId
        });
        return;
    }

    if (data.type === 'combat_commit' && isHost) {
        if (!room.pvp) return;
        await publishRoom(room.code, {
            type: 'combat_commit',
            targetId: sanitizeText(data.targetId, 80),
            authorId: sanitizeText(data.authorId, 80) || client.clientId,
            attackId: sanitizeText(data.attackId, 40),
            sequence: Number(data.sequence) || 0,
            damage: Math.max(0, Math.min(40, Number(data.damage) || 0)),
            rawDamage: Math.max(0, Math.min(40, Number(data.rawDamage) || 0)),
            projectile: sanitizeText(data.projectile, 24) || null,
            knockback: Math.max(0, Math.min(4, Number(data.knockback) || 0))
        }, client.clientId);
        return;
    }

    if (data.type === 'mining_intent') {
        if (!isHost) {
            await sendToClient(room.code, room.hostId, {
                type: 'mining_intent',
                intent: data.intent,
                authorId: client.clientId
            });
        }
        return;
    }

    if (data.type === 'block_action') {
        if (isHost) {
            await publishRoom(room.code, {
                type: 'block_commit',
                action: data.action,
                authorId: client.clientId
            }, client.clientId);
        }
        else {
            await sendToClient(room.code, room.hostId, {
                type: 'block_request',
                action: data.action,
                authorId: client.clientId,
                requestId: sanitizeText(data.requestId, 80)
            });
        }
        return;
    }

    if (data.type === 'block_commit' && isHost) {
        await publishRoom(room.code, {
            type: 'block_commit',
            action: data.action,
            authorId: sanitizeText(data.authorId, 80) || client.clientId,
            requestId: sanitizeText(data.requestId, 80)
        }, client.clientId);
        return;
    }

    if (data.type === 'block_reject' && isHost) {
        await sendToClient(room.code, sanitizeText(data.targetId, 80), {
            type: 'block_reject',
            action: data.action,
            authoritative: data.authoritative
        });
        return;
    }

    if (data.type === 'world_snapshot' && isHost) {
        await sendToClient(room.code, sanitizeText(data.targetId, 80), {
            type: 'world_snapshot',
            snapshot: data.snapshot
        });
        return;
    }

    if (data.type === 'environment_state' && isHost) {
        await publishRoom(room.code, {
            type: 'environment_state',
            state: data.state && typeof data.state === 'object' ? data.state : {}
        }, client.clientId);
        return;
    }

    if (data.type === 'pvp' && isHost) {
        room.pvp = Boolean(data.enabled);
        await saveRoom(room);
        await publishRoom(room.code, { type: 'pvp', enabled: room.pvp });
        await broadcastNormalizedState(room.code);
        return;
    }

    if ((data.type === 'kick' || data.type === 'ban') && isHost) {
        const targetId = sanitizeText(data.targetId, 80);
        if (!targetId || targetId === client.clientId) return;

        const member = safeParse(await redis.hget(membersKey(room.code), targetId), null);
        if (!member) return;

        if (data.type === 'ban') {
            await redis.sadd(bansKey(room.code), targetId);
            await redis.expire(bansKey(room.code), ROOM_TTL_SECONDS);
        }
        else {
            await redis.zadd(kicksKey(room.code), Date.now() + 5 * 60 * 1000, targetId);
            await redis.expire(kicksKey(room.code), ROOM_TTL_SECONDS);
        }

        await redis.hdel(membersKey(room.code), targetId);

        await sendToClient(
            room.code,
            targetId,
            {
                type: 'removed',
                reason: data.type === 'ban' ? 'ban' : 'kick',
                message: data.type === 'ban'
                    ? 'Você foi banido desta sessão.'
                    : 'Você foi expulso da partida.'
            },
            { code: 4001, reason: data.type }
        );

        await broadcastNormalizedState(room.code);
    }
}

async function cleanupClient(client, code = 1006, reason = '') {
    if (client.cleaned) return;
    client.cleaned = true;
    localClients.delete(client);

    // Fechamentos normais representam saída voluntária. Em quedas de rede ou
    // encerramento da Function, mantemos a presença por alguns segundos para que
    // o mesmo clientId possa reconectar sem destruir a sala.
    if (code === 1000) {
        await removeMember(client, reason || 'left');
    }
}

export function registerMultiplayerSocket(ws) {
    const client = {
        ws,
        connectionId: crypto.randomUUID(),
        clientId: null,
        name: 'Player',
        version: PROTOCOL_VERSION,
        roomCode: null,
        cleaned: false
    };

    localClients.add(client);
    void ensureSubscriber();

    ws.on('message', data => {
        void handleMessage(client, data).catch(error => {
            console.error('[Multiplayer] Erro ao processar mensagem:', error?.message || error);
            send(client, {
                type: 'error',
                code: 'SERVER_ERROR',
                message: 'Erro interno no servidor multiplayer.'
            });
        });
    });

    ws.on('close', (code, reason) => {
        void cleanupClient(client, Number(code) || 1006, reason?.toString?.() || '');
    });

    ws.on('error', () => {
        // O evento close normalmente vem em seguida. Se não vier, remove apenas
        // o socket local; a presença Redis expira e permite reconexão.
        localClients.delete(client);
    });

    return client;
}

export async function listMultiplayerRooms() {
    if (!redis) {
        return {
            configured: false,
            protocol: PROTOCOL_VERSION,
            rooms: []
        };
    }

    const codes = await redis.zrevrange(ROOM_INDEX_KEY, 0, 99);
    const rooms = [];

    for (const code of codes) {
        const state = await normalizeRoomState(code);
        if (!state?.room) continue;

        const hostMember = state.members.find(member => member.clientId === state.room.hostId);

        rooms.push({
            code: state.room.code,
            worldName: state.room.world?.worldName || 'Mundo Multiplayer',
            mode: state.room.world?.gameMode || 'survival',
            version: state.room.version,
            players: state.members.length,
            hostName: hostMember?.name || 'Player',
            pvp: state.room.pvp,
            world: state.room.world,
            createdAt: state.room.createdAt,
            lan: false
        });
    }

    return {
        configured: true,
        protocol: PROTOCOL_VERSION,
        rooms
    };
}

export function multiplayerServerInfo() {
    return {
        name: 'Project Minecraft Multiplayer',
        protocol: PROTOCOL_VERSION,
        configured: Boolean(redis),
        transport: 'vercel-websocket',
        instanceId: INSTANCE_ID
    };
}
