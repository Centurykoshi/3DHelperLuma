// Verified independent female Rest-pose geometry, exact baked world placement.
import {staticFaceSpecs,canShowStaticFace} from './chera-static-face.js?v=1'
import {readCheRaPart} from './female-chera-study.js?v=1'
const more=[
 {
  "id": 70,
  "n": 1931,
  "t": 3858,
  "asset": "female-neutral-70.bin",
  "name": "Left front-chest muscle",
  "cue": "Authored CheRa front-chest volume; generic regional identification, shown at Rest.",
  "color": "#cb7775",
  "magic": "CHR1",
  "lo": [
   0.0028677519876509905,
   0.6918989419937134,
   -0.0137742655351758
  ],
  "hi": [
   0.0890243798494339,
   0.8015462756156921,
   0.07998241484165192
  ]
 },
 {
  "id": 71,
  "n": 1931,
  "t": 3858,
  "asset": "female-neutral-71.bin",
  "name": "Right front-chest muscle (mirrored)",
  "cue": "Mirrored from the authored CheRa left; checked against the actual right skin at Rest.",
  "color": "#cb7775",
  "magic": "CHR1",
  "lo": [
   -0.0890243798494339,
   0.6918989419937134,
   -0.0137742655351758
  ],
  "hi": [
   -0.0028677519876509905,
   0.8015462756156921,
   0.07998241484165192
  ]
 },
 {
  "id": 22,
  "n": 2531,
  "t": 5058,
  "asset": "female-neutral-22.bin",
  "name": "Left vastus lateralis",
  "cue": "Original female Denver donor; outer quadriceps, shown at Rest.",
  "color": "#da806c",
  "magic": "LFN1",
  "lo": [
   0.042561084032058716,
   0.2934649884700775,
   0.0031116032041609287
  ],
  "hi": [
   0.0967872217297554,
   0.4902697205543518,
   0.04011623188853264
  ]
 },
 {
  "id": 121,
  "n": 1467,
  "t": 2930,
  "asset": "female-neutral-121.bin",
  "name": "Left rectus femoris",
  "cue": "Original female Denver donor; central superficial quadriceps, shown at Rest.",
  "color": "#e3936d",
  "magic": "LFN1",
  "lo": [
   0.03311964124441147,
   0.3452625274658203,
   0.004539505112916231
  ],
  "hi": [
   0.05260520800948143,
   0.5138871073722839,
   0.03510984405875206
  ]
 },
 {
  "id": 122,
  "n": 2459,
  "t": 4914,
  "asset": "female-neutral-122.bin",
  "name": "Left vastus medialis",
  "cue": "Original female Denver donor; inner quadriceps, shown at Rest.",
  "color": "#c67b92",
  "magic": "LFN1",
  "lo": [
   0.036319997161626816,
   0.28785085678100586,
   -0.02736927941441536
  ],
  "hi": [
   0.07010795176029205,
   0.46286657452583313,
   0.01290256530046463
  ]
 },
 {
  "id": 82,
  "n": 197,
  "t": 390,
  "asset": "female-chera-hand-82.bin",
  "name": "Left thumb-base palm muscle",
  "cue": "Genuine authored CheRa muscle fitted to the left hand. Female Rest only.",
  "color": "#e1a391",
  "magic": "CHR1",
  "lo": [
   0.20408547358036042,
   0.5045471085739136,
   0.027208153767585754
  ],
  "hi": [
   0.21352991028308868,
   0.5169302330780029,
   0.04987227110743522
  ]
 },
 {
  "id": 83,
  "n": 197,
  "t": 390,
  "asset": "female-chera-hand-83.bin",
  "name": "Right thumb-base palm muscle (mirrored from CheRa left)",
  "cue": "Mirrored from the authored CheRa left and independently checked on the right hand. Female Rest only.",
  "color": "#e1a391",
  "magic": "CHR1",
  "lo": [
   -0.21352991028308868,
   0.5045471085739136,
   0.027208153767585754
  ],
  "hi": [
   -0.20408547358036042,
   0.5169302330780029,
   0.04987227110743522
  ]
 },
 {
  "id": 84,
  "n": 233,
  "t": 462,
  "asset": "female-chera-hand-84.bin",
  "name": "Left little-finger-side palm muscle",
  "cue": "Genuine authored CheRa muscle fitted to the left hand. Female Rest only.",
  "color": "#e1a391",
  "magic": "CHR1",
  "lo": [
   0.2140320731830597,
   0.4719077541065216,
   0.006374765796661377
  ],
  "hi": [
   0.23537088497161865,
   0.5016687022018432,
   0.01485811485528946
  ]
 },
 {
  "id": 85,
  "n": 233,
  "t": 462,
  "asset": "female-chera-hand-85.bin",
  "name": "Right little-finger-side palm muscle (mirrored from CheRa left)",
  "cue": "Mirrored from the authored CheRa left and independently checked on the right hand. Female Rest only.",
  "color": "#e1a391",
  "magic": "CHR1",
  "lo": [
   -0.23537088497161865,
   0.4719077541065216,
   0.006374765796661377
  ],
  "hi": [
   -0.2140320731830597,
   0.5016687022018432,
   0.01485811485528946
  ]
 },
 {
  "id": 86,
  "n": 304,
  "t": 604,
  "asset": "female-chera-hand-86.bin",
  "name": "Left deep thumb-side palm muscle",
  "cue": "Genuine authored CheRa muscle fitted to the left hand. Female Rest only.",
  "color": "#e1a391",
  "magic": "CHR1",
  "lo": [
   0.20765965120315552,
   0.4812622858715057,
   0.026731126619577408
  ],
  "hi": [
   0.23516064448833465,
   0.5014907227325439,
   0.050432387130260464
  ]
 },
 {
  "id": 87,
  "n": 304,
  "t": 604,
  "asset": "female-chera-hand-87.bin",
  "name": "Right deep thumb-side palm muscle (mirrored from CheRa left)",
  "cue": "Mirrored from the authored CheRa left and independently checked on the right hand. Female Rest only.",
  "color": "#e1a391",
  "magic": "CHR1",
  "lo": [
   -0.23516064448833465,
   0.4812622858715057,
   0.026731126619577408
  ],
  "hi": [
   -0.20765965120315552,
   0.5014907227325439,
   0.050432387130260464
  ]
 },
 {
  "id": 88,
  "n": 119,
  "t": 234,
  "asset": "female-chera-hand-88.bin",
  "name": "Left palm muscle between ring and little fingers",
  "cue": "Genuine authored CheRa muscle fitted to the left hand. Female Rest only.",
  "color": "#e1a391",
  "magic": "CHR1",
  "lo": [
   0.2293872280550003,
   0.471655268831253,
   0.01354629048526287
  ],
  "hi": [
   0.2394201861190796,
   0.49042866690635684,
   0.02245500064074993
  ]
 },
 {
  "id": 89,
  "n": 119,
  "t": 234,
  "asset": "female-chera-hand-89.bin",
  "name": "Right palm muscle between ring and little fingers (mirrored from CheRa left)",
  "cue": "Mirrored from the authored CheRa left and independently checked on the right hand. Female Rest only.",
  "color": "#e1a391",
  "magic": "CHR1",
  "lo": [
   -0.2394201861190796,
   0.471655268831253,
   0.01354629048526287
  ],
  "hi": [
   -0.2293872280550003,
   0.49042866690635684,
   0.02245500064074993
  ]
 },
 {
  "id": 90,
  "n": 128,
  "t": 252,
  "asset": "female-chera-hand-90.bin",
  "name": "Left palm muscle between middle and ring fingers",
  "cue": "Genuine authored CheRa muscle fitted to the left hand. Female Rest only.",
  "color": "#e1a391",
  "magic": "CHR1",
  "lo": [
   0.2277223511171341,
   0.4742108775806427,
   0.020982148734927177
  ],
  "hi": [
   0.24051937027454376,
   0.4939421819019318,
   0.0340470181274414
  ]
 },
 {
  "id": 91,
  "n": 128,
  "t": 252,
  "asset": "female-chera-hand-91.bin",
  "name": "Right palm muscle between middle and ring fingers (mirrored from CheRa left)",
  "cue": "Mirrored from the authored CheRa left and independently checked on the right hand. Female Rest only.",
  "color": "#e1a391",
  "magic": "CHR1",
  "lo": [
   -0.24051937027454376,
   0.4742108775806427,
   0.020982148734927177
  ],
  "hi": [
   -0.2277223511171341,
   0.4939421819019318,
   0.0340470181274414
  ]
 },
 {
  "id": 104,
  "n": 324,
  "t": 644,
  "asset": "female-chera-hand-104.bin",
  "name": "Left thumb-associated tendon",
  "cue": "Genuine authored CheRa tendon fitted to the left hand. Female Rest only.",
  "color": "#ded0ae",
  "magic": "CHR1",
  "lo": [
   0.21319124536037445,
   0.4886412812900543,
   0.021297092227339744
  ],
  "hi": [
   0.22321879430294037,
   0.5163065300750732,
   0.07794120474338531
  ]
 },
 {
  "id": 105,
  "n": 324,
  "t": 644,
  "asset": "female-chera-hand-105.bin",
  "name": "Right thumb-associated tendon (mirrored from CheRa left)",
  "cue": "Mirrored from the authored CheRa left and independently checked on the right hand. Female Rest only.",
  "color": "#ded0ae",
  "magic": "CHR1",
  "lo": [
   -0.22321879430294037,
   0.4886412812900543,
   0.021297092227339744
  ],
  "hi": [
   -0.21319124536037445,
   0.5163065300750732,
   0.07794120474338531
  ]
 },
 {
  "id": 106,
  "n": 232,
  "t": 460,
  "asset": "female-chera-hand-106.bin",
  "name": "Left thumb\u2013index web palm muscle",
  "cue": "Genuine authored CheRa muscle fitted to the left hand. Female Rest only.",
  "color": "#e1a391",
  "magic": "CHR1",
  "lo": [
   0.2248837544155121,
   0.4762787415218353,
   0.03852415518283844
  ],
  "hi": [
   0.23178246183872223,
   0.4946360693740845,
   0.05441467030525207
  ]
 },
 {
  "id": 107,
  "n": 232,
  "t": 460,
  "asset": "female-chera-hand-107.bin",
  "name": "Right thumb\u2013index web palm muscle (mirrored from CheRa left)",
  "cue": "Mirrored from the authored CheRa left and independently checked on the right hand. Female Rest only.",
  "color": "#e1a391",
  "magic": "CHR1",
  "lo": [
   -0.23178246183872223,
   0.4762787415218353,
   0.03852415518283844
  ],
  "hi": [
   -0.2248837544155121,
   0.4946360693740845,
   0.05441467030525207
  ]
 },
 {
  "id": 108,
  "n": 142,
  "t": 280,
  "asset": "female-chera-hand-108.bin",
  "name": "Left deep cross-palm muscle",
  "cue": "Genuine authored CheRa muscle fitted to the left hand. Female Rest only.",
  "color": "#e1a391",
  "magic": "CHR1",
  "lo": [
   0.20574328736782074,
   0.5015047682952881,
   0.020812154425382614
  ],
  "hi": [
   0.21598836346149444,
   0.5053131686019897,
   0.05109348459720611
  ]
 },
 {
  "id": 109,
  "n": 142,
  "t": 280,
  "asset": "female-chera-hand-109.bin",
  "name": "Right deep cross-palm muscle (mirrored from CheRa left)",
  "cue": "Mirrored from the authored CheRa left and independently checked on the right hand. Female Rest only.",
  "color": "#e1a391",
  "magic": "CHR1",
  "lo": [
   -0.21598836346149444,
   0.5015047682952881,
   0.020812154425382614
  ],
  "hi": [
   -0.20574328736782074,
   0.5053131686019897,
   0.05109348459720611
  ]
 },
 {
  "id": 76,
  "n": 5858,
  "t": 11712,
  "asset": "female-abdomen-left-rest.bin",
  "name": "Left lateral abdominal wall study",
  "cue": "Authored CheRa lateral abdominal wall; generic regional name. Female Rest only.",
  "color": "#d99470",
  "magic": "FWA1",
  "lo": [
   0.004771951586008072,
   0.5513290166854858,
   -0.023573098704218864
  ],
  "hi": [
   0.07331791520118713,
   0.7333508133888245,
   0.07556874305009842
  ]
 },
 {
  "id": 77,
  "n": 5858,
  "t": 11712,
  "asset": "female-abdomen-right-mirrored-rest.bin",
  "name": "Right lateral abdominal wall study (mirrored)",
  "cue": "Mirrored from the authored left, independently checked against the right skin. Female Rest only.",
  "color": "#d99470",
  "magic": "FWA1",
  "lo": [
   -0.07331791520118713,
   0.5513290166854858,
   -0.023573098704218864
  ],
  "hi": [
   -0.004771951586008072,
   0.7333508133888245,
   0.07556874305009842
  ]
 },
 {
  "id": 150,
  "n": 842,
  "t": 1680,
  "asset": "female-neutral-150.bin",
  "name": "Left rear shoulder-blade study",
  "cue": "Original CheRa left volume. The author didn\u2019t name an individual muscle. Female Rest only.",
  "color": "#c08296",
  "magic": "CHR1",
  "lo": [
   0.037754692137241364,
   0.7455787658691406,
   -0.04643005505204201
  ],
  "hi": [
   0.08581618964672089,
   0.8080589771270752,
   -0.023758674040436745
  ]
 },
 {
  "id": 151,
  "n": 842,
  "t": 1680,
  "asset": "female-neutral-151.bin",
  "name": "Right rear shoulder-blade study (mirrored)",
  "cue": "Mirrored from CheRa left, independently checked against the right skin. Female Rest only.",
  "color": "#c08296",
  "magic": "CHR1",
  "lo": [
   -0.08581618964672089,
   0.7455787658691406,
   -0.04643005505204201
  ],
  "hi": [
   -0.037754692137241364,
   0.8080589771270752,
   -0.023758674040436745
  ]
 },
 {
  "id": 59,
  "n": 1722,
  "t": 3440,
  "asset": "female-neutral-59.bin",
  "name": "Right side-jaw muscle (mirrored from CheRa left)",
  "cue": "Mirrored from the authored CheRa left; checked against actual right skin. Female Rest only.",
  "color": "#cf8e8a",
  "magic": "CHR1",
  "lo": [
   -0.03212381526827812,
   0.8937110304832458,
   0.033296748995780945
  ],
  "hi": [
   -0.021852968260645866,
   0.9168617725372314,
   0.043305832892656326
  ]
 },
 {
  "id": 61,
  "n": 2213,
  "t": 4422,
  "asset": "female-neutral-61.bin",
  "name": "Right upper side-head muscle (mirrored from CheRa left)",
  "cue": "Mirrored from the authored CheRa left; checked against actual right skin. Female Rest only.",
  "color": "#b789aa",
  "magic": "CHR1",
  "lo": [
   -0.038748789578676224,
   0.9190199375152588,
   0.00868033617734909
  ],
  "hi": [
   -0.03144378960132599,
   0.9524397253990173,
   0.030328502878546715
  ]
 },
 {
  "id": 63,
  "n": 1230,
  "t": 2456,
  "asset": "female-neutral-63.bin",
  "name": "Right lower side-head muscle (mirrored from CheRa left)",
  "cue": "Mirrored from the authored CheRa left; checked against actual right skin. Female Rest only.",
  "color": "#c79570",
  "magic": "CHR1",
  "lo": [
   -0.032812848687171936,
   0.9191853404045105,
   0.02415616810321808
  ],
  "hi": [
   -0.02969960682094097,
   0.9264718294143677,
   0.04362226650118828
  ]
 },
 {
  "id": 100,
  "n": 399,
  "t": 794,
  "asset": "female-neutral-100.bin",
  "name": "Left little-finger tendon",
  "cue": "Original authored CheRa little-finger tendon, fitted to the left hand. Female Rest only.",
  "color": "#ded0ae",
  "magic": "CHR1",
  "lo": [
   0.21294738352298737,
   0.43740352988243103,
   0.013575240969657898
  ],
  "hi": [
   0.24381457269191742,
   0.5076320171356201,
   0.022019073367118835
  ]
 },
 {
  "id": 101,
  "n": 399,
  "t": 794,
  "asset": "female-neutral-101.bin",
  "name": "Right little-finger tendon (mirrored from CheRa left)",
  "cue": "Mirrored from the authored CheRa left; checked against actual right skin. Female Rest only.",
  "color": "#ded0ae",
  "magic": "CHR1",
  "lo": [
   -0.24381457269191742,
   0.43740352988243103,
   0.013575240969657898
  ],
  "hi": [
   -0.21294738352298737,
   0.5076320171356201,
   0.022019073367118835
  ]
 }
]
export const staticRestSpecs=Object.freeze([...staticFaceSpecs,...more.map(Object.freeze)])
export const canShowStaticRest=canShowStaticFace
export function readStaticRestPart(buffer,spec){
 if(!spec.magic)return readCheRaPart(buffer,spec)
 const {n,t,id,magic,lo,hi}=spec,d=new DataView(buffer)
 if(d.byteLength!==16+n*12+t*6||Array.from({length:4},(_,i)=>String.fromCharCode(d.getUint8(i))).join('')!==magic||
    (magic==='LFN1'?(d.getUint16(4,true)!==1||d.getUint16(6,true)!==id):d.getUint32(4,true)!==id)||
    d.getUint32(8,true)!==n||d.getUint32(12,true)!==t)throw Error('Invalid static anatomy asset')
 const rest=new Float32Array(n*4),index=new Uint16Array(buffer,16+n*12,t*3)
 for(let i=0;i<n;i++)for(let a=0;a<3;a++){
  const x=d.getFloat32(16+(3*i+a)*4,true)
  if(!(x>=lo[a]&&x<=hi[a]))throw Error('Invalid static anatomy coordinates')
  rest[4*i+a]=x
 }
 if(!index.every(i=>i<n))throw Error('Invalid static anatomy triangle')
 return [{id,rest,index}]
}
