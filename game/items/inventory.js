import * as THREE from 'three';
import { BLOCK_REGISTRY } from '../blocks/block_registry.js';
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

const INVENTORY_SIZE = 36;
const HOTBAR_SIZE = 9;
const PICKUP_RADIUS = 1.65;
const DROP_LIFETIME = 300;
const WORLD_CONFIG_KEY = 'projectMinecraft.worldConfig';
const INVENTORY_KEY_PREFIX = 'projectMinecraft.inventory.';
const CONTAINER_KEY_PREFIX = 'projectMinecraft.containers.';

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

function drawAffineFace(context, image, p0, p1, p3) {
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
            leftFace[3]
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
            rightFace[3]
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
            topFace[3]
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
            img.src =
                getRepresentativeBlockTexture(
                    BLOCK_REGISTRY[type]
                ) ||
                '/textures/block/stone.png';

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
    const count = Math.max(0, Math.floor(Number(stack.count)));
    return count > 0 ? { type: String(stack.type), count } : null;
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
    const creativeCatalog = buildCreativeCatalog();

    document.body.classList.remove('inventory-open');

    let mode = gameMode === 'creative' ? 'creative' : 'survival';
    let selectedSlot = 0;
    let inventory = Array(INVENTORY_SIZE).fill(null);
    let cursor = null;
    let cursorCreativeSpawned = false;
    let currentPanel = null;
    let currentContainerKey = null;
    let craftingSize = 2;
    let crafting = Array(4).fill(null);
    let containers = {};
    let drops = [];
    let dirty = false;
    let autosave = 0;
    let creativeCategory = 'building';
    let creativeSearch = '';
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

                <div id="mc-container-area"></div>
                <div id="mc-crafting-area"></div>

                <div class="mc-section-label">Inventário</div>
                <div id="mc-inventory-grid" class="mc-slot-grid mc-inventory-grid"></div>
                <div id="mc-inventory-hotbar" class="mc-slot-grid mc-hotbar-grid"></div>
            </section>

            <section id="mc-creative-screen" class="mc-creative-screen" aria-label="Inventário criativo">
                <div id="mc-creative-tabs" class="mc-creative-tabs" role="tablist"></div>

                <div class="mc-creative-panel">
                    <div class="mc-creative-toolbar">
                        <strong id="mc-creative-title">Blocos de construção</strong>
                        <label class="mc-creative-search-wrap" aria-label="Buscar itens">
                            <span>⌕</span>
                            <input id="mc-creative-search" type="text" autocomplete="off" spellcheck="false" placeholder="Pesquisar itens" />
                        </label>
                    </div>

                    <div id="mc-creative-catalog" class="mc-creative-catalog" role="grid"></div>
                    <div class="mc-creative-divider"></div>
                    <div id="mc-creative-hotbar" class="mc-slot-grid mc-hotbar-grid mc-creative-hotbar"></div>
                </div>
            </section>

            <div class="mc-inventory-hint">E fecha • clique esquerdo pega/move • clique direito divide ou pega 1</div>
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
    const creativeTabs = root.querySelector('#mc-creative-tabs');
    const creativeTitle = root.querySelector('#mc-creative-title');
    const creativeSearchInput = root.querySelector('#mc-creative-search');
    const creativeCatalogEl = root.querySelector('#mc-creative-catalog');
    const creativeHotbar = root.querySelector('#mc-creative-hotbar');

    const cursorEl = document.createElement('div');
    cursorEl.id = 'mc-cursor-stack';
    document.body.appendChild(cursorEl);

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
            localStorage.setItem(containerKey, JSON.stringify(containers));
            dirty = false;
        }
        catch (error) {
            console.warn('[Inventory] Falha ao salvar:', error);
        }
    }

    function markDirty() {
        dirty = true;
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

    function handleSlot(slots, index, button = 0, readOnly = false) {
        if (readOnly) return;
        const target = slots[index];

        if (button === 2) {
            if (!cursor && target) {
                const take = Math.ceil(target.count / 2);
                cursor = { type: target.type, count: take };
                cursorCreativeSpawned = false;
                target.count -= take;
                if (target.count <= 0) slots[index] = null;
            }
            else if (cursor) {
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
        else if (!target) {
            slots[index] = cursor;
            cursor = null;
            cursorCreativeSpawned = false;
        }
        else if (target.type === cursor.type) {
            const max = getItemMaxStack(target.type);
            const amount = Math.min(max - target.count, cursor.count);
            target.count += amount;
            cursor.count -= amount;
            if (cursor.count <= 0) {
                cursor = null;
                cursorCreativeSpawned = false;
            }
        }
        else {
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
        renderStack(el, slots[index]);

        el.addEventListener('mousedown', event => {
            event.preventDefault();
            event.stopPropagation();
            handleSlot(slots, index, event.button);
            updateCursor(event);
        });

        el.addEventListener('contextmenu', event => event.preventDefault());
        return el;
    }

    function renderInventory() {
        inventoryGrid.replaceChildren();
        inventoryHotbar.replaceChildren();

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
            takeCraftResult();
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
        data.slots = (data.slots || []).map(normalizeStack);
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

                const stack = data.slots[2];
                if (!stack) return;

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

            furnace.append(input, fuel, output);

            const status = document.createElement('div');
            status.className = 'mc-furnace-status';
            status.textContent = data.burn > 0
                ? `🔥 ${Math.ceil(data.burn)}s • ${Math.round((data.cook / 10) * 100)}%`
                : 'Sem combustível';
            furnace.appendChild(status);
            containerArea.appendChild(furnace);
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

            const max = getItemMaxStack(entry.type);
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

    function renderCreative() {
        const showingCreative = (
            mode === 'creative' &&
            currentPanel === 'inventory' &&
            root.classList.contains('open')
        );

        root.classList.toggle('creative-inventory', showingCreative);
        standardScreen.hidden = showingCreative;
        creativeScreen.hidden = !showingCreative;
        if (!showingCreative) return;

        creativeTabs.replaceChildren();
        for (const category of CREATIVE_CATEGORIES) {
            creativeTabs.appendChild(createCreativeTab(category));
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
                spawnDrop(
                    stack.type,
                    player.position.clone().add(new THREE.Vector3(0, 1, 0)),
                    remaining,
                    true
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
        craftingSize = panel === 'crafting_table' ? 3 : 2;
        crafting = Array(craftingSize * craftingSize).fill(null);
        titleEl.textContent = panel === 'crafting_table'
            ? 'Bancada de trabalho'
            : panel === 'chest'
                ? 'Baú'
                : panel === 'furnace'
                    ? 'Fornalha'
                    : 'Inventário';

        clearMovementKeys();
        root.classList.add('open');
        document.body.classList.add('inventory-open');
        document.exitPointerLock?.();
        dispatchUiState();
        renderAll();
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
                    spawnDrop(
                        cursor.type,
                        player.position.clone().add(new THREE.Vector3(0, 1, 0)),
                        remaining,
                        true
                    );
                }
                cursor = null;
            }
        }

        cursorCreativeSpawned = false;
        updateCursor();
        root.classList.remove('open', 'creative-inventory');
        document.body.classList.remove('inventory-open');
        currentPanel = null;
        currentContainerKey = null;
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

    function addItem(type, count = 1) {
        const remaining = addIntoSlots(inventory, type, count);
        if (remaining !== count) markDirty();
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

        const material = new THREE.SpriteMaterial({
            map: getTexture(type),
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

    document.addEventListener('mousemove', updateCursor);

    window.addEventListener('keydown', event => {
        const typing = (
            event.target instanceof HTMLInputElement ||
            event.target instanceof HTMLTextAreaElement ||
            event.target?.isContentEditable
        );

        if (typing) return;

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

        if (root.classList.contains('open')) return;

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
    window.addEventListener('beforeunload', save);

    player.userData.gameMode = mode;
    document.body.classList.toggle('creative-mode', mode === 'creative');
    creativeScreen.hidden = true;
    renderAll();

    return {
        getGameMode: () => mode,
        setGameMode,
        getSelectedStack: selectedStack,
        getSelectedSlot: () => selectedSlot,
        consumeSelected,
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
