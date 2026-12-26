import assert from 'node:assert/strict';
import { recordKey } from '../src/garment/clothArchive';
import { GARMENT_KINDS } from '../src/garment/garments';
import { versioned70, resolveFitValue } from '../src/garment/fullBodyFit';
for (const kind of GARMENT_KINDS) {
 if(versioned70(kind)){
  assert.throws(()=>recordKey(kind));
  const version=resolveFitValue(kind,'female',70).validationVersion!;
  assert.deepEqual(recordKey(kind,undefined,{upperFigure:'female',fullBodyFit:70,fullBodyFitVersion:version}),[kind,'draft-fit-version','female',version,'70']);
 }else assert.deepEqual(recordKey(kind), [kind,'draft']);
 assert.deepEqual(recordKey(kind,'my-saved-pose'), [kind,'manual','my-saved-pose']);
}
assert.deepEqual(recordKey('maxi'),['maxi','draft']);
assert.deepEqual(recordKey('maxi-tailored'),['maxi-tailored','draft']);
console.log('PASS public original archive names untouched; tailored Maxi separate namespace, no deletions');
