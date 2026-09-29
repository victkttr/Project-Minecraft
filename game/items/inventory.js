import * as THREE from 'three';
import { BLOCK_REGISTRY } from '../blocks/block_registry.js';
import { getDefaultBlockItemTint } from '../blocks/block_properties.js';
import {
    getRepresentativeBlockTexture,
    isTorchBlock,
    shouldUseSpriteHeldModel
} from '../blocks/block_models.js';
import { resolveItemIconPath } from './item_icons.js';
import { findCraftingRecipe } from './crafting_recipes.js';
import {
    CREATIVE_CATEGORIES,
    buildCreativeCatalog,
    formatCreativeItemName
} from './creative_catalog.js';
import { createInventoryPlayerPreview } from '../ui/inventory_player_preview.js';
import {
    ARMOR_SLOT_ORDER,
    canEquipArmorInSlot,
    equipmentArrayToObject,
    getArmorSlotIndex,
    getArmorSlotForItem,
    getArmorStats
} from '../player/armor_definitions.js';

const INVENTORY_SIZE = 36;
const HOTBAR_SIZE = 9;
const PICKUP_RADIUS = 1.65;
const DROP_LIFETIME = 300;
const WORLD_CONFIG_KEY = 'projectMinecraft.worldConfig';
const INVENTORY_KEY_PREFIX = 'projectMinecraft.inventory.';
const CONTAINER_KEY_PREFIX = 'projectMinecraft.containers.';
const EQUIPMENT_KEY_PREFIX = 'projectMinecraft.equipment.';

const textureLoader = new THREE.TextureLoader();
const textureCache = new Map();

const SINGLE_STACK_PATTERN = /(?:_sword|_pickaxe|_axe|_shovel|_hoe|_spear|helmet|chestplate|leggings|boots|_armor$|shield|bow|crossbow|trident|elytra|flint_and_steel|shears|fishing_rod|brush|mace|(?:_chest)?_boat$|_raft$|_chest_raft$|minecart$|potion$|shulker_box$|bundle$|totem_of_undying$|saddle$|spyglass$|(?:carrot|warped_fungus)_on_a_stick$)/;

const SMELTING_RECIPES = Object.freeze({
    cobblestone: { result: 'stone', time: 10 },
    stone: { result: 'smooth_stone', time: 10 },
    sand: { result: 'glass', time: 10 },
    red_sand: { result: 'glass', time: 10 },
    clay: { result: 'terracotta', time: 10 },
    clay_ball: { result: 'brick', time: 10 },
    netherrack: { result: 'nether_brick', time: 10 },
    stone_bricks: { result: 'cracked_stone_bricks', time: 10 },
    deepslate_bricks: { result: 'cracked_deepslate_bricks', time: 10 },
    deepslate_tiles: { result: 'cracked_deepslate_tiles', time: 10 },
    nether_bricks: { result: 'cracked_nether_bricks', time: 10 },
    polished_blackstone_bricks: { result: 'cracked_polished_blackstone_bricks', time: 10 },
    chorus_fruit: { result: 'popped_chorus_fruit', time: 10 },

    iron_ore: { result: 'iron_ingot', time: 10 },
    deepslate_iron_ore: { result: 'iron_ingot', time: 10 },
    gold_ore: { result: 'gold_ingot', time: 10 },
    deepslate_gold_ore: { result: 'gold_ingot', time: 10 },
    copper_ore: { result: 'copper_ingot', time: 10 },
    deepslate_copper_ore: { result: 'copper_ingot', time: 10 },
    raw_iron: { result: 'iron_ingot', time: 10 },
    raw_gold: { result: 'gold_ingot', time: 10 },
    raw_copper: { result: 'copper_ingot', time: 10 },
    coal_ore: { result: 'coal', time: 10 },
    deepslate_coal_ore: { result: 'coal', time: 10 },
    diamond_ore: { result: 'diamond', time: 10 },
    deepslate_diamond_ore: { result: 'diamond', time: 10 },
    emerald_ore: { result: 'emerald', time: 10 },
    deepslate_emerald_ore: { result: 'emerald', time: 10 },
    lapis_ore: { result: 'lapis_lazuli', time: 10 },
    deepslate_lapis_ore: { result: 'lapis_lazuli', time: 10 },
    redstone_ore: { result: 'redstone', time: 10 },
    deepslate_redstone_ore: { result: 'redstone', time: 10 },
    nether_quartz_ore: { result: 'quartz', time: 10 },
    ancient_debris: { result: 'netherite_scrap', time: 10 },

    beef: { result: 'cooked_beef', time: 10 },
    chicken: { result: 'cooked_chicken', time: 10 },
    cod: { result: 'cooked_cod', time: 10 },
    mutton: { result: 'cooked_mutton', time: 10 },
    porkchop: { result: 'cooked_porkchop', time: 10 },
    rabbit: { result: 'cooked_rabbit', time: 10 },
    salmon: { result: 'cooked_salmon', time: 10 },
    potato: { result: 'baked_potato', time: 10 },
    kelp: { result: 'dried_kelp', time: 10 },
    cactus: { result: 'green_dye', time: 10 },
    sea_pickle: { result: 'lime_dye', time: 10 },

    oak_log: { result: 'charcoal', time: 10 },
    oak_wood: { result: 'charcoal', time: 10 },
    stripped_oak_log: { result: 'charcoal', time: 10 },
    stripped_oak_wood: { result: 'charcoal', time: 10 },
    spruce_log: { result: 'charcoal', time: 10 },
    spruce_wood: { result: 'charcoal', time: 10 },
    stripped_spruce_log: { result: 'charcoal', time: 10 },
    stripped_spruce_wood: { result: 'charcoal', time: 10 },
    birch_log: { result: 'charcoal', time: 10 },
    birch_wood: { result: 'charcoal', time: 10 },
    stripped_birch_log: { result: 'charcoal', time: 10 },
    stripped_birch_wood: { result: 'charcoal', time: 10 },
    jungle_log: { result: 'charcoal', time: 10 },
    jungle_wood: { result: 'charcoal', time: 10 },
    stripped_jungle_log: { result: 'charcoal', time: 10 },
    stripped_jungle_wood: { result: 'charcoal', time: 10 },
    acacia_log: { result: 'charcoal', time: 10 },
    acacia_wood: { result: 'charcoal', time: 10 },
    stripped_acacia_log: { result: 'charcoal', time: 10 },
    stripped_acacia_wood: { result: 'charcoal', time: 10 },
    dark_oak_log: { result: 'charcoal', time: 10 },
    dark_oak_wood: { result: 'charcoal', time: 10 },
    stripped_dark_oak_log: { result: 'charcoal', time: 10 },
    stripped_dark_oak_wood: { result: 'charcoal', time: 10 },
    mangrove_log: { result: 'charcoal', time: 10 },
    mangrove_wood: { result: 'charcoal', time: 10 },
    stripped_mangrove_log: { result: 'charcoal', time: 10 },
    stripped_mangrove_wood: { result: 'charcoal', time: 10 },
    cherry_log: { result: 'charcoal', time: 10 },
    cherry_wood: { result: 'charcoal', time: 10 },
    stripped_cherry_log: { result: 'charcoal', time: 10 },
    stripped_cherry_wood: { result: 'charcoal', time: 10 },
    pale_oak_log: { result: 'charcoal', time: 10 },
    pale_oak_wood: { result: 'charcoal', time: 10 },
    stripped_pale_oak_log: { result: 'charcoal', time: 10 },
    stripped_pale_oak_wood: { result: 'charcoal', time: 10 },

    white_terracotta: { result: 'white_glazed_terracotta', time: 10 },
    light_gray_terracotta: { result: 'light_gray_glazed_terracotta', time: 10 },
    gray_terracotta: { result: 'gray_glazed_terracotta', time: 10 },
    black_terracotta: { result: 'black_glazed_terracotta', time: 10 },
    brown_terracotta: { result: 'brown_glazed_terracotta', time: 10 },
    red_terracotta: { result: 'red_glazed_terracotta', time: 10 },
    orange_terracotta: { result: 'orange_glazed_terracotta', time: 10 },
    yellow_terracotta: { result: 'yellow_glazed_terracotta', time: 10 },
    lime_terracotta: { result: 'lime_glazed_terracotta', time: 10 },
    green_terracotta: { result: 'green_glazed_terracotta', time: 10 },
    cyan_terracotta: { result: 'cyan_glazed_terracotta', time: 10 },
    light_blue_terracotta: { result: 'light_blue_glazed_terracotta', time: 10 },
    blue_terracotta: { result: 'blue_glazed_terracotta', time: 10 },
    purple_terracotta: { result: 'purple_glazed_terracotta', time: 10 },
    magenta_terracotta: { result: 'magenta_glazed_terracotta', time: 10 },
    pink_terracotta: { result: 'pink_glazed_terracotta', time: 10 }
});

function cloneStack(stack) {
    return stack ? { type: stack.type, count: stack.count } : null;
}

export function getItemMaxStack(type) {
    const id = String(type || '').toLowerCase();
    if (!id) return 64;
    if (id === 'bucket') return 16;
    if (id.endsWith('_bucket')) return 1;
    if (SINGLE_STACK_PATTERN.test(id)) return 1;
    if (/^(?:music_disc_|goat_horn|enchanted_book)/.test(id)) return 1;
    if (/^(?:egg|snowball|ender_pearl)$/.test(id)) return 16;
    return 64;
}

export function isPlaceableBlock(type) {
    return Boolean(type && BLOCK_REGISTRY[type]);
}

function getBlockIcon(type) {
    const entry = BLOCK_REGISTRY[type];
    if (!entry) return null;
    return entry.all || entry.top || entry.side || entry.front || entry.north || Object.values(entry)[0] || null;
}

const blockIconImageCache = new Map();
const blockIconDataCache = new Map();
const blockIconBuildCache = new Map();

function getBlockFacePaths(type) {
    const entry = BLOCK_REGISTRY[type];
    if (!entry) return null;

    const side =
        entry.side ||
        entry.all ||
        entry.front ||
        entry.north ||
        entry.south ||
        entry.east ||
        entry.west ||
        Object.values(entry)[0] ||
        null;

    if (!side) return null;

    return {
        top:
            entry.top ||
            entry.all ||
            side,
        left:
            entry.west ||
            entry.left ||
            side,
        right:
            entry.east ||
            entry.right ||
            side
    };
}

function loadBlockIconImage(path) {
    if (!path) return Promise.resolve(null);
    if (blockIconImageCache.has(path)) return blockIconImageCache.get(path);

    const promise = new Promise(resolve => {
        const image = new Image();
        image.decoding = 'async';
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = path;
    });

    blockIconImageCache.set(path, promise);
    return promise;
}

function drawAffineFace(context, image, p0, p1, p3, tintColor = null) {
    if (!image) return;

    const width =
        image.naturalWidth ||
        image.width ||
        16;

    const imageHeight =
        image.naturalHeight ||
        image.height ||
        16;

    const height =
        imageHeight > width &&
        imageHeight % width === 0
            ? width
            : imageHeight;

    context.save();
    context.imageSmoothingEnabled = false;

    context.beginPath();
    context.moveTo(p0[0], p0[1]);
    context.lineTo(p1[0], p1[1]);
    context.lineTo(
        p1[0] + p3[0] - p0[0],
        p1[1] + p3[1] - p0[1]
    );
    context.lineTo(p3[0], p3[1]);
    context.closePath();
    context.clip();

    context.setTransform(
        (p1[0] - p0[0]) / width,
        (p1[1] - p0[1]) / width,
        (p3[0] - p0[0]) / height,
        (p3[1] - p0[1]) / height,
        p0[0],
        p0[1]
    );

    context.drawImage(
        image,
        0,
        0,
        width,
        height,
        0,
        0,
        width,
        height
    );

    if (Number.isFinite(tintColor)) {
        const hex = `#${Number(tintColor).toString(16).padStart(6, '0')}`;
        context.globalCompositeOperation = 'multiply';
        context.fillStyle = hex;
        context.fillRect(0, 0, width, height);
        context.globalCompositeOperation = 'destination-in';
        context.drawImage(image, 0, 0, width, height, 0, 0, width, height);
        context.globalCompositeOperation = 'source-over';
    }

    context.restore();
}

function shadeFace(context, points, opacity) {
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = `rgba(0,0,0,${opacity})`;
    context.beginPath();
    context.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) {
        context.lineTo(points[i][0], points[i][1]);
    }
    context.closePath();
    context.fill();
    context.restore();
}

async function buildBlockIconData(type) {
    if (blockIconDataCache.has(type)) {
        return blockIconDataCache.get(type);
    }

    if (blockIconBuildCache.has(type)) {
        return blockIconBuildCache.get(type);
    }

    const build = (async () => {
        const faces = getBlockFacePaths(type);
        if (!faces) return null;

        const [
            topImage,
            leftImage,
            rightImage
        ] = await Promise.all([
            loadBlockIconImage(faces.top),
            loadBlockIconImage(faces.left),
            loadBlockIconImage(faces.right)
        ]);

        if (!topImage && !leftImage && !rightImage) {
            return null;
        }

        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;

        const context = canvas.getContext('2d', {
            alpha: true
        });

        if (!context) return null;

        context.clearRect(0, 0, 32, 32);
        context.imageSmoothingEnabled = false;

        const isSlab =
            /(^|_)slab$/i.test(
                String(type || '')
            );

        const leftFace = isSlab
            ? [
                [2, 16],
                [16, 23],
                [16, 30],
                [2, 23]
            ]
            : [
                [2, 9],
                [16, 16],
                [16, 30],
                [2, 23]
            ];

        const rightFace = isSlab
            ? [
                [16, 23],
                [30, 16],
                [30, 23],
                [16, 30]
            ]
            : [
                [16, 16],
                [30, 9],
                [30, 23],
                [16, 30]
            ];

        const topFace = isSlab
            ? [
                [16, 9],
                [30, 16],
                [16, 23],
                [2, 16]
            ]
            : [
                [16, 2],
                [30, 9],
                [16, 16],
                [2, 9]
            ];

        drawAffineFace(
            context,
            leftImage || rightImage || topImage,
            leftFace[0],
            leftFace[1],
            leftFace[3],
            getDefaultBlockItemTint(type, faces.left)
        );

        shadeFace(
            context,
            leftFace,
            0.22
        );

        drawAffineFace(
            context,
            rightImage || leftImage || topImage,
            rightFace[0],
            rightFace[1],
            rightFace[3],
            getDefaultBlockItemTint(type, faces.right)
        );

        shadeFace(
            context,
            rightFace,
            0.10
        );

        drawAffineFace(
            context,
            topImage || rightImage || leftImage,
            topFace[0],
            topFace[1],
            topFace[3],
            getDefaultBlockItemTint(type, faces.top)
        );

        const dataUrl =
            canvas.toDataURL('image/png');

        blockIconDataCache.set(
            type,
            dataUrl
        );

        return dataUrl;
    })();

    blockIconBuildCache.set(type, build);

    try {
        return await build;
    }
    finally {
        blockIconBuildCache.delete(type);
    }
}

const flatTintDataCache = new Map();

async function buildTintedFlatIconData(type, path) {
    const tint = getDefaultBlockItemTint(type, path);
    if (!Number.isFinite(tint) || !path) return null;

    const key = `${type}|${path}|${tint}`;
    if (flatTintDataCache.has(key)) return flatTintDataCache.get(key);

    const image = await loadBlockIconImage(path);
    if (!image) return null;

    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth || image.width || 16;
    canvas.height = image.naturalHeight || image.height || 16;
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) return null;

    context.imageSmoothingEnabled = false;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = 'multiply';
    context.fillStyle = `#${Number(tint).toString(16).padStart(6, '0')}`;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = 'destination-in';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = 'source-over';

    const dataUrl = canvas.toDataURL('image/png');
    flatTintDataCache.set(key, dataUrl);
    return dataUrl;
}

function createBlockItemImage(type) {
    const image = document.createElement('img');
    image.className = 'mc-item-icon mc-block-item-icon';
    image.alt = type;
    image.draggable = false;
    image.decoding = 'async';
    image.loading = 'lazy';

    const cached =
        blockIconDataCache.get(type);

    if (cached) {
        image.src = cached;
        return image;
    }

    const faces = getBlockFacePaths(type);
    image.src =
        faces?.all ||
        faces?.front ||
        faces?.side ||
        faces?.top ||
        '/textures/block/stone.png';

    image.dataset.blockType = type;

    buildBlockIconData(type)
        .then(dataUrl => {
            if (dataUrl) {
                image.src = dataUrl;
            }
        })
        .catch(() => {});

    return image;
}

function createItemImage(type) {
    const itemPath =
        resolveItemIconPath(
            type
        );

    if (
        itemPath
    ) {
        const img =
            document.createElement(
                'img'
            );

        img.className =
            'mc-item-icon';

        img.alt =
            type;

        img.draggable =
            false;

        img.loading = 'lazy';
        img.decoding = 'async';

        img.src =
            itemPath;

        return img;
    }

    if (
        BLOCK_REGISTRY[type]
    ) {
        if (
            isTorchBlock(type) ||
            shouldUseSpriteHeldModel(type)
        ) {
            const img =
                document.createElement(
                    'img'
                );

            img.className =
                'mc-item-icon mc-flat-block-item-icon';

            img.alt =
                type;

            img.draggable =
                false;

            img.loading = 'lazy';
            img.decoding = 'async';
            const spritePath =
                getRepresentativeBlockTexture(
                    BLOCK_REGISTRY[type]
                ) ||
                '/textures/block/stone.png';

            img.src = spritePath;
            buildTintedFlatIconData(type, spritePath)
                .then(dataUrl => {
                    if (dataUrl) img.src = dataUrl;
                })
                .catch(() => {});

            return img;
        }

        return createBlockItemImage(
            type
        );
    }

    const img =
        document.createElement(
            'img'
        );

    img.className =
        'mc-item-icon';

    img.alt =
        type;

    img.draggable =
        false;

    img.loading = 'lazy';
    img.decoding = 'async';

    img.style.display =
        'none';

    return img;
}

function normalizeStack(stack) {
    if (!stack || !stack.type || !Number.isFinite(Number(stack.count))) return null;

    const type = String(stack.type);
    const count = Math.min(
        getItemMaxStack(type),
        Math.max(0, Math.floor(Number(stack.count)))
    );

    return count > 0 ? { type, count } : null;
}

function addIntoSlots(slots, type, count) {
    let remaining = Math.max(0, Math.floor(count));
    const max = getItemMaxStack(type);

    for (let i = 0; i < slots.length && remaining > 0; i += 1) {
        const slot = slots[i];
        if (!slot || slot.type !== type || slot.count >= max) continue;
        const amount = Math.min(max - slot.count, remaining);
        slot.count += amount;
        remaining -= amount;
    }

    for (let i = 0; i < slots.length && remaining > 0; i += 1) {
        if (slots[i]) continue;
        const amount = Math.min(max, remaining);
        slots[i] = { type, count: amount };
        remaining -= amount;
    }

    return remaining;
}

function compactGrid(grid, width, height) {
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            if (!grid[y * width + x]) continue;
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
        }
    }
    if (maxX < 0) return { values: [], width: 0, height: 0 };
    const values = [];
    for (let y = minY; y <= maxY; y += 1) {
        for (let x = minX; x <= maxX; x += 1) values.push(grid[y * width + x]?.type || null);
    }
    return { values, width: maxX - minX + 1, height: maxY - minY + 1 };
}

function allTypes(grid) {
    return grid.filter(Boolean).map(stack => stack.type);
}

function sameMultiset(values, expected) {
    if (values.length !== expected.length) return false;
    const a = [...values].sort();
    const b = [...expected].sort();
    return a.every((value, index) => value === b[index]);
}

function materialToolRecipe(compact) {
    if (compact.width !== 3 || compact.height !== 3) return null;
    const v = compact.values;
    const top = v.slice(0, 3);
    const middle = v.slice(3, 6);
    const bottom = v.slice(6, 9);
    const material = top[0];
    const prefixes = {
        oak_planks: 'wooden', spruce_planks: 'wooden', birch_planks: 'wooden', jungle_planks: 'wooden', acacia_planks: 'wooden', dark_oak_planks: 'wooden', mangrove_planks: 'wooden', cherry_planks: 'wooden', pale_oak_planks: 'wooden', bamboo_planks: 'wooden',
        cobblestone: 'stone', iron_ingot: 'iron', gold_ingot: 'golden', diamond: 'diamond', netherite_ingot: 'netherite'
    };
    const prefix = prefixes[material];
    if (!prefix) return null;
    if (top.every(x => x === material) && middle[1] === 'stick' && bottom[1] === 'stick' && !middle[0] && !middle[2] && !bottom[0] && !bottom[2]) return { type: `${prefix}_pickaxe`, count: 1 };
    if (v[1] === material && v[4] === material && v[7] === 'stick' && v.filter(Boolean).length === 3) return { type: `${prefix}_sword`, count: 1 };
    return null;
}

function findCraftResult(grid, width, height) {
    return findCraftingRecipe(grid, width, height);
}

function fuelSeconds(type) {
    if (!type) return 0;
    if (type === 'coal' || type === 'charcoal') return 80;
    if (type === 'coal_block') return 800;
    if (type === 'lava_bucket') return 1000;
    if (type === 'stick' || type === 'bamboo') return 5;
    if (type.endsWith('_planks') || type.endsWith('_log') || type.endsWith('_wood')) return 15;
    return 0;
}

function getWorldIdentity() {
    try {
        const config = JSON.parse(localStorage.getItem(WORLD_CONFIG_KEY) || '{}');
        const multiplayer = JSON.parse(sessionStorage.getItem('projectMinecraft.multiplayerSession') || 'null');

        if (multiplayer?.mode === 'join' && multiplayer.code) {
            return `room-${String(multiplayer.code).toUpperCase()}`;
        }

        return String(
            config.worldId ||
            config.seed ||
            localStorage.getItem('projectMinecraft.worldSeed') ||
            'default'
        );
    } catch {
        return 'default';
    }
}

export function setupInventorySystem({ scene, player, renderer, blockMap, gameMode = 'survival', onActivity = null } = {}) {
    const worldId = getWorldIdentity();
    const inventoryKey = `${INVENTORY_KEY_PREFIX}${worldId}`;
    const containerKey = `${CONTAINER_KEY_PREFIX}${worldId}`;
    const equipmentKey = `${EQUIPMENT_KEY_PREFIX}${worldId}`;
    const creativeCatalog = buildCreativeCatalog();

    document.body.classList.remove('inventory-open');

    let mode = gameMode === 'creative' ? 'creative' : 'survival';
    let selectedSlot = 0;
    let inventory = Array(INVENTORY_SIZE).fill(null);
    let equipment = Array(ARMOR_SLOT_ORDER.length).fill(null);
    let cursor = null;
    let cursorCreativeSpawned = false;
    let currentPanel = null;
    let currentContainerKey = null;
    let currentBlockType = null;
    let craftingSize = 2;
    let crafting = Array(4).fill(null);
    let containers = {};
    let drops = [];
    let dirty = false;
    let autosave = 0;
    let creativeCategory = 'building';
    let creativeSearch = '';
    let hoveredSlot = null;
    let lastPointerEvent = null;
    let dragState = null;
    const playerPreview = createInventoryPlayerPreview();
    const activitySink = typeof onActivity === 'function' ? onActivity : null;

    function emitActivity(type, detail = {}) {
        if (!activitySink) return;
        try {
            activitySink({ type, ...detail });
        }
        catch (error) {
            console.warn('[Inventory] Falha ao emitir atividade:', error);
        }
    }

    try {
        const saved = JSON.parse(localStorage.getItem(inventoryKey) || 'null');
        if (Array.isArray(saved)) {
            inventory = Array.from(
                { length: INVENTORY_SIZE },
                (_, i) => normalizeStack(saved[i])
            );
        }

        const savedEquipment = JSON.parse(localStorage.getItem(equipmentKey) || 'null');
        if (Array.isArray(savedEquipment)) {
            equipment = Array.from(
                { length: ARMOR_SLOT_ORDER.length },
                (_, index) => {
                    const stack = normalizeStack(savedEquipment[index]);
                    return stack && canEquipArmorInSlot(stack.type, index)
                        ? { type: stack.type, count: 1 }
                        : null;
                }
            );
        }
        else if (savedEquipment && typeof savedEquipment === 'object') {
            equipment = ARMOR_SLOT_ORDER.map((slot, index) => {
                const value = savedEquipment[slot];
                const type = typeof value === 'string' ? value : value?.type;
                return canEquipArmorInSlot(type, index)
                    ? { type: String(type), count: 1 }
                    : null;
            });
        }

        const savedContainers = JSON.parse(localStorage.getItem(containerKey) || '{}');
        if (savedContainers && typeof savedContainers === 'object') {
            containers = savedContainers;
        }
    }
    catch (error) {
        console.warn('[Inventory] Falha ao carregar save:', error);
    }

    const root = document.createElement('div');
    root.id = 'mc-inventory-root';
    root.innerHTML = `
        <div class="mc-inventory-window" role="dialog" aria-modal="true">
            <section id="mc-standard-screen" class="mc-standard-screen">
                <div class="mc-inventory-header">
                    <strong id="mc-inventory-title">Inventário</strong>
                    <span id="mc-mode-label"></span>
                </div>

                <div id="mc-player-preview-host" class="mc-player-preview-host"></div>
                <div id="mc-equipment-slots" class="mc-equipment-slots" aria-label="Armadura"></div>
                <div id="mc-container-area"></div>
                <div id="mc-crafting-area"></div>

                <div id="mc-inventory-grid" class="mc-slot-grid mc-inventory-grid"></div>
                <div id="mc-inventory-hotbar" class="mc-slot-grid mc-hotbar-grid"></div>
            </section>

            <section id="mc-creative-screen" class="mc-creative-screen" aria-label="Inventário criativo">
                <div id="mc-creative-tabs" class="mc-creative-tabs" role="tablist"></div>

                <div id="mc-creative-panel" class="mc-creative-panel">
                    <div class="mc-creative-toolbar">
                        <strong id="mc-creative-title">Blocos de construção</strong>
                        <label class="mc-creative-search-wrap" aria-label="Buscar itens">
                            <span>⌕</span>
                            <input id="mc-creative-search" type="text" autocomplete="off" spellcheck="false" placeholder="Pesquisar itens" />
                        </label>
                    </div>

                    <div id="mc-creative-catalog" class="mc-creative-catalog" role="grid"></div>
                    <div id="mc-creative-scrollbar" class="mc-creative-scrollbar" aria-hidden="true">
                        <div id="mc-creative-scroll-thumb" class="mc-creative-scroll-thumb"></div>
                    </div>
                    <div id="mc-creative-hotbar" class="mc-slot-grid mc-hotbar-grid mc-creative-hotbar"></div>

                    <div id="mc-creative-inventory-view" class="mc-creative-inventory-view" hidden>
                        <div id="mc-creative-player-preview-host" class="mc-player-preview-host mc-player-preview-host-creative"></div>
                        <div id="mc-creative-equipment-slots" class="mc-equipment-slots mc-equipment-slots-creative" aria-label="Armadura"></div>
                        <div id="mc-creative-inventory-grid" class="mc-slot-grid mc-creative-survival-grid"></div>
                        <div id="mc-creative-inventory-hotbar" class="mc-slot-grid mc-hotbar-grid mc-creative-survival-hotbar"></div>
                        <button id="mc-creative-trash" type="button" aria-label="Descartar item" title="Lixeira: clique com item no cursor ou arraste até aqui"></button>
                    </div>
                </div>
            </section>

        </div>`;
    document.body.appendChild(root);

    const standardScreen = root.querySelector('#mc-standard-screen');
    const creativeScreen = root.querySelector('#mc-creative-screen');
    const titleEl = root.querySelector('#mc-inventory-title');
    const modeEl = root.querySelector('#mc-mode-label');
    const containerArea = root.querySelector('#mc-container-area');
    const craftingArea = root.querySelector('#mc-crafting-area');
    const inventoryGrid = root.querySelector('#mc-inventory-grid');
    const inventoryHotbar = root.querySelector('#mc-inventory-hotbar');
    const playerPreviewHost = root.querySelector('#mc-player-preview-host');
    const equipmentSlotsEl = root.querySelector('#mc-equipment-slots');
    const creativeTabs = root.querySelector('#mc-creative-tabs');
    const creativePanel = root.querySelector('#mc-creative-panel');
    const creativeTitle = root.querySelector('#mc-creative-title');
    const creativeSearchInput = root.querySelector('#mc-creative-search');
    const creativeCatalogEl = root.querySelector('#mc-creative-catalog');
    const creativeScrollbar = root.querySelector('#mc-creative-scrollbar');
    const creativeScrollThumb = root.querySelector('#mc-creative-scroll-thumb');
    const creativeHotbar = root.querySelector('#mc-creative-hotbar');
    const creativeInventoryView = root.querySelector('#mc-creative-inventory-view');
    const creativeInventoryGrid = root.querySelector('#mc-creative-inventory-grid');
    const creativeInventoryHotbar = root.querySelector('#mc-creative-inventory-hotbar');
    const creativePlayerPreviewHost = root.querySelector('#mc-creative-player-preview-host');
    const creativeEquipmentSlotsEl = root.querySelector('#mc-creative-equipment-slots');
    const creativeTrash = root.querySelector('#mc-creative-trash');

    const cursorEl = document.createElement('div');
    cursorEl.id = 'mc-cursor-stack';
    document.body.appendChild(cursorEl);

    const CREATIVE_ROW_HEIGHT = 36;
    const CREATIVE_VISIBLE_ROWS = 5;
    let creativeScrollAnimation = 0;
    let creativeScrollTarget = 0;
    let creativeThumbDrag = null;

    function syncInventoryScale() {
        const showingCreative = (
            mode === 'creative' &&
            currentPanel === 'inventory'
        );

        const logicalWidth = showingCreative ? 390 : 352;
        const screenHeight = (
            currentPanel === 'chest' ||
            currentPanel === 'barrel'
        ) ? 332 : (showingCreative ? 272 : 332);

        const extraTop = showingCreative ? 46 : 12;
        const extraBottom = 12;
        const availableWidth = Math.max(280, window.innerWidth - 28);
        const availableHeight = Math.max(260, window.innerHeight - 28);
        const widthScale = availableWidth / logicalWidth;
        const heightScale = availableHeight / (screenHeight + extraTop + extraBottom);
        const scale = THREE.MathUtils.clamp(
            Math.min(widthScale, heightScale, 1.35),
            0.58,
            1.35
        );

        root.style.setProperty('--mc-gui-scale', scale.toFixed(4));
    }

    function getCreativeMaxScroll() {
        return Math.max(0, creativeCatalogEl.scrollHeight - creativeCatalogEl.clientHeight);
    }

    function snapCreativeScroll(value, { smooth = true } = {}) {
        const maxScroll = getCreativeMaxScroll();
        const row = THREE.MathUtils.clamp(
            Math.round((Number(value) || 0) / CREATIVE_ROW_HEIGHT),
            0,
            Math.ceil(maxScroll / CREATIVE_ROW_HEIGHT)
        );
        const target = Math.min(maxScroll, row * CREATIVE_ROW_HEIGHT);
        creativeScrollTarget = target;

        if (smooth && 'scrollTo' in creativeCatalogEl) {
            creativeCatalogEl.scrollTo({ top: target, behavior: 'smooth' });
        }
        else {
            creativeCatalogEl.scrollTop = target;
        }
    }

    function updateCreativeScrollbar() {
        if (!creativeScrollbar || !creativeScrollThumb) return;

        const maxScroll = getCreativeMaxScroll();
        const trackHeight = creativeScrollbar.clientHeight || 180;
        const totalHeight = Math.max(creativeCatalogEl.scrollHeight, creativeCatalogEl.clientHeight);
        const viewportRatio = totalHeight > 0
            ? creativeCatalogEl.clientHeight / totalHeight
            : 1;
        const thumbHeight = Math.max(28, Math.round(trackHeight * viewportRatio));
        const travel = Math.max(0, trackHeight - thumbHeight);
        const progress = maxScroll > 0
            ? THREE.MathUtils.clamp(creativeCatalogEl.scrollTop / maxScroll, 0, 1)
            : 0;

        creativeScrollbar.classList.toggle('disabled', maxScroll <= 0);
        creativeScrollThumb.style.height = `${thumbHeight}px`;
        creativeScrollThumb.style.transform = `translateY(${Math.round(progress * travel)}px)`;
    }

    function resetCreativeScroll() {
        if (creativeScrollAnimation) cancelAnimationFrame(creativeScrollAnimation);
        creativeScrollAnimation = requestAnimationFrame(() => {
            creativeScrollTarget = 0;
            creativeCatalogEl.scrollTop = 0;
            updateCreativeScrollbar();
            creativeScrollAnimation = 0;
        });
    }

    function dispatchUiState() {
        window.dispatchEvent(new CustomEvent('project-minecraft-ui-state', {
            detail: {
                inventoryOpen: root.classList.contains('open'),
                kind: 'inventory'
            }
        }));
    }

    function save() {
        try {
            localStorage.setItem(inventoryKey, JSON.stringify(inventory));
            localStorage.setItem(equipmentKey, JSON.stringify(equipment));
            localStorage.setItem(containerKey, JSON.stringify(containers));
            dirty = false;
        }
        catch (error) {
            console.warn('[Inventory] Falha ao salvar:', error);
        }
    }

    function syncEquipmentState() {
        const equipped = equipmentArrayToObject(equipment);
        const stats = getArmorStats(equipped);
        player.userData.equipment = equipped;
        player.userData.armorPoints = stats.points;
        player.userData.armorToughness = stats.toughness;
        playerPreview.setEquipment?.(equipped);
        window.dispatchEvent(new CustomEvent('project-minecraft-equipment-change', {
            detail: { equipment: { ...equipped }, armor: { ...stats } }
        }));
    }

    function markDirty() {
        dirty = true;
        syncEquipmentState();
        renderAll();
    }

    function renderStack(container, stack, { showCount = true } = {}) {
        container.replaceChildren();
        container.removeAttribute('title');
        if (!stack) return;

        container.appendChild(createItemImage(stack.type));

        if (showCount && stack.count > 1) {
            const count = document.createElement('span');
            count.className = 'mc-item-count';
            count.textContent = String(stack.count);
            container.appendChild(count);
        }

        container.title = formatCreativeItemName(stack.type);
    }

    function updateCursor(event) {
        if (!cursor) {
            cursorEl.style.display = 'none';
            cursorEl.replaceChildren();
            return;
        }

        cursorEl.style.display = 'block';
        if (event) {
            cursorEl.style.left = `${event.clientX}px`;
            cursorEl.style.top = `${event.clientY}px`;
        }
        renderStack(cursorEl, cursor);
    }

    function getOpenContainerData() {
        if (!currentContainerKey || !currentPanel) return null;
        if (currentPanel !== 'chest' && currentPanel !== 'furnace') return null;
        return ensureContainer(currentContainerKey, currentPanel);
    }

    function mergeIntoSpecificSlot(slots, index, stack) {
        if (!stack || stack.count <= 0) return 0;
        const target = slots[index];
        const max = getItemMaxStack(stack.type);

        if (!target) {
            const amount = Math.min(max, stack.count);
            slots[index] = { type: stack.type, count: amount };
            return stack.count - amount;
        }

        if (target.type !== stack.type || target.count >= max) {
            return stack.count;
        }

        const amount = Math.min(max - target.count, stack.count);
        target.count += amount;
        return stack.count - amount;
    }

    function shiftMoveSlot(slots, index) {
        const source = slots[index];
        if (!source) return false;

        let remaining = source.count;

        if (slots === equipment) {
            remaining = addIntoSlots(inventory, source.type, source.count);
        }
        else if (slots === inventory) {
            const armorSlot = getArmorSlotForItem(source.type);
            const armorIndex = getArmorSlotIndex(armorSlot);
            const inventoryPanel = currentPanel === 'inventory';

            if (inventoryPanel && armorIndex >= 0 && !equipment[armorIndex]) {
                equipment[armorIndex] = { type: source.type, count: 1 };
                remaining = Math.max(0, source.count - 1);
            }
            else {
                const container = getOpenContainerData();

                if (currentPanel === 'chest' && container) {
                    remaining = addIntoSlots(container.slots, source.type, source.count);
                }
                else if (currentPanel === 'furnace' && container) {
                    if (fuelSeconds(source.type) > 0) {
                        remaining = mergeIntoSpecificSlot(container.slots, 1, source);
                    }
                    else if (SMELTING_RECIPES[source.type]) {
                        remaining = mergeIntoSpecificSlot(container.slots, 0, source);
                    }
                }
                else if (index < HOTBAR_SIZE) {
                    const temp = inventory.slice(9);
                    remaining = addIntoSlots(temp, source.type, source.count);
                    for (let i = 0; i < temp.length; i += 1) inventory[i + 9] = temp[i];
                }
                else {
                    const temp = inventory.slice(0, HOTBAR_SIZE);
                    remaining = addIntoSlots(temp, source.type, source.count);
                    for (let i = 0; i < HOTBAR_SIZE; i += 1) inventory[i] = temp[i];
                }
            }
        }
        else {
            remaining = addIntoSlots(inventory, source.type, source.count);
        }

        if (remaining === source.count) return false;

        source.count = remaining;
        if (source.count <= 0) slots[index] = null;
        markDirty();
        return true;
    }

    function dropStackNearPlayer(type, count) {
        if (!type || count <= 0 || mode === 'creative') return;

        const direction = new THREE.Vector3(0, 0, -1);
        direction.applyQuaternion(player.quaternion || new THREE.Quaternion());
        direction.y = Math.max(-0.12, Math.min(0.12, direction.y));
        direction.normalize();

        const position = player.position.clone()
            .add(new THREE.Vector3(0, 1.15, 0))
            .addScaledVector(direction, 0.82);

        const drop = spawnDrop(type, position, count, false);
        if (drop) {
            drop.age = -0.65;
            drop.velocityY = 1.05;
        }
    }

    function discardCursor(fullStack = false) {
        if (!cursor) return false;
        const amount = fullStack ? cursor.count : 1;

        if (mode !== 'creative') {
            dropStackNearPlayer(cursor.type, amount);
        }

        cursor.count -= amount;
        if (cursor.count <= 0) {
            cursor = null;
            cursorCreativeSpawned = false;
        }

        updateCursor(lastPointerEvent);
        markDirty();
        return true;
    }

    function discardSlot(slots, index, fullStack = false) {
        const stack = slots?.[index];
        if (!stack) return false;
        const amount = fullStack ? stack.count : 1;

        if (mode !== 'creative') {
            dropStackNearPlayer(stack.type, amount);
        }

        stack.count -= amount;
        if (stack.count <= 0) slots[index] = null;
        markDirty();
        return true;
    }

    function collectMatchingToCursor(type) {
        if (!type) return false;
        const max = getItemMaxStack(type);
        if (!cursor) cursor = { type, count: 0 };
        if (cursor.type !== type || cursor.count >= max) return false;

        const sources = [inventory, crafting, equipment];
        const container = getOpenContainerData();
        if (container?.slots) sources.push(container.slots);

        let changed = false;
        for (const slots of sources) {
            for (let i = 0; i < slots.length && cursor.count < max; i += 1) {
                const stack = slots[i];
                if (!stack || stack.type !== type) continue;
                const amount = Math.min(max - cursor.count, stack.count);
                cursor.count += amount;
                stack.count -= amount;
                if (stack.count <= 0) slots[i] = null;
                changed = changed || amount > 0;
            }
        }

        if (changed) {
            cursorCreativeSpawned = false;
            markDirty();
            updateCursor(lastPointerEvent);
        }
        return changed;
    }

    function canPlaceTypeInSlot(slots, index, type) {
        if (!type) return false;

        if (slots === equipment) {
            return canEquipArmorInSlot(type, index);
        }

        const container = getOpenContainerData();
        if (
            currentPanel === 'furnace' &&
            container &&
            slots === container.slots
        ) {
            if (index === 0) {
                return Boolean(SMELTING_RECIPES[type]);
            }

            if (index === 1) {
                return fuelSeconds(type) > 0;
            }

            // The furnace result is output-only.
            if (index === 2) {
                return false;
            }
        }

        return true;
    }

    function canAcceptCursor(slots, index) {
        if (!cursor || !canPlaceTypeInSlot(slots, index, cursor.type)) return false;
        const target = slots[index];
        if (!target) return true;
        return target.type === cursor.type && target.count < getItemMaxStack(target.type);
    }

    function rememberDragSlot(slots, index) {
        if (!dragState?.dragging || !canAcceptCursor(slots, index)) return;
        const key = `${dragState.visited.length}:${index}`;
        if (dragState.visited.some(entry => entry.slots === slots && entry.index === index)) return;
        dragState.visited.push({ slots, index, key });
    }

    function placeCursorAmount(slots, index, requested) {
        if (!cursor || requested <= 0 || !canPlaceTypeInSlot(slots, index, cursor.type)) return 0;
        const target = slots[index];
        const max = getItemMaxStack(cursor.type);

        if (!target) {
            const amount = Math.min(requested, max, cursor.count);
            slots[index] = { type: cursor.type, count: amount };
            cursor.count -= amount;
            return amount;
        }

        if (target.type !== cursor.type || target.count >= max) return 0;
        const amount = Math.min(requested, max - target.count, cursor.count);
        target.count += amount;
        cursor.count -= amount;
        return amount;
    }

    function placeRightDragSlot(slots, index, element = null) {
        if (
            !dragState ||
            dragState.button !== 2 ||
            !dragState.dragging ||
            !cursor ||
            cursor.count <= 0 ||
            !canAcceptCursor(slots, index)
        ) {
            return false;
        }

        if (
            dragState.visited.some(
                entry => entry.slots === slots && entry.index === index
            )
        ) {
            return false;
        }

        dragState.visited.push({
            slots,
            index,
            key: `${dragState.visited.length}:${index}`
        });

        const changed =
            placeCursorAmount(
                slots,
                index,
                1
            ) > 0;

        if (!changed) {
            return false;
        }

        dirty = true;

        if (element) {
            renderStack(
                element,
                slots[index]
            );
        }

        if (cursor && cursor.count <= 0) {
            cursor = null;
            cursorCreativeSpawned = false;
        }

        updateCursor(
            lastPointerEvent
        );

        return true;
    }

    function finishCursorDrag() {
        if (!dragState || !cursor || !dragState.visited.length) return false;
        let changed = false;

        if (dragState.button === 2) {
            for (const entry of dragState.visited) {
                if (!cursor || cursor.count <= 0) break;
                changed = placeCursorAmount(entry.slots, entry.index, 1) > 0 || changed;
            }
        }
        else {
            const valid = dragState.visited.filter(entry => canAcceptCursor(entry.slots, entry.index));
            if (!valid.length) return false;

            const perSlot = Math.max(1, Math.floor(cursor.count / valid.length));
            for (const entry of valid) {
                if (!cursor || cursor.count <= 0) break;
                changed = placeCursorAmount(entry.slots, entry.index, perSlot) > 0 || changed;
            }
        }

        if (cursor && cursor.count <= 0) {
            cursor = null;
            cursorCreativeSpawned = false;
        }

        if (changed) markDirty();
        return changed;
    }

    function handleSlot(slots, index, button = 0, readOnly = false, shiftKey = false) {
        if (readOnly) return;

        if (shiftKey && button === 0) {
            shiftMoveSlot(slots, index);
            return;
        }

        const target = slots[index];
        const canPlaceCursor = !cursor || canPlaceTypeInSlot(slots, index, cursor.type);

        if (button === 2) {
            if (!cursor && target) {
                const take = Math.ceil(target.count / 2);
                cursor = { type: target.type, count: take };
                cursorCreativeSpawned = false;
                target.count -= take;
                if (target.count <= 0) slots[index] = null;
            }
            else if (cursor && canPlaceCursor) {
                if (!target) {
                    slots[index] = { type: cursor.type, count: 1 };
                    cursor.count -= 1;
                }
                else if (
                    target.type === cursor.type &&
                    target.count < getItemMaxStack(target.type)
                ) {
                    target.count += 1;
                    cursor.count -= 1;
                }

                if (cursor.count <= 0) {
                    cursor = null;
                    cursorCreativeSpawned = false;
                }
            }
        }
        else if (!cursor) {
            cursor = target ? cloneStack(target) : null;
            cursorCreativeSpawned = false;
            slots[index] = null;
        }
        else if (!target && canPlaceCursor) {
            slots[index] = cursor;
            cursor = null;
            cursorCreativeSpawned = false;
        }
        else if (target.type === cursor.type && canPlaceCursor) {
            const max = getItemMaxStack(target.type);
            const amount = Math.min(max - target.count, cursor.count);
            target.count += amount;
            cursor.count -= amount;
            if (cursor.count <= 0) {
                cursor = null;
                cursorCreativeSpawned = false;
            }
        }
        else if (canPlaceCursor) {
            slots[index] = cursor;
            cursor = target;
            cursorCreativeSpawned = false;
        }

        markDirty();
    }

    function makeSlot(slots, index, className = '') {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = `mc-slot ${className}`.trim();
        el.dataset.index = String(index);
        if (slots === equipment) {
            el.dataset.equipmentSlot = ARMOR_SLOT_ORDER[index] || '';
            el.setAttribute('aria-label', `Armadura: ${ARMOR_SLOT_ORDER[index] || 'slot'}`);
        }
        renderStack(el, slots[index]);

        el.__mcSlots = slots;
        el.__mcSlotIndex = index;

        el.addEventListener('mouseenter', () => {
            hoveredSlot = { slots, index };

            if (
                dragState?.button === 2 &&
                dragState.dragging
            ) {
                placeRightDragSlot(
                    slots,
                    index,
                    el
                );
            }
            else {
                rememberDragSlot(
                    slots,
                    index
                );
            }
        });

        el.addEventListener('mouseleave', () => {
            if (hoveredSlot?.slots === slots && hoveredSlot?.index === index) {
                hoveredSlot = null;
            }
        });

        el.addEventListener('mousedown', event => {
            event.preventDefault();
            event.stopPropagation();
            lastPointerEvent = event;

            if (event.button === 1 && mode === 'creative' && slots[index]) {
                cursor = {
                    type: slots[index].type,
                    count: getItemMaxStack(slots[index].type)
                };
                cursorCreativeSpawned = true;
                updateCursor(event);
                return;
            }

            if (
                cursor &&
                canPlaceTypeInSlot(slots, index, cursor.type) &&
                !event.shiftKey &&
                (event.button === 0 || event.button === 2)
            ) {
                dragState = {
                    button: event.button,
                    slots,
                    index,
                    startX: event.clientX,
                    startY: event.clientY,
                    dragging: event.button === 2,
                    liveRightPlacement: event.button === 2,
                    visited: []
                };

                if (event.button === 2) {
                    placeRightDragSlot(
                        slots,
                        index,
                        el
                    );
                }

                return;
            }

            handleSlot(slots, index, event.button, false, event.shiftKey);
            updateCursor(event);
        });

        el.addEventListener('dblclick', event => {
            event.preventDefault();
            event.stopPropagation();
            const type = cursor?.type || slots[index]?.type;
            if (!cursor && slots[index]) {
                cursor = { type, count: 0 };
            }
            collectMatchingToCursor(type);
            updateCursor(event);
        });

        el.addEventListener('contextmenu', event => event.preventDefault());
        return el;
    }

    function renderEquipmentSlots(host) {
        if (!host) return;
        host.replaceChildren();
        for (let i = 0; i < ARMOR_SLOT_ORDER.length; i += 1) {
            host.appendChild(makeSlot(equipment, i, 'mc-equipment-slot'));
        }
    }

    function renderInventory() {
        inventoryGrid.replaceChildren();
        inventoryHotbar.replaceChildren();
        renderEquipmentSlots(equipmentSlotsEl);

        for (let i = 9; i < INVENTORY_SIZE; i += 1) {
            inventoryGrid.appendChild(makeSlot(inventory, i));
        }

        for (let i = 0; i < HOTBAR_SIZE; i += 1) {
            inventoryHotbar.appendChild(
                makeSlot(inventory, i, i === selectedSlot ? 'selected' : '')
            );
        }
    }

    function consumeCraftIngredients() {
        for (let i = 0; i < crafting.length; i += 1) {
            if (!crafting[i]) continue;
            crafting[i].count -= 1;
            if (crafting[i].count <= 0) crafting[i] = null;
        }
    }

    function takeCraftResult() {
        const result = findCraftResult(crafting, craftingSize, craftingSize);
        if (!result) return;

        const max = getItemMaxStack(result.type);
        if (cursor && (cursor.type !== result.type || cursor.count + result.count > max)) return;

        if (!cursor) cursor = cloneStack(result);
        else cursor.count += result.count;

        cursorCreativeSpawned = false;
        consumeCraftIngredients();
        emitActivity('craft', {
            item: result.type,
            count: result.count
        });
        markDirty();
    }

    function renderCrafting() {
        craftingArea.replaceChildren();
        if (currentPanel === 'chest' || currentPanel === 'furnace') return;

        const wrap = document.createElement('div');
        wrap.className = 'mc-crafting-wrap';

        const label = document.createElement('div');
        label.className = 'mc-section-label';
        label.textContent = craftingSize === 3 ? 'Fabricação 3×3' : 'Fabricação';

        const grid = document.createElement('div');
        grid.className = 'mc-slot-grid mc-crafting-grid';
        grid.style.setProperty('--craft-size', String(craftingSize));

        for (let i = 0; i < crafting.length; i += 1) {
            grid.appendChild(makeSlot(crafting, i));
        }

        const arrow = document.createElement('span');
        arrow.className = 'mc-craft-arrow';
        arrow.textContent = '→';

        const output = document.createElement('button');
        output.type = 'button';
        output.className = 'mc-slot mc-output-slot';
        renderStack(output, findCraftResult(crafting, craftingSize, craftingSize));
        output.addEventListener('mousedown', event => {
            event.preventDefault();
            event.stopPropagation();
            lastPointerEvent = event;

            if (event.shiftKey && event.button === 0) {
                const result = findCraftResult(crafting, craftingSize, craftingSize);
                if (!result) return;
                const remaining = addIntoSlots(inventory, result.type, result.count);
                if (remaining === 0) {
                    consumeCraftIngredients();
                    emitActivity('craft', {
                        item: result.type,
                        count: result.count
                    });
                    markDirty();
                }
            }
            else {
                takeCraftResult();
            }
            updateCursor(event);
        });

        wrap.append(label, grid, arrow, output);
        craftingArea.appendChild(wrap);
    }

    function ensureContainer(key, type) {
        if (!containers[key]) {
            if (type === 'furnace') {
                containers[key] = { type, slots: [null, null, null], burn: 0, cook: 0 };
            }
            else {
                containers[key] = { type, slots: Array(27).fill(null) };
            }
        }

        const data = containers[key];
        const expectedSize = type === 'furnace' ? 3 : 27;
        data.slots = Array.from(
            { length: expectedSize },
            (_, index) => normalizeStack(data.slots?.[index])
        );
        return data;
    }

    function renderContainer() {
        containerArea.replaceChildren();
        if (!currentContainerKey || !currentPanel) return;

        const data = ensureContainer(currentContainerKey, currentPanel);
        const label = document.createElement('div');
        label.className = 'mc-section-label';
        label.textContent = currentPanel === 'furnace' ? 'Fornalha' : 'Baú';
        containerArea.appendChild(label);

        if (currentPanel === 'chest') {
            const grid = document.createElement('div');
            grid.className = 'mc-slot-grid mc-chest-grid';
            for (let i = 0; i < 27; i += 1) grid.appendChild(makeSlot(data.slots, i));
            containerArea.appendChild(grid);
            return;
        }

        if (currentPanel === 'furnace') {
            const furnace = document.createElement('div');
            furnace.className = 'mc-furnace-grid';

            const input = makeSlot(data.slots, 0);
            input.dataset.role = 'input';
            const fuel = makeSlot(data.slots, 1);
            fuel.dataset.role = 'fuel';

            const output = document.createElement('button');
            output.type = 'button';
            output.className = 'mc-slot mc-output-slot';
            renderStack(output, data.slots[2]);
            output.addEventListener('mousedown', event => {
                event.preventDefault();
                event.stopPropagation();
                lastPointerEvent = event;

                const stack = data.slots[2];
                if (!stack) return;

                if (event.shiftKey && event.button === 0) {
                    const before = stack.count;
                    const remaining = addIntoSlots(inventory, stack.type, stack.count);
                    const moved = before - remaining;
                    if (moved > 0) {
                        stack.count = remaining;
                        if (stack.count <= 0) data.slots[2] = null;
                        markDirty();
                    }
                    updateCursor(event);
                    return;
                }

                const max = getItemMaxStack(stack.type);
                if (cursor && (cursor.type !== stack.type || cursor.count >= max)) return;

                const room = cursor ? max - cursor.count : max;
                const amount = Math.min(room, event.button === 2 ? 1 : stack.count);

                if (!cursor) cursor = { type: stack.type, count: amount };
                else cursor.count += amount;

                cursorCreativeSpawned = false;
                stack.count -= amount;
                if (stack.count <= 0) data.slots[2] = null;
                markDirty();
                updateCursor(event);
            });
            output.addEventListener('contextmenu', event => event.preventDefault());

            const flame = document.createElement('div');
            flame.className = 'mc-furnace-flame';

            const progress = document.createElement('div');
            progress.className = 'mc-furnace-progress';

            furnace.append(input, fuel, output, flame, progress);

            const status = document.createElement('div');
            status.className = 'mc-furnace-status';
            furnace.appendChild(status);
            containerArea.appendChild(furnace);
            updateFurnaceVisuals();
        }
    }

    function updateFurnaceVisuals() {
        if (currentPanel !== 'furnace' || !currentContainerKey) return;
        const data = ensureContainer(currentContainerKey, currentPanel);
        const furnace = containerArea.querySelector('.mc-furnace-grid');
        if (!furnace) return;

        const recipe = data.slots?.[0] ? SMELTING_RECIPES[data.slots[0].type] : null;
        const cookTime = Math.max(0.001, Number(recipe?.time) || 10);
        const burnVisual = data.burn > 0
            ? Math.min(1, Math.max(0.08, data.burn / Math.max(1, Number(data.burnTotal) || data.burn)))
            : 0;
        const cookVisual = Math.min(1, Math.max(0, (Number(data.cook) || 0) / cookTime));

        furnace.style.setProperty('--mc-burn-progress', String(burnVisual));
        furnace.style.setProperty('--mc-cook-progress', String(cookVisual));

        const status = furnace.querySelector('.mc-furnace-status');
        if (status) {
            status.textContent = data.burn > 0
                ? `${Math.round(cookVisual * 100)}%`
                : '';
        }
    }

    function createCreativeTab(category) {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'mc-creative-tab';
        tab.dataset.category = category.id;
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-label', category.label);
        tab.title = category.label;
        tab.classList.toggle('active', category.id === creativeCategory);

        const icon = createItemImage(category.icon);
        tab.appendChild(icon);

        tab.addEventListener('mousedown', event => {
            event.preventDefault();
            event.stopPropagation();
            creativeCategory = category.id;
            if (creativeCategory !== 'search') {
                creativeSearch = '';
                creativeSearchInput.value = '';
            }
            renderCreative();
            resetCreativeScroll();
            if (creativeCategory === 'search') {
                requestAnimationFrame(() => creativeSearchInput.focus());
            }
        });

        return tab;
    }

    function getCreativeEntries() {
        let entries = creativeCatalog.categories.get(creativeCategory) || creativeCatalog.all;
        const query = creativeSearch.trim().toLowerCase();

        if (query) {
            entries = creativeCatalog.all.filter(entry => {
                const raw = entry.type.toLowerCase();
                const label = formatCreativeItemName(entry.type).toLowerCase();
                return raw.includes(query) || label.includes(query);
            });
        }

        return entries;
    }

    function renderCreativeCatalogEntry(entry) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'mc-slot mc-creative-item';
        button.dataset.item = entry.type;
        button.setAttribute('role', 'gridcell');
        renderStack(button, { type: entry.type, count: 1 }, { showCount: false });

        button.addEventListener('mousedown', event => {
            event.preventDefault();
            event.stopPropagation();

            if (event.button !== 0 && event.button !== 2) {
                return;
            }

            const max = Math.max(
                1,
                Number(getItemMaxStack(entry.type)) || 64
            );

            if (event.shiftKey && event.button === 0) {
                addIntoSlots(inventory, entry.type, max);
                markDirty();
                return;
            }

            cursor = {
                type: entry.type,
                count: event.button === 2 ? 1 : max
            };
            cursorCreativeSpawned = true;
            updateCursor(event);
        });

        button.addEventListener('contextmenu', event => event.preventDefault());
        return button;
    }

    function renderCreativeHotbar() {
        creativeHotbar.replaceChildren();
        for (let i = 0; i < HOTBAR_SIZE; i += 1) {
            creativeHotbar.appendChild(
                makeSlot(inventory, i, i === selectedSlot ? 'selected' : '')
            );
        }
    }

    function renderCreativeInventoryView() {
        creativeInventoryGrid.replaceChildren();
        creativeInventoryHotbar.replaceChildren();
        renderEquipmentSlots(creativeEquipmentSlotsEl);

        for (let i = 9; i < INVENTORY_SIZE; i += 1) {
            creativeInventoryGrid.appendChild(makeSlot(inventory, i));
        }

        for (let i = 0; i < HOTBAR_SIZE; i += 1) {
            creativeInventoryHotbar.appendChild(
                makeSlot(inventory, i, i === selectedSlot ? 'selected' : '')
            );
        }
    }

    function syncPlayerPreviewMount() {
        const inventoryOpen = root.classList.contains('open');
        const showingCreative = mode === 'creative' && currentPanel === 'inventory';
        const creativeInventoryTab = showingCreative && creativeCategory === 'inventory';
        const survivalInventory = inventoryOpen && !showingCreative && currentPanel === 'inventory';

        if (creativeInventoryTab) {
            creativePlayerPreviewHost.hidden = false;
            creativePlayerPreviewHost.style.display = 'block';
            playerPreview.mount(creativePlayerPreviewHost);
            playerPreview.setActive(true);
            return;
        }

        // Always detach the preview BEFORE showing any creative catalog. This
        // prevents a stale WebGL compositor layer from leaking over item tabs.
        playerPreview.setActive(false);
        playerPreview.unmount?.();
        creativePlayerPreviewHost.hidden = true;
        creativePlayerPreviewHost.style.display = 'none';
        creativePlayerPreviewHost.replaceChildren();

        if (survivalInventory) {
            playerPreviewHost.hidden = false;
            playerPreviewHost.style.display = 'block';
            playerPreview.mount(playerPreviewHost);
            playerPreview.setActive(true);
        }
        else {
            playerPreviewHost.hidden = true;
            playerPreviewHost.style.display = 'none';
            playerPreviewHost.replaceChildren();
        }
    }

    function setCreativeViewMode(inventoryTab) {
        root.dataset.creativeView = inventoryTab ? 'inventory' : 'catalog';

        creativeInventoryView.hidden = !inventoryTab;
        creativeInventoryView.style.display = inventoryTab ? 'block' : 'none';

        creativePlayerPreviewHost.hidden = !inventoryTab;
        creativePlayerPreviewHost.style.display = inventoryTab ? 'block' : 'none';

        creativeCatalogEl.hidden = inventoryTab;
        creativeCatalogEl.style.display = inventoryTab ? 'none' : 'grid';

        creativeHotbar.hidden = inventoryTab;
        creativeHotbar.style.display = inventoryTab ? 'none' : 'grid';

        const toolbar = creativeTitle.closest('.mc-creative-toolbar');
        if (toolbar) {
            toolbar.hidden = inventoryTab;
            toolbar.style.display = inventoryTab ? 'none' : 'flex';
        }

        if (!inventoryTab) {
            // Do this synchronously before catalog DOM is rebuilt.
            playerPreview.setActive(false);
            playerPreview.unmount?.();
            creativePlayerPreviewHost.replaceChildren();
        }
    }

    function renderCreative() {
        const showingCreative = (
            mode === 'creative' &&
            currentPanel === 'inventory' &&
            root.classList.contains('open')
        );

        root.classList.toggle('creative-inventory', showingCreative);
        standardScreen.hidden = showingCreative;
        creativeScreen.hidden = !showingCreative;
        if (!showingCreative) {
            syncPlayerPreviewMount();
            return;
        }

        const inventoryTab = creativeCategory === 'inventory';
        const searchMode = creativeCategory === 'search' || Boolean(creativeSearch);

        creativePanel.classList.toggle('mc-creative-search-mode', searchMode && !inventoryTab);
        creativePanel.classList.toggle('mc-creative-inventory-mode', inventoryTab);

        creativeTabs.replaceChildren();
        for (const category of CREATIVE_CATEGORIES) {
            creativeTabs.appendChild(createCreativeTab(category));
        }

        setCreativeViewMode(inventoryTab);

        if (inventoryTab) {
            renderCreativeInventoryView();
            syncPlayerPreviewMount();
            return;
        }

        const category = CREATIVE_CATEGORIES.find(item => item.id === creativeCategory);
        creativeTitle.textContent = creativeSearch
            ? `Resultados: “${creativeSearch}”`
            : (category?.label || 'Inventário criativo');

        creativeSearchInput.closest('.mc-creative-search-wrap')
            ?.classList.toggle('active', creativeCategory === 'search' || Boolean(creativeSearch));

        creativeCatalogEl.replaceChildren();
        const entries = getCreativeEntries();
        const fragment = document.createDocumentFragment();

        for (const entry of entries) {
            fragment.appendChild(renderCreativeCatalogEntry(entry));
        }

        creativeCatalogEl.appendChild(fragment);
        renderCreativeHotbar();
        requestAnimationFrame(updateCreativeScrollbar);
        syncPlayerPreviewMount();
    }

    function renderHudHotbar() {
        const hudSlots = document.querySelectorAll('#hotbar .hotbar-slot');
        hudSlots.forEach((el, i) => {
            el.classList.toggle('selected', i === selectedSlot);
            renderStack(el, inventory[i]);
        });
    }

    function renderAll() {
        modeEl.textContent = mode === 'creative' ? 'CRIATIVO' : 'SURVIVAL';
        root.dataset.panel = currentBlockType || currentPanel || 'inventory';

        const showingCreative = (
            mode === 'creative' &&
            currentPanel === 'inventory' &&
            root.classList.contains('open')
        );

        if (!showingCreative) {
            renderInventory();
            renderCrafting();
            renderContainer();
        }

        renderCreative();
        renderHudHotbar();
    }

    function returnCraftingToInventory() {
        for (let i = 0; i < crafting.length; i += 1) {
            const stack = crafting[i];
            if (!stack) continue;

            const remaining = addIntoSlots(inventory, stack.type, stack.count);
            if (remaining > 0) {
                dropStackNearPlayer(
                    stack.type,
                    remaining
                );
            }

            crafting[i] = null;
        }
    }

    function clearMovementKeys() {
        window.dispatchEvent(new CustomEvent('project-minecraft-input-reset'));
    }

    function open(panel = 'inventory', block = null, blockKey = null) {
        if (root.classList.contains('open')) return;

        currentPanel = panel;
        currentContainerKey = blockKey;
        currentBlockType = block?.userData?.blockType || panel;
        craftingSize = panel === 'crafting_table' ? 3 : 2;
        crafting = Array(craftingSize * craftingSize).fill(null);
        titleEl.textContent = panel === 'crafting_table'
            ? 'Bancada de trabalho'
            : panel === 'chest'
                ? (currentBlockType === 'barrel' ? 'Barril' : 'Baú')
                : panel === 'furnace'
                    ? currentBlockType === 'blast_furnace'
                        ? 'Alto-forno'
                        : currentBlockType === 'smoker'
                            ? 'Defumador'
                            : 'Fornalha'
                    : 'Inventário';

        clearMovementKeys();
        root.classList.add('open');
        document.body.classList.add('inventory-open');
        document.exitPointerLock?.();
        dispatchUiState();
        syncInventoryScale();
        renderAll();
        requestAnimationFrame(syncInventoryScale);
    }

    function close({ restorePointerLock = true } = {}) {
        if (!root.classList.contains('open')) return;

        const wasCreativeInventory = mode === 'creative' && currentPanel === 'inventory';
        returnCraftingToInventory();

        if (cursor) {
            if (wasCreativeInventory && cursorCreativeSpawned) {
                cursor = null;
            }
            else {
                const remaining = addIntoSlots(inventory, cursor.type, cursor.count);
                if (remaining > 0 && mode !== 'creative') {
                    dropStackNearPlayer(
                        cursor.type,
                        remaining
                    );
                }
                cursor = null;
            }
        }

        cursorCreativeSpawned = false;
        updateCursor();
        root.classList.remove('open', 'creative-inventory');
        delete root.dataset.creativeView;
        document.body.classList.remove('inventory-open');
        currentPanel = null;
        currentContainerKey = null;
        currentBlockType = null;
        hoveredSlot = null;
        playerPreview.setActive(false);
        clearMovementKeys();
        save();
        renderAll();
        dispatchUiState();

        if (
            restorePointerLock &&
            renderer?.domElement &&
            document.pointerLockElement !== renderer.domElement
        ) {
            try {
                const request = renderer.domElement.requestPointerLock();
                request?.catch?.(() => {});
            }
            catch {}
        }
    }

    function selectedStack() {
        return inventory[selectedSlot];
    }

    function consumeSelected(count = 1) {
        if (mode === 'creative') return true;
        const stack = inventory[selectedSlot];
        if (!stack || stack.count < count) return false;

        stack.count -= count;
        if (stack.count <= 0) inventory[selectedSlot] = null;
        markDirty();
        return true;
    }

    function countItem(type) {
        const id = String(type || '');
        if (!id) return 0;

        let total = 0;
        for (const stack of inventory) {
            if (stack?.type === id) {
                total += Math.max(0, Number(stack.count) || 0);
            }
        }

        return total;
    }

    function hasItem(type, count = 1) {
        if (mode === 'creative') return true;
        return countItem(type) >= Math.max(1, Number(count) || 1);
    }

    function consumeItem(type, count = 1) {
        if (mode === 'creative') return true;

        const id = String(type || '');
        let remaining = Math.max(1, Math.floor(Number(count) || 1));
        if (!id || countItem(id) < remaining) return false;

        for (let index = 0; index < inventory.length && remaining > 0; index += 1) {
            const stack = inventory[index];
            if (!stack || stack.type !== id) continue;

            const amount = Math.min(remaining, stack.count);
            stack.count -= amount;
            remaining -= amount;

            if (stack.count <= 0) {
                inventory[index] = null;
            }
        }

        markDirty();
        renderAll();
        return true;
    }

    function addItem(type, count = 1) {
        const safeCount = Math.max(0, Math.floor(Number(count) || 0));
        if (!type || safeCount <= 0) return safeCount;

        const remaining = addIntoSlots(inventory, type, safeCount);
        if (remaining !== safeCount) {
            markDirty();
            renderAll();
        }
        return remaining;
    }

    function getTexture(type) {
        if (textureCache.has(type)) return textureCache.get(type);

        const path = (
            resolveItemIconPath(type) ||
            getBlockIcon(type) ||
            '/textures/block/stone.png'
        );

        const texture = textureLoader.load(path);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.magFilter = THREE.NearestFilter;
        texture.minFilter = THREE.NearestFilter;
        textureCache.set(type, texture);
        return texture;
    }

    function spawnDrop(type, position, count = 1, immediatePickup = false) {
        if (!type || !position || (mode === 'creative' && !immediatePickup)) return null;

        const dropPath =
            resolveItemIconPath(type) ||
            getBlockIcon(type) ||
            '/textures/block/stone.png';
        const dropTint = getDefaultBlockItemTint(type, dropPath);

        const material = new THREE.SpriteMaterial({
            map: getTexture(type),
            color: Number.isFinite(dropTint) ? dropTint : 0xffffff,
            transparent: true,
            alphaTest: 0.05,
            depthWrite: false
        });

        const sprite = new THREE.Sprite(material);
        sprite.scale.set(0.42, 0.42, 0.42);
        sprite.position.copy(position).add(
            new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.15, (Math.random() - 0.5) * 0.3)
        );
        scene.add(sprite);

        const drop = {
            type,
            count,
            object: sprite,
            age: immediatePickup ? 1 : 0,
            velocityY: 1.2,
            baseY: sprite.position.y
        };
        drops.push(drop);
        return drop;
    }

    function updateDrops(delta) {
        const eye = player.position;

        for (let i = drops.length - 1; i >= 0; i -= 1) {
            const drop = drops[i];
            drop.age += delta;
            drop.object.rotation.z += delta * 1.8;

            const x = Math.round(drop.object.position.x);
            const z = Math.round(drop.object.position.z);
            const belowY = Math.round(drop.object.position.y - 0.55);
            const below = blockMap?.get(`${x},${belowY},${z}`);

            if (!below && drop.velocityY > -8) {
                drop.velocityY -= 18 * delta;
            }
            else if (below && drop.object.position.y <= below.position.y + 0.78) {
                drop.object.position.y = below.position.y + 0.78;
                drop.velocityY = 0;
            }

            drop.object.position.y += drop.velocityY * delta;
            drop.object.position.y += Math.sin(drop.age * 3.5) * 0.0015;

            if (drop.age > 0.3 && drop.object.position.distanceTo(eye) <= PICKUP_RADIUS) {
                const previousCount = drop.count;
                const remaining = addItem(drop.type, drop.count);
                const pickedUp = Math.max(0, previousCount - remaining);
                if (pickedUp > 0) {
                    emitActivity('pickup', {
                        item: drop.type,
                        count: pickedUp
                    });
                }
                if (remaining <= 0) {
                    scene.remove(drop.object);
                    drop.object.material.dispose();
                    drops.splice(i, 1);
                    continue;
                }
                drop.count = remaining;
            }

            if (drop.age > DROP_LIFETIME) {
                scene.remove(drop.object);
                drop.object.material.dispose();
                drops.splice(i, 1);
            }
        }
    }

    function updateFurnaces(delta) {
        for (const data of Object.values(containers)) {
            if (data?.type !== 'furnace') continue;

            const input = data.slots?.[0];
            const fuel = data.slots?.[1];
            const output = data.slots?.[2];
            const recipe = input ? SMELTING_RECIPES[input.type] : null;
            const canOutput = recipe && (
                !output ||
                (output.type === recipe.result && output.count < getItemMaxStack(output.type))
            );

            if (data.burn <= 0 && canOutput && fuel) {
                const duration = fuelSeconds(fuel.type);
                if (duration > 0) {
                    data.burn = duration;
                    data.burnTotal = duration;
                    fuel.count -= 1;
                    if (fuel.count <= 0) data.slots[1] = null;
                    dirty = true;
                }
            }

            if (data.burn > 0) data.burn = Math.max(0, data.burn - delta);

            if (data.burn > 0 && canOutput) {
                data.cook = (data.cook || 0) + delta;
                if (data.cook >= (recipe.time || 10)) {
                    const smeltedInput = input.type;
                    input.count -= 1;
                    if (input.count <= 0) data.slots[0] = null;

                    if (!data.slots[2]) data.slots[2] = { type: recipe.result, count: 1 };
                    else data.slots[2].count += 1;

                    emitActivity('smelt', {
                        input: smeltedInput,
                        item: recipe.result,
                        count: 1
                    });
                    data.cook = 0;
                    dirty = true;
                    if (currentPanel === 'furnace') renderAll();
                }
            }
            else {
                data.cook = 0;
            }
        }
    }

    function update(delta) {
        updateDrops(delta);
        updateFurnaces(delta);
        updateFurnaceVisuals();
        playerPreview.update(delta);
        autosave += delta;
        if (dirty && autosave > 2) {
            autosave = 0;
            save();
        }
    }

    function openBlock(block, blockKey) {
        const type = block?.userData?.blockType;
        if (type === 'crafting_table') {
            open('crafting_table', block, blockKey);
            return true;
        }
        if (type === 'chest' || type === 'barrel') {
            open('chest', block, blockKey);
            return true;
        }
        if (type === 'furnace' || type === 'blast_furnace' || type === 'smoker') {
            open('furnace', block, blockKey);
            return true;
        }
        return false;
    }

    function setGameMode(nextMode) {
        mode = nextMode === 'creative' ? 'creative' : 'survival';
        player.userData.gameMode = mode;
        document.body.classList.toggle('creative-mode', mode === 'creative');
        clearMovementKeys();
        renderAll();
    }

    creativeSearchInput.addEventListener('input', event => {
        creativeSearch = event.target.value || '';
        if (creativeSearch) creativeCategory = 'search';
        renderCreative();
        resetCreativeScroll();
    });

    creativeSearchInput.addEventListener('keydown', event => {
        event.stopPropagation();
        if (event.code === 'Escape') {
            if (creativeSearch) {
                creativeSearch = '';
                creativeSearchInput.value = '';
                renderCreative();
            }
            else {
                close();
            }
        }
    });

    creativeCatalogEl.addEventListener('wheel', event => {
        if (creativeCatalogEl.hidden) return;
        event.preventDefault();
        event.stopPropagation();

        const direction = Math.sign(event.deltaY || event.deltaX);
        if (!direction) return;

        const currentRow = Math.round(creativeScrollTarget / CREATIVE_ROW_HEIGHT);
        snapCreativeScroll((currentRow + direction) * CREATIVE_ROW_HEIGHT);
    }, { passive: false });

    creativeCatalogEl.addEventListener('scroll', () => {
        updateCreativeScrollbar();
    }, { passive: true });

    creativeScrollThumb?.addEventListener('mousedown', event => {
        if (creativeScrollbar.classList.contains('disabled')) return;
        event.preventDefault();
        event.stopPropagation();
        creativeThumbDrag = {
            startY: event.clientY,
            startScroll: creativeCatalogEl.scrollTop
        };
    });

    creativeScrollbar?.addEventListener('mousedown', event => {
        if (event.target === creativeScrollThumb || creativeScrollbar.classList.contains('disabled')) return;
        event.preventDefault();
        event.stopPropagation();
        const rect = creativeScrollbar.getBoundingClientRect();
        const ratio = THREE.MathUtils.clamp((event.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
        snapCreativeScroll(getCreativeMaxScroll() * ratio);
    });

    document.addEventListener('mousemove', event => {
        if (creativeThumbDrag && creativeScrollbar && creativeScrollThumb) {
            const trackHeight = creativeScrollbar.clientHeight || 180;
            const thumbHeight = creativeScrollThumb.offsetHeight || 28;
            const travel = Math.max(1, trackHeight - thumbHeight);
            const maxScroll = getCreativeMaxScroll();
            const delta = event.clientY - creativeThumbDrag.startY;
            creativeCatalogEl.scrollTop = THREE.MathUtils.clamp(
                creativeThumbDrag.startScroll + (delta / travel) * maxScroll,
                0,
                maxScroll
            );
            creativeScrollTarget = creativeCatalogEl.scrollTop;
        }

        lastPointerEvent = event;
        updateCursor(event);
        if (root.classList.contains('open')) {
            playerPreview.setPointer(event.clientX, event.clientY);
        }

        if (dragState && cursor) {
            const distance = Math.hypot(
                event.clientX - dragState.startX,
                event.clientY - dragState.startY
            );

            if (distance >= 4) {
                dragState.dragging = true;
                rememberDragSlot(dragState.slots, dragState.index);

                const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest?.('.mc-slot');
                if (hit?.__mcSlots) {
                    rememberDragSlot(hit.__mcSlots, hit.__mcSlotIndex);
                }
            }
        }
    });

    document.addEventListener('mouseup', event => {
        if (creativeThumbDrag) {
            creativeThumbDrag = null;
            snapCreativeScroll(creativeCatalogEl.scrollTop, { smooth: false });
        }

        if (!dragState) return;
        const pending = dragState;

        if (pending.liveRightPlacement) {
            // Right-button drag commits one item as each slot is entered.
            // Nothing else is applied on release, avoiding a duplicate placement.
        }
        else if (pending.dragging) {
            finishCursorDrag();
        }
        else {
            handleSlot(pending.slots, pending.index, pending.button, false, false);
        }

        dragState = null;
        lastPointerEvent = event;
        updateCursor(event);
    });

    creativeTrash.addEventListener('mousedown', event => {
        event.preventDefault();
        event.stopPropagation();
        lastPointerEvent = event;

        if (cursor) {
            cursor = null;
            cursorCreativeSpawned = false;
            updateCursor(event);
            markDirty();
        }
    });

    root.addEventListener('mousedown', event => {
        if (event.target !== root || !cursor) return;
        event.preventDefault();
        event.stopPropagation();
        lastPointerEvent = event;
        discardCursor(true);
    });

    window.addEventListener('keydown', event => {
        const typing = (
            event.target instanceof HTMLInputElement ||
            event.target instanceof HTMLTextAreaElement ||
            event.target?.isContentEditable
        );

        if (typing) return;

        if (event.code === 'KeyQ') {
            const fullStack = event.ctrlKey || event.metaKey;

            if (root.classList.contains('open')) {
                event.preventDefault();
                event.stopImmediatePropagation();

                if (cursor) {
                    discardCursor(fullStack);
                }
                else if (hoveredSlot) {
                    discardSlot(hoveredSlot.slots, hoveredSlot.index, fullStack);
                }
                return;
            }

            const selected = inventory[selectedSlot];
            if (selected) {
                event.preventDefault();
                event.stopPropagation();
                discardSlot(inventory, selectedSlot, fullStack);
            }
            return;
        }

        if (event.code === 'KeyE') {
            event.preventDefault();
            event.stopPropagation();
            if (root.classList.contains('open')) close();
            else open('inventory');
            return;
        }

        if (event.code === 'Escape' && root.classList.contains('open')) {
            event.preventDefault();
            event.stopImmediatePropagation();
            close({ restorePointerLock: true });
            return;
        }

        if (root.classList.contains('open')) {
            if (/^Digit[1-9]$/.test(event.code) && hoveredSlot) {
                event.preventDefault();
                event.stopPropagation();
                const hotbarIndex = Number(event.code.slice(-1)) - 1;
                const sourceSlots = hoveredSlot.slots;
                const sourceIndex = hoveredSlot.index;

                if (!(sourceSlots === inventory && sourceIndex === hotbarIndex)) {
                    const sourceStack = sourceSlots[sourceIndex];
                    const hotbarStack = inventory[hotbarIndex];

                    if (
                        hotbarStack &&
                        !canPlaceTypeInSlot(
                            sourceSlots,
                            sourceIndex,
                            hotbarStack.type
                        )
                    ) {
                        return;
                    }

                    sourceSlots[sourceIndex] = hotbarStack;
                    inventory[hotbarIndex] = sourceStack;
                    selectedSlot = hotbarIndex;
                    markDirty();
                }
            }
            return;
        }

        if (/^Digit[1-9]$/.test(event.code)) {
            selectedSlot = Number(event.code.slice(-1)) - 1;
            renderAll();
        }
    }, true);

    renderer?.domElement?.addEventListener('wheel', event => {
        if (root.classList.contains('open')) return;
        selectedSlot = (
            selectedSlot +
            (event.deltaY > 0 ? 1 : -1) +
            HOTBAR_SIZE
        ) % HOTBAR_SIZE;
        renderAll();
    }, { passive: true });

    root.addEventListener('contextmenu', event => event.preventDefault());
    window.addEventListener('resize', () => {
        if (root.classList.contains('open')) {
            syncInventoryScale();
            requestAnimationFrame(updateCreativeScrollbar);
        }
    }, { passive: true });
    window.addEventListener('beforeunload', save);
    window.addEventListener('pagehide', () => playerPreview.dispose(), { once: true });

    player.userData.gameMode = mode;
    document.body.classList.toggle('creative-mode', mode === 'creative');
    creativeScreen.hidden = true;
    syncInventoryScale();
    syncEquipmentState();
    renderAll();

    return {
        getGameMode: () => mode,
        setGameMode,
        getSelectedStack: selectedStack,
        getSelectedSlot: () => selectedSlot,
        getEquipment: () => equipmentArrayToObject(equipment),
        getEquipmentSlots: () => equipment.map(cloneStack),
        getArmorStats: () => getArmorStats(equipmentArrayToObject(equipment)),
        consumeSelected,
        consumeItem,
        countItem,
        hasItem,
        addItem,
        spawnDrop,
        openBlock,
        openInventory: () => open('inventory'),
        close,
        isOpen: () => root.classList.contains('open'),
        update,
        save,
        getCreativeCatalog: () => creativeCatalog
    };
}
