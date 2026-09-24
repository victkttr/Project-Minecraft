import * as THREE from 'three';

import { isBlockOccluding } from '../blocks/block_properties.js';
import { getFluidDefinitionForBlockType } from './fluid_definition.js';
import { getFluidStateFromBlock, getFluidSurfaceHeight } from './fluid_state.js';

const EPSILON = 0.0015;

function key(x, y, z) {
    return `${x},${y},${z}`;
}

function getFluidCell(blockMap, fluidId, x, y, z) {
    const block = blockMap.get(key(x, y, z));
    if (!block) return null;
    const definition = getFluidDefinitionForBlockType(block.userData?.blockType);
    if (!definition || definition.id !== fluidId) return null;
    return { block, state: getFluidStateFromBlock(block), definition };
}

function getCellHeight(blockMap, fluidId, x, y, z) {
    const cell = getFluidCell(blockMap, fluidId, x, y, z);
    if (!cell?.state) return 0;
    if (getFluidCell(blockMap, fluidId, x, y + 1, z)) return 1;
    return getFluidSurfaceHeight(cell.state);
}

function getCornerHeight(blockMap, fluidId, x, y, z, sx, sz) {
    const offsets = [
        [0, 0],
        [sx, 0],
        [0, sz],
        [sx, sz]
    ];

    let sum = 0;
    let weight = 0;

    for (const [dx, dz] of offsets) {
        const cell = getFluidCell(blockMap, fluidId, x + dx, y, z + dz);
        if (!cell?.state) continue;

        if (getFluidCell(blockMap, fluidId, x + dx, y + 1, z + dz)) {
            return 1;
        }

        const height = getFluidSurfaceHeight(cell.state);
        // Sources/falling columns dominate the average, closely matching the
        // flat surfaces vanilla produces beside full fluid cells.
        const localWeight = height >= 8 / 9 ? 4 : 1;
        sum += height * localWeight;
        weight += localWeight;
    }

    return weight > 0
        ? sum / weight
        : getCellHeight(blockMap, fluidId, x, y, z);
}

function configureFluidMaterial(material, fluidId) {
    if (!material) return;
    material.side = THREE.DoubleSide;
    material.depthWrite = fluidId !== 'water';
    material.needsUpdate = true;
}

function addVertex(target, x, y, z, u, v) {
    target.positions.push(x, y, z);
    target.uvs.push(u, v);
    return target.positions.length / 3 - 1;
}

function addQuad(target, points, uv = [[0, 0], [1, 0], [1, 1], [0, 1]], side = false) {
    const base = target.positions.length / 3;
    for (let i = 0; i < 4; i++) {
        addVertex(target, ...points[i], ...uv[i]);
    }
    const destination = side ? target.sideIndices : target.topIndices;
    destination.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function addTopFace(target, x, y, z, heights) {
    const baseY = y - 0.5 + EPSILON;
    const [nw, ne, se, sw] = heights;
    addQuad(target, [
        [x - 0.5, baseY + nw, z - 0.5],
        [x + 0.5, baseY + ne, z - 0.5],
        [x + 0.5, baseY + se, z + 0.5],
        [x - 0.5, baseY + sw, z + 0.5]
    ], [
        [0, 1], [1, 1], [1, 0], [0, 0]
    ]);
}

function addSideFace(target, direction, x, y, z, currentEdge, neighborEdge) {
    const bottom = y - 0.5;
    const [a, b] = currentEdge;
    const [na, nb] = neighborEdge;

    if (Math.max(a - na, b - nb) <= 0.001) return;

    let points;
    if (direction === 'north') {
        points = [
            [x + 0.5, bottom + nb, z - 0.5 - EPSILON],
            [x - 0.5, bottom + na, z - 0.5 - EPSILON],
            [x - 0.5, bottom + a, z - 0.5 - EPSILON],
            [x + 0.5, bottom + b, z - 0.5 - EPSILON]
        ];
    }
    else if (direction === 'south') {
        points = [
            [x - 0.5, bottom + na, z + 0.5 + EPSILON],
            [x + 0.5, bottom + nb, z + 0.5 + EPSILON],
            [x + 0.5, bottom + b, z + 0.5 + EPSILON],
            [x - 0.5, bottom + a, z + 0.5 + EPSILON]
        ];
    }
    else if (direction === 'west') {
        points = [
            [x - 0.5 - EPSILON, bottom + nb, z + 0.5],
            [x - 0.5 - EPSILON, bottom + na, z - 0.5],
            [x - 0.5 - EPSILON, bottom + a, z - 0.5],
            [x - 0.5 - EPSILON, bottom + b, z + 0.5]
        ];
    }
    else {
        points = [
            [x + 0.5 + EPSILON, bottom + na, z - 0.5],
            [x + 0.5 + EPSILON, bottom + nb, z + 0.5],
            [x + 0.5 + EPSILON, bottom + b, z + 0.5],
            [x + 0.5 + EPSILON, bottom + a, z - 0.5]
        ];
    }

    addQuad(target, points, [
        [0, 0], [1, 0], [1, 1], [0, 1]
    ], true);
}

function neighborEdgeHeights(blockMap, fluidId, x, y, z, direction) {
    const neighbor = direction === 'north'
        ? [x, y, z - 1]
        : direction === 'south'
            ? [x, y, z + 1]
            : direction === 'west'
                ? [x - 1, y, z]
                : [x + 1, y, z];

    const [nx, ny, nz] = neighbor;
    const neighborBlock = blockMap.get(key(nx, ny, nz));
    const neighborFluid = getFluidCell(blockMap, fluidId, nx, ny, nz);

    if (!neighborFluid && neighborBlock && isBlockOccluding(neighborBlock.userData?.blockType)) {
        return null;
    }

    if (!neighborFluid) return [0, 0];

    if (direction === 'north') {
        return [
            getCornerHeight(blockMap, fluidId, nx, ny, nz, -1, 1),
            getCornerHeight(blockMap, fluidId, nx, ny, nz, 1, 1)
        ];
    }
    if (direction === 'south') {
        return [
            getCornerHeight(blockMap, fluidId, nx, ny, nz, -1, -1),
            getCornerHeight(blockMap, fluidId, nx, ny, nz, 1, -1)
        ];
    }
    if (direction === 'west') {
        return [
            getCornerHeight(blockMap, fluidId, nx, ny, nz, 1, -1),
            getCornerHeight(blockMap, fluidId, nx, ny, nz, 1, 1)
        ];
    }
    return [
        getCornerHeight(blockMap, fluidId, nx, ny, nz, -1, -1),
        getCornerHeight(blockMap, fluidId, nx, ny, nz, -1, 1)
    ];
}

export function createFluidChunkMesh({
    blockMap,
    entries,
    blockType,
    originX = 0,
    originZ = 0,
    topMaterial,
    sideMaterial
} = {}) {
    const definition = getFluidDefinitionForBlockType(blockType);
    if (!definition || !entries?.length) return null;

    configureFluidMaterial(topMaterial, definition.id);
    configureFluidMaterial(sideMaterial, definition.id);

    const target = {
        positions: [],
        uvs: [],
        topIndices: [],
        sideIndices: []
    };

    const instanceKeys = [];

    for (const { key: blockKey, block } of entries) {
        const x = block.position.x;
        const y = block.position.y;
        const z = block.position.z;
        instanceKeys.push(blockKey);

        const nw = getCornerHeight(blockMap, definition.id, x, y, z, -1, -1);
        const ne = getCornerHeight(blockMap, definition.id, x, y, z, 1, -1);
        const se = getCornerHeight(blockMap, definition.id, x, y, z, 1, 1);
        const sw = getCornerHeight(blockMap, definition.id, x, y, z, -1, 1);

        if (!getFluidCell(blockMap, definition.id, x, y + 1, z)) {
            addTopFace(target, x - originX, y, z - originZ, [nw, ne, se, sw]);
        }

        const directions = [
            ['north', [nw, ne]],
            ['south', [sw, se]],
            ['west', [nw, sw]],
            ['east', [ne, se]]
        ];

        for (const [direction, currentEdge] of directions) {
            const neighborEdge = neighborEdgeHeights(blockMap, definition.id, x, y, z, direction);
            if (!neighborEdge) continue;
            addSideFace(
                target,
                direction,
                x - originX,
                y,
                z - originZ,
                currentEdge,
                neighborEdge
            );
        }
    }

    if (target.positions.length === 0) return null;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(target.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(target.uvs, 2));

    const indices = [...target.topIndices, ...target.sideIndices];
    geometry.setIndex(indices);
    if (target.topIndices.length) geometry.addGroup(0, target.topIndices.length, 0);
    if (target.sideIndices.length) geometry.addGroup(target.topIndices.length, target.sideIndices.length, 1);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const mesh = new THREE.Mesh(geometry, [topMaterial, sideMaterial]);
    mesh.name = `fluid-${definition.id}-${blockType}`;
    mesh.renderOrder = definition.id === 'water' ? 11 : 9;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.userData.blockType = blockType;
    mesh.userData.instanceKeys = instanceKeys;
    mesh.userData.isFluidRenderMesh = true;
    return mesh;
}
