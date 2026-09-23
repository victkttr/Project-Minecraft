import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import {
    cpSync,
    existsSync,
    mkdirSync
} from 'node:fs';

const root = import.meta.dirname;

const multiplayerPort =
    Number(
        process.env.MINECRAFT_MULTIPLAYER_PORT
    ) || 8787;

const multiplayerHttpTarget =
    `http://127.0.0.1:${multiplayerPort}`;

const multiplayerWsTarget =
    `ws://127.0.0.1:${multiplayerPort}`;

/*
 * O jogo usa muitos arquivos através de URLs como:
 *
 * /textures/block/stone.png
 * /sounds/step/grass1.ogg
 * /assets/player/steve.png
 *
 * Eles não são imports JS, então precisamos garantir
 * que essas pastas também sejam copiadas para /dist.
 */
function copyStaticFolders() {
    const folders = [
        'assets',
        'textures',
        'sounds',
        'audio',
        'ui'
    ];

    return {
        name: 'project-minecraft-static-files',

        closeBundle() {
            const dist = resolve(root, 'dist');

            mkdirSync(dist, {
                recursive: true
            });

            for (const folder of folders) {
                const source = resolve(root, folder);

                if (!existsSync(source)) {
                    continue;
                }

                cpSync(
                    source,
                    resolve(dist, folder),
                    {
                        recursive: true,
                        force: true
                    }
                );
            }
        }
    };
}

export default defineConfig({
    server: {
        proxy: {
            // Rotas usadas pelo build de produção. Localmente o Vite encaminha
            // para o relay Node em :8787; na Vercel /api é atendido por Functions.
            '/api/rooms': {
                target: multiplayerHttpTarget,
                changeOrigin: true,
                rewrite: path => path.replace(/^\/api\/rooms/, '/rooms')
            },

            '/api/multiplayer-ws': {
                target: multiplayerWsTarget,
                changeOrigin: true,
                ws: true,
                rewrite: path => path.replace(/^\/api\/multiplayer-ws/, '/')
            },

            // Mantidos por compatibilidade com builds/saves antigos.
            '/multiplayer-api': {
                target: multiplayerHttpTarget,
                changeOrigin: true,
                rewrite: path =>
                    path.replace(
                        /^\/multiplayer-api/,
                        ''
                    ) || '/'
            },

            '/multiplayer-ws': {
                target: multiplayerWsTarget,
                changeOrigin: true,
                ws: true,
                rewrite: path =>
                    path.replace(
                        /^\/multiplayer-ws/,
                        '/'
                    )
            }
        }
    },

    input: {
        main: resolve(root, 'index.html'),

        menu: resolve(
            root,
            'menu/index.html'
        ),

        sandbox: resolve(
            root,
            'sandbox/index.html'
        ),

        createWorld: resolve(
            root,
            'create_world/index.html'
        ),

        game: resolve(
            root,
            'game/game.html'
        ),

        craftBlast: resolve(
            root,
            'craft_blast/index.html'
        )
    },

    plugins: [
        copyStaticFolders()
    ]
});