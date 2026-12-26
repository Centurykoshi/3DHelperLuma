import type { DressOptions } from './clothProtocol';
import type { Fabric } from './garments';

/** Worker-local version: no persistent archive format changes. */
const EPOCH = 'owner-fit-standing-v2';
export interface SolverStanding {
  positions: Float32Array;
  touched: Uint32Array;
  releaseStep: number;
  stool: number;
}
export interface WarmPose {
  q: Float64Array;
  p: Float64Array;
  stool: number;
  board: boolean;
  fixedSeat: boolean;
}
export interface PreparedStanding {
  solver: SolverStanding;
  warmPose: WarmPose;
  integrity: string;
}

/** Exact identity of a generated immutable mesh, in addition to topology hash. */
const identities = new WeakMap<object, number>();
let nextIdentity = 0;
export function preparedKey(mesh: object, options: DressOptions, fabric: Fabric, constraints: string, stand: string, stableId?:string): string {
  let id = identities.get(mesh);
  if (id === undefined) identities.set(mesh, id = ++nextIdentity);
  const { kind, fit, sleeve, upperFigure, pleatedLength, unbuttoned, tuning, fullBodyFit, fullBodyFitVersion, dressFit } = options;
  const { density, stretch, warpCompression, rigidity, sharpness, thickness, friction, damping } = fabric;
  return JSON.stringify([EPOCH,stableId??id,kind,upperFigure,fit,sleeve,pleatedLength,unbuttoned,fullBodyFit??null,fullBodyFitVersion??null,dressFit??null,'canonical-stand-gravity-0--9.8-0-calm-no-grab',
    tuning.stiffness,tuning.sharpness,density,
    typeof stretch === 'number' ? stretch : [stretch.weft,stretch.warp,stretch.shear],
    warpCompression ?? 1,rigidity,sharpness,thickness,friction,damping,constraints,stand]);
}

/** Fast diagnostic fingerprint of actual topology/constraint inputs; exact
 * in-memory mesh identity also prevents cross-mesh hash collisions. */
export function fingerprint(arrays: readonly ArrayBufferView[]): string {
  let hash = 2166136261;
  for (const view of arrays) {
    hash = Math.imul(hash ^ view.byteLength, 16777619);
    const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
    for (const byte of bytes) hash = Math.imul(hash ^ byte, 16777619);
  }
  return (hash >>> 0).toString(16);
}

export function standingIntegrity({ solver, warmPose }: Omit<PreparedStanding, 'integrity'>): string {
  return fingerprint([solver.positions, solver.touched, warmPose.q, warmPose.p,
    Float64Array.of(solver.releaseStep, solver.stool, warmPose.stool,
      Number(warmPose.board), Number(warmPose.fixedSeat))]);
}

const clone = (value: PreparedStanding): PreparedStanding => ({
  integrity: value.integrity,
  solver: { ...value.solver, positions: value.solver.positions.slice(), touched: value.solver.touched.slice() },
  warmPose: { ...value.warmPose, q: value.warmPose.q.slice(), p: value.warmPose.p.slice() },
});
const bytesOf = (key: string, value: PreparedStanding) =>
  (key.length + value.integrity.length) * 2 + 128 + value.solver.positions.byteLength + value.solver.touched.byteLength + value.warmPose.p.byteLength + value.warmPose.q.byteLength;

/** Bounded CPU-only cache. Get and put both copy typed arrays so GPU transport,
 * dragging and resetting cannot mutate the retained canonical preparation. */
export class PreparedStandingCache {
  private readonly values = new Map<string, { value: PreparedStanding; bytes: number }>();
  private used = 0;
  constructor(private readonly limit = 10, private readonly byteLimit = 2 * 1024 * 1024) {}
  get size() { return this.values.size; }
  get bytes() { return this.used; }
  get(key: string): PreparedStanding | undefined {
    const entry = this.values.get(key);
    if (!entry) return;
    this.values.delete(key);
    this.values.set(key, entry);
    return clone(entry.value);
  }
  put(key: string, value: PreparedStanding): void {
    this.delete(key);
    const bytes = bytesOf(key,value);
    if (bytes > this.byteLimit || this.limit < 1) return;
    this.values.set(key, { value: clone(value), bytes });
    this.used += bytes;
    while (this.size > this.limit || this.used > this.byteLimit) {
      this.delete(this.values.keys().next().value!);
    }
  }
  delete(key: string): void {
    const prior = this.values.get(key);
    if (prior) this.used -= prior.bytes;
    this.values.delete(key);
  }
  clear(): void { this.values.clear(); this.used = 0; }
}
