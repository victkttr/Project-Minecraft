import * as THREE from 'three';

import { getPlayerModelParts } from './player_model.js';
import {
    ARMOR_SLOT_ORDER,
    getArmorDefinition,
    normalizeEquipment
} from './armor_definitions.js';

const PIXEL = 1.8 / 32;
const TEX_W = 64;
const TEX_H = 32;
const FACE_INDEX = Object.freeze({ right: 0, left: 1, top: 2, bottom: 3, front: 4, back: 5 });

const UV = Object.freeze({
    head: Object.freeze({
        right: [16, 8, 8, 8], left: [0, 8, 8, 8], top: [8, 0, 8, 8], bottom: [16, 0, 8, 8], front: [8, 8, 8, 8], back: [24, 8, 8, 8]
    }),
    body: Object.freeze({
        right: [28, 20, 4, 12], left: [16, 20, 4, 12], top: [20, 16, 8, 4], bottom: [28, 16, 8, 4], front: [20, 20, 8, 12], back: [32, 20, 8, 12]
    }),
    arm: Object.freeze({
        right: [48, 20, 4, 12], left: [40, 20, 4, 12], top: [44, 16, 4, 4], bottom: [48, 16, 4, 4], front: [44, 20, 4, 12], back: [52, 20, 4, 12]
    }),
    leg: Object.freeze({
        right: [8, 20, 4, 12], left: [0, 20, 4, 12], top: [4, 16, 4, 4], bottom: [8, 16, 4, 4], front: [4, 20, 4, 12], back: [12, 20, 4, 12]
    })
});

const textureLoader = new THREE.TextureLoader();
const textureCache = new Map();

function configureTexture(texture) {
    texture.flipY = true;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.needsUpdate = true;
    return texture;
}

function getTexture(path) {
    if (!textureCache.has(path)) {
        textureCache.set(path, configureTexture(textureLoader.load(path)));
    }
    return textureCache.get(path);
}

function applyUv(geometry, map, mirror = false) {
    const uv = geometry.attributes.uv;
    for (const [faceName, rectangle] of Object.entries(map)) {
        const faceIndex = FACE_INDEX[faceName];
        const [x, y, width, height] = rectangle;
        const offset = faceIndex * 4;
        let u0 = x / TEX_W;
        let u1 = (x + width) / TEX_W;
        if (mirror) [u0, u1] = [u1, u0];
        const vTop = 1 - y / TEX_H;
        const vBottom = 1 - (y + height) / TEX_H;

        if (faceName === 'bottom') {
            uv.setXY(offset, u1, vBottom);
            uv.setXY(offset + 1, u0, vBottom);
            uv.setXY(offset + 2, u1, vTop);
            uv.setXY(offset + 3, u0, vTop);
        }
        else {
            uv.setXY(offset, u0, vTop);
            uv.setXY(offset + 1, u1, vTop);
            uv.setXY(offset + 2, u0, vBottom);
            uv.setXY(offset + 3, u1, vBottom);
        }
    }
    uv.needsUpdate = true;
}

function makeGeometry(widthPixels, heightPixels, depthPixels, uvMap, inflatePixels, mirror = false) {
    const geometry = new THREE.BoxGeometry(
        (widthPixels + inflatePixels * 2) * PIXEL,
        (heightPixels + inflatePixels * 2) * PIXEL,
        (depthPixels + inflatePixels * 2) * PIXEL
    );
    applyUv(geometry, uvMap, mirror);
    return geometry;
}

function materialFor(definition, texturePath, firstPerson, tintLeather = true) {
    const material = new THREE.MeshStandardMaterial({
        map: getTexture(texturePath),
        color: definition.leather && tintLeather ? 0xa06540 : 0xffffff,
        transparent: true,
        alphaTest: 0.035,
        roughness: definition.materialId === 'leather' ? 0.94 : 0.72,
        metalness: definition.metalness,
        side: THREE.FrontSide
    });
    if (firstPerson) {
        material.depthTest = false;
        material.depthWrite = false;
    }
    return material;
}

function addArmorMesh({ part, geometry, material, name, firstPerson, offsetY = null }) {
    if (!part) return null;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    const baseMesh = part.userData?.baseMesh;
    mesh.position.y = Number.isFinite(offsetY)
        ? offsetY
        : (Number(baseMesh?.position?.y) || 0);
    mesh.castShadow = !firstPerson;
    mesh.receiveShadow = !firstPerson;
    mesh.frustumCulled = !firstPerson;
    mesh.renderOrder = firstPerson ? 1002 : 3;
    if (firstPerson) mesh.layers.set(2);
    part.add(mesh);
    return mesh;
}

function pieceTexturePath(definition, leggings = false, overlay = false) {
    const folder = leggings ? 'humanoid_leggings' : 'humanoid';
    const file = overlay ? 'leather_overlay' : definition.texture;
    return `/textures/entity/equipment/${folder}/${file}.png`;
}

function buildPiece(model, itemId, firstPerson) {
    const definition = getArmorDefinition(itemId);
    const parts = getPlayerModelParts(model);
    if (!definition || !parts || definition.glider) return null;

    const root = new THREE.Group();
    root.name = `armor-${definition.slot}-${definition.id}`;
    root.userData.armorVisualRoot = true;
    model.userData.rig?.add(root);

    // Meshes must inherit the exact animated body-part transforms, so the root
    // is bookkeeping only; actual armor meshes are children of those parts.
    const owned = [];
    const leggings = definition.slot === 'legs';
    const inflate = leggings ? 0.48 : 0.92;
    const baseMaterial = materialFor(definition, pieceTexturePath(definition, leggings, false), firstPerson);
    const overlayMaterial = definition.leather
        ? materialFor(definition, pieceTexturePath(definition, leggings, true), firstPerson, false)
        : null;

    const add = (partName, width, height, depth, uvMap, mirror = false) => {
        const part = parts[partName];
        if (!part) return;
        const geometry = makeGeometry(width, height, depth, uvMap, inflate, mirror);
        const mesh = addArmorMesh({
            part,
            geometry,
            material: baseMaterial.clone(),
            name: `${root.name}-${partName}`,
            firstPerson
        });
        if (mesh) owned.push(mesh);

        if (overlayMaterial) {
            const overlayGeometry = makeGeometry(width, height, depth, uvMap, inflate + 0.025, mirror);
            const overlayMesh = addArmorMesh({
                part,
                geometry: overlayGeometry,
                material: overlayMaterial.clone(),
                name: `${root.name}-${partName}-overlay`,
                firstPerson
            });
            if (overlayMesh) owned.push(overlayMesh);
        }
    };

    if (definition.slot === 'head') {
        add('head', 8, 8, 8, UV.head);
    }
    else if (definition.slot === 'chest') {
        add('body', 8, 12, 4, UV.body);
        add('rightArm', 4, 12, 4, UV.arm);
        add('leftArm', 4, 12, 4, UV.arm, true);
    }
    else if (definition.slot === 'legs') {
        add('body', 8, 12, 4, UV.body);
        add('rightLeg', 4, 12, 4, UV.leg);
        add('leftLeg', 4, 12, 4, UV.leg, true);
    }
    else if (definition.slot === 'feet') {
        add('rightLeg', 4, 12, 4, UV.leg);
        add('leftLeg', 4, 12, 4, UV.leg, true);
    }

    // The bookkeeping root does not render and can remain detached from the
    // body-part hierarchy. Store owned meshes so disposal is deterministic.
    root.userData.ownedMeshes = owned;
    root.userData.sharedMaterials = [baseMaterial, overlayMaterial].filter(Boolean);
    root.visible = false;
    return root;
}

function disposePiece(piece) {
    if (!piece) return;
    for (const mesh of piece.userData?.ownedMeshes || []) {
        mesh.removeFromParent();
        mesh.geometry?.dispose?.();
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of materials) material?.dispose?.();
    }
    for (const material of piece.userData?.sharedMaterials || []) material?.dispose?.();
    piece.removeFromParent();
}

export function createArmorVisualSystem({ model, getEquipment = null, firstPerson = false } = {}) {
    const pieces = new Map();
    let signature = '';

    function readEquipment() {
        const source = typeof getEquipment === 'function' ? getEquipment() : getEquipment;
        return normalizeEquipment(source);
    }

    function update(force = false) {
        if (!model) return;
        const equipment = readEquipment();
        const nextSignature = ARMOR_SLOT_ORDER.map(slot => equipment[slot] || '').join('|');
        if (!force && nextSignature === signature) return;
        signature = nextSignature;

        for (const slot of ARMOR_SLOT_ORDER) {
            const current = pieces.get(slot);
            const item = equipment[slot] || null;
            if (current?.userData?.itemId === item) continue;
            if (current) {
                disposePiece(current);
                pieces.delete(slot);
            }
            if (!item) continue;
            const piece = buildPiece(model, item, firstPerson);
            if (!piece) continue;
            piece.userData.itemId = item;
            pieces.set(slot, piece);
        }
    }

    update(true);

    return {
        update,
        rebuild: () => update(true),
        dispose() {
            for (const piece of pieces.values()) disposePiece(piece);
            pieces.clear();
            signature = '';
        }
    };
}
