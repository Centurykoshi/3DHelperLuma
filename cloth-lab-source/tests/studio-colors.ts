import assert from 'node:assert/strict';
import {Color} from 'three';
import {parseHex,sanitizeStudio,studioLightColors,darkBackdrop,BACKDROP_PRESETS,STUDIO_BACKGROUND,STUDIO_COLORS_DEFAULTS} from '../src/render/studioColors';
const defaults={...STUDIO_COLORS_DEFAULTS};
assert.equal(BACKDROP_PRESETS.length,6);
assert.equal(STUDIO_BACKGROUND,'#5a3030');assert.equal(BACKDROP_PRESETS[0].color,'#5a3030');const maroon=studioLightColors(STUDIO_BACKGROUND,defaults);assert(maroon.bounceScale>0&&maroon.bounceGround.r>maroon.bounceGround.g);
assert.equal(new Set(BACKDROP_PRESETS.map(p=>p.color)).size,6);
assert.equal(parseHex(' 80FEA3 '),'#80fea3');
assert.equal(parseHex('#ffff'),null);
assert.equal(parseHex('transparent'),null);
assert.equal(parseHex('url(https://invalid)'),null);
const studio=studioLightColors('#f2f3f5',defaults);
for(const [name,color] of Object.entries({key:'#fff6ec',rim:'#dfe8ff',sky:'#f2f4ff',ground:'#3a3430'})){
 assert((studio as Record<string,Color>)[name].equals(new Color(color)),'Original '+name+' preserved');
}
const off=studioLightColors('#ff0000',{...defaults,bounce:0});
assert(off.sky.equals(studio.sky)&&off.ground.equals(studio.ground));
assert.equal(studio.bounceScale,0);assert.equal(off.bounceScale,0);
const red=studioLightColors('#ff0000',{...defaults,bounce:100});
const blue=studioLightColors('#0000ff',{...defaults,bounce:100});
assert(red.sky.r>red.sky.b&&red.ground.r>red.ground.b);
assert(blue.sky.b>blue.sky.r&&blue.ground.b>blue.ground.r);
assert(red.key.equals(blue.key)&&red.rim.equals(blue.rim));
assert(red.bounceScale>9 && blue.bounceScale>9);
const redDefault=studioLightColors('#ff0000',defaults);
const blueDefault=studioLightColors('#0000ff',defaults);
// Effective reflected irradiance at default ambient (.46) is materially
// stronger than the old default 0.46*.55*2.55=.645 intensity.
assert(redDefault.bounceScale*.46>2.4&&blueDefault.bounceScale*.46>2.4);
assert(redDefault.bounceScale<red.bounceScale&&blueDefault.bounceScale<blue.bounceScale);
const green=studioLightColors('#00ff00',{...defaults,bounce:100});
assert(green.bounceScale<red.bounceScale&&green.bounceScale<blue.bounceScale);
assert(red.bounceGround.r>red.bounceSky.r&&blue.bounceGround.b>blue.bounceSky.b);
assert(studioLightColors('#ffffff',{...defaults,bounce:100}).bounceScale<1);
const colors=studioLightColors('#f2f3f5',{...defaults,key:'#ff0000',rim:'#00ff00',ambient:'#0000ff'});
assert(colors.key.equals(new Color('#ff0000')));
assert(colors.rim.equals(new Color('#00ff00')));
assert(colors.sky.equals(new Color('#0000ff')));
assert(darkBackdrop('#171717'));assert(!darkBackdrop('#ffffff'));
assert.deepEqual(sanitizeStudio({background:'#123456',colors:{key:'wrong',rim:'#8899AA',ambient:'#CCDDFF',bounce:120}}),{
 background:'#123456',colors:{key:defaults.key,rim:'#8899aa',ambient:'#ccddff',bounce:100}});
assert.equal(sanitizeStudio({background:'bad',colors:defaults}),null);
console.log('PASS neutral originals, six unique presets, custom validation, actual RGB bounce, zero-bounce neutral, independent lights, invalid persisted settings, contrast');
