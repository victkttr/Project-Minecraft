const fs = require('fs');

const path = require('path');

const texturesDir = path.join(
    __dirname,
    '..',
    'textures',
    'block'
);

const outputFile = path.join(
    __dirname,
    '..',
    'game',
    'blocks',
    'block_registry.js'
);

const listFile = path.join(
    texturesDir,
    '_list.json'
);

if (!fs.existsSync(listFile)) {
    console.error(
        'ERRO: _list.json não foi encontrado em textures/block/'
    );

    process.exit(1);
}

const data =
    JSON.parse(
        fs.readFileSync(
            listFile,
            'utf8'
        )
    );

const files =
    data.files.filter(
        file =>
            file.endsWith('.png') &&
            !file.endsWith('.png.mcmeta')
    );

function texturePath(file) {
    return `/textures/block/${file}`;
}

function removeExtension(file) {
    return file.replace(
        /\.png$/,
        ''
    );
}

function isSpecialTexture(name) {
    const suffixes = [
        '_top',
        '_bottom',
        '_side',
        '_front',
        '_back',
        '_north',
        '_south',
        '_east',
        '_west',
        '_inner',
        '_outer'
    ];

    return suffixes.some(
        suffix =>
            name.endsWith(suffix)
    );
}

const textures = new Map();

for (const file of files) {
    const name =
        removeExtension(file);

    let blockName =
        name;

    let face =
        'all';

    const facePatterns = [
        ['_bottom', 'bottom'],
        ['_top', 'top'],
        ['_side', 'side'],
        ['_front', 'front'],
        ['_back', 'back'],
        ['_north', 'north'],
        ['_south', 'south'],
        ['_east', 'east'],
        ['_west', 'west']
    ];

    let matched =
        false;

    for (
        const [suffix, faceName]
        of facePatterns
    ) {
        if (
            name.endsWith(suffix)
        ) {
            blockName =
                name.slice(
                    0,
                    -suffix.length
                );

            face =
                faceName;

            matched =
                true;

            break;
        }
    }

    if (
        !textures.has(blockName)
    ) {
        textures.set(
            blockName,
            {}
        );
    }

    textures
        .get(blockName)[face] =
        texturePath(file);
}

if (
    textures.has(
        'grass_block_side'
    ) ||
    textures.has(
        'grass_block_top'
    )
) {
    const grass = {};

    if (
        files.includes(
            'grass_block_side.png'
        )
    ) {
        grass.side =
            texturePath(
                'grass_block_side.png'
            );
    }

    if (
        files.includes(
            'grass_block_top.png'
        )
    ) {
        grass.top =
            texturePath(
                'grass_block_top.png'
            );
    }

    if (
        files.includes(
            'dirt.png'
        )
    ) {
        grass.bottom =
            texturePath(
                'dirt.png'
            );
    }

    textures.set(
        'grass_block',
        grass
    );

    textures.delete(
        'grass_block_side'
    );

    textures.delete(
        'grass_block_top'
    );
}

if (
    textures.has(
        'smooth_stone_slab'
    ) &&
    files.includes(
        'smooth_stone.png'
    )
) {
    const slab =
        textures.get(
            'smooth_stone_slab'
        );

    slab.top =
        texturePath(
            'smooth_stone.png'
        );

    slab.bottom =
        texturePath(
            'smooth_stone.png'
        );
}

const ignoredNames = [
    'destroy_stage_0',
    'destroy_stage_1',
    'destroy_stage_2',
    'destroy_stage_3',
    'destroy_stage_4',
    'destroy_stage_5',
    'destroy_stage_6',
    'destroy_stage_7',
    'destroy_stage_8',
    'destroy_stage_9',
    'fire_0',
    'fire_1',
    'soul_fire_0',
    'soul_fire_1'
];

for (
    const name of ignoredNames
) {
    textures.delete(name);
}

const registryEntries = [];

for (
    const [
        blockName,
        textureSet
    ] of textures.entries()
) {
    const entry =
        `    ${JSON.stringify(blockName)}: ${JSON.stringify(textureSet)}`;

    registryEntries.push(
        entry
    );
}

const output =
    `export const BLOCK_REGISTRY = {

${registryEntries.join(',\n')}

};

`;

fs.writeFileSync(
    outputFile,
    output,
    'utf8'
);

console.log('');

console.log(
    '=========================================='
);

console.log(
    ' BLOCK REGISTRY GERADO COM SUCESSO'
);

console.log(
    '=========================================='
);

console.log(
    `Texturas encontradas: ${files.length}`
);

console.log(
    `Entradas geradas: ${textures.size}`
);

console.log(
    `Arquivo: ${outputFile}`
);

console.log(
    '=========================================='
);

console.log('');
