import * as THREE from 'three';

import { BLOCK_REGISTRY } from '../blocks/block_registry.js';
import { getTorchTextureCrop } from '../blocks/block_models.js';
import { resolveItemIconPath } from '../items/item_icons.js';
import {
    ITEM_PRESENTATION,
    applyItemDisplayTransform,
    classifyItemPresentation,
    getItemDisplayTransform
} from '../items/item_presentation.js';
import { getPlayerModelParts } from './player_model.js';

const textureLoader = new THREE.TextureLoader();
const textureCache = new Map();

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
    /(?:^|_)seagrass$/,
    /(?:^|_)kelp(?:_plant)?$/,
    /(?:^|_)roots$/,
    /(?:^|_)sprouts$/,
    /(?:^|_)mushroom$/,
    /(?:^|_)(?:dandelion|poppy|blue_orchid|allium|azure_bluet|tulip|oxeye_daisy|cornflower|lily_of_the_valley|wither_rose|torchflower)$/,
    /(?:^|_)coral_fan$/,
    /(?:^|_)(?:wheat|carrots|potatoes|beetroots)_stage\d+$/,
    /(?:^|_)nether_wart_stage\d+$/
];

function getTexture(path) {
    if (!path) return null;
    if (textureCache.has(path)) return textureCache.get(path);

    const texture = textureLoader.load(path);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    textureCache.set(path, texture);
    return texture;
}

function getBlockFaces(type) {
    const entry = BLOCK_REGISTRY[type];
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
        right: entry.east || entry.side || entry.front || fallback,
        left: entry.west || entry.side || fallback,
        top: entry.top || entry.all || fallback,
        bottom: entry.bottom || entry.all || fallback,
        front: entry.front || entry.south || entry.side || fallback,
        back: entry.back || entry.north || entry.side || fallback
    };
}

function getBlockSpritePath(type) {
    const entry = BLOCK_REGISTRY[type];
    if (!entry) return null;
    return entry.all || entry.front || entry.side || entry.top || entry.bottom || Object.values(entry)[0] || null;
}

function isSlabType(type) {
    return /(?:^|_)slab$/i.test(String(type || ''));
}

function isTorchType(type) {
    return /(?:^|_)(?:torch|wall_torch)$/i.test(String(type || ''));
}

function isFlatBlockType(type) {
    const id = String(type || '').toLowerCase();
    if (id.endsWith('_block') || id.endsWith('_bricks') || id.endsWith('_planks')) return false;
    return FLAT_BLOCK_PATTERNS.some(pattern => pattern.test(id));
}

function createSpriteMaterial(path, firstPerson) {
    return new THREE.MeshBasicMaterial({
        map: getTexture(path),
        transparent: true,
        alphaTest: 0.10,
        side: THREE.DoubleSide,
        depthTest: !firstPerson,
        depthWrite: !firstPerson,
        toneMapped: false
    });
}

function createGeneratedItemVisual(path, firstPerson) {
    if (!path) return null;

    const group = new THREE.Group();
    group.name = 'generated-item-visual';

    // A generated Minecraft item has a small thickness. Two parallel pixel-art
    // faces avoid the "single floating sprite" look while keeping the exact PNG.
    const material = createSpriteMaterial(path, firstPerson);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material.clone());
    front.position.z = 0.015;
    back.position.z = -0.015;
    back.rotation.y = Math.PI;
    group.add(front, back);
    return group;
}

function createCrossBlockVisual(path, firstPerson) {
    if (!path) return null;
    const group = new THREE.Group();
    const first = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), createSpriteMaterial(path, firstPerson));
    const second = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), createSpriteMaterial(path, firstPerson));
    first.rotation.y = Math.PI / 4;
    second.rotation.y = -Math.PI / 4;
    group.add(first, second);
    return group;
}

function createBlockVisual(type, firstPerson) {
    const faces = getBlockFaces(type);
    if (!faces) return null;

    if (isFlatBlockType(type)) {
        return createCrossBlockVisual(getBlockSpritePath(type), firstPerson);
    }

    const order = [faces.right, faces.left, faces.top, faces.bottom, faces.front, faces.back];
    const materials = order.map(path => new THREE.MeshStandardMaterial({
        map: getTexture(path),
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.9,
        metalness: 0,
        depthTest: !firstPerson,
        depthWrite: !firstPerson
    }));

    const slab = isSlabType(type);
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1, slab ? 0.5 : 1, 1),
        materials
    );

    if (slab) mesh.position.y = -0.25;
    return mesh;
}

function createTorchVisual(type, firstPerson) {
    const path = resolveItemIconPath(type) || getBlockSpritePath(type) || '/textures/block/torch.png';
    if (!path) return null;

    // Reuse the Patch V1 torch texture crop instead of stretching the entire
    // transparent 16x16 PNG across a cube/cross. Vanilla's standing torch is a
    // slender 2x10x2-pixel cuboid, so the held representation uses that same
    // silhouette and samples only the real non-transparent strip.
    const crop = getTorchTextureCrop(type);
    const geometry = new THREE.BoxGeometry(2 / 16, 10 / 16, 2 / 16);
    const uv = geometry.getAttribute('uv');
    const uSpan = crop.uMax - crop.uMin;
    const vLow = 1 - crop.vMax;
    const vSpan = crop.vMax - crop.vMin;

    for (let index = 0; index < uv.count; index++) {
        uv.setXY(
            index,
            crop.uMin + uv.getX(index) * uSpan,
            vLow + uv.getY(index) * vSpan
        );
    }
    uv.needsUpdate = true;

    const material = new THREE.MeshStandardMaterial({
        map: getTexture(path),
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.9,
        metalness: 0,
        depthTest: !firstPerson,
        depthWrite: !firstPerson
    });

    return new THREE.Mesh(geometry, material);
}

function classify(type) {
    const id = String(type || '').toLowerCase();
    return classifyItemPresentation(id, {
        hasBlock: Boolean(BLOCK_REGISTRY[id]),
        hasItemIcon: Boolean(resolveItemIconPath(id))
    });
}

function getHeldVisualOffset(id, category) {
    // Generated item planes are centred by default.  Handheld tool textures,
    // however, put the grip in the lower-left quarter of the 16x16 image.
    // Move that grip to the attachment origin so the wrist holds the handle
    // instead of the middle of the blade/head.
    if (category === ITEM_PRESENTATION.HANDHELD) {
        return [0.30, 0.30, 0];
    }

    if (category === ITEM_PRESENTATION.BLOCK) {
        return [0, 0.34, 0];
    }

    if (category === ITEM_PRESENTATION.SPECIAL) {
        if (isTorchType(id)) return [0, 0.24, 0];
        if (id === 'trident' || id === 'fishing_rod') return [0.28, 0.28, 0];
        if (id === 'bow') return [0.10, 0.05, 0];
        if (id === 'crossbow') return [0, 0.08, 0];
        if (id === 'shield') return [0, 0.12, 0];
    }

    return [0, 0, 0];
}

function createVisual(type, firstPerson, category) {
    const id = String(type || '').toLowerCase();
    const itemPath = resolveItemIconPath(id);

    let visual = null;

    if (category === ITEM_PRESENTATION.BLOCK) {
        visual = createBlockVisual(id, firstPerson);
    }
    else if (category === ITEM_PRESENTATION.SPECIAL && isTorchType(id)) {
        visual = createTorchVisual(id, firstPerson);
    }
    else {
        const path = itemPath || getBlockSpritePath(id);
        visual = createGeneratedItemVisual(path, firstPerson);
    }

    if (!visual) return null;
    visual.position.set(...getHeldVisualOffset(id, category));
    return visual;
}

function prepareFirstPersonObject(object) {
    if (!object) return;
    object.traverse(child => {
        child.layers.set(2);
        child.frustumCulled = false;
        child.renderOrder = 1100;

        if (!child.material) return;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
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
        const materials = child.material
            ? (Array.isArray(child.material) ? child.material : [child.material])
            : [];
        for (const material of materials) material?.dispose?.();
    });
}

function ensureAnchor(arm, name) {
    if (!arm) return null;
    const existing = arm.getObjectByName(name);
    if (existing) return existing;

    const anchor = new THREE.Group();
    anchor.name = name;

    // The player arm is 12 skin pixels tall (0.675 world units). Attaching at
    // its lower end means the arm animation naturally carries the item.
    anchor.position.set(0, -0.675, 0);
    arm.add(anchor);
    return anchor;
}

function createPresentedObject(type, firstPerson, hand = 'right') {
    const category = classify(type);
    const visual = createVisual(type, firstPerson, category);
    if (!visual) return null;

    const root = new THREE.Group();
    root.name = `held-${String(type || '').toLowerCase()}`;
    root.userData.itemPresentation = category;
    root.add(visual);

    const context = `${firstPerson ? 'firstPerson' : 'thirdPerson'}${hand === 'left' ? 'LeftHand' : 'RightHand'}`;
    applyItemDisplayTransform(root, getItemDisplayTransform(category, context, type));

    if (firstPerson) prepareFirstPersonObject(root);
    return root;
}

export function createHeldItemSystem({
    worldModel,
    handModel,
    getHeldItem
} = {}) {
    const worldArm = getPlayerModelParts(worldModel)?.rightArm || null;
    const handArm = getPlayerModelParts(handModel)?.rightArm || null;

    const worldAnchor = ensureAnchor(worldArm, 'heldItemAnchor');
    const handAnchor = ensureAnchor(handArm, 'firstPersonHeldItemAnchor');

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

        if (worldAnchor) {
            worldObject = createPresentedObject(type, false, 'right');
            if (worldObject) worldAnchor.add(worldObject);
        }

        if (handAnchor) {
            handObject = createPresentedObject(type, true, 'right');
            if (handObject) handAnchor.add(handObject);
        }
    }

    function update() {
        const nextType = typeof getHeldItem === 'function'
            ? String(getHeldItem() || '') || null
            : null;
        if (nextType !== currentType) rebuild(nextType);
    }

    return {
        update,
        rebuild,
        dispose() {
            disposeHeldObject(worldObject);
            disposeHeldObject(handObject);
            worldObject = null;
            handObject = null;
        }
    };
}
