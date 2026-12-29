// Adapted for Luma from HandRef by moayuisuda (Apache-2.0). TypeScript compiled and imports adjusted. See NOTICE.txt.
export const FINGERS = [
    'thumb',
    'index',
    'middle',
    'ring',
    'pinky'
];
export const LONG_FINGERS = [
    'index',
    'middle',
    'ring',
    'pinky'
];
export const FINGER_CHAINS = {
    thumb: [
        'thumb-metacarpal',
        'thumb-phalanx-proximal',
        'thumb-phalanx-distal',
        'thumb-tip'
    ],
    ...Object.fromEntries(LONG_FINGERS.map((f)=>[
            f,
            [
                'metacarpal',
                'phalanx-proximal',
                'phalanx-intermediate',
                'phalanx-distal',
                'tip'
            ].map((part)=>`${f}-finger-${part}`)
        ]))
};
export const JOINTS = [
    'wrist',
    ...FINGERS.flatMap((f)=>FINGER_CHAINS[f])
];
export const JOINT_COUNT = JOINTS.length;
export const jointIndex = (name)=>{
    const i = JOINTS.indexOf(name);
    if (i < 0) throw new Error(`未知关节: ${name}`);
    return i;
};
export const WRIST = 0;
export const PARENT = JOINTS.map((name)=>{
    if (name === 'wrist') return -1;
    const chain = FINGERS.map((f)=>FINGER_CHAINS[f]).find((c)=>c.includes(name));
    const k = chain.indexOf(name);
    return k === 0 ? WRIST : jointIndex(chain[k - 1]);
});
export const CHILD = JOINTS.map((_, i)=>PARENT.indexOf(i));
export const LANDMARK_JOINTS = [
    'wrist',
    ...FINGER_CHAINS.thumb,
    ...LONG_FINGERS.flatMap((f)=>FINGER_CHAINS[f].slice(1))
].map(jointIndex);
export const LANDMARK_COUNT = 21;
export const LANDMARK_PARENT = Array.from({
    length: LANDMARK_COUNT
}, (_, i)=>i === 0 ? -1 : (i - 1) % 4 === 0 ? 0 : i - 1);
export const PALM_LANDMARKS = {
    wrist: 0,
    index: 5,
    middle: 9
};
export const RIGID_PALM_LANDMARKS = [
    0,
    1,
    5,
    9
];
export const CENTER_JOINTS = [
    WRIST,
    LANDMARK_JOINTS[PALM_LANDMARKS.middle]
];
export const CENTER_RATIO = 0.75;
