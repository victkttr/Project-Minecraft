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

function createBlockObject(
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

    const isSlab =
        /(^|_)slab$/i.test(
            String(type || '')
        );

    const mesh =
        new THREE.Mesh(
            new THREE.BoxGeometry(
                0.34,
                isSlab ? 0.17 : 0.34,
                0.34
            ),
            materials
        );

    mesh.position.set(
        firstPerson ? 0.02 : 0.01,
        (firstPerson ? -0.82 : -0.74) -
            (isSlab ? 0.05 : 0),
        firstPerson ? -0.04 : -0.02
    );

    mesh.rotation.set(
        firstPerson ? 0.20 : 0.10,
        firstPerson ? -0.52 : -0.35,
        firstPerson ? 0.20 : 0.16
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
    const path =
        resolveItemIconPath(type);

    if (!path) return null;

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

    const itemType =
        String(type || '');

    const isSword =
        itemType.endsWith(
            '_sword'
        );

    const isTool =
        /_(pickaxe|axe|shovel|hoe)$/i.test(
            itemType
        );

    const isLongItem =
        isSword || isTool;

    const width =
        isLongItem
            ? 0.52
            : 0.38;

    const height =
        isLongItem
            ? 0.52
            : 0.38;

    const mesh =
        new THREE.Mesh(
            new THREE.PlaneGeometry(
                width,
                height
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
    const object =
        BLOCK_REGISTRY[type]
            ? createBlockObject(
                type,
                firstPerson
            )
            : createItemObject(
                type,
                firstPerson
            );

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
