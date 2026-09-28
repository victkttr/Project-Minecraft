import {
    generateStructuresForChunk
} from './structures.js';

import {
    getWorldSeed,
    setWorldSeed
} from './world_seed.js';

let activeSeed = null;

self.onmessage = event => {
    const data = event?.data || {};
    const id = Number(data.id);

    if (!Number.isFinite(id)) {
        return;
    }

    try {
        const seed = data.seed;

        if (
            activeSeed !== seed ||
            getWorldSeed() !== seed
        ) {
            setWorldSeed(seed);
            activeSeed = seed;
        }

        const operations = [];

        generateStructuresForChunk({
            chunkX: Number(data.chunkX) || 0,
            chunkZ: Number(data.chunkZ) || 0,
            chunkSize: Number(data.chunkSize) || 16,

            setBlock(x, y, z, blockType) {
                operations.push([
                    1,
                    x,
                    y,
                    z,
                    blockType
                ]);
            },

            clearBlock(x, y, z) {
                operations.push([
                    0,
                    x,
                    y,
                    z
                ]);
            }
        });

        self.postMessage({
            id,
            operations
        });
    }
    catch (error) {
        self.postMessage({
            id,
            error:
                error?.message ||
                String(error)
        });
    }
};
