const http = require('http');
const crypto = require('crypto');

const PORT = Number(process.env.MINECRAFT_MULTIPLAYER_PORT || 8787);
const HOST = process.env.MINECRAFT_MULTIPLAYER_HOST || '0.0.0.0';
const PROTOCOL_VERSION = 'pm-mp-3';
const MAX_ROOM_PLAYERS = Math.max(2, Number(process.env.MINECRAFT_MAX_ROOM_PLAYERS) || 32);
const MAX_FRAME_BYTES = Math.max(64 * 1024, Number(process.env.MINECRAFT_MAX_FRAME_BYTES) || 32 * 1024 * 1024);
const MAX_CLIENT_BUFFER_BYTES = MAX_FRAME_BYTES + 64 * 1024;

const rooms = new Map();
const clients = new Set();

function makeRoomCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let result = '';
    do {
        const bytes = crypto.randomBytes(6);
        result = Array.from(bytes, (value, index) => {
            if (index === 3) return `-${alphabet[value % alphabet.length]}`;
            return alphabet[value % alphabet.length];
        }).join('');
    } while (rooms.has(result));
    return result;
}

function sanitizeText(value, max = 160) {
    return String(value || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
}

function roomSummary(room) {
    const hostMember = room.members.get(room.hostId);
    return {
        code: room.code,
        worldName: room.world?.worldName || 'Mundo Multiplayer',
        mode: room.world?.gameMode || 'survival',
        version: room.version,
        players: room.members.size,
        hostName: hostMember?.name || 'Player',
        pvp: room.pvp,
        world: room.world,
        createdAt: room.createdAt,
        lan: true
    };
}

function memberPublic(member, room) {
    return {
        id: member.clientId,
        name: member.name,
        joinedAt: member.joinedAt,
        ping: Number(member.ping) || 0,
        host: room.hostId === member.clientId
    };
}

function roomState(room) {
    return {
        type: 'room_state',
        code: room.code,
        pvp: room.pvp,
        hostId: room.hostId,
        world: room.world,
        players: Array.from(room.members.values()).map(member => memberPublic(member, room))
    };
}

function encodeFrame(text) {
    const payload = Buffer.from(text);
    const length = payload.length;
    let header;

    if (length < 126) {
        header = Buffer.allocUnsafe(2);
        header[0] = 0x81;
        header[1] = length;
    }
    else if (length < 65536) {
        header = Buffer.allocUnsafe(4);
        header[0] = 0x81;
        header[1] = 126;
        header.writeUInt16BE(length, 2);
    }
    else {
        header = Buffer.allocUnsafe(10);
        header[0] = 0x81;
        header[1] = 127;
        header.writeBigUInt64BE(BigInt(length), 2);
    }

    return Buffer.concat([header, payload]);
}

function send(client, payload) {
    if (!client || client.socket.destroyed) return;
    try {
        client.socket.write(encodeFrame(JSON.stringify(payload)));
    }
    catch {}
}

function broadcast(room, payload, exceptId = null) {
    if (!room) return;
    for (const member of room.members.values()) {
        if (exceptId && member.clientId === exceptId) continue;
        send(member.client, payload);
    }
}

function closeClient(client, code = 1000, reason = '') {
    if (!client || client.socket.destroyed) return;
    try {
        const reasonBuffer = Buffer.from(String(reason).slice(0, 100));
        const payload = Buffer.allocUnsafe(2 + reasonBuffer.length);
        payload.writeUInt16BE(code, 0);
        reasonBuffer.copy(payload, 2);
        const header = Buffer.from([0x88, payload.length]);
        client.socket.write(Buffer.concat([header, payload]));
    }
    catch {}
    client.socket.end();
}

function removeFromRoom(client, reason = 'left') {
    const room = client.roomCode ? rooms.get(client.roomCode) : null;
    if (!room || !client.clientId) return;

    const leaving = room.members.get(client.clientId);
    if (!leaving) return;

    room.members.delete(client.clientId);
    client.roomCode = null;

    broadcast(room, {
        type: 'system',
        event: 'player_left',
        player: memberPublic(leaving, room),
        reason
    });

    if (room.members.size === 0) {
        rooms.delete(room.code);
        return;
    }

    if (room.hostId === client.clientId) {
        const nextHost = Array.from(room.members.values())
            .sort((a, b) => a.joinedAt - b.joinedAt)[0];
        room.hostId = nextHost.clientId;
        broadcast(room, {
            type: 'host_changed',
            hostId: room.hostId,
            hostName: nextHost.name
        });
    }

    broadcast(room, roomState(room));
}

function joinRoom(client, room) {
    if (!room.members.has(client.clientId) && room.members.size >= MAX_ROOM_PLAYERS) {
        send(client, {
            type: 'error',
            code: 'ROOM_FULL',
            message: `Sala cheia (${MAX_ROOM_PLAYERS} jogadores).`
        });
        return false;
    }

    const kickExpiresAt = room.kicks.get(client.clientId) || 0;
    if (kickExpiresAt > Date.now()) {
        const remainingSeconds = Math.ceil((kickExpiresAt - Date.now()) / 1000);
        send(client, {
            type: 'error',
            code: 'KICK_COOLDOWN',
            message: `Você foi expulso. Tente novamente em ${remainingSeconds}s.`
        });
        return false;
    }
    if (kickExpiresAt) room.kicks.delete(client.clientId);

    if (room.bans.has(client.clientId)) {
        send(client, { type: 'error', code: 'BANNED', message: 'Você foi banido desta sessão.' });
        return false;
    }

    removeFromRoom(client, 'switch_room');

    const existingMember = room.members.get(client.clientId) || null;
    if (existingMember && existingMember.client !== client) {
        existingMember.client.roomCode = null;
        closeClient(existingMember.client, 4000, 'reconnected');
        room.members.delete(client.clientId);
    }

    const member = {
        client,
        clientId: client.clientId,
        name: client.name,
        joinedAt: existingMember?.joinedAt || Date.now(),
        ping: existingMember?.ping || 0,
        lastState: existingMember?.lastState || null
    };

    room.members.set(client.clientId, member);
    client.roomCode = room.code;

    send(client, {
        type: 'room_joined',
        code: room.code,
        hostId: room.hostId,
        pvp: room.pvp,
        world: room.world,
        isHost: room.hostId === client.clientId
    });

    broadcast(room, {
        type: 'system',
        event: 'player_joined',
        player: memberPublic(member, room)
    }, client.clientId);

    broadcast(room, roomState(room));

    if (room.hostId !== client.clientId) {
        const host = room.members.get(room.hostId);
        send(host?.client, {
            type: 'snapshot_request',
            requesterId: client.clientId
        });
    }

    for (const existing of room.members.values()) {
        if (existing.clientId !== client.clientId && existing.lastState) {
            send(client, {
                type: 'player_state',
                playerId: existing.clientId,
                name: existing.name,
                state: existing.lastState
            });
        }
    }

    return true;
}

function handleMessage(client, message) {
    let data;
    try { data = JSON.parse(message); }
    catch { return; }
    if (!data || typeof data !== 'object') return;

    if (data.type === 'hello') {
        client.clientId = sanitizeText(data.clientId, 80) || crypto.randomUUID();
        client.name = sanitizeText(data.name, 24) || 'Player';
        client.version = sanitizeText(data.version, 24) || PROTOCOL_VERSION;
        send(client, { type: 'hello', protocol: PROTOCOL_VERSION, clientId: client.clientId });
        return;
    }

    if (!client.clientId) {
        send(client, { type: 'error', code: 'HELLO_REQUIRED', message: 'Identidade multiplayer não inicializada.' });
        return;
    }

    if (data.type === 'create_room') {
        const code = makeRoomCode();
        const room = {
            code,
            version: client.version,
            createdAt: Date.now(),
            hostId: client.clientId,
            pvp: data.pvp !== false,
            world: {
                id: sanitizeText(data.world?.id, 100),
                worldName: sanitizeText(data.world?.worldName, 40) || 'Mundo Multiplayer',
                seed: sanitizeText(data.world?.seed, 180) || 'default',
                gameMode: data.world?.gameMode === 'creative' ? 'creative' : 'survival',
                worldType: data.world?.worldType === 'superflat' ? 'superflat' : 'normal',
                cheatsEnabled: Boolean(data.world?.cheatsEnabled)
            },
            members: new Map(),
            bans: new Set(),
            kicks: new Map()
        };
        rooms.set(code, room);
        joinRoom(client, room);
        return;
    }

    if (data.type === 'join_room') {
        const code = sanitizeText(data.code, 10).toUpperCase();
        const room = rooms.get(code);
        if (!room) {
            send(client, { type: 'error', code: 'ROOM_NOT_FOUND', message: 'Sala não encontrada ou já encerrada.' });
            return;
        }
        if (room.version !== client.version) {
            send(client, { type: 'error', code: 'VERSION_MISMATCH', message: 'VERSÃO INCOMPATÍVEL', roomVersion: room.version });
            return;
        }
        joinRoom(client, room);
        return;
    }

    const room = client.roomCode ? rooms.get(client.roomCode) : null;
    const member = room?.members.get(client.clientId);
    if (!room || !member) return;
    const isHost = room.hostId === client.clientId;

    if (data.type === 'chat') {
        const text = sanitizeText(data.text, 180);
        if (!text) return;
        broadcast(room, { type: 'chat', playerId: client.clientId, name: client.name, text, at: Date.now() });
        return;
    }

    if (data.type === 'player_state') {
        member.lastState = data.state && typeof data.state === 'object'
            ? { ...(member.lastState || {}), ...data.state }
            : member.lastState;
        broadcast(room, { type: 'player_state', playerId: client.clientId, name: client.name, state: member.lastState }, client.clientId);
        return;
    }

    if (data.type === 'set_ping') {
        member.ping = Math.max(0, Math.min(9999, Number(data.ping) || 0));
        broadcast(room, {
            type: 'player_ping',
            playerId: client.clientId,
            ping: member.ping
        }, client.clientId);
        return;
    }

    if (data.type === 'latency_ping') {
        send(client, { type: 'latency_pong', token: data.token });
        return;
    }

    if (data.type === 'combat_request') {
        if (!room.pvp || isHost) return;
        send(room.members.get(room.hostId)?.client, {
            type: 'combat_request',
            request: data.request && typeof data.request === 'object' ? data.request : {},
            authorId: client.clientId
        });
        return;
    }

    if (data.type === 'combat_commit' && isHost) {
        if (!room.pvp) return;
        broadcast(room, {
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
            send(room.members.get(room.hostId)?.client, {
                type: 'mining_intent',
                intent: data.intent,
                authorId: client.clientId
            });
        }
        return;
    }

    if (data.type === 'block_action') {
        if (isHost) {
            broadcast(room, { type: 'block_commit', action: data.action, authorId: client.clientId }, client.clientId);
        }
        else {
            send(room.members.get(room.hostId)?.client, {
                type: 'block_request',
                action: data.action,
                authorId: client.clientId,
                requestId: sanitizeText(data.requestId, 80)
            });
        }
        return;
    }

    if (data.type === 'block_commit' && isHost) {
        broadcast(room, {
            type: 'block_commit',
            action: data.action,
            authorId: sanitizeText(data.authorId, 80) || client.clientId,
            requestId: sanitizeText(data.requestId, 80)
        }, client.clientId);
        return;
    }

    if (data.type === 'block_reject' && isHost) {
        const target = room.members.get(sanitizeText(data.targetId, 80));
        send(target?.client, { type: 'block_reject', action: data.action, authoritative: data.authoritative });
        return;
    }

    if (data.type === 'world_snapshot' && isHost) {
        const target = room.members.get(sanitizeText(data.targetId, 80));
        send(target?.client, { type: 'world_snapshot', snapshot: data.snapshot });
        return;
    }

    if (data.type === 'environment_state' && isHost) {
        broadcast(room, {
            type: 'environment_state',
            state: data.state && typeof data.state === 'object' ? data.state : {}
        }, client.clientId);
        return;
    }

    if (data.type === 'pvp' && isHost) {
        room.pvp = Boolean(data.enabled);
        broadcast(room, { type: 'pvp', enabled: room.pvp });
        broadcast(room, roomState(room));
        return;
    }

    if ((data.type === 'kick' || data.type === 'ban') && isHost) {
        const targetId = sanitizeText(data.targetId, 80);
        if (!targetId || targetId === client.clientId) return;
        const target = room.members.get(targetId);
        if (!target) return;
        if (data.type === 'ban') room.bans.add(targetId);
        if (data.type === 'kick') room.kicks.set(targetId, Date.now() + 5 * 60 * 1000);
        send(target.client, {
            type: 'removed',
            reason: data.type === 'ban' ? 'ban' : 'kick',
            message: data.type === 'ban' ? 'Você foi banido desta sessão.' : 'Você foi expulso da partida.'
        });
        closeClient(target.client, 4001, data.type);
        return;
    }
}

function consumeFrames(client, chunk) {
    if (client.buffer.length + chunk.length > MAX_CLIENT_BUFFER_BYTES) {
        closeClient(client, 1009, 'message too large');
        return;
    }

    client.buffer = Buffer.concat([client.buffer, chunk]);

    while (client.buffer.length >= 2) {
        const first = client.buffer[0];
        const second = client.buffer[1];
        const opcode = first & 0x0f;
        const masked = Boolean(second & 0x80);
        let length = second & 0x7f;
        let offset = 2;

        if (length === 126) {
            if (client.buffer.length < 4) return;
            length = client.buffer.readUInt16BE(2);
            offset = 4;
        }
        else if (length === 127) {
            if (client.buffer.length < 10) return;
            const big = client.buffer.readBigUInt64BE(2);
            if (big > BigInt(Number.MAX_SAFE_INTEGER)) return closeClient(client, 1009, 'frame too large');
            length = Number(big);
            offset = 10;
        }

        if (length > MAX_FRAME_BYTES) {
            closeClient(client, 1009, 'frame too large');
            return;
        }

        const maskLength = masked ? 4 : 0;
        if (client.buffer.length < offset + maskLength + length) return;

        let mask;
        if (masked) {
            mask = client.buffer.subarray(offset, offset + 4);
            offset += 4;
        }

        const payload = Buffer.from(client.buffer.subarray(offset, offset + length));
        client.buffer = client.buffer.subarray(offset + length);

        if (masked) {
            for (let i = 0; i < payload.length; i += 1) payload[i] ^= mask[i % 4];
        }

        if (opcode === 0x8) {
            client.socket.end();
            return;
        }
        if (opcode === 0x9) {
            const header = Buffer.from([0x8a, payload.length]);
            client.socket.write(Buffer.concat([header, payload]));
            continue;
        }
        if (opcode === 0x1) {
            handleMessage(client, payload.toString('utf8'));
        }
    }
}

const server = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'OPTIONS') {
        res.writeHead(204, {
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
        });
        return res.end();
    }

    if (req.url === '/rooms') {
        const data = Array.from(rooms.values()).map(roomSummary);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ protocol: PROTOCOL_VERSION, rooms: data }));
    }

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ name: 'Project Minecraft Multiplayer', protocol: PROTOCOL_VERSION, rooms: rooms.size }));
});

server.on('upgrade', (req, socket) => {
    if (req.headers.upgrade?.toLowerCase() !== 'websocket') return socket.destroy();
    const key = req.headers['sec-websocket-key'];
    if (!key) return socket.destroy();

    const accept = crypto
        .createHash('sha1')
        .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
        .digest('base64');

    socket.write([
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '\r\n'
    ].join('\r\n'));

    const client = {
        socket,
        buffer: Buffer.alloc(0),
        clientId: null,
        name: 'Player',
        version: PROTOCOL_VERSION,
        roomCode: null
    };

    clients.add(client);
    socket.setNoDelay(true);
    socket.setKeepAlive(true, 15000);
    socket.on('data', chunk => consumeFrames(client, chunk));
    socket.on('close', () => {
        removeFromRoom(client, 'disconnect');
        clients.delete(client);
    });
    socket.on('error', () => {
        removeFromRoom(client, 'error');
        clients.delete(client);
    });
});

server.listen(PORT, HOST, () => {
    console.log(`[Multiplayer] signaling/relay online em ws://${HOST}:${PORT}`);
    console.log(`[Multiplayer] salas LAN em http://${HOST}:${PORT}/rooms`);
});

process.on('SIGINT', () => {
    for (const client of clients) closeClient(client, 1001, 'server shutdown');
    server.close(() => process.exit(0));
});
