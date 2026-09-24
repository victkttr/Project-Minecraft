import * as THREE from 'three';

import {
    BLOCK_REGISTRY
} from '../blocks/block_registry.js';

import {
    resolveItemIconPath
} from '../items/item_icons.js';

import {
    getPlayerModelParts
} from './player_model.js';

const textureLoader =
    new THREE.TextureLoader();

const textureCache =
    new Map();

// Held-item proportions are deliberately independent from the world FOV.
// These values are authored against the dedicated 70-degree viewmodel camera
// in player_visuals.js and mimic Minecraft's first/third-person presentation.
const HELD_POSES = Object.freeze({
    block: {
        first: {
            size: 0.40,
            position: [0.00, -0.665, 0.015],
            rotation: [0.16, -0.56, 0.18]
        },
        third: {
            size: 0.29,
            position: [0.00, -0.665, -0.010],
            rotation: [0.08, -0.34, 0.10]
        }
    },
    slab: {
        first: {
            size: 0.40,
            position: [0.00, -0.665, 0.015],
            rotation: [0.16, -0.56, 0.18]
        },
        third: {
            size: 0.29,
            position: [0.00, -0.665, -0.010],
            rotation: [0.08, -0.34, 0.10]
        }
    },
    sword: {
        first: {
            size: 0.72,
            position: [0.16, -0.50, 0.025],
            rotation: [-0.05, -0.16, -0.05]
        },
        third: {
            size: 0.58,
            position: [0.13, -0.52, -0.005],
            rotation: [0.02, -0.12, 0.02]
        }
    },
    tool: {
        first: {
            size: 0.66,
            position: [0.14, -0.50, 0.020],
            rotation: [-0.05, -0.15, -0.05]
        },
        third: {
            size: 0.54,
            position: [0.12, -0.52, -0.005],
            rotation: [0.01, -0.10, 0.02]
        }
    },
    torch: {
        first: {
            size: 0.68,
            position: [0.09, -0.42, 0.015],
            rotation: [-0.04, -0.12, -0.38]
        },
        third: {
            size: 0.46,
            position: [0.06, -0.46, 0.000],
            rotation: [0, -0.08, -0.28]
        }
    },
    flat: {
        first: {
            size: 0.48,
            position: [0.05, -0.50, 0.010],
            rotation: [0, -0.10, -0.12]
        },
        third: {
            size: 0.36,
            position: [0.04, -0.51, -0.005],
            rotation: [0, -0.08, -0.12]
        }
    }
});

const FLAT_BLOCK_PATTERNS = [
    /(?:^|_)sapling$/,
    /(?:^|_)short_grass$/,
    /(?:^|_)tall_grass$/,
    /(?:^|_)fern$/,
    /(?:^|_)large_fern$/,
    /(?:^|_)dead_bush$/,
    /(?:^|_)vine$/,
    /(?:^|_)lily_pad$/,
    /(?:^|_)sugar_cane$/,
    /(?:^|_)cobweb$/,
    /(?:^|_)rail(?:_on)?$/,
    /(?:^|_)ladder$/,
    /(?:^|_)seagrass$/,
    /(?:^|_)kelp(?:_plant)?$/,
    /(?:^|_)roots$/,
    /(?:^|_)sprouts$/,
    /(?:^|_)azalea_plant$/,
    /(?:^|_)bamboo_(?:stalk|stage0|small_leaves|large_leaves|singleleaf)$/,
    /(?:^|_)mushroom$/,
    /(?:^|_)(?:dandelion|poppy|blue_orchid|allium|azure_bluet|tulip|oxeye_daisy|cornflower|lily_of_the_valley|wither_rose|torchflower)$/,
    /(?:^|_)coral_fan$/,
    /(?:^|_)wall_coral_fan$/,
    /(?:^|_)(?:wheat|carrots|potatoes|beetroots)_stage\d+$/,
    /(?:^|_)nether_wart_stage\d+$/
];

function getTexture(path) {
    if (!path) return null;

    if (textureCache.has(path)) {
        return textureCache.get(path);
    }

    const texture =
        textureLoader.load(path);

    texture.colorSpace =
        THREE.SRGBColorSpace;

    texture.magFilter =
        THREE.NearestFilter;

    texture.minFilter =
        THREE.NearestFilter;

    texture.generateMipmaps =
        false;

    texture.wrapS =
        THREE.ClampToEdgeWrapping;

    texture.wrapT =
        THREE.ClampToEdgeWrapping;

    textureCache.set(path, texture);

    return texture;
}

function getBlockFaces(type) {
    const entry =
        BLOCK_REGISTRY[type];

    if (!entry) return null;

    const fallback =
        entry.all ||
        entry.side ||
        entry.front ||
        entry.top ||
        entry.bottom ||
        Object.values(entry)[0];

    if (!fallback) return null;

    return {
        right:
            entry.east ||
            entry.side ||
            entry.front ||
            fallback,
        left:
            entry.west ||
            entry.side ||
            fallback,
        top:
            entry.top ||
            entry.all ||
            fallback,
        bottom:
            entry.bottom ||
            entry.all ||
            fallback,
        front:
            entry.front ||
            entry.south ||
            entry.side ||
            fallback,
        back:
            entry.back ||
            entry.north ||
            entry.side ||
            fallback
    };
}

function getBlockSpritePath(type) {
    const entry =
        BLOCK_REGISTRY[type];

    if (!entry) return null;

    return (
        entry.all ||
        entry.front ||
        entry.side ||
        entry.top ||
        entry.bottom ||
        Object.values(entry)[0] ||
        null
    );
}

function isSlabType(type) {
    return /(?:^|_)slab$/i.test(
        String(type || '')
    );
}

function isTorchType(type) {
    return /(?:^|_)(?:torch|wall_torch)$/i.test(
        String(type || '')
    );
}

function isFlatBlockType(type) {
    const id =
        String(type || '')
            .toLowerCase();

    // Full blocks keep their cube model even if their names contain words such
    // as "mushroom" or "coral".
    if (
        id.endsWith('_block') ||
        id.endsWith('_bricks') ||
        id.endsWith('_planks')
    ) {
        return false;
    }

    return FLAT_BLOCK_PATTERNS.some(
        pattern => pattern.test(id)
    );
}

function resolveVisualKind(type) {
    const id =
        String(type || '')
            .toLowerCase();

    if (!id) return null;

    if (id.endsWith('_sword')) {
        return 'sword';
    }

    if (
        /_(?:pickaxe|axe|shovel|hoe)$/i.test(id)
    ) {
        return 'tool';
    }

    // When Minecraft ships a real item PNG (doors, signs, food, tools, etc.),
    // that is the authoritative held representation, even if the same ID also
    // has block textures.
    if (resolveItemIconPath(id)) {
        return 'flat';
    }

    if (isTorchType(id)) {
        return 'torch';
    }

    if (isSlabType(id)) {
        return 'slab';
    }

    if (
        BLOCK_REGISTRY[id] &&
        isFlatBlockType(id)
    ) {
        return 'flat';
    }

    if (BLOCK_REGISTRY[id]) {
        return 'block';
    }

    return 'flat';
}

function getPose(
    kind,
    firstPerson
) {
    const family =
        HELD_POSES[kind] ||
        HELD_POSES.flat;

    return firstPerson
        ? family.first
        : family.third;
}

function applyPose(
    object,
    pose
) {
    if (!object || !pose) return;

    object.position.set(
        ...pose.position
    );

    object.rotation.set(
        ...pose.rotation,
        'XYZ'
    );
}

function createBlockObject(
    type,
    firstPerson,
    kind = 'block'
) {
    const faces =
        getBlockFaces(type);

    if (!faces) return null;

    const pose =
        getPose(kind, firstPerson);

    const order = [
        faces.right,
        faces.left,
        faces.top,
        faces.bottom,
        faces.front,
        faces.back
    ];

    const materials =
        order.map(path =>
            new THREE.MeshStandardMaterial({
                map: getTexture(path),
                transparent: true,
                alphaTest: 0.08,
                roughness: 0.88,
                metalness: 0,
                depthTest:
                    !firstPerson,
                depthWrite:
                    !firstPerson
            })
        );

    const width =
        pose.size;

    const height =
        kind === 'slab'
            ? pose.size * 0.5
            : pose.size;

    const mesh =
        new THREE.Mesh(
            new THREE.BoxGeometry(
                width,
                height,
                width
            ),
            materials
        );

    applyPose(mesh, pose);

    mesh.castShadow =
        !firstPerson;

    mesh.receiveShadow =
        false;

    return mesh;
}

function createFlatSprite(
    path,
    kind,
    firstPerson
) {
    if (!path) return null;

    const pose =
        getPose(kind, firstPerson);

    const material =
        new THREE.MeshBasicMaterial({
            map: getTexture(path),
            transparent: true,
            alphaTest: 0.10,
            side: THREE.DoubleSide,
            depthTest:
                !firstPerson,
            depthWrite:
                !firstPerson,
            toneMapped: false
        });

    const mesh =
        new THREE.Mesh(
            new THREE.PlaneGeometry(
                pose.size,
                pose.size
            ),
            material
        );

    applyPose(mesh, pose);

    mesh.castShadow =
        false;

    mesh.receiveShadow =
        false;

    return mesh;
}

function createTorchObject(
    type,
    firstPerson
) {
    const path =
        resolveItemIconPath(type) ||
        getBlockSpritePath(type) ||
        '/textures/block/torch.png';

    if (!path) return null;

    const pose =
        getPose('torch', firstPerson);

    const group =
        new THREE.Group();

    const makePlane = () =>
        new THREE.Mesh(
            new THREE.PlaneGeometry(
                pose.size,
                pose.size
            ),
            new THREE.MeshBasicMaterial({
                map: getTexture(path),
                transparent: true,
                alphaTest: 0.10,
                side: THREE.DoubleSide,
                depthTest:
                    !firstPerson,
                depthWrite:
                    !firstPerson,
                toneMapped: false
            })
        );

    const front =
        makePlane();

    const side =
        makePlane();

    // Two textured planes give the thin Minecraft torch a readable volume
    // without ever stretching its real PNG over a fake full cube.
    side.rotation.y =
        Math.PI / 2;

    group.add(front, side);

    applyPose(group, pose);

    group.traverse(child => {
        if (child.isMesh) {
            child.castShadow = false;
            child.receiveShadow = false;
        }
    });

    return group;
}

function createItemObject(
    type,
    firstPerson,
    kind = null
) {
    const id =
        String(type || '')
            .toLowerCase();

    const visualKind =
        kind || resolveVisualKind(id) || 'flat';

    const itemPath =
        resolveItemIconPath(id);

    const path =
        itemPath ||
        getBlockSpritePath(id);

    if (!path) return null;

    return createFlatSprite(
        path,
        visualKind,
        firstPerson
    );
}

function prepareFirstPersonObject(
    object
) {
    if (!object) return;

    object.traverse(child => {
        child.layers.set(2);
        child.frustumCulled = false;
        child.renderOrder = 1100;

        if (!child.material) return;

        const materials =
            Array.isArray(child.material)
                ? child.material
                : [child.material];

        for (const material of materials) {
            material.depthTest = false;
            material.depthWrite = false;
            material.needsUpdate = true;
        }
    });
}

function disposeHeldObject(object) {
    if (!object) return;

    object.removeFromParent();

    object.traverse(child => {
        child.geometry?.dispose?.();

        const materials =
            Array.isArray(child.material)
                ? child.material
                : [child.material];

        for (const material of materials) {
            material?.dispose?.();
        }
    });
}

function createForType(
    type,
    firstPerson
) {
    const id =
        String(type || '')
            .toLowerCase();

    const kind =
        resolveVisualKind(id);

    let object = null;

    switch (kind) {
        case 'block':
        case 'slab':
            object =
                createBlockObject(
                    id,
                    firstPerson,
                    kind
                );
            break;

        case 'torch':
            object =
                createTorchObject(
                    id,
                    firstPerson
                );
            break;

        case 'sword':
        case 'tool':
        case 'flat':
        default:
            object =
                createItemObject(
                    id,
                    firstPerson,
                    kind
                );
            break;
    }

    if (
        object &&
        firstPerson
    ) {
        prepareFirstPersonObject(
            object
        );
    }

    return object;
}

export function createHeldItemSystem({
    worldModel,
    handModel,
    getHeldItem
} = {}) {
    const worldArm =
        getPlayerModelParts(
            worldModel
        )?.rightArm || null;

    const handArm =
        getPlayerModelParts(
            handModel
        )?.rightArm || null;

    let currentType = null;
    let worldObject = null;
    let handObject = null;

    function rebuild(type) {
        disposeHeldObject(worldObject);
        disposeHeldObject(handObject);

        worldObject = null;
        handObject = null;
        currentType = type;

        if (!type) return;

        if (worldArm) {
            worldObject =
                createForType(
                    type,
                    false
                );

            if (worldObject) {
                worldArm.add(
                    worldObject
                );
            }
        }

        if (handArm) {
            handObject =
                createForType(
                    type,
                    true
                );

            if (handObject) {
                handArm.add(
                    handObject
                );
            }
        }
    }

    function update() {
        const nextType =
            typeof getHeldItem ===
                'function'
                ? String(
                    getHeldItem() || ''
                ) || null
                : null;

        if (nextType !== currentType) {
            rebuild(nextType);
        }
    }

    return {
        update,
        dispose() {
            disposeHeldObject(worldObject);
            disposeHeldObject(handObject);
            worldObject = null;
            handObject = null;
        }
    };
}
