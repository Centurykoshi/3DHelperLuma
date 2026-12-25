import assert from 'node:assert/strict';
import { recordKey } from '../src/garment/clothArchive';
import { GARMENT_KINDS } from '../src/garment/garments';
for (const kind of GARMENT_KINDS) {
 assert.deepEqual(recordKey(kind), [kind,'draft']);
 assert.deepEqual(recordKey(kind,'my-saved-pose'), [kind,'manual','my-saved-pose']);
}
assert.deepEqual(recordKey('maxi'),['maxi','draft']);
assert.deepEqual(recordKey('maxi-tailored'),['maxi-tailored','draft']);
console.log('PASS public original archive names untouched; tailored Maxi separate namespace, no deletions');
