const STORAGE_KEY =
    'projectMinecraft.worldSeed';

const DEFAULT_SEED =
    'ETEC-2026';

let activeSeed =
    DEFAULT_SEED;

let activeSeedHash =
    hashString(
        DEFAULT_SEED
    );

export function hashString(
    value
) {

    const text =
        String(
            value ??
            ''
        );

    let hash =
        2166136261;

    for (
        let index = 0;
        index < text.length;
        index++
    ) {

        hash ^=
            text.charCodeAt(
                index
            );

        hash =
            Math.imul(
                hash,
                16777619
            );

    }

    return hash >>> 0;

}

function mix32(
    value
) {

    value =
        Math.imul(
            value ^
                (
                    value >>>
                    16
                ),
            0x7feb352d
        );

    value =
        Math.imul(
            value ^
                (
                    value >>>
                    15
                ),
            0x846ca68b
        );

    return (
        value ^
        (
            value >>>
            16
        )
    ) >>> 0;

}

function coordinateHash2D(
    x,
    z,
    salt = 0
) {

    let value =
        activeSeedHash;

    value ^=
        Math.imul(
            x | 0,
            0x1f123bb5
        );

    value ^=
        Math.imul(
            z | 0,
            0x5f356495
        );

    value ^=
        Math.imul(
            salt | 0,
            0x6c8e9cf5
        );

    return mix32(
        value >>> 0
    );

}

function coordinateHash3D(
    x,
    y,
    z,
    salt = 0
) {

    let value =
        activeSeedHash;

    value ^=
        Math.imul(
            x | 0,
            0x1f123bb5
        );

    value ^=
        Math.imul(
            y | 0,
            0x3c6ef35f
        );

    value ^=
        Math.imul(
            z | 0,
            0x5f356495
        );

    value ^=
        Math.imul(
            salt | 0,
            0x6c8e9cf5
        );

    return mix32(
        value >>> 0
    );

}

export function setWorldSeed(
    seed,
    persist = true
) {

    const normalized =
        String(
            seed ??
            ''
        )
            .trim() ||
        DEFAULT_SEED;

    activeSeed =
        normalized;

    activeSeedHash =
        hashString(
            normalized
        );

    if (
        persist &&
        typeof localStorage !==
            'undefined'
    ) {

        try {

            localStorage.setItem(
                STORAGE_KEY,
                normalized
            );

        }
        catch {

        }

    }

    return activeSeed;

}

export function initializeWorldSeed() {

    let requestedSeed =
        null;

    if (
        typeof window !==
        'undefined'
    ) {

        try {

            const params =
                new URLSearchParams(
                    window.location
                        .search
                );

            requestedSeed =
                params.get(
                    'seed'
                );

        }
        catch {

            requestedSeed =
                null;

        }

    }

    if (
        !requestedSeed &&
        typeof localStorage !==
            'undefined'
    ) {

        try {

            requestedSeed =
                localStorage.getItem(
                    STORAGE_KEY
                );

        }
        catch {

            requestedSeed =
                null;

        }

    }

    return setWorldSeed(
        requestedSeed ||
        DEFAULT_SEED,
        true
    );

}

export function getWorldSeed() {

    return activeSeed;

}

export function getWorldSeedHash() {

    return activeSeedHash;

}

export function random2D(
    x,
    z,
    salt = 0
) {

    return (
        coordinateHash2D(
            x,
            z,
            salt
        ) /
        4294967295
    );

}

export function random3D(
    x,
    y,
    z,
    salt = 0
) {

    return (
        coordinateHash3D(
            x,
            y,
            z,
            salt
        ) /
        4294967295
    );

}

function fade(
    value
) {

    return (
        value *
        value *
        value *
        (
            value *
            (
                value *
                6 -
                15
            ) +
            10
        )
    );

}

function lerp(
    a,
    b,
    amount
) {

    return (
        a +
        (
            b -
            a
        ) *
        amount
    );

}

export function valueNoise2D(
    x,
    z,
    salt = 0
) {

    const x0 =
        Math.floor(
            x
        );

    const z0 =
        Math.floor(
            z
        );

    const x1 =
        x0 + 1;

    const z1 =
        z0 + 1;

    const tx =
        fade(
            x - x0
        );

    const tz =
        fade(
            z - z0
        );

    const n00 =
        random2D(
            x0,
            z0,
            salt
        );

    const n10 =
        random2D(
            x1,
            z0,
            salt
        );

    const n01 =
        random2D(
            x0,
            z1,
            salt
        );

    const n11 =
        random2D(
            x1,
            z1,
            salt
        );

    const nx0 =
        lerp(
            n00,
            n10,
            tx
        );

    const nx1 =
        lerp(
            n01,
            n11,
            tx
        );

    return lerp(
        nx0,
        nx1,
        tz
    );

}

export function valueNoise3D(
    x,
    y,
    z,
    salt = 0
) {

    const x0 =
        Math.floor(
            x
        );

    const y0 =
        Math.floor(
            y
        );

    const z0 =
        Math.floor(
            z
        );

    const x1 =
        x0 + 1;

    const y1 =
        y0 + 1;

    const z1 =
        z0 + 1;

    const tx =
        fade(
            x - x0
        );

    const ty =
        fade(
            y - y0
        );

    const tz =
        fade(
            z - z0
        );

    const n000 =
        random3D(
            x0,
            y0,
            z0,
            salt
        );

    const n100 =
        random3D(
            x1,
            y0,
            z0,
            salt
        );

    const n010 =
        random3D(
            x0,
            y1,
            z0,
            salt
        );

    const n110 =
        random3D(
            x1,
            y1,
            z0,
            salt
        );

    const n001 =
        random3D(
            x0,
            y0,
            z1,
            salt
        );

    const n101 =
        random3D(
            x1,
            y0,
            z1,
            salt
        );

    const n011 =
        random3D(
            x0,
            y1,
            z1,
            salt
        );

    const n111 =
        random3D(
            x1,
            y1,
            z1,
            salt
        );

    const nx00 =
        lerp(
            n000,
            n100,
            tx
        );

    const nx10 =
        lerp(
            n010,
            n110,
            tx
        );

    const nx01 =
        lerp(
            n001,
            n101,
            tx
        );

    const nx11 =
        lerp(
            n011,
            n111,
            tx
        );

    const nxy0 =
        lerp(
            nx00,
            nx10,
            ty
        );

    const nxy1 =
        lerp(
            nx01,
            nx11,
            ty
        );

    return lerp(
        nxy0,
        nxy1,
        tz
    );

}

export function fbm2D(
    x,
    z,
    {
        octaves = 5,
        lacunarity = 2,
        gain = 0.5,
        salt = 0
    } = {}
) {

    let amplitude =
        1;

    let frequency =
        1;

    let value =
        0;

    let totalAmplitude =
        0;

    for (
        let octave = 0;
        octave < octaves;
        octave++
    ) {

        value +=
            valueNoise2D(
                x * frequency,
                z * frequency,
                salt +
                    octave *
                    1013
            ) *
            amplitude;

        totalAmplitude +=
            amplitude;

        amplitude *=
            gain;

        frequency *=
            lacunarity;

    }

    return (
        totalAmplitude >
        0
    )
        ? value /
            totalAmplitude
        : 0;

}

export function fbm3D(
    x,
    y,
    z,
    {
        octaves = 4,
        lacunarity = 2,
        gain = 0.5,
        salt = 0
    } = {}
) {

    let amplitude =
        1;

    let frequency =
        1;

    let value =
        0;

    let totalAmplitude =
        0;

    for (
        let octave = 0;
        octave < octaves;
        octave++
    ) {

        value +=
            valueNoise3D(
                x * frequency,
                y * frequency,
                z * frequency,
                salt +
                    octave *
                    1013
            ) *
            amplitude;

        totalAmplitude +=
            amplitude;

        amplitude *=
            gain;

        frequency *=
            lacunarity;

    }

    return (
        totalAmplitude >
        0
    )
        ? value /
            totalAmplitude
        : 0;

}

export function ridgeNoise2D(
    x,
    z,
    options = {}
) {

    const value =
        fbm2D(
            x,
            z,
            options
        );

    const centered =
        Math.abs(
            value *
            2 -
            1
        );

    return (
        1 -
        centered
    );

}

export function ridgeNoise3D(
    x,
    y,
    z,
    options = {}
) {

    const value =
        fbm3D(
            x,
            y,
            z,
            options
        );

    const centered =
        Math.abs(
            value *
            2 -
            1
        );

    return (
        1 -
        centered
    );

}

export function signedNoise2D(
    x,
    z,
    options = {}
) {

    return (
        fbm2D(
            x,
            z,
            options
        ) *
        2 -
        1
    );

}

export function signedNoise3D(
    x,
    y,
    z,
    options = {}
) {

    return (
        fbm3D(
            x,
            y,
            z,
            options
        ) *
        2 -
        1
    );

}

initializeWorldSeed();
