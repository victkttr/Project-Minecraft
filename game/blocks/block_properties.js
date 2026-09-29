import { BLOCK_REGISTRY } from './block_registry.js';
import { BLOCK_SOUND_MAP } from './block_sound_map.js';
import {
    BLOCK_MODEL_KIND,
    getBlockModelKind
} from './block_models.js';

const cachedProperties = new Map();

const NON_SOLID_PATTERNS = [
    'water_',
    'water',

    'lava_',
    'lava',

    'torch',

    'flower',
    'sapling',

    'short_grass',
    'tall_grass',
    'dry_grass',

    'fern',
    'vine',

    'pointed_dripstone',
    'azalea_plant',
    'lichen',

    'rail',

    'mushroom',

    'seagrass',
    'kelp',

    'lily_pad',
    'carpet',

    'dandelion',
    'poppy',
    'tulip',
    'orchid',
    'daisy',
    'bluet',
    'petal',
    'bush',

    'carrots_stage',
    'potatoes_stage',
    'beetroots_stage',
    'pumpkin_stem',
    
    'crop',
    'wheat_stage',
    'bamboo_stalk',
    'bamboo_stage',
    'sugar_cane'

];

function matchesAny(
    blockType,
    patterns
) {
    return patterns.some(
        pattern =>
            blockType.includes(pattern)
    );
}

export function getBlockSoundType(blockType) {
    const normalized = String(blockType || '').toLowerCase();
    if (!normalized || isBlockLiquid(normalized)) return null;
    return BLOCK_SOUND_MAP[normalized] ?? getBlockFallbackSoundType(normalized);
}

export function getBlockFallbackSoundType(blockType) {
    const t = String(blockType || '').toLowerCase();

    if (!t || isBlockLiquid(t)) return null;

    if (t.includes('glass') || t.includes('ice')) return 'glass';
    if (t.includes('wool') || t.includes('carpet')) return 'cloth';
    if (t.includes('snow')) return 'snow';
    if (t === 'sand' || t === 'red_sand' || t.includes('sandstone') || t.includes('suspicious_sand')) return 'sand';
    if (t === 'gravel' || t.includes('suspicious_gravel')) return 'gravel';
    if (t.includes('coral')) return 'coral';
    if (t.includes('leaves') || t.includes('grass') || t.includes('fern') || t.includes('flower') || t.includes('sapling') || t.includes('bush') || t.includes('moss') || t.includes('vine')) return 'grass';
    if (t === 'mud' || t === 'packed_mud' || t.includes('muddy_mangrove')) return 'wet_grass';

    if (
        t.includes('_log') || t.includes('_wood') || t.includes('_stem') || t.includes('_hyphae') ||
        t.includes('planks') || t.includes('bookshelf') || t.includes('crafting_table') ||
        t.includes('chest') || t.includes('barrel') || t.includes('ladder') ||
        (t.includes('door') && !t.includes('iron_') && !t.includes('copper_')) ||
        (t.includes('trapdoor') && !t.includes('iron_') && !t.includes('copper_')) ||
        (t.includes('fence') && !t.includes('iron_')) || t.includes('_sign') || t.includes('_shelf')
    ) return 'wood';

    return 'stone';
}

export function getBlockTintType(
    blockType
) {
    const normalized =
        String(blockType || '')
            .toLowerCase();

    if (
        normalized === 'grass_block' ||
        normalized.includes('grass_block_top') ||
        normalized === 'short_grass' ||
        normalized === 'tall_grass' ||
        normalized === 'fern' ||
        normalized === 'large_fern'
    ) {
        return 'grass';
    }

    if (
        normalized.includes('leaves') ||
        normalized.includes('vine')
    ) {
        return 'foliage';
    }

    if (
        normalized === 'water_still' ||
        normalized === 'water_flow'
    ) {
        return 'water';
    }

    return null;
}

// Neutral item/hand tint used when a biome-specific block is shown outside
// the world (inventory, dropped item or held item). The world renderer keeps
// using the local biome tint; item representations use a stable Minecraft-like
// default so leaves/grass never appear as raw gray tint masks.
export function getDefaultBlockItemTint(
    blockType,
    texturePath = ''
) {
    const normalized = String(blockType || '').toLowerCase();
    const tintType = getBlockTintType(normalized);

    if (tintType === 'foliage') {
        return 0x62a84a;
    }

    if (tintType === 'grass') {
        // Grass-block side textures already contain dirt and an overlay. Only
        // tint its top mask; crossed grass/fern sprites are fully tintable.
        if (
            normalized === 'grass_block' &&
            texturePath &&
            !String(texturePath).includes('grass_block_top')
        ) {
            return null;
        }
        return 0x7fb238;
    }

    if (tintType === 'water') {
        return 0x3f76e4;
    }

    return null;
}

export function isBlockLiquid(
    blockType
) {
    const normalized =
        String(blockType || '')
            .toLowerCase();

    return (
        normalized === 'water_still' ||
        normalized === 'water_flow' ||
        normalized === 'lava_still' ||
        normalized === 'lava_flow'
    );
}

export function isBlockSolid(
    blockType
) {
    const normalized =
        String(blockType || '')
            .toLowerCase();

    if (
        !normalized ||
        isBlockLiquid(normalized)
    ) {
        return false;
    }

    if (
        normalized === 'grass_block' ||
        normalized === 'dirt' ||
        normalized === 'snow'
    ) {
        return true;
    }

    const modelKind =
        getBlockModelKind(
            normalized
        );

    // Decorative plants/ground cover/torches must never behave as full
    // collision voxels. This keeps visual model classification and physics in
    // sync, preventing tall flowers such as lilac/peony from blocking players.
    if (
        modelKind === BLOCK_MODEL_KIND.CROSS ||
        modelKind === BLOCK_MODEL_KIND.TALL_CROSS ||
        modelKind === BLOCK_MODEL_KIND.GROUND_COVER ||
        modelKind === BLOCK_MODEL_KIND.TORCH
    ) {
        return false;
    }

    return !matchesAny(
        normalized,
        NON_SOLID_PATTERNS
    );
}

export function isBlockTransparent(
    blockType
) {
    const normalized =
        String(blockType || '')
            .toLowerCase();

    return (
        isBlockLiquid(normalized) ||
        normalized.includes('leaves') ||
        normalized.includes('glass') ||
        normalized.includes('ice')
    );
}

export function isBlockOccluding(
    blockType
) {
    return (
        isBlockSolid(blockType) &&
        !isBlockTransparent(blockType)
    );
}

export function getBlockProperties(
    blockType
) {
    const normalized =
        String(blockType || '')
            .toLowerCase();

    if (
        cachedProperties.has(normalized)
    ) {
        return cachedProperties.get(
            normalized
        );
    }

    const properties =
        Object.freeze({
            id: normalized,

            textures:
                BLOCK_REGISTRY[normalized] ||
                null,

            sound:
                getBlockSoundType(
                    normalized
                ),

            tint:
                getBlockTintType(
                    normalized
                ),

            liquid:
                isBlockLiquid(
                    normalized
                ),

            solid:
                isBlockSolid(
                    normalized
                ),

            transparent:
                isBlockTransparent(
                    normalized
                ),

            occluding:
                isBlockOccluding(
                    normalized
                )
        });

    cachedProperties.set(
        normalized,
        properties
    );

    return properties;
}

export function hasRegisteredBlock(
    blockType
) {
    return Boolean(
        BLOCK_REGISTRY[
            String(blockType || '')
                .toLowerCase()
        ]
    );
}

const TOOL_TIER = Object.freeze({
    hand: -1,
    wooden: 0,
    golden: 0,
    stone: 1,
    copper: 1,
    iron: 2,
    diamond: 3,
    netherite: 3
});

const TOOL_SPEED = Object.freeze({
    wooden: 2,
    stone: 4,
    copper: 5,
    iron: 6,
    diamond: 8,
    netherite: 9,
    golden: 12
});

function includesAny(type, values) {
    return values.some(value => type.includes(value));
}

function exactAny(type, values) {
    return values.includes(type);
}

export function getBlockHardness(blockType) {
    const t = String(blockType || '').toLowerCase();
    if (!t || t === 'air') return 0;

    if (
        t === 'bedrock' || t === 'barrier' || t === 'structure_void' ||
        t.includes('command_block') || t.includes('end_portal') ||
        t === 'reinforced_deepslate'
    ) return Infinity;

    if (isBlockLiquid(t)) return Infinity;

    if (t === 'obsidian' || t === 'crying_obsidian') return 50;
    if (t === 'netherite_block') return 50;
    if (t === 'respawn_anchor') return 50;
    if (t === 'ancient_debris') return 30;
    if (t === 'ender_chest') return 22.5;

    if (t.includes('deepslate_') && t.endsWith('_ore')) return 4.5;
    if (t.endsWith('_ore')) return 3;
    if (t === 'deepslate' || t === 'cobbled_deepslate') return 3;
    if (includesAny(t, ['deepslate_brick', 'deepslate_tile'])) return 3.5;
    if (includesAny(t, ['copper_block', 'cut_copper', 'chiseled_copper', 'copper_grate', 'copper_bulb'])) return 3;
    if (includesAny(t, ['iron_block', 'gold_block', 'diamond_block', 'emerald_block', 'coal_block', 'redstone_block', 'raw_iron_block', 'raw_gold_block', 'raw_copper_block'])) return 5;
    if (t === 'lapis_block') return 3;
    if (includesAny(t, ['anvil'])) return 5;
    if (includesAny(t, ['iron_bars', 'iron_door', 'iron_trapdoor', 'hopper', 'cauldron'])) return 5;

    if (t === 'stone' || t === 'smooth_stone') return 1.5;
    if (t === 'cobblestone' || t === 'mossy_cobblestone') return 2;
    if (includesAny(t, ['stone_brick', 'blackstone', 'prismarine', 'end_stone', 'purpur'])) return 1.5;
    if (includesAny(t, ['brick']) && !t.includes('mud_brick')) return 2;
    if (includesAny(t, ['granite', 'diorite', 'andesite', 'calcite'])) return 1.5;
    if (includesAny(t, ['tuff'])) return 1.5;
    if (t === 'dripstone_block') return 1.5;
    if (includesAny(t, ['terracotta'])) return 1.25;
    if (includesAny(t, ['concrete']) && !t.includes('powder')) return 1.8;
    if (includesAny(t, ['quartz_block', 'quartz_bricks', 'quartz_pillar'])) return 0.8;
    if (t === 'netherrack') return 0.4;
    if (includesAny(t, ['nether_brick'])) return 2;
    if (includesAny(t, ['basalt'])) return 1.25;
    if (t === 'magma_block') return 0.5;

    if (includesAny(t, ['_log', '_wood', '_stem', '_hyphae', 'stripped_'])) return 2;
    if (includesAny(t, ['planks', '_stairs', '_slab', '_fence', '_fence_gate', '_door', '_trapdoor', '_sign', '_hanging_sign'])) {
        if (t.includes('iron_') || t.includes('copper_')) return 5;
        return 2;
    }
    if (t === 'crafting_table' || t === 'barrel' || t === 'chest' || t === 'trapped_chest') return 2.5;
    if (t === 'bookshelf' || t === 'chiseled_bookshelf') return 1.5;
    if (t === 'ladder') return 0.4;

    if (t === 'grass_block' || t === 'podzol' || t === 'mycelium') return 0.6;
    if (exactAny(t, ['dirt', 'coarse_dirt', 'rooted_dirt', 'farmland', 'dirt_path'])) return 0.5;
    if (t === 'gravel') return 0.6;
    if (t === 'sand' || t === 'red_sand' || t === 'suspicious_sand') return 0.5;
    if (t === 'suspicious_gravel') return 0.25;
    if (t === 'clay') return 0.6;
    if (t === 'mud' || t === 'packed_mud' || t.includes('mud_brick')) return t.includes('brick') ? 1.5 : 0.5;
    if (t === 'soul_sand' || t === 'soul_soil') return 0.5;

    if (t === 'snow') return 0.1;
    if (t === 'snow_block') return 0.2;
    if (t === 'powder_snow') return 0.25;
    if (t.includes('glass')) return 0.3;
    if (t === 'ice') return 0.5;
    if (t === 'packed_ice') return 0.5;
    if (t === 'blue_ice') return 2.8;

    if (t.includes('leaves')) return 0.2;
    if (t.includes('wool')) return 0.8;
    if (t.includes('carpet')) return 0.1;
    if (t === 'cobweb') return 4;
    if (includesAny(t, ['vine', 'lichen'])) return 0.2;
    if (includesAny(t, ['moss'])) return 0.1;
    if (includesAny(t, ['hay_block', 'dried_kelp_block', 'nether_wart_block', 'warped_wart_block', 'shroomlight', 'sponge'])) return 0.5;
    if (t.includes('sculk')) return t.includes('catalyst') ? 3 : 0.2;
    if (includesAny(t, ['flower', 'sapling', 'grass', 'fern', 'bush', 'mushroom', 'torch', 'rail', 'redstone_wire', 'repeater', 'comparator'])) return 0;

    if (t.includes('amethyst_block') || t === 'budding_amethyst') return 1.5;
    if (t.includes('amethyst_cluster') || t.includes('amethyst_bud')) return 1.5;

    return 1;
}

export function getPreferredTool(blockType) {
    const t = String(blockType || '').toLowerCase();
    if (!t) return null;

    if (t === 'cobweb') return 'sword';
    if (t.includes('wool') || t.includes('carpet')) return 'shears';

    if (
        t.includes('leaves') || t.includes('sculk') ||
        includesAny(t, ['hay_block', 'dried_kelp_block', 'nether_wart_block', 'warped_wart_block', 'shroomlight', 'sponge', 'target'])
    ) return 'hoe';

    if (
        includesAny(t, ['_log', '_wood', '_stem', '_hyphae', 'planks', 'bookshelf', 'crafting_table', 'chest', 'barrel', 'ladder']) ||
        (includesAny(t, ['door', 'trapdoor', 'fence', 'sign', 'shelf']) && !includesAny(t, ['iron_', 'copper_']))
    ) return 'axe';

    if (
        exactAny(t, ['dirt', 'coarse_dirt', 'rooted_dirt', 'grass_block', 'podzol', 'mycelium', 'farmland', 'dirt_path', 'sand', 'red_sand', 'gravel', 'clay', 'mud', 'soul_sand', 'soul_soil', 'snow', 'snow_block', 'powder_snow']) ||
        t.includes('concrete_powder') || t.includes('suspicious_')
    ) return 'shovel';

    if (
        t.endsWith('_ore') || includesAny(t, [
            'stone', 'cobblestone', 'deepslate', 'brick', 'tuff', 'calcite', 'dripstone',
            'terracotta', 'concrete', 'prismarine', 'purpur', 'quartz', 'netherrack', 'basalt',
            'obsidian', 'ancient_debris', 'netherite_block', 'furnace', 'anvil', 'hopper',
            'cauldron', 'iron_', 'gold_', 'copper_', 'diamond_block', 'emerald_block', 'lapis_block',
            'redstone_block', 'coal_block', 'amethyst'
        ])
    ) return 'pickaxe';

    return null;
}

export function getRequiredToolTier(blockType) {
    const t = String(blockType || '').toLowerCase();

    if (exactAny(t, ['obsidian', 'crying_obsidian', 'ancient_debris', 'netherite_block', 'respawn_anchor'])) return 3;

    if (
        includesAny(t, ['diamond_ore', 'emerald_ore', 'redstone_ore', 'gold_ore']) ||
        exactAny(t, ['diamond_block', 'emerald_block', 'gold_block', 'redstone_block'])
    ) return 2;

    if (
        includesAny(t, ['iron_ore', 'copper_ore', 'lapis_ore']) ||
        exactAny(t, ['iron_block', 'copper_block', 'lapis_block', 'raw_iron_block', 'raw_copper_block'])
    ) return 1;

    if (getPreferredTool(t) === 'pickaxe') return 0;

    return -1;
}

function parseTool(item) {
    const id = String(item || '').toLowerCase();
    if (!id) return { id: '', kind: 'hand', tier: 'hand', speed: 1 };

    const kinds = ['pickaxe', 'shovel', 'axe', 'hoe', 'sword', 'spear'];
    const kind = kinds.find(value => id.endsWith(`_${value}`)) || (id === 'shears' ? 'shears' : 'other');
    const tier = ['wooden', 'stone', 'copper', 'iron', 'diamond', 'netherite', 'golden'].find(value => id.startsWith(`${value}_`)) || 'hand';
    return { id, kind, tier, speed: TOOL_SPEED[tier] || 1 };
}

export function isCorrectToolForDrops(blockType, heldItem) {
    const preferred = getPreferredTool(blockType);
    const requiredTier = getRequiredToolTier(blockType);
    const tool = parseTool(heldItem);

    if (requiredTier < 0) return true;

    if (preferred !== 'pickaxe' || tool.kind !== 'pickaxe') return false;
    return (TOOL_TIER[tool.tier] ?? -1) >= requiredTier;
}

export function getToolMiningSpeed(blockType, heldItem) {
    const t = String(blockType || '').toLowerCase();
    const preferred = getPreferredTool(t);
    const tool = parseTool(heldItem);

    if (t === 'cobweb' && tool.kind === 'sword') return 15;
    if (t === 'cobweb' && tool.kind === 'shears') return 15;
    if (t.includes('wool') && tool.kind === 'shears') return 5;
    if ((t.includes('leaves') || t.includes('vine')) && tool.kind === 'shears') return 15;

    if (preferred && tool.kind === preferred) return tool.speed;
    return 1;
}

function isInstantBreakVegetation(blockType) {
    const t = String(blockType || '').toLowerCase();
    if (!t) return false;

    if (t.includes('leaves')) return true;
    if (/(?:^|_)(?:wheat|carrots|potatoes|beetroots)_stage\d+$/.test(t)) return true;
    if (/^(?:nether_wart|sweet_berry_bush|cocoa)_stage\d+$/.test(t)) return true;
    if (/^(?:melon|pumpkin)_stem(?:_attached)?$/.test(t)) return true;

    return (
        t.includes('sapling') ||
        t.includes('flower') ||
        t.includes('tulip') ||
        t.includes('orchid') ||
        t.includes('dandelion') ||
        t.includes('allium') ||
        t.includes('bluet') ||
        t.includes('daisy') ||
        t.includes('cornflower') ||
        t.includes('wither_rose') ||
        t.includes('torchflower') ||
        t.includes('petals') ||
        t === 'short_grass' ||
        t === 'tall_grass' ||
        t === 'fern' ||
        t === 'large_fern' ||
        t === 'dead_bush' ||
        t.includes('vine') ||
        t.includes('lichen') ||
        t.includes('roots') ||
        t.includes('sprouts') ||
        t === 'sugar_cane' ||
        t === 'seagrass' ||
        t === 'tall_seagrass'
    );
}

export function getMiningTimeSeconds(blockType, heldItem) {
    if (isInstantBreakVegetation(blockType)) return 0.05;
    const hardness = getBlockHardness(blockType);
    if (!Number.isFinite(hardness)) return Infinity;
    if (hardness <= 0) return 0.05; // 1 tick mínimo do jogo.

    const speed = getToolMiningSpeed(blockType, heldItem);
    const harvestable = isCorrectToolForDrops(blockType, heldItem);
    const divisor = harvestable ? 30 : 100;
    const damagePerTick = speed / hardness / divisor;

    if (damagePerTick <= 0) return Infinity;
    const ticks = Math.max(1, Math.ceil(1 / damagePerTick));
    return ticks / 20;
}
