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
    let vTop = 1 - (y / textureHeight);
    let vBottom = 1 - ((y + height) / textureHeight);

    if (flipX) [u0, u1] = [u1, u0];
    if (flipY) [vTop, vBottom] = [vBottom, vTop];
    return { u0, u1, vTop, vBottom };
}

const BOX_FACE_INDEX = Object.freeze({
    right: 0,
    left: 1,
    top: 2,
    bottom: 3,
    // Minecraft model space faces forward toward -Z (NORTH). Three.js
    // BoxGeometry group 5 is -Z and group 4 is +Z, so keep the mob's
    // face/chest textures on the same side as the vanilla geometry.
    front: 5,
    back: 4
});

function applyCubeFaceUV(geometry, faceName, rect, textureWidth, textureHeight, { mirror = false } = {}) {
    const faceIndex = BOX_FACE_INDEX[faceName];
    const uv = geometry.attributes.uv;
    const offset = faceIndex * 4;
    const mapped = uvRectToThreeUV(
        rect[0], rect[1], rect[2], rect[3],
        textureWidth, textureHeight,
        { flipX: mirror }
    );

    // Match the UV order already proven by player_model.js's BoxGeometry skin
    // renderer.  Mob textures use the same classic Minecraft box-net layout.
    if (faceName === 'bottom') {
        uv.setXY(offset, mapped.u1, mapped.vBottom);
        uv.setXY(offset + 1, mapped.u0, mapped.vBottom);
        uv.setXY(offset + 2, mapped.u1, mapped.vTop);
        uv.setXY(offset + 3, mapped.u0, mapped.vTop);
    }
    else {
        uv.setXY(offset, mapped.u0, mapped.vTop);
        uv.setXY(offset + 1, mapped.u1, mapped.vTop);
        uv.setXY(offset + 2, mapped.u0, mapped.vBottom);
        uv.setXY(offset + 3, mapped.u1, mapped.vBottom);
    }
}

function createCubeGeometry(cube, textureWidth, textureHeight) {
    const [rawX, rawY, rawZ] = cube.origin;
    const [rawW, rawH, rawD] = cube.size;
    const inflate = Number(cube.inflate) || 0;
    const width = (rawW + inflate * 2) * PIXEL;
    const height = (rawH + inflate * 2) * PIXEL;
    const depth = (rawD + inflate * 2) * PIXEL;
    const [u, v] = cube.uv;

    const faceRects = {
        left:   [u, v + rawD, rawD, rawH],
        front:  [u + rawD, v + rawD, rawW, rawH],
        right:  [u + rawD + rawW, v + rawD, rawD, rawH],
        back:   [u + rawD + rawW + rawD, v + rawD, rawW, rawH],
        top:    [u + rawD, v, rawW, rawD],
        bottom: [u + rawD + rawW, v, rawW, rawD]
    };

    const geometry = new THREE.BoxGeometry(width, height, depth);
    for (const [faceName, rect] of Object.entries(faceRects)) {
        applyCubeFaceUV(
            geometry,
            faceName,
            rect,
            textureWidth,
            textureHeight,
            { mirror: Boolean(cube.mirror) }
        );
    }
    geometry.attributes.uv.needsUpdate = true;

    // addBox() coordinates are local to their ModelPart. Convert only the Y
    // handedness here; the PartPose pivot is applied by the parent bone group.
    const centerX = (rawX + rawW / 2) * PIXEL;
    const centerY = -(rawY + rawH / 2) * PIXEL;
    const centerZ = (rawZ + rawD / 2) * PIXEL;
    geometry.translate(centerX, centerY, centerZ);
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
            // Converting model Y-down to Three.js Y-up mirrors the coordinate
            // system. X/Z rotation signs therefore invert; Y keeps its sign.
            bone.rotation.set(-rx, ry, -rz);
            bone.userData.basePosition = bone.position.clone();
            root.add(bone);
            bones[name] = bone;
        }

        // Overlay cubes (for example sheep wool) attach to the same animated
        // bone instead of duplicating a second, unsynchronised skeleton.
        for (const cubeDefinition of boneDefinition.cubes || []) {
            const geometry = createCubeGeometry(
                cubeDefinition,
                textureInfo.textureWidth,
                textureInfo.textureHeight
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

export function createMobModel(id, options = {}) {
    const definition = getMobDefinition(id);
    if (!definition) return null;

    const root = new THREE.Group();
    root.name = `mob-${definition.id}`;
    root.userData.mobDefinition = definition;
    root.userData.bones = Object.create(null);
    root.userData.eyeHeight = definition.eyeHeight;
    root.userData.collisionBox = { ...definition.collisionBox };

    const selectedTexture = options.texture || definition.texture;
    const baseTextureInfo = {
        texture: selectedTexture,
        textureWidth: definition.textureWidth,
        textureHeight: definition.textureHeight
    };

    buildGeometryLayer(root, definition, definition.geometry, baseTextureInfo, '');

    if (definition.skinOverlay && definition.overlayGeometry?.skin) {
        buildGeometryLayer(root, definition, definition.overlayGeometry.skin, baseTextureInfo, 'skin');
    }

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
    headPitch = 0,
    grazing = false,
    aggressive = false,
    attackState = 'idle',
    attackProgress = 0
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

    if (animation.type === 'humanoid') {
        const motion = Math.min(1, Math.max(0.25, speed || 0.25));
        const armSwing = (animation.armSwing || 0.72) * motion;
        const armWave = walking ? Math.cos(time * rate) * armSwing : 0;

        if (animation.zombieArms) {
            const baseForward = aggressive ? 0.96 : 0.22;
            const walkAmount = walking ? armWave * 0.42 : 0;
            const upperBob = walking
                ? Math.sin(time * rate * 2) * 0.022
                : 0;
            let rightArm = baseForward - walkAmount;
            let leftArm = baseForward + walkAmount;
            let bodyLean = walking ? 0.035 + Math.sin(time * rate * 2) * 0.018 : 0;
            let bodyTwist = walking ? Math.sin(time * rate) * 0.055 : 0;
            let headAttackPitch = 0;

            const t = THREE.MathUtils.clamp(attackProgress, 0, 1);
            const eased = t * t * (3 - 2 * t);

            if (attackState === 'windup') {
                // Readable anticipation: shoulders pull back and the torso
                // recoils slightly before the actual hit frame.
                rightArm = THREE.MathUtils.lerp(baseForward, -0.42, eased);
                leftArm = THREE.MathUtils.lerp(baseForward, 0.34, eased);
                bodyLean = THREE.MathUtils.lerp(bodyLean, -0.08, eased);
                bodyTwist = THREE.MathUtils.lerp(bodyTwist, -0.18, eased);
                headAttackPitch = -0.08 * eased;
            }
            else if (attackState === 'strike') {
                // Fast lunge.  Both arms snap forward for a very obvious
                // attack silhouette instead of dealing invisible contact damage.
                const strikeEase = 1 - Math.pow(1 - t, 3);
                rightArm = THREE.MathUtils.lerp(-0.42, 1.62, strikeEase);
                leftArm = THREE.MathUtils.lerp(0.34, 1.42, strikeEase);
                bodyLean = THREE.MathUtils.lerp(-0.08, 0.17, strikeEase);
                bodyTwist = THREE.MathUtils.lerp(-0.18, 0.10, strikeEase);
                headAttackPitch = THREE.MathUtils.lerp(-0.08, 0.16, strikeEase);
            }
            else if (attackState === 'recover') {
                const recoverEase = 1 - Math.pow(1 - t, 2);
                rightArm = THREE.MathUtils.lerp(1.62, baseForward, recoverEase);
                leftArm = THREE.MathUtils.lerp(1.42, baseForward, recoverEase);
                bodyLean = THREE.MathUtils.lerp(0.17, 0, recoverEase);
                bodyTwist = THREE.MathUtils.lerp(0.10, 0, recoverEase);
                headAttackPitch = THREE.MathUtils.lerp(0.16, 0, recoverEase);
            }

            setX('rightArm', rightArm);
            setX('leftArm', leftArm);

            if (bones.body) {
                bones.body.rotation.x += (bodyLean - bones.body.rotation.x) * smooth;
                bones.body.rotation.y += (bodyTwist - bones.body.rotation.y) * smooth;
            }

            for (const name of ['body', 'rightArm', 'leftArm']) {
                const bone = bones[name];
                const baseY = bone?.userData?.basePosition?.y;
                if (bone && Number.isFinite(baseY)) {
                    bone.position.y += ((baseY + upperBob) - bone.position.y) * smooth;
                }
            }

            root.rotation.x += (bodyLean * 0.34 - root.rotation.x) * smooth;
            root.userData.mobHeadAttackPitch = headAttackPitch;
            root.userData.mobUpperBob = upperBob;
        }
        else {
            setX('rightArm', -armWave);
            setX('leftArm', armWave);
        }
    }

    if (bones.leftWing) bones.leftWing.rotation.z = walking ? 0.18 + Math.sin(time * rate * 1.3) * 0.16 : 0.08;
    if (bones.rightWing) bones.rightWing.rotation.z = walking ? -0.18 - Math.sin(time * rate * 1.3) * 0.16 : -0.08;

    if (bones.head) {
        const yaw = THREE.MathUtils.clamp(headYaw, -0.75, 0.75);
        const vanillaGraze = grazing && definition.id === 'sheep';
        const pitch = vanillaGraze
            ? -0.92
            : THREE.MathUtils.clamp(
                headPitch + (Number(root.userData.mobHeadAttackPitch) || 0),
                -0.55,
                0.55
            );
        bones.head.rotation.y += ((vanillaGraze ? 0 : yaw) - bones.head.rotation.y) * smooth;
        bones.head.rotation.x += (pitch - bones.head.rotation.x) * smooth;

        const baseY = bones.head.userData?.basePosition?.y;
        if (Number.isFinite(baseY)) {
            const targetY = vanillaGraze
                ? baseY - 0.24
                : baseY + (Number(root.userData.mobUpperBob) || 0);
            bones.head.position.y += (targetY - bones.head.position.y) * smooth;
        }
    }
}
