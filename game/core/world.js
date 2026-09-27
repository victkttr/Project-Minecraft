import * as THREE from 'three';

import {
    generateTerrain
} from '../world/world_generator.js';

export function createWorld(scene) {
    const geometry =
        new THREE.BoxGeometry(
            1,
            1,
            1
        );

    const material = null;

    const blocks =
        generateTerrain(
            scene,
            geometry
        );

    scene.userData.blocks =
        blocks;

    scene.userData.blockGeometry =
        geometry;

    return {
        blocks,
        geometry,
        material
    };
}
