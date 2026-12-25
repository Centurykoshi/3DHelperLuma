/** Hand-digitized, body-normalized recipe for the supplied frontal example.
 * This is intentionally data-only: the existing native drafter and physics
 * construct the actual garment. No uploaded image or identity data is stored.
 */
export const IVORY_KAMEEZ = {
  id:'photo-kameez-natural-eased', label:'Ivory kameez · Photo study',
  referenceSide:'front', defaultUnseenSide:'native-default',
  bodyNormalized:{
    denominator:'projected shoulder-to-floor ~748px; shoulder-width ~167px',
    neckWidthRelativeShoulders: 101/167, neckDropRelativeHeight: 59/748,
    waistWidthRelativeShoulders: 110/167, hipWidthRelativeShoulders: 134/167,
    hemWidthRelativeShoulders: 206/167, shoulderToHemRelativeHeight: 616/748,
    lowerBorderRelativeHeight: 120/748, cuffBorderRelativeHeight: 88/748,
    sleeveReach:'wrist', silhouette:'fitted bodice and gently flared lower panels',
  },
  draft:{hem:0.26,waist:1.15,neckHalfWidth:0.106,neckDrop:0.105},
  color:'#e6d8b6',materialHint:'light draping woven fabric; firmer embroidered borders',
  fabric:{density:0.155,stretch: {weft:1250,warp:1900,shear:112},rigidity:6.2e-6,
    sharpness:0.48,thickness:0.0035,friction:0.38,damping:3},
  evidence:{method:'manual landmark fit', uncertainties:[
    'Oblique camera and gathered front by hands distort apparent hem width; use a level free hem.',
    'Side drape may be separate scarf; side slit is hidden, so do not invent an opening.',
    'Back is unseen and receives a broadly scooped native construction.',
    'Motifs, semitransparent sleeve fabric, jewelry, scarf and separately layered trousers are not reproduced.',
    'Material measurements are estimates, not recovered physics; stiffness and color remain editable.'
  ]}
} as const;
