/** Private catalog presentation only. All native garment IDs remain internal. */
import { DRESS_KINDS, type GarmentKind } from './garments';
export const IVORY = 'photo-kameez-gore-front-ease-test' as const;
export const LEGACY_IVORY_KINDS=['photo-kameez-natural-eased'] as const;
export type LegacyIvory = typeof LEGACY_IVORY_KINDS[number];
export const isLegacyIvory=(kind:GarmentKind):kind is LegacyIvory=>
 LEGACY_IVORY_KINDS.some(k=>k===kind);
export const isIvoryFamily=(kind:GarmentKind):boolean=>kind===IVORY||isLegacyIvory(kind);
export const VISIBLE_DRESS_KINDS=DRESS_KINDS.filter(kind=>!isLegacyIvory(kind));
