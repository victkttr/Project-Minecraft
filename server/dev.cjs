const { spawn } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
const multiplayer = path.join(__dirname, 'multiplayer_server.cjs');

const children = [
    spawn(process.execPath, [multiplayer], { cwd: root, stdio: 'inherit' }),
    spawn(process.execPath, [viteBin, '--host', '0.0.0.0'], { cwd: root, stdio: 'inherit' })
];

function shutdown(signal = 'SIGTERM') {
    for (const child of children) {
        if (!child.killed) child.kill(signal);
    }
}

process.on('SIGINT', () => { shutdown('SIGINT'); process.exit(0); });
process.on('SIGTERM', () => { shutdown('SIGTERM'); process.exit(0); });

for (const child of children) {
    child.on('exit', code => {
        if (code && code !== 0) {
            shutdown();
            process.exitCode = code;
        }
    });
}
