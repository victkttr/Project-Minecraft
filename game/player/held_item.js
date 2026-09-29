import * as THREE from 'three';

import { BLOCK_REGISTRY } from '../blocks/block_registry.js';
import { getDefaultBlockItemTint } from '../blocks/block_properties.js';
import { getTorchTextureCrop } from '../blocks/block_models.js';
import { resolveItemIconPath } from '../items/item_icons.js';
import {
    ITEM_PRESENTATION,
    applyItemDisplayTransform,
    classifyItemPresentation,
    getItemDisplayTransform
} from '../items/item_presentation.js';
import { getPlayerModelParts } from './player_model.js';
import { createGeneratedItemModel } from '../items/generated_item_model.js';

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
    /(?:^|_)(?:dandelion|poppy|blue_orchid|allium|azure_bluet|tulip|oxeye_daisy|cornflower|lily_of_the_valley|wither_rose|torchflower|lilac|peony|rose_bush|sunflower)$/,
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

function isLanternType(type) {
    return /(?:^|_)(?:lantern)$/i.test(String(type || ''));
}

function isFlatBlockType(type) {
    const id = String(type || '').toLowerCase();
    if (id.endsWith('_block') || id.endsWith('_bricks') || id.endsWith('_planks')) return false;
    return FLAT_BLOCK_PATTERNS.some(pattern => pattern.test(id));
}

function createSpriteMaterial(path, firstPerson, tintColor = null) {
    return new THREE.MeshBasicMaterial({
        map: getTexture(path),
        color: Number.isFinite(tintColor) ? tintColor : 0xffffff,
        transparent: true,
        alphaTest: 0.10,
        side: THREE.DoubleSide,
        depthTest: !firstPerson,
        depthWrite: !firstPerson,
        toneMapped: false
    });
}

function createGeneratedItemVisual(path, firstPerson) {
    return createGeneratedItemModel(
        path,
        {
            firstPerson,
            thickness: 1 / 16
        }
    );
}

function createCrossBlockVisual(path, firstPerson, type = '') {
    if (!path) return null;
    const group = new THREE.Group();
    const first = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), createSpriteMaterial(path, firstPerson, getDefaultBlockItemTint(type, path)));
    const second = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), createSpriteMaterial(path, firstPerson, getDefaultBlockItemTint(type, path)));
    first.rotation.y = Math.PI / 4;
    second.rotation.y = -Math.PI / 4;
    group.add(first, second);
    return group;
}

function createLanternBlockVisual(type, firstPerson) {
    const faces = getBlockFaces(type);
    if (!faces) return null;

    const order = [faces.right, faces.left, faces.top, faces.bottom, faces.front, faces.back];
    const materials = order.map(path => new THREE.MeshStandardMaterial({
        map: getTexture(path),
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.88,
        metalness: 0.02,
        depthTest: !firstPerson,
        depthWrite: !firstPerson
    }));

    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.625, 0.5),
        materials
    );

    mesh.position.y = -0.125;
    return mesh;
}

function createBlockVisual(type, firstPerson) {
    const faces = getBlockFaces(type);
    if (!faces) return null;

    if (isLanternType(type)) {
        return createLanternBlockVisual(type, firstPerson);
    }

    if (isFlatBlockType(type)) {
        return createCrossBlockVisual(getBlockSpritePath(type), firstPerson, type);
    }

    const order = [faces.right, faces.left, faces.top, faces.bottom, faces.front, faces.back];
    const materials = order.map(path => new THREE.MeshStandardMaterial({
        map: getTexture(path),
        color: getDefaultBlockItemTint(type, path) ?? 0xffffff,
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
    if (
        category === ITEM_PRESENTATION.HANDHELD
    ) {
        // Vanilla sword/tool sprites place the handle in the lower-left area.
        // The generated mesh is centered on the 16x16 sprite, so move the mesh
        // relative to the held-item root until the HANDLE sits at the origin.
        // All handheld tools in the vanilla atlas share this convention closely
        // enough that one family grip works for swords/pickaxes/axes/shovels/hoes.
        return [0.31, 0.31, 0];
    }

    if (
        category === ITEM_PRESENTATION.GENERATED
    ) {
        return [0, 0, 0];
    }

    if (category === ITEM_PRESENTATION.BLOCK) {
        return [0, 0.34, 0];
    }

    if (category === ITEM_PRESENTATION.SPECIAL) {
        if (isTorchType(id)) return [0, 0.24, 0];
        if (id === 'trident' || id === 'fishing_rod') return [0.28, 0.28, 0];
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
        child.userData.disposed = true;
        child.geometry?.dispose?.();
        const materials = child.material
            ? (Array.isArray(child.material) ? child.material : [child.material])
            : [];
        for (const material of materials) material?.dispose?.();
    });
}

function ensureAnchor(arm, name, firstPerson = false) {
    if (!arm) return null;
    const existing = arm.getObjectByName(name);
    if (existing) return existing;

    const anchor = new THREE.Group();
    anchor.name = name;

    // Third person: the arm bone starts at the shoulder and its physical hand
    // end is y=-0.675 in this rig.
    //
    // First person is different: only the ARM MESH is rotated PI around Z in
    // player_visuals.js; the bone itself is NOT flipped. That rotation moves
    // the hand-texture end to the bone origin visually. The previous +0.675
    // anchor therefore attached items above the arm, which is exactly what the
    // screenshots showed. y=0 is the visible first-person palm/socket.
    anchor.position.set(0, firstPerson ? 0 : -0.675, 0);
    arm.add(anchor);
    return anchor;
}

const ITEM_BLADE_AXIS =
    new THREE.Vector3(1, 1, 0)
        .normalize();

const ITEM_FACE_NORMAL =
    new THREE.Vector3(0, 0, 1);

function createFrameQuaternion(
    targetBlade,
    targetNormal
) {
    const sourceX =
        ITEM_BLADE_AXIS.clone();

    const sourceZ =
        ITEM_FACE_NORMAL.clone();

    const sourceY =
        new THREE.Vector3()
            .crossVectors(
                sourceZ,
                sourceX
            )
            .normalize();

    const targetX =
        targetBlade.clone()
            .normalize();

    // Gram-Schmidt keeps the target normal perfectly perpendicular to the
    // blade axis. This matters because tool sprites are diagonal in texture
    // space; we want a stable plane, not a sheared approximation.
    const targetZ =
        targetNormal.clone()
            .addScaledVector(
                targetX,
                -targetNormal.dot(targetX)
            )
            .normalize();

    const targetY =
        new THREE.Vector3()
            .crossVectors(
                targetZ,
                targetX
            )
            .normalize();

    const sourceFrame =
        new THREE.Matrix4()
            .makeBasis(
                sourceX,
                sourceY,
                sourceZ
            );

    const targetFrame =
        new THREE.Matrix4()
            .makeBasis(
                targetX,
                targetY,
                targetZ
            );

    const rotation =
        targetFrame
            .multiply(
                sourceFrame.clone().invert()
            );

    return new THREE.Quaternion()
        .setFromRotationMatrix(
            rotation
        )
        .normalize();
}

const FIRST_PERSON_TARGET_ROTATION =
    createFrameQuaternion(
        // Right-hand Minecraft silhouette: grip in the lower-right of the
        // screen and blade/tool head rising toward the center-left.
        new THREE.Vector3(-1, 1, 0),
        // Face the item directly toward the viewmodel camera at idle.
        new THREE.Vector3(0, 0, 1)
    );

const THIRD_PERSON_TARGET_ROTATION =
    createFrameQuaternion(
        // In player-local space +Z is forward. Keep the tool clearly in front
        // of the hand instead of laying it sideways through the torso.
        new THREE.Vector3(-0.12, 0.45, 0.885),
        // Mostly outward from the player's right side, with a small rearward
        // component so the pixel face remains readable from common cameras.
        new THREE.Vector3(-1, 0, -0.25)
    );

const FIRST_PERSON_IDLE_PARENT =
    new THREE.Quaternion()
        .setFromEuler(
            new THREE.Euler(
                0,
                Math.PI,
                0,
                'XYZ'
            )
        )
        .multiply(
            new THREE.Quaternion()
                .setFromEuler(
                    new THREE.Euler(
                        0.52,
                        -0.10,
                        0.20,
                        'XYZ'
                    )
                )
        );

const FIRST_PERSON_GRIP_ROTATION =
    FIRST_PERSON_IDLE_PARENT
        .clone()
        .invert()
        .multiply(
            FIRST_PERSON_TARGET_ROTATION
        )
        .normalize();

const THIRD_PERSON_IDLE_ARM =
    new THREE.Quaternion()
        .setFromEuler(
            new THREE.Euler(
                -Math.PI / 10,
                0,
                0,
                'XYZ'
            )
        );

const THIRD_PERSON_GRIP_ROTATION =
    THIRD_PERSON_IDLE_ARM
        .clone()
        .invert()
        .multiply(
            THIRD_PERSON_TARGET_ROTATION
        )
        .normalize();

function applyHandheldGripTransform(
    root,
    firstPerson,
    hand
) {
    const left =
        hand === 'left';

    root.position.set(
        left ? 0.015 : -0.015,
        firstPerson ? 0 : -0.018,
        firstPerson ? 0.018 : 0.040
    );

    root.quaternion.copy(
        firstPerson
            ? FIRST_PERSON_GRIP_ROTATION
            : THIRD_PERSON_GRIP_ROTATION
    );

    // Left-hand support is not currently used by the local inventory, but keep
    // a mirror path instead of silently creating a right-handed pose.
    if (left) {
        root.scale.set(
            -1,
            1,
            1
        );
    }

    const size =
        firstPerson
            ? 0.65
            : 0.72;

    root.scale.multiplyScalar(
        size
    );

    root.userData.handheldGripSocket =
        true;
}

function getBridgeY(category, context, id, hand) {
    const side = hand === 'left' ? -1 : 1;
    const firstPerson = context.startsWith('firstPerson');

    if (category === ITEM_PRESENTATION.HANDHELD) {
        return side * Math.PI / 2;
    }

    if (category === ITEM_PRESENTATION.GENERATED && firstPerson) {
        return side * Math.PI / 2;
    }

    if (category === ITEM_PRESENTATION.SPECIAL && id === 'bow') {
        return side * Math.PI / 2;
    }

    return 0;
}

function getPalmCorrection(category, firstPerson, hand, id) {
    const side = hand === 'left' ? -1 : 1;

    if (category === ITEM_PRESENTATION.HANDHELD) {
        // This is one rig-to-vanilla calibration, not an item-specific PNG
        // offset. It places the lower-left tool handle inside the player palm
        // after the official handheld display transform is applied.
        if (firstPerson) {
            return [0, 0.125, 0.07];
        }
        return [-0.145 * side, 0.145, 0.0];
    }

    if (category === ITEM_PRESENTATION.GENERATED) {
        return firstPerson
            ? [0, 0.04, 0.035]
            : [0, 0.015, 0];
    }

    if (category === ITEM_PRESENTATION.SPECIAL && id === 'bow') {
        return firstPerson
            ? [0, 0.05, 0.035]
            : [-0.035 * side, 0.055, 0];
    }

    return [0, 0, 0];
}

function createPresentedObject(type, firstPerson, hand = 'right') {
    const id = String(type || '').toLowerCase();
    const category = classify(id);
    const visual = createVisual(id, firstPerson, category);
    if (!visual) return null;

    const root = new THREE.Group();
    root.name = `held-${id}`;
    root.userData.itemPresentation = category;

    // HANDHELD tools are now grip-driven. The previous V14 path stacked a
    // Minecraft display transform on top of an improvised coordinate bridge,
    // but omitted the vanilla ItemInHandLayer/first-person hand transforms.
    // That centered the sprite on the wrist and then rotated it sideways.
    //
    // The generated geometry itself is already correct; anchor the actual
    // handle pixel to the palm and give the entire tool one calibrated frame.
    // This keeps exactly ONE sword/tool mesh and makes the blade/head extend
    // forward from the hand in third person and toward screen center in FP.
    if (
        category === ITEM_PRESENTATION.HANDHELD
    ) {
        applyHandheldGripTransform(
            root,
            firstPerson,
            hand
        );

        root.add(
            visual
        );

        if (firstPerson) {
            prepareFirstPersonObject(
                root
            );
        }

        return root;
    }

    const palm = new THREE.Group();
    palm.name = 'minecraft-palm-calibration';
    palm.position.set(
        ...getPalmCorrection(
            category,
            firstPerson,
            hand,
            id
        )
    );
    root.add(palm);

    const bridge = new THREE.Group();
    bridge.name = 'minecraft-item-coordinate-bridge';

    const context = `${firstPerson ? 'firstPerson' : 'thirdPerson'}${hand === 'left' ? 'LeftHand' : 'RightHand'}`;
    bridge.rotation.y = getBridgeY(category, context, id, hand);
    palm.add(bridge);

    const displayRoot = new THREE.Group();
    displayRoot.name = 'minecraft-item-display-transform';
    displayRoot.userData.minecraftDisplayContext = context;
    bridge.add(displayRoot);

    applyItemDisplayTransform(
        displayRoot,
        getItemDisplayTransform(
            category,
            context,
            id
        )
    );

    displayRoot.add(visual);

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

    const worldAnchor = ensureAnchor(worldArm, 'heldItemAnchor', false);
    const handAnchor = ensureAnchor(handArm, 'firstPersonHeldItemAnchor', true);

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
