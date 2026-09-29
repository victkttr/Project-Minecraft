import { BLOCK_REGISTRY } from '../blocks/block_registry.js';
import { hasItemIcon } from './item_icons.js';

const WOODS = [
    'oak', 'spruce', 'birch', 'jungle', 'acacia', 'cherry',
    'dark_oak', 'pale_oak', 'mangrove', 'bamboo', 'crimson', 'warped'
];

const OVERWORLD_WOODS = WOODS.filter(type => !['crimson', 'warped'].includes(type));
const COLORS = [
    'white', 'light_gray', 'gray', 'black', 'brown', 'red', 'orange', 'yellow',
    'lime', 'green', 'cyan', 'light_blue', 'blue', 'purple', 'magenta', 'pink'
];

const TOOL_MATERIALS = [
    ['wooden', '#wooden_tool_materials'],
    ['stone', '#stone_tool_materials'],
    ['copper', 'copper_ingot'],
    ['iron', 'iron_ingot'],
    ['golden', 'gold_ingot'],
    ['diamond', 'diamond']
];

const ARMOR_MATERIALS = [
    ['leather', 'leather'],
    ['copper', 'copper_ingot'],
    ['iron', 'iron_ingot'],
    ['golden', 'gold_ingot'],
    ['diamond', 'diamond']
];

const recipes = [];

function outputExists(type) {
    return Boolean(type && (BLOCK_REGISTRY[type] || hasItemIcon(type)));
}

function shaped(result, count, pattern, key, options = {}) {
    if (!outputExists(result)) return;
    recipes.push({
        kind: 'shaped',
        result: { type: result, count: count || 1 },
        pattern,
        key,
        mirror: Boolean(options.mirror)
    });
}

function shapeless(result, count, ingredients) {
    if (!outputExists(result)) return;
    recipes.push({
        kind: 'shapeless',
        result: { type: result, count: count || 1 },
        ingredients
    });
}

function oneToOne(result, ingredient, count = 1) {
    shapeless(result, count, [ingredient]);
}

const TAGS = Object.freeze({
    planks: new Set(WOODS.map(type => `${type}_planks`)),
    wooden_tool_materials: new Set(WOODS.map(type => `${type}_planks`)),
    stone_tool_materials: new Set(['cobblestone', 'cobbled_deepslate', 'blackstone']),
    logs: new Set([
        ...OVERWORLD_WOODS.flatMap(type => [`${type}_log`, `${type}_wood`, `stripped_${type}_log`, `stripped_${type}_wood`]),
        'crimson_stem', 'crimson_hyphae', 'stripped_crimson_stem', 'stripped_crimson_hyphae',
        'warped_stem', 'warped_hyphae', 'stripped_warped_stem', 'stripped_warped_hyphae',
        'bamboo_block', 'stripped_bamboo_block'
    ]),
    coals: new Set(['coal', 'charcoal']),
    wool: new Set(COLORS.map(color => `${color}_wool`)),
    carpets: new Set(COLORS.map(color => `${color}_carpet`)),
    dyes: new Set(COLORS.map(color => `${color}_dye`)),
    sand: new Set(['sand', 'red_sand']),
    stone_crafting_materials: new Set(['stone', 'cobblestone', 'cobbled_deepslate', 'blackstone']),
    flowers: new Set([
        'dandelion', 'poppy', 'blue_orchid', 'allium', 'azure_bluet', 'red_tulip',
        'orange_tulip', 'white_tulip', 'pink_tulip', 'oxeye_daisy', 'cornflower',
        'lily_of_the_valley', 'torchflower', 'open_eyeblossom', 'closed_eyeblossom',
        'wither_rose', 'sunflower', 'lilac', 'rose_bush', 'peony', 'pink_petals', 'wildflowers'
    ]),
    wooden_slabs: new Set(WOODS.flatMap(type => [`${type}_slab`]).filter(outputExists)),
    trim_materials: new Set(['amethyst_shard', 'copper_ingot', 'diamond', 'emerald', 'gold_ingot', 'iron_ingot', 'lapis_lazuli', 'netherite_ingot', 'quartz', 'redstone'])
});

function ingredientMatches(spec, type) {
    if (!spec || !type) return false;

    if (Array.isArray(spec)) {
        return spec.some(value => ingredientMatches(value, type));
    }

    const id = String(spec);
    if (id.startsWith('#')) {
        return TAGS[id.slice(1)]?.has(type) || false;
    }

    return id === type;
}

function trimGrid(grid, width, height) {
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            const type = grid[y * width + x]?.type || null;
            if (!type) continue;
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
        }
    }

    if (maxX < 0) return [];

    const rows = [];
    for (let y = minY; y <= maxY; y += 1) {
        const row = [];
        for (let x = minX; x <= maxX; x += 1) {
            row.push(grid[y * width + x]?.type || null);
        }
        rows.push(row);
    }

    return rows;
}

function shapedMatches(recipe, matrix, mirrored = false) {
    if (!matrix.length) return false;
    if (matrix.length !== recipe.pattern.length) return false;

    const patternWidth = Math.max(...recipe.pattern.map(row => row.length));
    if (matrix[0].length !== patternWidth) return false;

    for (let y = 0; y < recipe.pattern.length; y += 1) {
        const patternRow = recipe.pattern[y].padEnd(patternWidth, ' ');
        for (let x = 0; x < patternWidth; x += 1) {
            const patternX = mirrored ? patternWidth - 1 - x : x;
            const symbol = patternRow[patternX];
            const actual = matrix[y][x];

            if (symbol === ' ') {
                if (actual) return false;
                continue;
            }

            if (!ingredientMatches(recipe.key[symbol], actual)) return false;
        }
    }

    return true;
}

function matchShapelessIngredients(ingredients, actual) {
    if (ingredients.length !== actual.length) return false;

    const used = new Array(actual.length).fill(false);

    function visit(index) {
        if (index >= ingredients.length) return true;
        const spec = ingredients[index];

        for (let i = 0; i < actual.length; i += 1) {
            if (used[i] || !ingredientMatches(spec, actual[i])) continue;
            used[i] = true;
            if (visit(index + 1)) return true;
            used[i] = false;
        }

        return false;
    }

    return visit(0);
}

export function findCraftingRecipe(grid, width, height) {
    const matrix = trimGrid(grid, width, height);
    if (!matrix.length) return null;

    const actual = matrix.flat().filter(Boolean);

    for (const recipe of recipes) {
        if (recipe.kind === 'shaped') {
            if (shapedMatches(recipe, matrix, false) || (recipe.mirror && shapedMatches(recipe, matrix, true))) {
                return { ...recipe.result };
            }
        }
        else if (matchShapelessIngredients(recipe.ingredients, actual)) {
            return { ...recipe.result };
        }
    }

    return null;
}

export function getCraftingRecipeCount() {
    return recipes.length;
}

for (const wood of OVERWORLD_WOODS) {
    if (wood === 'bamboo') continue;
    for (const source of [`${wood}_log`, `${wood}_wood`, `stripped_${wood}_log`, `stripped_${wood}_wood`]) {
        oneToOne(`${wood}_planks`, source, 4);
    }
}

for (const wood of ['crimson', 'warped']) {
    for (const source of [`${wood}_stem`, `${wood}_hyphae`, `stripped_${wood}_stem`, `stripped_${wood}_hyphae`]) {
        oneToOne(`${wood}_planks`, source, 4);
    }
}

oneToOne('bamboo_planks', 'bamboo_block', 2);
oneToOne('bamboo_planks', 'stripped_bamboo_block', 2);
shaped('bamboo_block', 1, ['BBB', 'BBB', 'BBB'], { B: 'bamboo' });

shaped('stick', 4, ['P', 'P'], { P: '#planks' });
shaped('stick', 1, ['B', 'B'], { B: 'bamboo' });
shaped('crafting_table', 1, ['PP', 'PP'], { P: '#planks' });
shaped('chest', 1, ['PPP', 'P P', 'PPP'], { P: '#planks' });
shaped('ladder', 3, ['S S', 'SSS', 'S S'], { S: 'stick' });
shaped('bowl', 4, ['P P', ' P '], { P: '#planks' });
shaped('bookshelf', 1, ['PPP', 'BBB', 'PPP'], { P: '#planks', B: 'book' });
shaped('chiseled_bookshelf', 1, ['PPP', 'SSS', 'PPP'], { P: '#planks', S: '#wooden_slabs' });
shaped('jukebox', 1, ['PPP', 'PDP', 'PPP'], { P: '#planks', D: 'diamond' });
shaped('note_block', 1, ['PPP', 'PRP', 'PPP'], { P: '#planks', R: 'redstone' });
shaped('loom', 1, ['SS', 'PP'], { S: 'string', P: '#planks' });
shaped('cartography_table', 1, ['AA', 'PP', 'PP'], { A: 'paper', P: '#planks' });
shaped('fletching_table', 1, ['FF', 'PP', 'PP'], { F: 'flint', P: '#planks' });
shaped('smithing_table', 1, ['II', 'PP', 'PP'], { I: 'iron_ingot', P: '#planks' });
shaped('grindstone', 1, ['SXS', 'P P'], { S: 'stick', X: 'stone_slab', P: '#planks' });
shaped('composter', 1, ['S S', 'S S', 'SSS'], { S: '#wooden_slabs' });
shaped('lectern', 1, ['SSS', ' B ', ' S '], { S: '#wooden_slabs', B: 'bookshelf' });
shaped('barrel', 1, ['PSP', 'P P', 'PSP'], { P: '#planks', S: '#wooden_slabs' });

for (const wood of WOODS) {
    const plank = `${wood}_planks`;
    const slab = `${wood}_slab`;
    const stairs = `${wood}_stairs`;
    const door = `${wood}_door`;
    const trapdoor = `${wood}_trapdoor`;
    const button = `${wood}_button`;
    const pressure = `${wood}_pressure_plate`;
    const sign = `${wood}_sign`;
    const hanging = `${wood}_hanging_sign`;
    const fence = `${wood}_fence`;
    const gate = `${wood}_fence_gate`;

    shaped(slab, 6, ['PPP'], { P: plank });
    shaped(stairs, 4, ['P  ', 'PP ', 'PPP'], { P: plank }, { mirror: true });
    shaped(door, 3, ['PP', 'PP', 'PP'], { P: plank });
    shaped(trapdoor, 2, ['PPP', 'PPP'], { P: plank });
    oneToOne(button, plank, 1);
    shaped(pressure, 1, ['PP'], { P: plank });
    shaped(sign, 3, ['PPP', 'PPP', ' S '], { P: plank, S: 'stick' });
    shaped(fence, 3, ['PSP', 'PSP'], { P: plank, S: 'stick' });
    shaped(gate, 1, ['SPS', 'SPS'], { P: plank, S: 'stick' });

    if (!['bamboo'].includes(wood)) {
        const stripped = ['crimson', 'warped'].includes(wood)
            ? `stripped_${wood}_stem`
            : `stripped_${wood}_log`;
        shaped(hanging, 6, ['C C', 'LLL', 'LLL'], { C: 'iron_chain', L: stripped });
    }

    if (['crimson', 'warped'].includes(wood)) continue;

    const boat = wood === 'bamboo' ? 'bamboo_raft' : `${wood}_boat`;
    const chestBoat = wood === 'bamboo' ? 'bamboo_chest_raft' : `${wood}_chest_boat`;
    shaped(boat, 1, ['P P', 'PPP'], { P: plank });
    shapeless(chestBoat, 1, [boat, 'chest']);
}

for (const wood of WOODS) {
    const shelf = `${wood}_shelf`;
    shaped(shelf, 6, ['PPP', ' S '], { P: `${wood}_planks`, S: `${wood}_slab` });
}

for (const [prefix, material] of TOOL_MATERIALS) {
    shaped(`${prefix}_pickaxe`, 1, ['MMM', ' S ', ' S '], { M: material, S: 'stick' });
    shaped(`${prefix}_sword`, 1, ['M', 'M', 'S'], { M: material, S: 'stick' });
    shaped(`${prefix}_shovel`, 1, ['M', 'S', 'S'], { M: material, S: 'stick' });
    shaped(`${prefix}_axe`, 1, ['MM', 'MS', ' S'], { M: material, S: 'stick' }, { mirror: true });
    shaped(`${prefix}_hoe`, 1, ['MM', ' S', ' S'], { M: material, S: 'stick' }, { mirror: true });

    shaped(`${prefix}_spear`, 1, ['  M', ' S ', 'S  '], { M: material, S: 'stick' }, { mirror: true });
}

for (const [prefix, material] of ARMOR_MATERIALS) {
    shaped(`${prefix}_helmet`, 1, ['MMM', 'M M'], { M: material });
    shaped(`${prefix}_chestplate`, 1, ['M M', 'MMM', 'MMM'], { M: material });
    shaped(`${prefix}_leggings`, 1, ['MMM', 'M M', 'M M'], { M: material });
    shaped(`${prefix}_boots`, 1, ['M M', 'M M'], { M: material });
}

shapeless('netherite_ingot', 1, ['netherite_scrap', 'netherite_scrap', 'netherite_scrap', 'netherite_scrap', 'gold_ingot', 'gold_ingot', 'gold_ingot', 'gold_ingot']);

shaped('bow', 1, [' ST', 'S T', ' ST'], { S: 'stick', T: 'string' }, { mirror: true });
shaped('crossbow', 1, ['SIS', 'TRT', ' S '], { S: 'stick', I: 'iron_ingot', T: 'string', R: 'tripwire_hook' });
shaped('arrow', 4, ['F', 'S', 'E'], { F: 'flint', S: 'stick', E: 'feather' });
shaped('spectral_arrow', 2, [' G ', 'GAG', ' G '], { G: 'glowstone_dust', A: 'arrow' });
shaped('fishing_rod', 1, ['  S', ' ST', 'S T'], { S: 'stick', T: 'string' }, { mirror: true });
shaped('shield', 1, ['PIP', 'PPP', ' P '], { P: '#planks', I: 'iron_ingot' });
shaped('shears', 1, [' I', 'I '], { I: 'iron_ingot' }, { mirror: true });
shapeless('flint_and_steel', 1, ['flint', 'iron_ingot']);
shaped('brush', 1, ['F', 'C', 'S'], { F: 'feather', C: 'copper_ingot', S: 'stick' });
shaped('mace', 1, ['H', 'B'], { H: 'heavy_core', B: 'breeze_rod' });
shaped('turtle_helmet', 1, ['SSS', 'S S'], { S: 'turtle_scute' });
shaped('leather_horse_armor', 1, ['L L', 'LLL', 'L L'], { L: 'leather' });
shaped('wolf_armor', 1, [' S ', 'SSS', 'S S'], { S: 'armadillo_scute' });

shaped('bucket', 1, ['I I', ' I '], { I: 'iron_ingot' });
shaped('cauldron', 1, ['I I', 'I I', 'III'], { I: 'iron_ingot' });
shaped('minecart', 1, ['I I', 'III'], { I: 'iron_ingot' });
shapeless('chest_minecart', 1, ['minecart', 'chest']);
shapeless('furnace_minecart', 1, ['minecart', 'furnace']);
shapeless('tnt_minecart', 1, ['minecart', 'tnt']);
shapeless('hopper_minecart', 1, ['minecart', 'hopper']);
shaped('hopper', 1, ['I I', 'ICI', ' I '], { I: 'iron_ingot', C: 'chest' });
shaped('anvil', 1, ['BBB', ' I ', 'III'], { B: 'iron_block', I: 'iron_ingot' });
shaped('iron_bars', 16, ['III', 'III'], { I: 'iron_ingot' });
shaped('iron_chain', 1, ['N', 'I', 'N'], { N: 'iron_nugget', I: 'iron_ingot' });
shaped('copper_chain', 1, ['N', 'I', 'N'], { N: 'copper_nugget', I: 'copper_ingot' });
shaped('lantern', 1, ['NNN', 'NTN', 'NNN'], { N: 'iron_nugget', T: 'torch' });
shaped('soul_lantern', 1, ['NNN', 'NTN', 'NNN'], { N: 'iron_nugget', T: 'soul_torch' });
shaped('copper_lantern', 1, ['NNN', 'NTN', 'NNN'], { N: 'copper_nugget', T: 'torch' });
shaped('spyglass', 1, ['A', 'C', 'C'], { A: 'amethyst_shard', C: 'copper_ingot' });
shaped('compass', 1, [' I ', 'IRI', ' I '], { I: 'iron_ingot', R: 'redstone' });
shaped('clock', 1, [' G ', 'GRG', ' G '], { G: 'gold_ingot', R: 'redstone' });
shaped('recovery_compass', 1, ['EEE', 'ECE', 'EEE'], { E: 'echo_shard', C: 'compass' });
shaped('map', 1, ['PPP', 'PCP', 'PPP'], { P: 'paper', C: 'compass' });
shaped('paper', 3, ['SSS'], { S: 'sugar_cane' });
shapeless('book', 1, ['paper', 'paper', 'paper', 'leather']);
shapeless('writable_book', 1, ['book', 'ink_sac', 'feather']);
shapeless('firework_rocket', 3, ['paper', 'gunpowder']);
shapeless('firework_star', 1, ['gunpowder', '#dyes']);
shaped('armor_stand', 1, ['SSS', ' S ', 'SXS'], { S: 'stick', X: 'smooth_stone_slab' });
shaped('item_frame', 1, ['SSS', 'SLS', 'SSS'], { S: 'stick', L: 'leather' });
shapeless('glow_item_frame', 1, ['item_frame', 'glow_ink_sac']);
shaped('painting', 1, ['SSS', 'SWS', 'SSS'], { S: 'stick', W: '#wool' });
shaped('lead', 2, ['SS ', 'SB ', '  S'], { S: 'string', B: 'slime_ball' }, { mirror: true });
shapeless('bundle', 1, ['leather', 'string']);

shaped('furnace', 1, ['CCC', 'C C', 'CCC'], { C: 'cobblestone' });
shaped('blast_furnace', 1, ['III', 'IFI', 'SSS'], { I: 'iron_ingot', F: 'furnace', S: 'smooth_stone' });
shaped('smoker', 1, [' L ', 'LFL', ' L '], { L: '#logs', F: 'furnace' });
shaped('stonecutter', 1, [' I ', 'SSS'], { I: 'iron_ingot', S: 'stone' });
shaped('brewing_stand', 1, [' B ', 'CCC'], { B: 'blaze_rod', C: '#stone_crafting_materials' });
shaped('enchanting_table', 1, [' B ', 'DOD', 'OOO'], { B: 'book', D: 'diamond', O: 'obsidian' });
shaped('beacon', 1, ['GGG', 'GSG', 'OOO'], { G: 'glass', S: 'nether_star', O: 'obsidian' });
shaped('flower_pot', 1, ['B B', ' B '], { B: 'brick' });
shaped('scaffolding', 6, ['B B', 'BSB', 'B B'], { B: 'bamboo', S: 'string' });
shaped('torch', 4, ['C', 'S'], { C: '#coals', S: 'stick' });
shaped('soul_torch', 4, ['C', 'X', 'S'], { C: '#coals', X: ['soul_sand', 'soul_soil'], S: 'stick' });
shaped('campfire', 1, [' S ', 'SCS', 'LLL'], { S: 'stick', C: '#coals', L: '#logs' });
shaped('soul_campfire', 1, [' S ', 'SXS', 'LLL'], { S: 'stick', X: ['soul_sand', 'soul_soil'], L: '#logs' });

shaped('redstone_torch', 1, ['R', 'S'], { R: 'redstone', S: 'stick' });
shaped('lever', 1, ['S', 'C'], { S: 'stick', C: '#stone_crafting_materials' });
shaped('repeater', 1, ['TRT', 'SSS'], { T: 'redstone_torch', R: 'redstone', S: 'stone' });
shaped('comparator', 1, [' T ', 'TQT', 'SSS'], { T: 'redstone_torch', Q: 'quartz', S: 'stone' });
shaped('piston', 1, ['PPP', 'CIC', 'CRC'], { P: '#planks', C: 'cobblestone', I: 'iron_ingot', R: 'redstone' });
shapeless('sticky_piston', 1, ['piston', 'slime_ball']);
shaped('dispenser', 1, ['CCC', 'CBC', 'CRC'], { C: 'cobblestone', B: 'bow', R: 'redstone' });
shaped('dropper', 1, ['CCC', 'C C', 'CRC'], { C: 'cobblestone', R: 'redstone' });
shaped('observer', 1, ['CCC', 'RRQ', 'CCC'], { C: 'cobblestone', R: 'redstone', Q: 'quartz' });
shaped('daylight_detector', 1, ['GGG', 'QQQ', 'SSS'], { G: 'glass', Q: 'quartz', S: '#wooden_slabs' });
shaped('target', 1, [' R ', 'RHR', ' R '], { R: 'redstone', H: 'hay_block' });
shaped('tripwire_hook', 2, ['I', 'S', 'P'], { I: 'iron_ingot', S: 'stick', P: '#planks' });
shaped('redstone_lamp', 1, [' R ', 'RGR', ' R '], { R: 'redstone', G: 'glowstone' });
shaped('tnt', 1, ['GSG', 'SGS', 'GSG'], { G: 'gunpowder', S: '#sand' });
shaped('rail', 16, ['I I', 'ISI', 'I I'], { I: 'iron_ingot', S: 'stick' });
shaped('powered_rail', 6, ['G G', 'GSG', 'GRG'], { G: 'gold_ingot', S: 'stick', R: 'redstone' });
shaped('detector_rail', 6, ['I I', 'IPI', 'IRI'], { I: 'iron_ingot', P: 'stone_pressure_plate', R: 'redstone' });
shaped('activator_rail', 6, ['ISI', 'ITI', 'ISI'], { I: 'iron_ingot', S: 'stick', T: 'redstone_torch' });
shaped('lightning_rod', 1, ['C', 'C', 'C'], { C: 'copper_ingot' });
shaped('crafter', 1, ['III', 'RCR', 'RDR'], { I: 'iron_ingot', R: 'redstone', C: 'crafting_table', D: 'dropper' });

const slabStairWallFamilies = [
    ['stone', 'stone'],
    ['cobblestone', 'cobblestone'],
    ['mossy_cobblestone', 'mossy_cobblestone'],
    ['stone_brick', 'stone_bricks'],
    ['mossy_stone_brick', 'mossy_stone_bricks'],
    ['granite', 'granite'], ['polished_granite', 'polished_granite'],
    ['diorite', 'diorite'], ['polished_diorite', 'polished_diorite'],
    ['andesite', 'andesite'], ['polished_andesite', 'polished_andesite'],
    ['cobbled_deepslate', 'cobbled_deepslate'], ['polished_deepslate', 'polished_deepslate'],
    ['deepslate_brick', 'deepslate_bricks'], ['deepslate_tile', 'deepslate_tiles'],
    ['tuff', 'tuff'], ['polished_tuff', 'polished_tuff'], ['tuff_brick', 'tuff_bricks'],
    ['brick', 'bricks'], ['mud_brick', 'mud_bricks'],
    ['sandstone', 'sandstone'], ['smooth_sandstone', 'smooth_sandstone'], ['cut_sandstone', 'cut_sandstone'],
    ['red_sandstone', 'red_sandstone'], ['smooth_red_sandstone', 'smooth_red_sandstone'], ['cut_red_sandstone', 'cut_red_sandstone'],
    ['nether_brick', 'nether_bricks'], ['red_nether_brick', 'red_nether_bricks'],
    ['blackstone', 'blackstone'], ['polished_blackstone', 'polished_blackstone'], ['polished_blackstone_brick', 'polished_blackstone_bricks'],
    ['end_stone_brick', 'end_stone_bricks'], ['prismarine', 'prismarine'], ['prismarine_brick', 'prismarine_bricks'], ['dark_prismarine', 'dark_prismarine'],
    ['quartz', 'quartz_block'], ['smooth_quartz', 'smooth_quartz'],
    ['purpur', 'purpur_block'], ['resin_brick', 'resin_bricks']
];

for (const [prefix, base] of slabStairWallFamilies) {
    shaped(`${prefix}_slab`, 6, ['BBB'], { B: base });
    shaped(`${prefix}_stairs`, 4, ['B  ', 'BB ', 'BBB'], { B: base }, { mirror: true });
    shaped(`${prefix}_wall`, 6, ['BBB', 'BBB'], { B: base });
}

for (const type of ['granite', 'diorite', 'andesite', 'deepslate', 'tuff', 'blackstone']) {
    const output = type === 'deepslate' ? 'polished_deepslate' : `polished_${type}`;
    shaped(output, 4, ['BB', 'BB'], { B: type === 'deepslate' ? 'cobbled_deepslate' : type });
}

shaped('stone_bricks', 4, ['SS', 'SS'], { S: 'stone' });
shaped('deepslate_bricks', 4, ['PP', 'PP'], { P: 'polished_deepslate' });
shaped('deepslate_tiles', 4, ['BB', 'BB'], { B: 'deepslate_bricks' });
shaped('tuff_bricks', 4, ['PP', 'PP'], { P: 'polished_tuff' });
shaped('bricks', 1, ['BB', 'BB'], { B: 'brick' });
shaped('mud_bricks', 4, ['MM', 'MM'], { M: 'packed_mud' });
shaped('packed_mud', 1, ['M', 'W'], { M: 'mud', W: 'wheat' });
shaped('sandstone', 1, ['SS', 'SS'], { S: 'sand' });
shaped('red_sandstone', 1, ['SS', 'SS'], { S: 'red_sand' });
shaped('quartz_block', 1, ['QQ', 'QQ'], { Q: 'quartz' });
shaped('glowstone', 1, ['GG', 'GG'], { G: 'glowstone_dust' });
shaped('clay', 1, ['CC', 'CC'], { C: 'clay_ball' });
shaped('snow_block', 1, ['SS', 'SS'], { S: 'snowball' });
shaped('magma_block', 1, ['MM', 'MM'], { M: 'magma_cream' });
shaped('honey_block', 1, ['HH', 'HH'], { H: 'honey_bottle' });
shaped('honeycomb_block', 1, ['HH', 'HH'], { H: 'honeycomb' });
shaped('dried_kelp_block', 1, ['KKK', 'KKK', 'KKK'], { K: 'dried_kelp' });
shaped('melon', 1, ['MMM', 'MMM', 'MMM'], { M: 'melon_slice' });
shaped('hay_block', 1, ['WWW', 'WWW', 'WWW'], { W: 'wheat' });
oneToOne('wheat', 'hay_block', 9);
shaped('slime_block', 1, ['SSS', 'SSS', 'SSS'], { S: 'slime_ball' });
shaped('bone_block', 1, ['BBB', 'BBB', 'BBB'], { B: 'bone_meal' });

const storageMaterials = [
    ['coal', 'coal_block'], ['iron_ingot', 'iron_block'], ['gold_ingot', 'gold_block'],
    ['diamond', 'diamond_block'], ['emerald', 'emerald_block'], ['lapis_lazuli', 'lapis_block'],
    ['redstone', 'redstone_block'], ['copper_ingot', 'copper_block'], ['netherite_ingot', 'netherite_block'],
    ['raw_iron', 'raw_iron_block'], ['raw_gold', 'raw_gold_block'], ['raw_copper', 'raw_copper_block']
];
for (const [item, block] of storageMaterials) {
    shaped(block, 1, ['III', 'III', 'III'], { I: item });
    oneToOne(item, block, 9);
}

for (const [nugget, ingot] of [
    ['iron_nugget', 'iron_ingot'], ['gold_nugget', 'gold_ingot'], ['copper_nugget', 'copper_ingot']
]) {
    shaped(ingot, 1, ['NNN', 'NNN', 'NNN'], { N: nugget });
    oneToOne(nugget, ingot, 9);
}

for (const state of ['', 'exposed_', 'weathered_', 'oxidized_']) {
    const block = `${state}copper`;
    const cut = `${state}cut_copper`;
    shaped(cut, 4, ['CC', 'CC'], { C: block });
    shaped(`${state}cut_copper_slab`, 6, ['CCC'], { C: cut });
    shaped(`${state}cut_copper_stairs`, 4, ['C  ', 'CC ', 'CCC'], { C: cut }, { mirror: true });
}
shaped('copper_chest', 1, ['CCC', 'CHC', 'CCC'], { C: 'copper_ingot', H: 'chest' });

shaped('nether_bricks', 1, ['BB', 'BB'], { B: 'nether_brick' });
shaped('red_nether_bricks', 1, ['BN', 'NB'], { B: 'nether_brick', N: 'nether_wart' });
shaped('end_stone_bricks', 4, ['EE', 'EE'], { E: 'end_stone' });
shaped('purpur_block', 4, ['PP', 'PP'], { P: 'popped_chorus_fruit' });
shaped('prismarine', 1, ['SS', 'SS'], { S: 'prismarine_shard' });
shaped('prismarine_bricks', 1, ['SSS', 'SSS', 'SSS'], { S: 'prismarine_shard' });
shaped('dark_prismarine', 1, ['SSS', 'SIS', 'SSS'], { S: 'prismarine_shard', I: 'black_dye' });
shaped('sea_lantern', 1, ['SCS', 'CCC', 'SCS'], { S: 'prismarine_shard', C: 'prismarine_crystals' });
shaped('conduit', 1, ['NNN', 'NHN', 'NNN'], { N: 'nautilus_shell', H: 'heart_of_the_sea' });
shaped('respawn_anchor', 1, ['CCC', 'GGG', 'CCC'], { C: 'crying_obsidian', G: 'glowstone' });
shaped('lodestone', 1, ['CCC', 'CNC', 'CCC'], { C: 'chiseled_stone_bricks', N: 'netherite_ingot' });
shaped('end_crystal', 1, ['GGG', 'GEG', 'GTG'], { G: 'glass', E: 'ender_eye', T: 'ghast_tear' });
shapeless('ender_eye', 1, ['ender_pearl', 'blaze_powder']);
oneToOne('blaze_powder', 'blaze_rod', 2);
shapeless('magma_cream', 1, ['slime_ball', 'blaze_powder']);
shapeless('fermented_spider_eye', 1, ['spider_eye', 'brown_mushroom', 'sugar']);
shapeless('fire_charge', 3, ['gunpowder', '#coals', 'blaze_powder']);

shaped('bread', 1, ['WWW'], { W: 'wheat' });
shaped('cookie', 8, ['WCW'], { W: 'wheat', C: 'cocoa_beans' });
shaped('cake', 1, ['MMM', 'SES', 'WWW'], { M: 'milk_bucket', S: 'sugar', E: 'egg', W: 'wheat' });
shapeless('pumpkin_pie', 1, ['pumpkin', 'sugar', 'egg']);
shaped('golden_apple', 1, ['GGG', 'GAG', 'GGG'], { G: 'gold_ingot', A: 'apple' });
shaped('golden_carrot', 1, ['NNN', 'NCN', 'NNN'], { N: 'gold_nugget', C: 'carrot' });
shapeless('beetroot_soup', 1, ['beetroot', 'beetroot', 'beetroot', 'beetroot', 'beetroot', 'beetroot', 'bowl']);
shapeless('mushroom_stew', 1, ['brown_mushroom', 'red_mushroom', 'bowl']);
shapeless('rabbit_stew', 1, ['cooked_rabbit', 'carrot', 'baked_potato', 'brown_mushroom', 'bowl']);
shapeless('suspicious_stew', 1, ['brown_mushroom', 'red_mushroom', 'bowl', '#flowers']);
oneToOne('sugar', 'sugar_cane', 1);
oneToOne('bone_meal', 'bone', 3);
oneToOne('melon_seeds', 'melon_slice', 1);
oneToOne('pumpkin_seeds', 'pumpkin', 4);

const dyeSources = [
    ['white_dye', 'bone_meal'], ['black_dye', 'ink_sac'], ['blue_dye', 'lapis_lazuli'],
    ['brown_dye', 'cocoa_beans'], ['red_dye', 'poppy'], ['yellow_dye', 'dandelion'],
    ['light_blue_dye', 'blue_orchid'], ['magenta_dye', 'allium'], ['light_gray_dye', 'azure_bluet']
];
for (const [dye, source] of dyeSources) oneToOne(dye, source, 1);
shapeless('orange_dye', 2, ['red_dye', 'yellow_dye']);
shapeless('purple_dye', 2, ['red_dye', 'blue_dye']);
shapeless('cyan_dye', 2, ['blue_dye', 'green_dye']);
shapeless('pink_dye', 2, ['red_dye', 'white_dye']);
shapeless('gray_dye', 2, ['black_dye', 'white_dye']);
shapeless('light_gray_dye', 3, ['black_dye', 'white_dye', 'white_dye']);
shapeless('light_blue_dye', 2, ['blue_dye', 'white_dye']);
shapeless('lime_dye', 2, ['green_dye', 'white_dye']);
shapeless('magenta_dye', 2, ['purple_dye', 'pink_dye']);

shaped('white_wool', 1, ['SS', 'SS'], { S: 'string' });
for (const color of COLORS) {
    const dye = `${color}_dye`;
    const wool = `${color}_wool`;
    const carpet = `${color}_carpet`;
    const stainedGlass = `${color}_stained_glass`;
    const pane = `${color}_stained_glass_pane`;
    const terracotta = `${color}_terracotta`;
    const concretePowder = `${color}_concrete_powder`;
    const candle = `${color}_candle`;
    const bed = `${color}_bed`;

    if (color !== 'white') shapeless(wool, 1, ['white_wool', dye]);
    shaped(carpet, 3, ['WW'], { W: wool });
    shaped(stainedGlass, 8, ['GGG', 'GDG', 'GGG'], { G: 'glass', D: dye });
    shaped(pane, 16, ['GGG', 'GGG'], { G: stainedGlass });
    shaped(terracotta, 8, ['TTT', 'TDT', 'TTT'], { T: 'terracotta', D: dye });
    shapeless(concretePowder, 8, ['sand', 'sand', 'sand', 'sand', 'gravel', 'gravel', 'gravel', 'gravel', dye]);
    shapeless(candle, 1, ['candle', dye]);
    shaped(bed, 1, ['WWW', 'PPP'], { W: wool, P: '#planks' });
}
shaped('candle', 1, ['S', 'H'], { S: 'string', H: 'honeycomb' });

shaped('glass_pane', 16, ['GGG', 'GGG'], { G: 'glass' });
shaped('iron_door', 3, ['II', 'II', 'II'], { I: 'iron_ingot' });
shaped('iron_trapdoor', 1, ['II', 'II'], { I: 'iron_ingot' });
shaped('heavy_weighted_pressure_plate', 1, ['II'], { I: 'iron_ingot' });
shaped('light_weighted_pressure_plate', 1, ['GG'], { G: 'gold_ingot' });
shaped('stone_pressure_plate', 1, ['SS'], { S: 'stone' });
shaped('polished_blackstone_pressure_plate', 1, ['BB'], { B: 'polished_blackstone' });
oneToOne('stone_button', 'stone', 1);
oneToOne('polished_blackstone_button', 'polished_blackstone', 1);
shaped('snow', 6, ['SSS'], { S: 'snow_block' });
shaped('jack_o_lantern', 1, ['P', 'T'], { P: 'carved_pumpkin', T: 'torch' });
shaped('decorated_pot', 1, [' S ', 'S S', ' S '], { S: ['brick', 'angler_pottery_sherd', 'archer_pottery_sherd', 'arms_up_pottery_sherd', 'blade_pottery_sherd', 'brewer_pottery_sherd', 'burn_pottery_sherd', 'danger_pottery_sherd', 'explorer_pottery_sherd', 'flow_pottery_sherd', 'friend_pottery_sherd', 'guster_pottery_sherd', 'heart_pottery_sherd', 'heartbreak_pottery_sherd', 'howl_pottery_sherd', 'miner_pottery_sherd', 'mourner_pottery_sherd', 'plenty_pottery_sherd', 'prize_pottery_sherd', 'scrape_pottery_sherd', 'sheaf_pottery_sherd', 'shelter_pottery_sherd', 'skull_pottery_sherd', 'snort_pottery_sherd'] });

console.info(`[Crafting] ${recipes.length} receitas vanilla-like registradas.`);
