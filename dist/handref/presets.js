// Adapted for Luma from HandRef by moayuisuda (Apache-2.0). TypeScript compiled and imports adjusted. See NOTICE.txt.
import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from '../three.js';
import { anglesFromParams } from './pose.js';
const f = (base, curl, spread = 0)=>({
        base,
        curl,
        spread
    });
const t = (across, lift, curl)=>({
        across,
        lift,
        curl
    });
const all = (finger)=>({
        index: finger,
        middle: {
            ...finger
        },
        ring: {
            ...finger
        },
        pinky: {
            ...finger
        }
    });
const FIST_THUMB = t(5, 10, 84.5);
const VICTORY_THUMB = t(35.5, 3.5, 90);
const MIDDLE_RING_THUMB = t(23, 2, 89);
const FIST = {
    index: f(86, 100),
    middle: f(90, 100),
    ring: f(92, 100),
    pinky: f(94, 100)
};
export const POSE_PRESETS = [
    {
        id: 'relaxed',
        params: {
            thumb: t(4, 6, 14),
            index: f(10, 16, 3),
            middle: f(14, 22, 1),
            ring: f(18, 28, 2),
            pinky: f(22, 34, 5)
        }
    },
    {
        id: 'open',
        params: {
            thumb: t(-22, -6, -6),
            ...all(f(-6, 0, 14))
        }
    },
    {
        id: 'flat',
        params: {
            thumb: t(6, -8, 0),
            ...all(f(0, 0, -3))
        }
    },
    {
        id: 'fist',
        params: {
            thumb: FIST_THUMB,
            ...FIST
        },
        thumbRest: [
            'index',
            'middle'
        ]
    },
    {
        id: 'point',
        params: {
            thumb: MIDDLE_RING_THUMB,
            ...FIST,
            index: f(0, 0, 2)
        },
        thumbRest: [
            'middle',
            'ring'
        ]
    },
    {
        id: 'victory',
        params: {
            thumb: VICTORY_THUMB,
            ...FIST,
            index: f(0, 0, 10),
            middle: f(0, 0, 8)
        },
        thumbRest: [
            'ring',
            'pinky'
        ]
    },
    {
        id: 'ok',
        params: {
            thumb: t(35, 12, -4),
            index: f(42, 55),
            middle: f(10, 12, 6),
            ring: f(14, 16, 8),
            pinky: f(18, 20, 12)
        }
    },
    {
        id: 'thumbs-up',
        params: {
            thumb: t(-12, 4, -10),
            ...FIST
        }
    },
    {
        id: 'rock',
        params: {
            thumb: MIDDLE_RING_THUMB,
            ...FIST,
            index: f(0, 0, 6),
            pinky: f(0, 0, 10)
        },
        thumbRest: [
            'middle',
            'ring'
        ]
    },
    {
        id: 'gun',
        params: {
            thumb: t(-16, 0, 0),
            ...FIST,
            index: f(0, 0, 0)
        }
    },
    {
        id: 'call',
        params: {
            thumb: t(-20, 0, -4),
            ...FIST,
            pinky: f(0, 0, 16)
        }
    },
    {
        id: 'pinch',
        params: {
            thumb: t(35, 12, -4),
            index: f(42, 55),
            middle: f(48, 56, 2),
            ring: f(58, 66, 4),
            pinky: f(66, 76, 6)
        }
    },
    {
        id: 'claw',
        params: {
            thumb: t(8, 22, 40),
            ...all(f(4, 84, 10))
        }
    },
    {
        id: 'grip',
        params: {
            thumb: t(10, 46, 12),
            ...all(f(46, 56, 0))
        }
    },
    {
        id: 'pen',
        params: {
            thumb: t(16, 40, 24),
            index: f(36, 30),
            middle: f(46, 56),
            ring: f(62, 82),
            pinky: f(72, 92)
        }
    },
    {
        id: 'knife',
        params: {
            thumb: t(26, 2, 12),
            ...all(f(0, 0, -3))
        }
    }
];
export const presetById = (id)=>{
    const preset = POSE_PRESETS.find((p)=>p.id === id);
    if (!preset) throw new Error(`未知手型: ${id}`);
    return preset;
};
export const CANONICAL_ORIENTATION = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, 0, 1), new Vector3(0, -1, 0), new Vector3(1, 0, 0)));
export const SINGLE_PLACEMENT = {
    position: new Vector3(),
    rotation: new Quaternion()
};
export const PAIR_PLACEMENT = {
    position: new Vector3(0.07, 0, 0),
    rotation: new Quaternion().setFromEuler(new Euler(0, MathUtils.degToRad(-12), 0))
};
export const anglesById = (id)=>anglesFromParams(presetById(id).params);
