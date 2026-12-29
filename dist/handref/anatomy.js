// Adapted for Luma from HandRef by moayuisuda (Apache-2.0). TypeScript compiled and imports adjusted. See NOTICE.txt.
import { FINGER_CHAINS, JOINT_COUNT, LONG_FINGERS, jointIndex } from './skeleton.js';
const hinge = (min, max)=>({
        kind: 'hinge',
        flex: [
            min,
            max
        ]
    });
function buildConstraints() {
    const constraints = Array.from({
        length: JOINT_COUNT
    });
    const set = (name, c)=>constraints[jointIndex(name)] = c;
    set('wrist', {
        kind: 'root'
    });
    const [thumbBase, thumbMcp, thumbIp, thumbTip] = FINGER_CHAINS.thumb;
    set(thumbBase, {
        kind: 'opposition',
        lift: [
            -30,
            70
        ],
        across: [
            -40,
            70
        ],
        twist: [
            -30,
            30
        ]
    });
    set(thumbMcp, hinge(-25, 105));
    set(thumbIp, hinge(-35, 90));
    const metacarpalFlex = {
        index: 0,
        middle: 0,
        ring: 15,
        pinky: 25
    };
    for (const f of LONG_FINGERS){
        const [meta, prox, inter, distal, tip] = FINGER_CHAINS[f];
        set(meta, metacarpalFlex[f] > 0 ? hinge(-3, metacarpalFlex[f]) : {
            kind: 'fixed'
        });
        set(prox, {
            kind: 'saddle',
            flex: [
                -35,
                100
            ],
            spread: [
                -30,
                30
            ]
        });
        set(inter, hinge(-8, 115));
        set(distal, hinge(-20, 90));
        set(tip, {
            kind: 'fixed'
        });
    }
    set(thumbTip, {
        kind: 'fixed'
    });
    return constraints.map((c, i)=>{
        if (!c) throw new Error(`关节 ${i} 缺少约束`);
        return c;
    });
}
export const JOINT_CONSTRAINTS = buildConstraints();
