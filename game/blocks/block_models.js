/**
 * Minecraft-style model hints shared by world rendering, collisions and held items.
 *
 * The texture registry is generated from PNG names and therefore cannot describe
 * geometry on its own. Keeping geometry classification in one module prevents the
 * renderer, collision system and first-person item renderer from drifting apart.
 */

export const BLOCK_MODEL_KIND = Object.freeze({
    CUBE: 'cube',
    SLAB: 'slab',
    TORCH: 'torch',
    LANTERN: 'lantern',
    CROSS: 'cross',
    TALL_CROSS: 'tall_cross',
    GROUND_COVER: 'ground_cover'
});

const TORCH_BLOCKS = new Set([
    'torch',
    'soul_torch',
    'copper_torch',
    'redstone_torch',
    'redstone_torch_off'
]);

const LANTERN_BLOCKS = new Set([
    'lantern',
    'soul_lantern',
    'copper_lantern',
    'exposed_copper_lantern',
    'weathered_copper_lantern',
    'oxidized_copper_lantern'
]);

const TALL_CROSS_PLANT_EXACT = new Set([
    'lilac',
    'peony',
    'rose_bush',
    'sunflower'
]);

const CROSS_PLANT_EXACT = new Set([
    'short_grass',
    'short_dry_grass',
    'tall_grass',
    'tall_dry_grass',
    'fern',
    'large_fern',
    'dead_bush',
    'cactus_flower',
    'dandelion',
    'poppy',
    'cornflower',
    'azure_bluet',
    'blue_orchid',
    'oxeye_daisy',
    'allium',
    'lily_of_the_valley',
    'lilac',
    'peony',
    'rose_bush',
    'sunflower',
    'red_tulip',
    'orange_tulip',
    'pink_tulip',
    'white_tulip',
    'brown_mushroom',
    'red_mushroom',
    'torchflower',
    'wildflowers',
    'firefly_bush',
    'bush',
    'azalea_plant',
    'cave_vines',
    'cave_vines_lit',
    'cave_vines_plant',
    'cave_vines_plant_lit',
    'sugar_cane',
    'seagrass',
    'nether_sprouts',
    'crimson_roots',
    'warped_roots'
]);

const GROUND_COVER_EXACT = new Set([
    'pink_petals',
    'lily_pad'
]);

const SPRITE_HELD_PATTERNS = [
    /_door$/,
    /_trapdoor$/,
    /_sign$/,
    /_hanging_sign$/,
    /_banner$/,
    /_bed$/,
    /_candle(?:_lit)?$/,
    /_lantern$/,
    /^lantern$/,
    /^soul_lantern$/,
    /^ladder$/,
    /_rail(?:_corner|_on)?$/,
    /^rail(?:_corner)?$/,
    /_carpet$/,
    /_glass_pane$/,
    /_bars$/,
    /^iron_bars$/,
    /^flower_pot$/,
    /^brewing_stand$/,
    /^bell$/,
    /^chain$/,
    /_chain$/
];

function normalize(type) {
    return String(type || '').trim().toLowerCase();
}

export function isTorchBlock(type) {
    return TORCH_BLOCKS.has(normalize(type));
}

export function isLanternBlock(type) {
    return LANTERN_BLOCKS.has(normalize(type));
}

/** Pixel crop used by the project's real 16x16 torch PNGs. Values were
 * derived from the non-transparent bounds in textures/block/*.png so world
 * and held-item geometry sample the same pixels instead of stretching alpha.
 */
export function getTorchTextureCrop(type) {
    const id = normalize(type);

    if (id === 'redstone_torch') {
        return {
            uMin: 6 / 16,
            uMax: 10 / 16,
            vMin: 0,
            vMax: 11 / 16
        };
    }

    return {
        uMin: 7 / 16,
        uMax: 9 / 16,
        vMin: 0,
        vMax: 10 / 16
    };
}

export function isSlabBlock(type) {
    const id = normalize(type);
    return id.endsWith('_slab') || id === 'slab';
}

export function isTallCrossPlantBlock(type) {
    return TALL_CROSS_PLANT_EXACT.has(normalize(type));
}

export function isCrossPlantBlock(type) {
    const id = normalize(type);

    if (!id) return false;
    if (CROSS_PLANT_EXACT.has(id)) return true;

    if (
        /_sapling$/.test(id) ||
        /_propagule$/.test(id) ||
        /^(?:wheat|carrots|potatoes|beetroots)_stage\d+$/.test(id) ||
        /^(?:pumpkin|melon)_stem(?:_attached)?$/.test(id) ||
        /^torchflower_crop_stage\d+$/.test(id) ||
        /^pointed_dripstone_(?:up|down)_/.test(id)
    ) {
        return true;
    }

    return false;
}

export function isGroundCoverBlock(type) {
    const id = normalize(type);

    return (
        GROUND_COVER_EXACT.has(id) ||
        id === 'rail' ||
        id === 'rail_corner' ||
        id.endsWith('_rail') ||
        id.endsWith('_rail_on') ||
        id.endsWith('_carpet')
    );
}

export function getBlockModelKind(type) {
    if (isTorchBlock(type)) return BLOCK_MODEL_KIND.TORCH;
    if (isLanternBlock(type)) return BLOCK_MODEL_KIND.LANTERN;
    if (isSlabBlock(type)) return BLOCK_MODEL_KIND.SLAB;
    if (isTallCrossPlantBlock(type)) return BLOCK_MODEL_KIND.TALL_CROSS;
    if (isCrossPlantBlock(type)) return BLOCK_MODEL_KIND.CROSS;
    if (isGroundCoverBlock(type)) return BLOCK_MODEL_KIND.GROUND_COVER;
    return BLOCK_MODEL_KIND.CUBE;
}

/**
 * Local-space collision bounds for solid blocks, where a normal voxel occupies
 * [-0.5, 0.5] on all axes. Geometry without meaningful collision is filtered by
 * isBlockSolid before this helper is used.
 */
export function getBlockCollisionBounds(type) {
    if (isSlabBlock(type)) {
        return {
            minX: -0.5,
            maxX: 0.5,
            minY: -0.5,
            maxY: 0,
            minZ: -0.5,
            maxZ: 0.5
        };
    }

    return {
        minX: -0.5,
        maxX: 0.5,
        minY: -0.5,
        maxY: 0.5,
        minZ: -0.5,
        maxZ: 0.5
    };
}

export function getBlockSelectionBounds(type) {
    const kind = getBlockModelKind(type);

    if (kind === BLOCK_MODEL_KIND.SLAB) {
        return getBlockCollisionBounds(type);
    }

    if (kind === BLOCK_MODEL_KIND.TORCH) {
        return {
            minX: -1 / 16,
            maxX: 1 / 16,
            minY: -0.5,
            maxY: 0.125,
            minZ: -1 / 16,
            maxZ: 1 / 16
        };
    }

    if (kind === BLOCK_MODEL_KIND.LANTERN) {
        return {
            minX: -0.24,
            maxX: 0.24,
            minY: -0.5,
            maxY: 0.20,
            minZ: -0.24,
            maxZ: 0.24
        };
    }

    if (kind === BLOCK_MODEL_KIND.GROUND_COVER) {
        return {
            minX: -0.46,
            maxX: 0.46,
            minY: -0.5,
            maxY: -0.44,
            minZ: -0.46,
            maxZ: 0.46
        };
    }

    if (kind === BLOCK_MODEL_KIND.CROSS) {
        return {
            minX: -0.40,
            maxX: 0.40,
            minY: -0.5,
            maxY: 0.5,
            minZ: -0.40,
            maxZ: 0.40
        };
    }

    if (kind === BLOCK_MODEL_KIND.TALL_CROSS) {
        return {
            minX: -0.40,
            maxX: 0.40,
            minY: -0.5,
            maxY: 1.5,
            minZ: -0.40,
            maxZ: 0.40
        };
    }

    return getBlockCollisionBounds(type);
}

export function shouldUseSpriteHeldModel(type) {
    const id = normalize(type);

    if (!id) return false;

    const kind = getBlockModelKind(id);

    if (
        kind === BLOCK_MODEL_KIND.CROSS ||
        kind === BLOCK_MODEL_KIND.TALL_CROSS ||
        kind === BLOCK_MODEL_KIND.GROUND_COVER
    ) {
        return true;
    }

    return SPRITE_HELD_PATTERNS.some(pattern => pattern.test(id));
}

export function getRepresentativeBlockTexture(definition) {
    if (!definition) return null;

    return (
        definition.all ||
        definition.front ||
        definition.side ||
        definition.south ||
        definition.north ||
        definition.east ||
        definition.west ||
        definition.bottom ||
        definition.top ||
        Object.values(definition)[0] ||
        null
    );
}
