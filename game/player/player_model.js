import * as THREE from 'three';

import {
    getSavedPlayerSkin,
    onPlayerSkinChanged
} from './player_skin.js';

const SKIN_WIDTH = 64;
const SKIN_HEIGHT = 64;

const PIXEL =
    1.8 / 32;

const SKIN_UV = {

    head: {
        right:  [16, 8, 8, 8],
        left:   [0, 8, 8, 8],
        top:    [8, 0, 8, 8],
        bottom: [16, 0, 8, 8],
        front:  [8, 8, 8, 8],
        back:   [24, 8, 8, 8]
    },

    headOverlay: {
        right:  [48, 8, 8, 8],
        left:   [32, 8, 8, 8],
        top:    [40, 0, 8, 8],
        bottom: [48, 0, 8, 8],
        front:  [40, 8, 8, 8],
        back:   [56, 8, 8, 8]
    },

    body: {
        right:  [28, 20, 4, 12],
        left:   [16, 20, 4, 12],
        top:    [20, 16, 8, 4],
        bottom: [28, 16, 8, 4],
        front:  [20, 20, 8, 12],
        back:   [32, 20, 8, 12]
    },

    bodyOverlay: {
        right:  [28, 36, 4, 12],
        left:   [16, 36, 4, 12],
        top:    [20, 32, 8, 4],
        bottom: [28, 32, 8, 4],
        front:  [20, 36, 8, 12],
        back:   [32, 36, 8, 12]
    },

    rightArm: {
        right:  [48, 20, 4, 12],
        left:   [40, 20, 4, 12],
        top:    [44, 16, 4, 4],
        bottom: [48, 16, 4, 4],
        front:  [44, 20, 4, 12],
        back:   [52, 20, 4, 12]
    },

    rightArmOverlay: {
        right:  [48, 36, 4, 12],
        left:   [40, 36, 4, 12],
        top:    [44, 32, 4, 4],
        bottom: [48, 32, 4, 4],
        front:  [44, 36, 4, 12],
        back:   [52, 36, 4, 12]
    },

    leftArm: {
        right:  [40, 52, 4, 12],
        left:   [32, 52, 4, 12],
        top:    [36, 48, 4, 4],
        bottom: [40, 48, 4, 4],
        front:  [36, 52, 4, 12],
        back:   [44, 52, 4, 12]
    },

    leftArmOverlay: {
        right:  [56, 52, 4, 12],
        left:   [48, 52, 4, 12],
        top:    [52, 48, 4, 4],
        bottom: [56, 48, 4, 4],
        front:  [52, 52, 4, 12],
        back:   [60, 52, 4, 12]
    },

    rightLeg: {
        right:  [8, 20, 4, 12],
        left:   [0, 20, 4, 12],
        top:    [4, 16, 4, 4],
        bottom: [8, 16, 4, 4],
        front:  [4, 20, 4, 12],
        back:   [12, 20, 4, 12]
    },

    rightLegOverlay: {
        right:  [8, 36, 4, 12],
        left:   [0, 36, 4, 12],
        top:    [4, 32, 4, 4],
        bottom: [8, 32, 4, 4],
        front:  [4, 36, 4, 12],
        back:   [12, 36, 4, 12]
    },

    leftLeg: {
        right:  [24, 52, 4, 12],
        left:   [16, 52, 4, 12],
        top:    [20, 48, 4, 4],
        bottom: [24, 48, 4, 4],
        front:  [20, 52, 4, 12],
        back:   [28, 52, 4, 12]
    },

    leftLegOverlay: {
        right:  [8, 52, 4, 12],
        left:   [0, 52, 4, 12],
        top:    [4, 48, 4, 4],
        bottom: [8, 48, 4, 4],
        front:  [4, 52, 4, 12],
        back:   [12, 52, 4, 12]
    }

};

const SLIM_ARM_UV = {

    rightArm: {
        right:  [47, 20, 4, 12],
        left:   [40, 20, 4, 12],
        top:    [44, 16, 3, 4],
        bottom: [47, 16, 3, 4],
        front:  [44, 20, 3, 12],
        back:   [51, 20, 3, 12]
    },

    rightArmOverlay: {
        right:  [47, 36, 4, 12],
        left:   [40, 36, 4, 12],
        top:    [44, 32, 3, 4],
        bottom: [47, 32, 3, 4],
        front:  [44, 36, 3, 12],
        back:   [51, 36, 3, 12]
    },

    leftArm: {
        right:  [39, 52, 4, 12],
        left:   [32, 52, 4, 12],
        top:    [36, 48, 3, 4],
        bottom: [39, 48, 3, 4],
        front:  [36, 52, 3, 12],
        back:   [43, 52, 3, 12]
    },

    leftArmOverlay: {
        right:  [55, 52, 4, 12],
        left:   [48, 52, 4, 12],
        top:    [52, 48, 3, 4],
        bottom: [55, 48, 3, 4],
        front:  [52, 52, 3, 12],
        back:   [59, 52, 3, 12]
    }

};

function getArmUV(
    side,
    overlay,
    modelType
) {

    const key =
        `${side}Arm${overlay ? 'Overlay' : ''}`;

    return modelType === 'slim'
        ? SLIM_ARM_UV[key]
        : SKIN_UV[key];

}

function createDefaultSkinCanvas() {

    const canvas =
        document.createElement(
            'canvas'
        );

    canvas.width =
        SKIN_WIDTH;

    canvas.height =
        SKIN_HEIGHT;

    const ctx =
        canvas.getContext(
            '2d'
        );

    ctx.imageSmoothingEnabled =
        false;

    ctx.clearRect(
        0,
        0,
        64,
        64
    );

    ctx.fillStyle =
        '#c88761';

    ctx.fillRect(
        0,
        0,
        32,
        16
    );

    ctx.fillStyle =
        '#30221c';

    ctx.fillRect(
        8,
        8,
        8,
        3
    );

    ctx.fillRect(
        0,
        8,
        8,
        3
    );

    ctx.fillRect(
        16,
        8,
        8,
        3
    );

    ctx.fillRect(
        24,
        8,
        8,
        3
    );

    ctx.fillStyle =
        '#ffffff';

    ctx.fillRect(
        9,
        12,
        2,
        1
    );

    ctx.fillRect(
        13,
        12,
        2,
        1
    );

    ctx.fillStyle =
        '#3977aa';

    ctx.fillRect(
        10,
        12,
        1,
        1
    );

    ctx.fillRect(
        14,
        12,
        1,
        1
    );

    ctx.fillStyle =
        '#986047';

    ctx.fillRect(
        11,
        13,
        2,
        1
    );

    ctx.fillStyle =
        '#73483b';

    ctx.fillRect(
        11,
        14,
        3,
        1
    );

    ctx.fillStyle =
        '#26aaa5';

    ctx.fillRect(
        16,
        16,
        24,
        16
    );

    ctx.fillStyle =
        '#26aaa5';

    ctx.fillRect(
        40,
        16,
        16,
        10
    );

    ctx.fillStyle =
        '#c88761';

    ctx.fillRect(
        40,
        26,
        16,
        6
    );

    ctx.fillStyle =
        '#26aaa5';

    ctx.fillRect(
        32,
        48,
        16,
        10
    );

    ctx.fillStyle =
        '#c88761';

    ctx.fillRect(
        32,
        58,
        16,
        6
    );

    ctx.fillStyle =
        '#344788';

    ctx.fillRect(
        0,
        16,
        16,
        16
    );

    ctx.fillStyle =
        '#344788';

    ctx.fillRect(
        16,
        48,
        16,
        16
    );

    return canvas;

}

function loadImage(
    source
) {

    return new Promise(
        (resolve, reject) => {

            if (
                source instanceof
                HTMLCanvasElement
            ) {

                resolve(
                    source
                );

                return;

            }

            if (
                source instanceof
                HTMLImageElement
            ) {

                resolve(
                    source
                );

                return;

            }

            const image =
                new Image();

            image.onload =
                () => {

                    resolve(
                        image
                    );

                };

            image.onerror =
                () => {

                    reject(
                        new Error(
                            'Não foi possível carregar a skin do jogador.'
                        )
                    );

                };

            image.src =
                source;

        }
    );

}

function createSkinTexture(
    image
) {

    const texture =
        new THREE.Texture(
            image
        );

    texture.flipY =
        true;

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

    texture.needsUpdate =
        true;

    return texture;

}

const FACE_INDEX = {

    right: 0,

    left: 1,

    top: 2,

    bottom: 3,

    front: 4,

    back: 5

};

function applyFaceUV(
    geometry,
    faceName,
    rectangle
) {

    const faceIndex =
        FACE_INDEX[
            faceName
        ];

    const [
        x,
        y,
        width,
        height
    ] =
        rectangle;

    const uv =
        geometry
            .attributes
            .uv;

    const offset =
        faceIndex *
        4;

    const u0 =
        x /
        SKIN_WIDTH;

    const u1 =
        (
            x +
            width
        ) /
        SKIN_WIDTH;

    const vTop =
        1 -
        (
            y /
            SKIN_HEIGHT
        );

    const vBottom =
        1 -
        (
            (
                y +
                height
            ) /
            SKIN_HEIGHT
        );

    if (
        faceName ===
        'bottom'
    ) {

        uv.setXY(
            offset,
            u1,
            vBottom
        );

        uv.setXY(
            offset + 1,
            u0,
            vBottom
        );

        uv.setXY(
            offset + 2,
            u1,
            vTop
        );

        uv.setXY(
            offset + 3,
            u0,
            vTop
        );

        return;

    }

    uv.setXY(
        offset,
        u0,
        vTop
    );

    uv.setXY(
        offset + 1,
        u1,
        vTop
    );

    uv.setXY(
        offset + 2,
        u0,
        vBottom
    );

    uv.setXY(
        offset + 3,
        u1,
        vBottom
    );

}

function applyBoxUV(
    geometry,
    uvMap
) {

    for (
        const faceName
        of Object.keys(
            FACE_INDEX
        )
    ) {

        const rectangle =
            uvMap[
                faceName
            ];

        if (
            !rectangle
        ) {

            continue;

        }

        applyFaceUV(
            geometry,
            faceName,
            rectangle
        );

    }

    geometry
        .attributes
        .uv
        .needsUpdate =
        true;

}

function createPartGeometry(
    widthPixels,
    heightPixels,
    depthPixels,
    uvMap,
    inflatePixels = 0
) {

    const width =
        (
            widthPixels +
            inflatePixels *
                2
        ) *
        PIXEL;

    const height =
        (
            heightPixels +
            inflatePixels *
                2
        ) *
        PIXEL;

    const depth =
        (
            depthPixels +
            inflatePixels *
                2
        ) *
        PIXEL;

    const geometry =
        new THREE.BoxGeometry(
            width,
            height,
            depth
        );

    applyBoxUV(
        geometry,
        uvMap
    );

    return geometry;

}

function createSkinMaterial(
    texture,
    overlay = false
) {

    return new THREE.MeshStandardMaterial({

        map:
            texture,

        transparent:
            overlay,

        alphaTest:
            overlay
                ? 0.05
                : 0,

        roughness:
            1,

        metalness:
            0

    });

}

function createBodyPart({

    name,

    width,

    height,

    depth,

    uv,

    overlayUV,

    texture,

    meshY = 0,

    overlayInflate = 0.25,

    castShadow = true,

    receiveShadow = true

}) {

    const group =
        new THREE.Group();

    group.name =
        name;

    const baseGeometry =
        createPartGeometry(
            width,
            height,
            depth,
            uv
        );

    const baseMaterial =
        createSkinMaterial(
            texture,
            false
        );

    const baseMesh =
        new THREE.Mesh(
            baseGeometry,
            baseMaterial
        );

    baseMesh.name =
        `${name}-base`;

    baseMesh.position.y =
        meshY;

    baseMesh.castShadow =
        castShadow;

    baseMesh.receiveShadow =
        receiveShadow;

    group.add(
        baseMesh
    );

    let overlayMesh =
        null;

    if (
        overlayUV
    ) {

        const overlayGeometry =
            createPartGeometry(
                width,
                height,
                depth,
                overlayUV,
                overlayInflate
            );

        const overlayMaterial =
            createSkinMaterial(
                texture,
                true
            );

        overlayMesh =
            new THREE.Mesh(
                overlayGeometry,
                overlayMaterial
            );

        overlayMesh.name =
            `${name}-overlay`;

        overlayMesh.position.y =
            meshY;

        overlayMesh.castShadow =
            castShadow;

        overlayMesh.receiveShadow =
            receiveShadow;

        overlayMesh.renderOrder =
            1;

        group.add(
            overlayMesh
        );

    }

    group.userData.baseMesh =
        baseMesh;

    group.userData.overlayMesh =
        overlayMesh;

    return group;

}

function detectSkinModelType(
    image
) {

    try {

        const canvas =
            document.createElement(
                'canvas'
            );

        canvas.width =
            64;

        canvas.height =
            64;

        const ctx =
            canvas.getContext(
                '2d',
                {
                    willReadFrequently:
                        true
                }
            );

        if (
            !ctx
        ) {

            return 'classic';

        }

        ctx.imageSmoothingEnabled =
            false;

        ctx.clearRect(
            0,
            0,
            64,
            64
        );

        ctx.drawImage(
            image,
            0,
            0,
            64,
            64
        );

        const probes = [

            [54, 20],

            [55, 20],

            [54, 24],

            [55, 24],

            [54, 31],

            [55, 31]

        ];

        let opaquePixels =
            0;

        for (
            const [
                x,
                y
            ] of probes
        ) {

            const alpha =
                ctx.getImageData(
                    x,
                    y,
                    1,
                    1
                )
                    .data[3];

            if (
                alpha >
                0
            ) {

                opaquePixels++;

            }

        }

        return opaquePixels ===
            0
                ? 'slim'
                : 'classic';

    }
    catch (error) {

        console.warn(
            '[PlayerModel] Não foi possível detectar classic/slim.',
            error
        );

        return 'classic';

    }

}

function buildPlayerModel(
    texture,
    options
) {

    const root =
        new THREE.Group();

    root.name =
        options.name ||
        'minecraft-player-model';

    const rig =
        new THREE.Group();

    rig.name =
        'player-rig';

    root.add(
        rig
    );

    const headHeight =
        8 *
        PIXEL;

    const torsoHeight =
        12 *
        PIXEL;

    const legHeight =
        12 *
        PIXEL;

    const torsoWidth =
        8 *
        PIXEL;

    const modelType =
        options.modelType ===
        'slim'
            ? 'slim'
            : 'classic';

    const armPixels =
        modelType ===
        'slim'
            ? 3
            : 4;

    const armWidth =
        armPixels *
        PIXEL;

    const legWidth =
        4 *
        PIXEL;

    const hipY =
        legHeight;

    const shoulderY =
        legHeight +
        torsoHeight;

    const body =
        createBodyPart({

            name:
                'body',

            width:
                8,

            height:
                12,

            depth:
                4,

            uv:
                SKIN_UV.body,

            overlayUV:
                SKIN_UV.bodyOverlay,

            texture,

            meshY:
                torsoHeight /
                2,

            castShadow:
                options.castShadow,

            receiveShadow:
                options.receiveShadow

        });

    body.position.y =
        hipY;

    rig.add(
        body
    );

    const head =
        createBodyPart({

            name:
                'head',

            width:
                8,

            height:
                8,

            depth:
                8,

            uv:
                SKIN_UV.head,

            overlayUV:
                SKIN_UV.headOverlay,

            texture,

            meshY:
                headHeight /
                2,

            overlayInflate:
                0.5,

            castShadow:
                options.castShadow,

            receiveShadow:
                options.receiveShadow

        });

    head.position.y =
        shoulderY;

    rig.add(
        head
    );

    const rightArm =
        createBodyPart({

            name:
                'right-arm',

            width:
                armPixels,

            height:
                12,

            depth:
                4,

            uv:
                getArmUV(
                    'right',
                    false,
                    modelType
                ),

            overlayUV:
                getArmUV(
                    'right',
                    true,
                    modelType
                ),

            texture,

            meshY:
                -torsoHeight /
                2,

            castShadow:
                options.castShadow,

            receiveShadow:
                options.receiveShadow

        });

    rightArm.position.set(

        -(
            torsoWidth /
                2 +
            armWidth /
                2
        ),

        shoulderY,

        0

    );

    rig.add(
        rightArm
    );

    const leftArm =
        createBodyPart({

            name:
                'left-arm',

            width:
                armPixels,

            height:
                12,

            depth:
                4,

            uv:
                getArmUV(
                    'left',
                    false,
                    modelType
                ),

            overlayUV:
                getArmUV(
                    'left',
                    true,
                    modelType
                ),

            texture,

            meshY:
                -torsoHeight /
                2,

            castShadow:
                options.castShadow,

            receiveShadow:
                options.receiveShadow

        });

    leftArm.position.set(

        torsoWidth /
            2 +
        armWidth /
            2,

        shoulderY,

        0

    );

    rig.add(
        leftArm
    );

    const rightLeg =
        createBodyPart({

            name:
                'right-leg',

            width:
                4,

            height:
                12,

            depth:
                4,

            uv:
                SKIN_UV.rightLeg,

            overlayUV:
                SKIN_UV.rightLegOverlay,

            texture,

            meshY:
                -legHeight /
                2,

            castShadow:
                options.castShadow,

            receiveShadow:
                options.receiveShadow

        });

    rightLeg.position.set(

        -legWidth /
            2,

        hipY,

        0

    );

    rig.add(
        rightLeg
    );

    const leftLeg =
        createBodyPart({

            name:
                'left-leg',

            width:
                4,

            height:
                12,

            depth:
                4,

            uv:
                SKIN_UV.leftLeg,

            overlayUV:
                SKIN_UV.leftLegOverlay,

            texture,

            meshY:
                -legHeight /
                2,

            castShadow:
                options.castShadow,

            receiveShadow:
                options.receiveShadow

        });

    leftLeg.position.set(

        legWidth /
            2,

        hipY,

        0

    );

    rig.add(
        leftLeg
    );

    root.userData
        .isMinecraftPlayerModel =
        true;

    root.userData.rig =
        rig;

    root.userData.parts = {

        head,

        body,

        rightArm,

        leftArm,

        rightLeg,

        leftLeg

    };

    root.userData.skinModelType =
        modelType;

    root.userData.isSlim =
        modelType ===
        'slim';

    root.userData.skinTexture =
        texture;

    root.userData.animationTime =
        0;

    root.userData.skinUnsubscribe =
        null;

    root.scale.setScalar(
        options.scale
    );

    return root;

}

export async function createPlayerModel(
    options = {}
) {

    const settings = {

        skin:
            options.skin ??
            getSavedPlayerSkin(),

        scale:
            Number.isFinite(
                options.scale
            )
                ? options.scale
                : 1,

        name:
            options.name ||
            'minecraft-player-model',

        castShadow:
            options.castShadow !==
            false,

        receiveShadow:
            options.receiveShadow !==
            false,

        watchSkinChanges:
            options.watchSkinChanges !==
            false

    };

    let image;

    try {

        if (
            settings.skin
        ) {

            image =
                await loadImage(
                    settings.skin
                );

        }
        else {

            image =
                createDefaultSkinCanvas();

        }

    }
    catch (error) {

        console.warn(
            '[PlayerModel] Skin não pôde ser carregada. Usando skin padrão.',
            error
        );

        image =
            createDefaultSkinCanvas();

    }

    const modelType =
        options.modelType ===
            'slim' ||
        options.modelType ===
            'classic'
            ? options.modelType
            : detectSkinModelType(
                image
            );

    settings.modelType =
        modelType;

    const texture =
        createSkinTexture(
            image
        );

    const model =
        buildPlayerModel(
            texture,
            settings
        );

    // Keep third-person / remote characters readable in deep shadow without
    // making them self-lit.  The tiny texture-coloured emissive floor behaves
    // like bounced environmental light: real sun/torch lighting and cast
    // shadows still dominate, but the skin no longer collapses to pure black.
    const visibilityFill =
        THREE.MathUtils.clamp(
            Number(
                options.visibilityFill ??
                (
                    settings.castShadow &&
                    settings.receiveShadow
                        ? 0.038
                        : 0
                )
            ) || 0,
            0,
            0.12
        );

    if (
        visibilityFill > 0
    ) {
        model.traverse(
            object => {
                if (!object.isMesh) {
                    return;
                }

                const materials =
                    Array.isArray(object.material)
                        ? object.material
                        : [object.material];

                for (const material of materials) {
                    if (
                        !material?.isMeshStandardMaterial ||
                        !material.map
                    ) {
                        continue;
                    }

                    material.emissive.set(
                        0xffffff
                    );
                    material.emissiveMap =
                        material.map;
                    material.emissiveIntensity =
                        visibilityFill;
                    material.needsUpdate =
                        true;
                }
            }
        );
    }

    if (
        settings.watchSkinChanges
    ) {

        model.userData.skinUnsubscribe =
            onPlayerSkinChanged(
                async skin => {

                    await setPlayerModelSkin(
                        model,
                        skin
                    );

                }
            );

    }

    return model;

}

function getModelMeshes(
    model
) {

    const meshes =
        [];

    model.traverse(
        object => {

            if (
                object.isMesh
            ) {

                meshes.push(
                    object
                );

            }

        }
    );

    return meshes;

}

function applyPlayerModelType(
    model,
    modelType
) {

    const parts =
        model?.userData
            ?.parts;

    if (
        !parts
    ) {

        return;

    }

    const slim =
        modelType ===
        'slim';

    const armPixels =
        slim
            ? 3
            : 4;

    const armWidth =
        armPixels *
        PIXEL;

    const torsoWidth =
        8 *
        PIXEL;

    const definitions = [

        {

            group:
                parts.rightArm,

            side:
                'right',

            x:
                -(
                    torsoWidth /
                        2 +
                    armWidth /
                        2
                )

        },

        {

            group:
                parts.leftArm,

            side:
                'left',

            x:
                torsoWidth /
                    2 +
                armWidth /
                    2

        }

    ];

    for (
        const definition
        of definitions
    ) {

        const group =
            definition.group;

        if (
            !group
        ) {

            continue;

        }

        const baseMesh =
            group.userData
                ?.baseMesh;

        const overlayMesh =
            group.userData
                ?.overlayMesh;

        if (
            baseMesh
        ) {

            const oldGeometry =
                baseMesh.geometry;

            baseMesh.geometry =
                createPartGeometry(

                    armPixels,

                    12,

                    4,

                    getArmUV(
                        definition.side,
                        false,
                        modelType
                    )

                );

            oldGeometry
                ?.dispose();

        }

        if (
            overlayMesh
        ) {

            const oldGeometry =
                overlayMesh.geometry;

            overlayMesh.geometry =
                createPartGeometry(

                    armPixels,

                    12,

                    4,

                    getArmUV(
                        definition.side,
                        true,
                        modelType
                    ),

                    0.25

                );

            oldGeometry
                ?.dispose();

        }

        group.position.x =
            definition.x;

    }

    model.userData.skinModelType =
        modelType;

    model.userData.isSlim =
        slim;

}

export async function setPlayerModelSkin(
    model,
    skinSource
) {

    if (
        !model?.userData
            ?.isMinecraftPlayerModel
    ) {

        return false;

    }

    let image;

    try {

        if (
            skinSource
        ) {

            image =
                await loadImage(
                    skinSource
                );

        }
        else {

            image =
                createDefaultSkinCanvas();

        }

    }
    catch (error) {

        console.error(
            '[PlayerModel] Erro ao aplicar skin:',
            error
        );

        return false;

    }

    const newModelType =
        detectSkinModelType(
            image
        );

    if (
        newModelType !==
        model.userData
            .skinModelType
    ) {

        applyPlayerModelType(
            model,
            newModelType
        );

    }

    const newTexture =
        createSkinTexture(
            image
        );

    const oldTexture =
        model.userData
            .skinTexture;

    const meshes =
        getModelMeshes(
            model
        );

    for (
        const mesh
        of meshes
    ) {

        const material =
            mesh.material;

        if (
            !material
        ) {

            continue;

        }

        material.map =
            newTexture;

        if (
            material.emissiveMap
        ) {
            material.emissiveMap =
                newTexture;
        }

        material.needsUpdate =
            true;

    }

    model.userData.skinTexture =
        newTexture;

    if (
        oldTexture &&
        oldTexture !==
            newTexture
    ) {

        oldTexture.dispose();

    }

    return true;

}

export function resetPlayerModelPose(
    model
) {

    const parts =
        model?.userData
            ?.parts;

    const rig =
        model?.userData
            ?.rig;

    if (
        !parts ||
        !rig
    ) {

        return;

    }

    rig.position.set(
        0,
        0,
        0
    );

    rig.rotation.set(
        0,
        0,
        0
    );

    for (
        const part
        of Object.values(
            parts
        )
    ) {

        part.rotation.set(
            0,
            0,
            0
        );

    }

}

export function updatePlayerModel(
    model,
    state = {}
) {

    if (
        !model?.userData
            ?.isMinecraftPlayerModel
    ) {

        return;

    }

    const parts =
        model.userData.parts;

    const rig =
        model.userData.rig;

    if (
        !parts ||
        !rig
    ) {

        return;

    }

    const delta =
        Math.min(
            Number(
                state.delta
            ) ||
            0,
            0.05
        );

    model.userData
        .animationTime +=
        delta;

    const time =
        Number.isFinite(
            state.time
        )
            ? state.time
            : model.userData
                .animationTime;

    const moving =
        Boolean(
            state.moving
        );

    const sprinting =
        Boolean(
            state.sprinting
        );

    const crouching =
        Boolean(
            state.crouching
        );

    const grounded =
        state.grounded !==
        false;

    const lookPitch =
        THREE.MathUtils.clamp(

            Number(
                state.lookPitch
            ) ||
            0,

            -0.75,

            0.75

        );

    const lookYaw =
        THREE.MathUtils.clamp(

            Number(
                state.lookYaw
            ) ||
            0,

            -0.8,

            0.8

        );

    parts.head.rotation.x =
        lookPitch;

    parts.head.rotation.y =
        lookYaw;

    let walkAmount =
        0;

    if (
        moving
    ) {

        const speed =
            sprinting
                ? 12
                : 8;

        const amplitude =
            sprinting
                ? 0.95
                : 0.72;

        walkAmount =
            Math.sin(
                time *
                speed
            ) *
            amplitude;

    }

    parts.rightArm.rotation.x =
        walkAmount;

    parts.leftArm.rotation.x =
        -walkAmount;

    parts.rightLeg.rotation.x =
        -walkAmount;

    parts.leftLeg.rotation.x =
        walkAmount;

    if (
        !moving &&
        grounded
    ) {

        const idle =
            Math.sin(
                time *
                1.7
            );

        parts.rightArm.rotation.z =
            0.025 +
            idle *
            0.012;

        parts.leftArm.rotation.z =
            -0.025 -
            idle *
            0.012;

        rig.position.y =
            idle *
            0.008;

    }
    else {

        parts.rightArm.rotation.z =
            0;

        parts.leftArm.rotation.z =
            0;

    }

    if (
        crouching
    ) {

        rig.position.y =
            -0.17;

        parts.body.rotation.x =
            0.15;

        parts.head.rotation.x +=
            -0.05;

        parts.rightLeg.rotation.x +=
            -0.12;

        parts.leftLeg.rotation.x +=
            -0.12;

        parts.rightArm.rotation.x +=
            0.12;

        parts.leftArm.rotation.x +=
            0.12;

    }
    else {

        parts.body.rotation.x =
            0;

    }

    if (
        !grounded
    ) {

        const velocityY =
            Number(
                state.velocityY
            ) ||
            0;

        if (
            velocityY >=
            0
        ) {

            parts.rightArm.rotation.x =
                -0.45;

            parts.leftArm.rotation.x =
                -0.45;

            parts.rightLeg.rotation.x =
                0.18;

            parts.leftLeg.rotation.x =
                0.18;

        }
        else {

            parts.rightArm.rotation.x =
                0.22;

            parts.leftArm.rotation.x =
                0.22;

            parts.rightLeg.rotation.x =
                -0.12;

            parts.leftLeg.rotation.x =
                -0.12;

        }

    }

}

export function getPlayerModelParts(
    model
) {

    return (
        model?.userData
            ?.parts ||
        null
    );

}

export function setPlayerModelVisible(
    model,
    visible
) {

    if (
        model
    ) {

        model.visible =
            Boolean(
                visible
            );

    }

}

export function setPlayerModelHeadVisible(
    model,
    visible
) {

    const head =
        model?.userData
            ?.parts
            ?.head;

    if (
        head
    ) {

        head.visible =
            Boolean(
                visible
            );

    }

}

export function setPlayerModelDamageTint(
    model,
    active = true
) {
    if (!model) {
        return;
    }

    model.traverse(
        object => {
            if (!object?.isMesh || !object.material) {
                return;
            }

            const materials =
                Array.isArray(object.material)
                    ? object.material
                    : [object.material];

            for (const material of materials) {
                if (!material?.color) {
                    continue;
                }

                if (!material.userData.pmDamageBaseColor) {
                    material.userData.pmDamageBaseColor =
                        material.color.clone();
                }

                if (active) {
                    material.color.copy(
                        material.userData.pmDamageBaseColor
                    );
                    material.color.multiply(
                        new THREE.Color(1.0, 0.30, 0.30)
                    );
                }
                else {
                    material.color.copy(
                        material.userData.pmDamageBaseColor
                    );
                }

                material.needsUpdate = true;
            }
        }
    );
}

export function disposePlayerModel(
    model
) {

    if (
        !model
    ) {

        return;

    }

    if (
        typeof model.userData
            ?.skinUnsubscribe ===
        'function'
    ) {

        model.userData
            .skinUnsubscribe();

    }

    const geometries =
        new Set();

    const materials =
        new Set();

    model.traverse(
        object => {

            if (
                !object.isMesh
            ) {

                return;

            }

            if (
                object.geometry
            ) {

                geometries.add(
                    object.geometry
                );

            }

            if (
                Array.isArray(
                    object.material
                )
            ) {

                for (
                    const material
                    of object.material
                ) {

                    materials.add(
                        material
                    );

                }

            }
            else if (
                object.material
            ) {

                materials.add(
                    object.material
                );

            }

        }
    );

    for (
        const geometry
        of geometries
    ) {

        geometry.dispose();

    }

    for (
        const material
        of materials
    ) {

        material.dispose();

    }

    model.userData
        ?.skinTexture
        ?.dispose();

    model.parent
        ?.remove(
            model
        );

}
