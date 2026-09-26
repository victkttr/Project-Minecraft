import { BLOCK_REGISTRY } from '../blocks/block_registry.js';
import { getAllItemIconTypes, hasItemIcon } from './item_icons.js';

const COLOR_NAMES = [
    'white', 'light_gray', 'gray', 'black', 'brown', 'red', 'orange', 'yellow',
    'lime', 'green', 'cyan', 'light_blue', 'blue', 'purple', 'magenta', 'pink'
];

export const CREATIVE_CATEGORIES = Object.freeze([
    { id: 'building', label: 'Blocos de construção', icon: 'bricks' },
    { id: 'colored', label: 'Blocos coloridos', icon: 'cyan_wool' },
    { id: 'natural', label: 'Blocos naturais', icon: 'grass_block' },
    { id: 'functional', label: 'Blocos funcionais', icon: 'crafting_table' },
    { id: 'redstone', label: 'Redstone', icon: 'redstone' },
    { id: 'tools', label: 'Ferramentas e utilidades', icon: 'diamond_pickaxe' },
    { id: 'combat', label: 'Combate', icon: 'diamond_sword' },
    { id: 'food', label: 'Comidas e bebidas', icon: 'golden_apple' },
    { id: 'ingredients', label: 'Ingredientes', icon: 'iron_ingot' },
    { id: 'spawn_eggs', label: 'Ovos geradores', icon: 'pig_spawn_egg' },
    { id: 'inventory', label: 'Inventário', icon: 'chest' },
    { id: 'search', label: 'Pesquisar itens', icon: 'compass' }
]);

const ITEM_ALIASES = new Map([
    ['clock_00', 'clock'],
    ['compass_00', 'compass'],
    ['recovery_compass_00', 'recovery_compass'],
    ['crossbow_standby', 'crossbow'],
    ['filled_map_markings', 'filled_map'],
    ['potion_overlay', 'potion'],
    ['firework_star_overlay', 'firework_star'],
    ['spyglass_model', 'spyglass']
]);

function canonicalItemType(type) {
    const id = String(type || '').toLowerCase();
    if (!id) return '';

    if (/^clock_\d{2}$/.test(id)) return 'clock';
    if (/^compass_\d{2}$/.test(id)) return 'compass';
    if (/^recovery_compass_\d{2}$/.test(id)) return 'recovery_compass';
    if (/^light_\d{2}$/.test(id)) return 'light';
    if (/^bow_pulling_\d$/.test(id)) return 'bow';
    if (/^crossbow_pulling_\d$/.test(id)) return 'crossbow';
    if (id === 'crossbow_arrow' || id === 'crossbow_firework') return 'crossbow';
    if (id === 'tipped_arrow_base' || id === 'tipped_arrow_head') return 'tipped_arrow';
    if (id === 'elytra_broken') return 'elytra';
    if (/_bundle_open_(?:back|front)$/.test(id)) return id.replace(/_open_(?:back|front)$/, '');
    if (/_overlay$/.test(id) && /^(?:leather_|wolf_armor)/.test(id)) return id.replace(/_overlay$/, '');
    if (/_spear_in_hand$/.test(id)) return id.replace(/_in_hand$/, '');

    return ITEM_ALIASES.get(id) || id;
}

function isInternalBlockAsset(type) {
    const id = String(type || '').toLowerCase();

    return (
        /_(?:stage|age)\d+$/.test(id) ||
        /_(?:lit|on|active|powered)$/.test(id) ||
        /_particle$/.test(id) ||
        /_(?:top_open|front_honey)$/.test(id) ||
        /^(?:water|lava)_(?:still|flow|overlay)$/.test(id) ||
        /_(?:bed)_(?:head|foot)(?:_(?:up|north|south|east|west))?$/.test(id) ||
        /^(?:bed_down|bed_head|attached_|destroy_stage|fire_\d|soul_fire_\d|debug\d*$)/.test(id) ||
        /_(?:inner|outer)_[a-z]+$/.test(id) ||
        /_(?:top|bottom|side|front|back)(?:_\d+|\d+)?$/.test(id) ||
        /_(?:north|south|east|west|up|down)$/.test(id) ||
        /_(?:conditional|crafting|triggered)$/.test(id) ||
        /_(?:awake|dormant)(?:_|$)/.test(id) ||
        /_hydration_\d/.test(id) ||
        /_tentacles$/.test(id) ||
        /_(?:emissive|moist|compost|ready|input|lock|pivot|round|saw)$/.test(id) ||
        /^frosted_ice_\d$/.test(id) ||
        /^(?:campfire|soul_campfire)_(?:fire|log)/.test(id) ||
        /^(?:crafter)_(?:east|west|north|south|top)/.test(id) ||
        /^(?:respawn_anchor)_(?:side\d|top_off)$/.test(id) ||
        /^(?:chiseled_bookshelf)_(?:empty|occupied)$/.test(id) ||
        /^(?:sculk_catalyst)_(?:side_bloom|top_bloom)$/.test(id) ||
        /^(?:calibrated_sculk_sensor)_(?:amethyst|input)$/.test(id) ||
        /^(?:end_portal_frame)_eye$/.test(id) ||
        /^(?:beehive)_end$/.test(id) ||
        /^(?:cake)_inner$/.test(id)
    );
}

function colorPrefixMatch(id) {
    return COLOR_NAMES.some(color => id === color || id.startsWith(`${color}_`));
}

function isColored(id) {
    return (
        colorPrefixMatch(id) &&
        /(?:wool|concrete|terracotta|stained_glass|stained_glass_pane|carpet|candle|shulker_box|bed|banner|dye|bundle|harness)/.test(id)
    );
}

function isSpawnEgg(id) {
    return /_spawn_egg$/.test(id);
}

function isCombat(id) {
    return (
        /_(?:sword|helmet|chestplate|leggings|boots|horse_armor|nautilus_armor)$/.test(id) ||
        /^(?:bow|crossbow|arrow|spectral_arrow|tipped_arrow|trident|mace|shield|totem_of_undying|wind_charge)$/.test(id) ||
        /(?:armor_trim_smithing_template)$/.test(id)
    );
}

function isTool(id) {
    return (
        /_(?:pickaxe|axe|shovel|hoe|spear)$/.test(id) ||
        /_(?:boat|chest_boat|raft|chest_raft)$/.test(id) ||
        /(?:minecart)$/.test(id) ||
        /(?:bucket)$/.test(id) ||
        /^(?:flint_and_steel|shears|fishing_rod|brush|spyglass|clock|compass|recovery_compass|map|filled_map|lead|saddle|carrot_on_a_stick|warped_fungus_on_a_stick|elytra)$/.test(id)
    );
}

function isFood(id) {
    return (
        /^(?:apple|golden_apple|bread|cookie|cake|pumpkin_pie|beetroot|beetroot_soup|carrot|golden_carrot|potato|baked_potato|poisonous_potato|melon_slice|chorus_fruit|dried_kelp|sweet_berries|glow_berries|honey_bottle|mushroom_stew|rabbit_stew|suspicious_stew|milk_bucket|potion|splash_potion|lingering_potion)$/.test(id) ||
        /^(?:beef|cooked_beef|chicken|cooked_chicken|porkchop|cooked_porkchop|mutton|cooked_mutton|rabbit|cooked_rabbit|cod|cooked_cod|salmon|cooked_salmon|tropical_fish|pufferfish)$/.test(id)
    );
}

function isRedstone(id) {
    return (
        /(?:redstone|repeater|comparator|piston|observer|dispenser|dropper|hopper|lever|pressure_plate|button|tripwire|rail|daylight_detector|target|tnt|note_block)/.test(id)
    );
}

function isFunctional(id) {
    return (
        /(?:crafting_table|furnace|smoker|blast_furnace|chest|barrel|anvil|grindstone|smithing_table|cartography_table|fletching_table|loom|stonecutter|enchanting_table|brewing_stand|beacon|shulker_box|bookshelf|lectern|jukebox|bell|cauldron|composter|respawn_anchor|lodestone|end_portal_frame|scaffolding|ladder|torch|lantern|campfire|sign|hanging_sign|door|trapdoor|fence|fence_gate|bed$|candle$)/.test(id)
    );
}

function isNatural(id) {
    return (
        /(?:ore$|raw_|stone$|granite|diorite|andesite|deepslate|tuff|calcite|dripstone|dirt|grass_block|podzol|mycelium|mud|clay|sand|gravel|snow|ice|moss|log$|wood$|leaves$|sapling|propagule|bamboo|cactus|sugar_cane|kelp|seagrass|coral|flower|tulip|orchid|dandelion|allium|bluet|poppy|mushroom|vine|lily|azalea|roots|wart|netherrack|basalt|blackstone|soul_sand|soul_soil|end_stone|obsidian|bedrock|amethyst|sculk|magma|prismarine)/.test(id)
    );
}

function categoryFor(type, source) {
    const id = String(type || '').toLowerCase();

    if (isSpawnEgg(id)) return 'spawn_eggs';
    if (isCombat(id)) return 'combat';
    if (isTool(id)) return 'tools';
    if (isFood(id)) return 'food';
    if (isRedstone(id)) return 'redstone';
    if (isColored(id)) return 'colored';

    const placeable = source === 'block' || Boolean(BLOCK_REGISTRY[id]);
    if (placeable && isFunctional(id)) return 'functional';
    if (placeable && isNatural(id)) return 'natural';
    if (placeable) return 'building';

    return 'ingredients';
}

export function formatCreativeItemName(type) {
    return String(type || '')
        .replaceAll('_', ' ')
        .replace(/\b\w/g, letter => letter.toUpperCase());
}

export function buildCreativeCatalog() {
    const byType = new Map();

    for (const rawType of getAllItemIconTypes()) {
        const type = canonicalItemType(rawType);
        if (!type || type === 'water_bucket' || byType.has(type)) continue;

        byType.set(type, {
            type,
            source: 'item',
            category: categoryFor(type, 'item')
        });
    }

    for (const type of Object.keys(BLOCK_REGISTRY)) {
        if (isInternalBlockAsset(type)) continue;
        if (byType.has(type)) continue;

        byType.set(type, {
            type,
            source: 'block',
            category: categoryFor(type, 'block')
        });
    }

    for (const alias of ['clock', 'compass', 'recovery_compass', 'crossbow']) {
        if (!byType.has(alias) && hasItemIcon(alias)) {
            byType.set(alias, {
                type: alias,
                source: 'item',
                category: categoryFor(alias, 'item')
            });
        }
    }

    const all = [...byType.values()]
        .sort((a, b) => a.type.localeCompare(b.type));

    const categories = new Map(
        CREATIVE_CATEGORIES.map(category => [category.id, []])
    );

    for (const entry of all) {
        categories.get(entry.category)?.push(entry);
    }

    categories.set('search', all);

    return {
        all,
        categories
    };
}
