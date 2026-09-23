import { listMultiplayerRooms } from './_multiplayer_hub.mjs';

export default async function handler(_request, response) {
    response.setHeader('Cache-Control', 'no-store, max-age=0');
    response.setHeader('Access-Control-Allow-Origin', '*');

    try {
        const payload = await listMultiplayerRooms();
        response.status(200).json(payload);
    }
    catch (error) {
        console.error('[Multiplayer/rooms]', error?.message || error);
        response.status(500).json({
            configured: false,
            protocol: 'pm-mp-3',
            rooms: [],
            error: 'Falha ao consultar as salas multiplayer.'
        });
    }
}
