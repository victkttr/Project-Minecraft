import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import {
    registerMultiplayerSocket,
    multiplayerServerInfo
} from './_multiplayer_hub.mjs';

const server = createServer((request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.end(JSON.stringify(multiplayerServerInfo()));
});

const wss = new WebSocketServer({ server });

wss.on('connection', socket => {
    registerMultiplayerSocket(socket);
});

export default server;
