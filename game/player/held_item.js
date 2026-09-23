import * as THREE from 'three';

import {
    BLOCK_REGISTRY
} from '../blocks/block_registry.js';

import {
    BLOCK_MODEL_KIND,
    getBlockModelKind,
    getRepresentativeBlockTexture,
    getTorchTextureCrop,
    shouldUseSpriteHeldModel
} from '../blocks/block_models.js';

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

function getTexture(path) {
    if (!path) return null;

    if (textureCache.has(path)) {
        return textureCache.get(path);
    }

    const texture =
        textureLoader.load(
            path,
            loadedTexture => {
                const image =
                    loadedTexture?.image;

                const width =
                    Number(
                        image?.naturalWidth ||
                        image?.width
                    ) || 0;

                const height =
                    Number(
                        image?.naturalHeight ||
                        image?.height
                    ) || 0;

                if (
                    width > 0 &&
                    height > width &&
                    height % width === 0
                ) {
                    const frames =
                        height / width;

                    loadedTexture.wrapS =
                        THREE.ClampToEdgeWrapping;
                    loadedTexture.wrapT =
                        THREE.ClampToEdgeWrapping;
                    loadedTexture.repeat.set(
                        1,
                        1 / frames
                    );
                    loadedTexture.offset.set(
                        0,
                        1 - 1 / frames
                    );
                    loadedTexture.needsUpdate = true;
                }
            }
        );

    texture.colorSpace =
        THREE.SRGBColorSpace;

    texture.magFilter =
        THREE.NearestFilter;

    texture.minFilter =
        THREE.NearestFilter;

    texture.generateMipmaps =
        false;

    textureCache.set(path, texture);

    return texture;
}

function getBlockFaces(type) {
    const entry =
        BLOCK_REGISTRY[type];

    if (!entry) return null;

    const fallback =
        getRepresentativeBlockTexture(
            entry
        );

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

function makeBlockMaterial(
    path,
    firstPerson,
    { emissive = false } = {}
) {
    const texture =
        getTexture(path);

    const material =
        new THREE.MeshStandardMaterial({
            map: texture,
            transparent: true,
            alphaTest: 0.08,
            roughness: 0.88,
            metalness: 0,
            depthTest:
                !firstPerson,
            depthWrite:
                !firstPerson
        });

    if (emissive && texture) {
        material.emissive =
            new THREE.Color(
                path?.includes('soul_')
                    ? 0x65d9ff
                    : 0xff9a46
            );

        material.emissiveIntensity =
            0.72;

        material.emissiveMap =
            texture;
    }

    return material;
}

function applyHeldBlockTransform(
    mesh,
    firstPerson,
    { slab = false } = {}
) {
    mesh.position.set(
        firstPerson ? 0.02 : 0.01,
        (firstPerson ? -0.82 : -0.74) -
            (slab ? 0.05 : 0),
        firstPerson ? -0.04 : -0.02
    );

    mesh.rotation.set(
        firstPerson ? 0.20 : 0.10,
        firstPerson ? -0.52 : -0.35,
        firstPerson ? 0.20 : 0.16
    );
}

function createCubeBlockObject(
    type,
    firstPerson
) {
    const faces =
        getBlockFaces(type);

    if (!faces) return null;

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
            makeBlockMaterial(
                path,
                firstPerson
            )
        );

    const slab =
        getBlockModelKind(type) ===
        BLOCK_MODEL_KIND.SLAB;

    const mesh =
        new THREE.Mesh(
            new THREE.BoxGeometry(
                0.34,
                slab ? 0.17 : 0.34,
                0.34
            ),
            materials
        );

    applyHeldBlockTransform(
        mesh,
        firstPerson,
        { slab }
    );

    mesh.castShadow =
        !firstPerson;

    mesh.receiveShadow =
        false;

    return mesh;
}

function createTorchGeometry(
    type,
    height = 0.44
) {
    const width =
        height * 0.2;

    const geometry =
        new THREE.BoxGeometry(
            width,
            height,
            width
        );

    const uv =
        geometry.getAttribute(
            'uv'
        );

    // Vanilla torch texture: the visible shaft/flame occupies x=7..9 and
    // y=6..16 in the 16x16 PNG. Restricting UVs to that strip avoids the
    // transparent 16x16 canvas being stretched over a cube.
    const {
        uMin,
        uMax,
        vMin,
        vMax
    } = getTorchTextureCrop(type);

    for (
        let index = 0;
        index < uv.count;
        index++
    ) {
        uv.setXY(
            index,
            THREE.MathUtils.lerp(
                uMin,
                uMax,
                uv.getX(index)
            ),
            THREE.MathUtils.lerp(
                vMin,
                vMax,
                uv.getY(index)
            )
        );
    }

    uv.needsUpdate = true;

    return geometry;
}

function createTorchObject(
    type,
    firstPerson
) {
    const definition =
        BLOCK_REGISTRY[type];

    const path =
        getRepresentativeBlockTexture(
            definition
        );

    if (!path) return null;

    const mesh =
        new THREE.Mesh(
            createTorchGeometry(
                type,
                firstPerson
                    ? 0.46
                    : 0.40
            ),
            makeBlockMaterial(
                path,
                firstPerson,
                { emissive: true }
            )
        );

    mesh.position.set(
        firstPerson ? 0.03 : 0.02,
        firstPerson ? -0.80 : -0.72,
        firstPerson ? -0.045 : -0.03
    );

    mesh.rotation.set(
        firstPerson ? 0.12 : 0.08,
        firstPerson ? -0.34 : -0.26,
        firstPerson ? -0.18 : -0.12
    );

    mesh.castShadow =
        !firstPerson;

    mesh.receiveShadow =
        false;

    return mesh;
}

function createSpriteObjectFromPath(
    path,
    type,
    firstPerson
) {
    if (!path) return null;

    const texture =
        getTexture(path);

    const material =
        new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            alphaTest: 0.10,
            side: THREE.DoubleSide,
            depthTest:
                !firstPerson,
            depthWrite:
                !firstPerson,
            toneMapped: false
        });

    const itemType =
        String(type || '');

    const isSword =
        itemType.endsWith(
            '_sword'
        );

    const isTool =
        /_(pickaxe|axe|shovel|hoe|spear)$/i.test(
            itemType
        ) ||
        itemType === 'trident';

    const isBowLike =
        /^(?:bow|crossbow|fishing_rod)$/i.test(
            itemType
        );

    const isLongItem =
        isSword ||
        isTool ||
        isBowLike;

    const size =
        isLongItem
            ? 0.54
            : 0.40;

    const mesh =
        new THREE.Mesh(
            new THREE.PlaneGeometry(
                size,
                size
            ),
            material
        );

    mesh.position.set(
        isLongItem
            ? (firstPerson ? 0.04 : 0.025)
            : 0,
        isLongItem
            ? (firstPerson ? -0.90 : -0.78)
            : (firstPerson ? -0.82 : -0.74),
        firstPerson ? -0.05 : -0.035
    );

    mesh.rotation.set(
        isTool && !isSword
            ? -0.08
            : 0,
        isLongItem
            ? (firstPerson ? -0.14 : -0.10)
            : 0,
        isLongItem
            ? (firstPerson ? -0.70 : -0.76)
            : (firstPerson ? -0.20 : -0.28)
    );

    mesh.castShadow =
        !firstPerson;

    mesh.receiveShadow =
        false;

    return mesh;
}

function createItemObject(
    type,
    firstPerson
) {
    return createSpriteObjectFromPath(
        resolveItemIconPath(type),
        type,
        firstPerson
    );
}

function createBlockSpriteObject(
    type,
    firstPerson
) {
    const definition =
        BLOCK_REGISTRY[type];

    const itemPath =
        resolveItemIconPath(type);

    const blockPath =
        getRepresentativeBlockTexture(
            definition
        );

    return createSpriteObjectFromPath(
        itemPath || blockPath,
        type,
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
    let object = null;

    if (BLOCK_REGISTRY[type]) {
        const kind =
            getBlockModelKind(type);

        if (
            kind ===
            BLOCK_MODEL_KIND.TORCH
        ) {
            object =
                createTorchObject(
                    type,
                    firstPerson
                );
        }
        else if (
            shouldUseSpriteHeldModel(
                type
            )
        ) {
            object =
                createBlockSpriteObject(
                    type,
                    firstPerson
                );
        }
        else {
            object =
                createCubeBlockObject(
                    type,
                    firstPerson
                );
        }
    }
    else {
        object =
            createItemObject(
                type,
                firstPerson
            );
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
                handObject.scale
                    .multiplyScalar(1.15);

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
