import * as THREE from 'three';

const textureLoader = new THREE.TextureLoader();
const textureCache = new Map();
const geometryCache = new Map();

const DEFAULT_THICKNESS = 1 / 16;
const ALPHA_THRESHOLD = 8;

function configureTexture(texture) {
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
    if (!path) return null;
    if (textureCache.has(path)) return textureCache.get(path);

    const state = {
        ready: false,
        callbacks: []
    };

    const texture = textureLoader.load(
        path,
        loaded => {
            configureTexture(loaded);
            state.ready = true;
            const callbacks = state.callbacks.splice(0);
            for (const callback of callbacks) {
                try {
                    callback(loaded);
                }
                catch (error) {
                    console.warn('[GeneratedItemModel] callback failed.', error);
                }
            }
        },
        undefined,
        error => {
            console.warn(`[GeneratedItemModel] Failed to load ${path}.`, error);
            state.ready = true;
            state.callbacks.length = 0;
        }
    );

    configureTexture(texture);
    texture.userData.generatedItemLoadState = state;
    textureCache.set(path, texture);
    return texture;
}

function whenTextureReady(texture, callback) {
    if (!texture || typeof callback !== 'function') return;

    const state = texture.userData?.generatedItemLoadState;
    const image = texture.image;

    if (
        image &&
        (image.complete !== false) &&
        (image.naturalWidth || image.width)
    ) {
        callback(texture);
        return;
    }

    if (state?.ready && image) {
        callback(texture);
        return;
    }

    state?.callbacks?.push(callback);
}

function addQuad(buffers, vertices, normal, uvs) {
    const base = buffers.positions.length / 3;

    for (const vertex of vertices) {
        buffers.positions.push(vertex[0], vertex[1], vertex[2]);
        buffers.normals.push(normal[0], normal[1], normal[2]);
    }

    for (const uv of uvs) {
        buffers.uvs.push(uv[0], uv[1]);
    }

    buffers.indices.push(
        base,
        base + 1,
        base + 2,
        base,
        base + 2,
        base + 3
    );
}

function pixelOpaque(data, width, height, x, y, threshold = ALPHA_THRESHOLD) {
    if (x < 0 || x >= width || y < 0 || y >= height) return false;
    return data[(y * width + x) * 4 + 3] > threshold;
}

/**
 * Builds the same kind of thin, pixel-extruded geometry used by Minecraft's
 * generated item models: one textured front/back plane plus side faces only
 * where an opaque pixel borders transparency.
 *
 * Exported separately so the topology can be tested without WebGL/image APIs.
 */
export function buildGeneratedItemGeometryFromRgba({
    width,
    height,
    data,
    thickness = DEFAULT_THICKNESS,
    alphaThreshold = ALPHA_THRESHOLD
}) {
    const safeWidth = Math.max(1, Math.floor(width || 1));
    const safeHeight = Math.max(1, Math.floor(height || 1));
    const rgba = data || new Uint8ClampedArray(safeWidth * safeHeight * 4);
    const halfDepth = Math.max(0.001, Number(thickness) || DEFAULT_THICKNESS) / 2;

    const buffers = {
        positions: [],
        normals: [],
        uvs: [],
        indices: []
    };

    // Full front/back faces. Alpha test clips the transparent sprite pixels,
    // matching vanilla's generated-item silhouette without creating hundreds
    // of coplanar front quads.
    addQuad(
        buffers,
        [
            [-0.5, -0.5, halfDepth],
            [0.5, -0.5, halfDepth],
            [0.5, 0.5, halfDepth],
            [-0.5, 0.5, halfDepth]
        ],
        [0, 0, 1],
        [[0, 0], [1, 0], [1, 1], [0, 1]]
    );

    addQuad(
        buffers,
        [
            [0.5, -0.5, -halfDepth],
            [-0.5, -0.5, -halfDepth],
            [-0.5, 0.5, -halfDepth],
            [0.5, 0.5, -halfDepth]
        ],
        [0, 0, -1],
        [[0, 0], [1, 0], [1, 1], [0, 1]]
    );

    const isOpaque = (x, y) =>
        pixelOpaque(
            rgba,
            safeWidth,
            safeHeight,
            x,
            y,
            alphaThreshold
        );

    for (let y = 0; y < safeHeight; y++) {
        for (let x = 0; x < safeWidth; x++) {
            if (!isOpaque(x, y)) continue;

            const x0 = x / safeWidth - 0.5;
            const x1 = (x + 1) / safeWidth - 0.5;
            const yTop = 0.5 - y / safeHeight;
            const yBottom = 0.5 - (y + 1) / safeHeight;

            const u0 = x / safeWidth;
            const u1 = (x + 1) / safeWidth;
            const v0 = 1 - (y + 1) / safeHeight;
            const v1 = 1 - y / safeHeight;
            const pixelUvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

            if (!isOpaque(x - 1, y)) {
                addQuad(
                    buffers,
                    [
                        [x0, yBottom, -halfDepth],
                        [x0, yBottom, halfDepth],
                        [x0, yTop, halfDepth],
                        [x0, yTop, -halfDepth]
                    ],
                    [-1, 0, 0],
                    pixelUvs
                );
            }

            if (!isOpaque(x + 1, y)) {
                addQuad(
                    buffers,
                    [
                        [x1, yBottom, halfDepth],
                        [x1, yBottom, -halfDepth],
                        [x1, yTop, -halfDepth],
                        [x1, yTop, halfDepth]
                    ],
                    [1, 0, 0],
                    pixelUvs
                );
            }

            if (!isOpaque(x, y - 1)) {
                addQuad(
                    buffers,
                    [
                        [x0, yTop, halfDepth],
                        [x1, yTop, halfDepth],
                        [x1, yTop, -halfDepth],
                        [x0, yTop, -halfDepth]
                    ],
                    [0, 1, 0],
                    pixelUvs
                );
            }

            if (!isOpaque(x, y + 1)) {
                addQuad(
                    buffers,
                    [
                        [x0, yBottom, -halfDepth],
                        [x1, yBottom, -halfDepth],
                        [x1, yBottom, halfDepth],
                        [x0, yBottom, halfDepth]
                    ],
                    [0, -1, 0],
                    pixelUvs
                );
            }
        }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(buffers.positions, 3)
    );
    geometry.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(buffers.normals, 3)
    );
    geometry.setAttribute(
        'uv',
        new THREE.Float32BufferAttribute(buffers.uvs, 2)
    );
    geometry.setIndex(buffers.indices);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    geometry.userData.generatedItem = true;
    geometry.userData.pixelSize = [safeWidth, safeHeight];
    geometry.userData.sideQuadCount = (buffers.positions.length / 12) - 2;
    return geometry;
}

function buildFallbackGeometry(thickness = DEFAULT_THICKNESS) {
    // Cold-cache fallback must NEVER be a BoxGeometry. Mapping the full item
    // sprite on all six box faces makes swords/tools look like several crossed
    // copies until alpha extraction finishes (or forever if canvas alpha read
    // is unavailable). Render just one explicit front and back surface instead.
    const halfDepth = Math.max(0.001, Number(thickness) || DEFAULT_THICKNESS) / 2;
    const buffers = {
        positions: [],
        normals: [],
        uvs: [],
        indices: []
    };

    addQuad(
        buffers,
        [
            [-0.5, -0.5, halfDepth],
            [0.5, -0.5, halfDepth],
            [0.5, 0.5, halfDepth],
            [-0.5, 0.5, halfDepth]
        ],
        [0, 0, 1],
        [[0, 0], [1, 0], [1, 1], [0, 1]]
    );

    addQuad(
        buffers,
        [
            [0.5, -0.5, -halfDepth],
            [-0.5, -0.5, -halfDepth],
            [-0.5, 0.5, -halfDepth],
            [0.5, 0.5, -halfDepth]
        ],
        [0, 0, -1],
        [[0, 0], [1, 0], [1, 1], [0, 1]]
    );

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffers.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(buffers.normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(buffers.uvs, 2));
    geometry.setIndex(buffers.indices);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    geometry.userData.generatedItemFallback = true;
    return geometry;
}

function readImageRgba(image) {
    const width = Math.max(1, image.naturalWidth || image.videoWidth || image.width || 1);
    const height = Math.max(1, image.naturalHeight || image.videoHeight || image.height || 1);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;

    context.imageSmoothingEnabled = false;
    context.clearRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    try {
        return {
            width,
            height,
            data: context.getImageData(0, 0, width, height).data
        };
    }
    catch (error) {
        console.warn('[GeneratedItemModel] Could not read sprite alpha.', error);
        return null;
    }
}

function createMaterial(texture, firstPerson) {
    return new THREE.MeshStandardMaterial({
        map: texture,
        color: 0xffffff,

        // Generated items are CUTOUT geometry, not translucent glass. Alpha
        // testing discards transparent pixels without transparent face sorting.
        // FrontSide is important: the geometry already contains an explicit
        // front and an explicit back face. DoubleSide would render each of
        // those twice and can expose the mirrored back through the front when
        // the FPS viewmodel disables depth testing.
        transparent: false,
        alphaTest: 0.08,
        roughness: 0.82,
        metalness: 0,
        side: THREE.FrontSide,
        depthTest: !firstPerson,
        depthWrite: !firstPerson,
        toneMapped: true
    });
}

export function createGeneratedItemModel(path, {
    firstPerson = false,
    thickness = DEFAULT_THICKNESS
} = {}) {
    if (!path) return null;

    const texture = getTexture(path);
    if (!texture) return null;

    const group = new THREE.Group();
    group.name = 'minecraft-generated-item';
    group.userData.generatedItemTexture = path;

    const material = createMaterial(texture, firstPerson);
    const cacheKey = `${path}|${Number(thickness).toFixed(5)}`;
    const cached = geometryCache.get(cacheKey);

    const mesh = new THREE.Mesh(
        cached ? cached.clone() : buildFallbackGeometry(thickness),
        material
    );
    mesh.name = 'minecraft-generated-item-mesh';
    mesh.castShadow = !firstPerson;
    mesh.receiveShadow = !firstPerson;
    group.add(mesh);

    if (!cached) {
        whenTextureReady(texture, loadedTexture => {
            const imageData = readImageRgba(loadedTexture.image);
            if (!imageData || !mesh.parent || mesh.userData.disposed) return;

            let sourceGeometry = geometryCache.get(cacheKey);
            if (!sourceGeometry) {
                sourceGeometry = buildGeneratedItemGeometryFromRgba({
                    ...imageData,
                    thickness
                });
                geometryCache.set(cacheKey, sourceGeometry);
            }

            const previousGeometry = mesh.geometry;
            mesh.geometry = sourceGeometry.clone();
            previousGeometry?.dispose?.();
        });
    }

    return group;
}

export function clearGeneratedItemModelCaches() {
    for (const geometry of geometryCache.values()) {
        geometry.dispose?.();
    }
    geometryCache.clear();

    for (const texture of textureCache.values()) {
        texture.dispose?.();
    }
    textureCache.clear();
}
