import * as THREE from 'three';

import { getMobDefinition } from './mob_definitions.js';

const PIXEL = 1 / 16;
const textureLoader = new THREE.TextureLoader();
const textureCache = new Map();

function loadMobTexture(path) {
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

export function uvRectToThreeUV(
    x,
    y,
    width,
    height,
    textureWidth,
    textureHeight,
    { flipX = false, flipY = false } = {}
) {
    let u0 = x / textureWidth;
    let u1 = (x + width) / textureWidth;
    let v0 = 1 - ((y + height) / textureHeight);
    let v1 = 1 - (y / textureHeight);

    if (flipX) [u0, u1] = [u1, u0];
    if (flipY) [v0, v1] = [v1, v0];
    return { u0, v0, u1, v1 };
}

function makeFace(vertices, uvs, indices, corners, rect, faceOptions = {}) {
    const base = vertices.length / 3;
    for (const point of corners) vertices.push(point[0], point[1], point[2]);
    const uv = uvRectToThreeUV(
        rect[0], rect[1], rect[2], rect[3],
        faceOptions.textureWidth, faceOptions.textureHeight,
        faceOptions
    );
    uvs.push(
        uv.u0, uv.v0,
        uv.u1, uv.v0,
        uv.u1, uv.v1,
        uv.u0, uv.v1
    );
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function createCubeGeometry(cube, textureWidth, textureHeight, bonePivot = [0, 0, 0]) {
    const [rawX, rawY, rawZ] = cube.origin;
    const [pivotX, pivotY, pivotZ] = bonePivot;
    const [rawW, rawH, rawD] = cube.size;
    const inflate = Number(cube.inflate) || 0;
    // Vanilla/Bedrock cube origins are model-space coordinates, while each
    // mesh here is parented to a translated bone. Convert the cube vertices to
    // bone-local coordinates before applying the pivot. Without this subtraction
    // the pivot is counted twice and heads/bodies/legs drift apart.
    const x0 = (rawX - pivotX - inflate) * PIXEL;
    const x1 = (rawX + rawW - pivotX + inflate) * PIXEL;
    // Mob model coordinates grow downwards on Y; Three.js grows upwards.
    const y0 = -(rawY + rawH - pivotY + inflate) * PIXEL;
    const y1 = -(rawY - pivotY - inflate) * PIXEL;
    const z0 = (rawZ - pivotZ - inflate) * PIXEL;
    const z1 = (rawZ + rawD - pivotZ + inflate) * PIXEL;
    const [u, v] = cube.uv;

    const faceRects = {
        left:   [u, v + rawD, rawD, rawH],
        front:  [u + rawD, v + rawD, rawW, rawH],
        right:  [u + rawD + rawW, v + rawD, rawD, rawH],
        back:   [u + rawD + rawW + rawD, v + rawD, rawW, rawH],
        top:    [u + rawD, v, rawW, rawD],
        bottom: [u + rawD + rawW, v, rawW, rawD]
    };

    const vertices = [];
    const uvs = [];
    const indices = [];
    const options = { textureWidth, textureHeight };
    const mirror = Boolean(cube.mirror);

    // front is -Z: Minecraft mobs face toward negative Z in their neutral pose.
    makeFace(vertices, uvs, indices, [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]], faceRects.front, { ...options, flipX: mirror });
    makeFace(vertices, uvs, indices, [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]], faceRects.back, { ...options, flipX: !mirror });
    makeFace(vertices, uvs, indices, [[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]], faceRects.left, { ...options, flipX: mirror });
    makeFace(vertices, uvs, indices, [[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]], faceRects.right, { ...options, flipX: !mirror });
    makeFace(vertices, uvs, indices, [[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]], faceRects.top, { ...options, flipX: mirror });
    makeFace(vertices, uvs, indices, [[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]], faceRects.bottom, { ...options, flipX: mirror, flipY: true });

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
}

function createMaterial(texture) {
    return new THREE.MeshStandardMaterial({
        map: texture,
        transparent: true,
        alphaTest: 0.01,
        roughness: 0.92,
        metalness: 0,
        side: THREE.FrontSide
    });
}

function buildGeometryLayer(root, definition, geometryDefinition, textureInfo, suffix = '') {
    const texture = loadMobTexture(textureInfo.texture);
    const material = createMaterial(texture);
    const bones = root.userData.bones;

    for (const boneDefinition of geometryDefinition?.bones || []) {
        const name = boneDefinition.name;
        let bone = bones[name];
        if (!bone) {
            bone = new THREE.Group();
            bone.name = name;
            const [px, py, pz] = boneDefinition.pivot;
            bone.position.set(
                px * PIXEL,
                (definition.modelGroundY - py) * PIXEL,
                pz * PIXEL
            );
            const [rx, ry, rz] = boneDefinition.rotation || [0, 0, 0];
            bone.rotation.set(rx, ry, rz);
            root.add(bone);
            bones[name] = bone;
        }

        // Overlay cubes (for example sheep wool) attach to the same animated
        // bone instead of duplicating a second, unsynchronised skeleton.
        for (const cubeDefinition of boneDefinition.cubes || []) {
            const geometry = createCubeGeometry(
                cubeDefinition,
                textureInfo.textureWidth,
                textureInfo.textureHeight,
                boneDefinition.pivot
            );
            const mesh = new THREE.Mesh(geometry, material);
            mesh.name = suffix ? `${name}-${suffix}-cube` : `${name}-cube`;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            bone.add(mesh);
        }
    }
}

function createHitbox(definition) {
    const box = definition.collisionBox;
    const geometry = new THREE.BoxGeometry(box.width, box.height, box.depth || box.width);
    const material = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false
    });
    const hitbox = new THREE.Mesh(geometry, material);
    hitbox.name = 'mob-raycast-hitbox';
    hitbox.position.y = box.height / 2;
    hitbox.userData.isMobHitbox = true;
    hitbox.userData.mobId = definition.id;
    return hitbox;
}

export function createMobModel(id) {
    const definition = getMobDefinition(id);
    if (!definition) return null;

    const root = new THREE.Group();
    root.name = `mob-${definition.id}`;
    root.userData.mobDefinition = definition;
    root.userData.bones = Object.create(null);
    root.userData.eyeHeight = definition.eyeHeight;
    root.userData.collisionBox = { ...definition.collisionBox };

    buildGeometryLayer(root, definition, definition.geometry, definition, '');

    for (const overlay of definition.overlays || []) {
        const overlayGeometry = definition.overlayGeometry?.[overlay.id];
        if (overlayGeometry) {
            buildGeometryLayer(root, definition, overlayGeometry, overlay, overlay.id);
        }
    }

    root.add(createHitbox(definition));
    return root;
}

export function disposeMobModel(root) {
    if (!root) return;
    root.traverse(child => {
        child.geometry?.dispose?.();
        const materials = child.material
            ? (Array.isArray(child.material) ? child.material : [child.material])
            : [];
        for (const material of materials) material?.dispose?.();
    });
    root.removeFromParent();
}

export function updateMobModelAnimation(root, {
    delta = 0,
    time = 0,
    walking = false,
    speed = 0,
    headYaw = 0,
    headPitch = 0
} = {}) {
    const definition = root?.userData?.mobDefinition;
    const bones = root?.userData?.bones;
    if (!definition || !bones) return;

    const animation = definition.animationSet || {};
    const rate = animation.walkRate || 7;
    const amplitude = (animation.legAmplitude || 0.6) * Math.min(1, Math.max(0.25, speed || 0.25));
    const swing = walking ? Math.cos(time * rate) * amplitude : 0;
    const smooth = 1 - Math.exp(-10 * Math.max(0, delta));
    const setX = (name, target) => {
        if (bones[name]) bones[name].rotation.x += (target - bones[name].rotation.x) * smooth;
    };

    setX('frontLeftLeg', swing);
    setX('backRightLeg', swing);
    setX('frontRightLeg', -swing);
    setX('backLeftLeg', -swing);
    setX('leftLeg', swing);
    setX('rightLeg', -swing);

    if (bones.leftWing) bones.leftWing.rotation.z = walking ? 0.18 + Math.sin(time * rate * 1.3) * 0.16 : 0.08;
    if (bones.rightWing) bones.rightWing.rotation.z = walking ? -0.18 - Math.sin(time * rate * 1.3) * 0.16 : -0.08;

    if (bones.head) {
        const yaw = THREE.MathUtils.clamp(headYaw, -0.75, 0.75);
        const pitch = THREE.MathUtils.clamp(headPitch, -0.55, 0.55);
        bones.head.rotation.y += (yaw - bones.head.rotation.y) * smooth;
        bones.head.rotation.x += (pitch - bones.head.rotation.x) * smooth;
    }
}
