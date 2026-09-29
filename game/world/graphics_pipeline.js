import * as THREE from 'three';

import {
    EffectComposer
} from 'three/addons/postprocessing/EffectComposer.js';

import {
    RenderPass
} from 'three/addons/postprocessing/RenderPass.js';

import {
    GTAOPass
} from 'three/addons/postprocessing/GTAOPass.js';

import {
    UnrealBloomPass
} from 'three/addons/postprocessing/UnrealBloomPass.js';

import {
    OutputPass
} from 'three/addons/postprocessing/OutputPass.js';

import {
    SMAAPass
} from 'three/addons/postprocessing/SMAAPass.js';

function normalizeAntiAliasing(
    value
) {
    if (value === false || value == null) {
        return 'Off';
    }

    if (value === true) {
        return '4x';
    }

    const normalized =
        String(value)
            .trim()
            .toLowerCase();

    if (
        normalized === 'off' ||
        normalized === '0' ||
        normalized === 'disabled'
    ) {
        return 'Off';
    }

    if (normalized === '2x') return '2x';
    if (normalized === '8x') return '8x';
    if (normalized === '16x') return '16x';

    return '4x';
}

function getRequestedAASamples(
    value
) {
    const level =
        normalizeAntiAliasing(
            value
        );

    if (level === 'Off') return 0;
    return Number.parseInt(level, 10) || 4;
}

function normalizeMode(
    mode
) {
    const value =
        String(
            mode || 'Fancy'
        ).toLowerCase();

    if (
        value === 'fast'
    ) {
        return 'Fast';
    }

    if (
        value === 'cinematic'
    ) {
        return 'Cinematic';
    }

    return 'Fancy';
}

function getQualityProfile(
    mode
) {
    const normalized =
        normalizeMode(
            mode
        );

    if (
        normalized === 'Fast'
    ) {
        return {
            mode:
                normalized,
            enabled:
                false,
            gtao:
                false,
            bloom:
                false,
            smaa:
                false,
            gtaoBlend:
                0,
            gtaoSamples:
                4,
            gtaoRadius:
                0.2,
            gtaoScale:
                0.6,
            denoiseSamples:
                4,
            bloomStrength:
                0,
            bloomRadius:
                0,
            bloomThreshold:
                1.3
        };
    }

    if (
        normalized === 'Cinematic'
    ) {
        return {
            mode:
                normalized,
            enabled:
                true,
            gtao:
                true,
            bloom:
                true,
            smaa:
                true,
            gtaoBlend:
                0.52,
            gtaoSamples:
                10,
            gtaoRadius:
                0.37,
            gtaoScale:
                0.92,
            denoiseSamples:
                10,
            bloomStrength:
                0.075,
            bloomRadius:
                0.24,
            bloomThreshold:
                1.16
        };
    }

    return {
        mode:
            normalized,
        enabled:
            true,
        gtao:
            true,
        bloom:
            true,
        smaa:
            true,
        gtaoBlend:
            0.36,
        gtaoSamples:
            6,
        gtaoRadius:
            0.31,
        gtaoScale:
            0.78,
        denoiseSamples:
            6,
        bloomStrength:
            0.045,
        bloomRadius:
            0.18,
        bloomThreshold:
            1.22
    };
}

export function createGraphicsPipeline({
    renderer,
    scene,
    camera
}) {
    if (
        !renderer ||
        !scene ||
        !camera
    ) {
        throw new Error(
            'createGraphicsPipeline requires renderer, scene and camera.'
        );
    }

    const width =
        Math.max(
            1,
            window.innerWidth || 1
        );

    const height =
        Math.max(
            1,
            window.innerHeight || 1
        );

    const composer =
        new EffectComposer(
            renderer
        );

    const renderPass =
        new RenderPass(
            scene,
            camera
        );

    const gtaoPass =
        new GTAOPass(
            scene,
            camera,
            width,
            height
        );

    const bloomPass =
        new UnrealBloomPass(
            new THREE.Vector2(
                width,
                height
            ),
            0.045,
            0.18,
            1.22
        );

    const outputPass =
        new OutputPass();

    const smaaPass =
        new SMAAPass();

    composer.addPass(
        renderPass
    );

    composer.addPass(
        gtaoPass
    );

    composer.addPass(
        bloomPass
    );

    composer.addPass(
        outputPass
    );

    composer.addPass(
        smaaPass
    );

    let quality =
        getQualityProfile(
            'Fancy'
        );

    let postProcessingReady =
        true;

    let featureOptions = {
        ambientOcclusion:
            true,
        bloom:
            true,
        antiAliasing:
            'Off'
    };

    function updateMultisampling() {
        const requestedSamples =
            getRequestedAASamples(
                featureOptions
                    .antiAliasing
            );

        const maxSamples =
            Math.max(
                0,
                Number(
                    renderer.capabilities
                        ?.maxSamples
                ) || 0
            );

        const safeSamples =
            requestedSamples > 0
                ? Math.min(
                    requestedSamples,
                    maxSamples || requestedSamples
                )
                : 0;

        if (composer.renderTarget1) {
            composer.renderTarget1.samples =
                safeSamples;
        }

        if (composer.renderTarget2) {
            composer.renderTarget2.samples =
                safeSamples;
        }
    }

    function refreshPassState() {
        const aaLevel =
            normalizeAntiAliasing(
                featureOptions
                    .antiAliasing
            );

        const antiAliasingActive =
            aaLevel !== 'Off';

        const active =
            Boolean(
                quality.enabled ||
                antiAliasingActive
            );

        gtaoPass.enabled =
            Boolean(
                active &&
                quality.gtao &&
                featureOptions
                    .ambientOcclusion
            );

        bloomPass.enabled =
            Boolean(
                active &&
                quality.bloom &&
                featureOptions.bloom
            );

        outputPass.enabled =
            active;

        smaaPass.enabled =
            Boolean(
                active &&
                antiAliasingActive
            );

        updateMultisampling();
    }

    function setFeatures(
        options = {}
    ) {
        featureOptions = {
            ...featureOptions,
            ...options
        };

        featureOptions.antiAliasing =
            normalizeAntiAliasing(
                featureOptions
                    .antiAliasing
            );

        refreshPassState();

        return {
            ...featureOptions
        };
    }

    function applyQuality(
        mode
    ) {
        quality =
            getQualityProfile(
                mode
            );

        gtaoPass.output =
            GTAOPass.OUTPUT.Default;

        gtaoPass.blendIntensity =
            quality.gtaoBlend;

        gtaoPass.updateGtaoMaterial({
            radius:
                quality.gtaoRadius,
            distanceExponent:
                1.1,
            thickness:
                0.82,
            distanceFallOff:
                1,
            scale:
                quality.gtaoScale,
            samples:
                quality.gtaoSamples,
            screenSpaceRadius:
                false
        });

        gtaoPass.updatePdMaterial({
            lumaPhi:
                8,
            depthPhi:
                2.2,
            normalPhi:
                3.2,
            radius:
                quality.mode === 'Cinematic'
                    ? 7
                    : 5,
            radiusExponent:
                2,
            rings:
                2,
            samples:
                quality.denoiseSamples
        });

        bloomPass.strength =
            quality.bloomStrength;

        bloomPass.radius =
            quality.bloomRadius;

        bloomPass.threshold =
            quality.bloomThreshold;

        refreshPassState();

        return quality.mode;
    }

    function setPixelRatio(
        pixelRatio
    ) {
        const safe =
            THREE.MathUtils.clamp(
                Number(pixelRatio) || 1,
                0.5,
                2
            );

        composer.setPixelRatio(
            safe
        );
    }

    function resize(
        nextWidth,
        nextHeight
    ) {
        composer.setSize(
            Math.max(
                1,
                Number(nextWidth) || 1
            ),
            Math.max(
                1,
                Number(nextHeight) || 1
            )
        );
    }

    function render(
        delta = 0
    ) {
        const antiAliasingActive =
            normalizeAntiAliasing(
                featureOptions
                    .antiAliasing
            ) !== 'Off';

        if (
            (!quality.enabled && !antiAliasingActive) ||
            !postProcessingReady
        ) {
            renderer.render(
                scene,
                camera
            );

            return;
        }

        try {
            composer.render(
                Math.max(
                    0,
                    Number(delta) || 0
                )
            );
        }
        catch (
            error
        ) {
            // A shader/post-process failure must never make the world
            // unplayable. Fall back to the exact renderer path used before
            // this pipeline and keep the failure visible in the console.
            postProcessingReady =
                false;

            console.warn(
                '[GraphicsPipeline] Post-processing disabled after a render error.',
                error
            );

            renderer.render(
                scene,
                camera
            );
        }
    }

    function dispose() {
        try {
            gtaoPass.dispose?.();
            bloomPass.dispose?.();
            smaaPass.dispose?.();
            outputPass.dispose?.();
            renderPass.dispose?.();
            composer.dispose?.();
        }
        catch {}
    }

    applyQuality(
        'Fancy'
    );

    return {
        render,
        resize,
        dispose,
        setQuality:
            applyQuality,
        setFeatures,
        getFeatures: () => ({
            ...featureOptions
        }),
        setPixelRatio,
        getQuality: () =>
            quality.mode,
        isPostProcessingActive: () =>
            Boolean(
                postProcessingReady &&
                (
                    quality.enabled ||
                    normalizeAntiAliasing(
                        featureOptions
                            .antiAliasing
                    ) !== 'Off'
                )
            )
    };
}
