"""Pack compact canonical connectivity, original pose data, and Study anchors.

The input asset directory must come from public 8e9e6cc1, which still has the
original .body/.arm/.legs and retired .fast files. No .fast ships for stock models.
With a .faces directory, pack canonical-endpoint faces and a separate old anchor
order for the explicit Muscle Study only. Each .faces file is little-endian u32
triples of exact original IDs, generated offline by canonical-stock-faces.py.
Example: python3 tools/pack-stock-light.py /path/to/v80/dist dist /path/to/faces
"""
from collections import defaultdict
from math import hypot
from pathlib import Path
from struct import iter_unpack, pack, unpack_from
import sys


def u32(data, offset):
    return unpack_from('<I', data, offset)[0]


def take_region(src, offset, samples, size, mapped):
    count = u32(src, offset)
    slots = tuple((mapped[old], i) for i in range(count)
                  if (old := u32(src, offset + 4 + 4*i)) in mapped)
    start = offset + 4 + 4*count
    out = pack('<I', len(slots)) + b''.join(pack('<I', i) for i, _ in slots)
    out += b''.join(src[start+(sample*count+old)*size:start+(sample*count+old+1)*size]
                    for sample in range(samples) for _, old in slots)
    return out, start+samples*count*size


def face_vector(points, face):
    a, b, c = (points[i] for i in face)
    ux, uy, uz = (b[i]-a[i] for i in range(3))
    vx, vy, vz = (c[i]-a[i] for i in range(3))
    return (uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx)


def orient_coincident(body, nn, ids, indices):
    groups = defaultdict(list)
    faces = list(iter_unpack('<3I', indices))
    for j, face in enumerate(faces):
        groups[tuple(sorted(face))].append(j)
    dupes = {key: members for key, members in groups.items() if len(members) > 1}
    if not dupes:
        return indices, 0, 0
    canonical_groups = {tuple(sorted(ids[i] for i in key)): key for key in dupes}
    supported = {ids[i] for key in dupes for i in key}
    points = [unpack_from('<3f', body, 4+20*i) for i in range(nn)]
    normals = {i: [0., 0., 0.] for i in supported}
    original = {}
    for face in iter_unpack('<3I', memoryview(body)[4+20*nn:]):
        near = supported.intersection(face)
        if not near:
            continue
        normal = face_vector(points, face)
        for vertex in near:
            for d in range(3):
                normals[vertex][d] += normal[d]
        key = canonical_groups.get(tuple(sorted(face)))
        if key is not None:
            original[key] = normal
    keep = bytearray([1])*len(faces)
    replacement = {}
    for key, members in dupes.items():
        ref = original.get(key)
        if ref is None:
            # The light surface may span a region rather than have an exact
            # source face. Use the three canonical vertex normals, each
            # normalized to avoid bias toward the most densely sampled point.
            normal_at = [normals[ids[i]] for i in key]
            ref = [sum(v[d]/(hypot(*v) or 1) for v in normal_at) for d in range(3)]
        f = faces[members[0]]
        v = face_vector(points, tuple(ids[i] for i in f))
        agreement = sum(a*b for a,b in zip(v,ref))
        if agreement < 0:
            f = (f[0], f[2], f[1])
        replacement[members[0]] = f
        for j in members[1:]:
            keep[j] = 0
    repaired = b''.join(pack('<3I', *replacement.get(j, f)) for j, f in enumerate(faces) if keep[j])
    return repaired, len(dupes), len(original)


def pack_stock(source, output, subject, canonical_dir=None):
    body, fast, arm, leg = ((source/f'{subject}.{ext}').read_bytes()
                           for ext in ('body', 'fast', 'arm', 'legs'))
    n, nn = u32(fast, 0), u32(body, 0)
    original = unpack_from(f'<{n}I', fast, 4)
    assert len(set(original)) == n and max(original) < nn
    bind = source/f'{subject}-bind.bin'
    if bind.exists():
        b = bind.read_bytes()
        assert u32(b, 8) == n and b[24:24+4*n] == fast[4:4+4*n]

    def build(ids, idx, label):
        count = len(ids)
        mapped = {old: i for i, old in enumerate(ids)}
        rest = b''.join(body[4+20*i:4+20*(i+1)] for i in ids)
        aa, end = take_region(arm, 0, 7, 12, mapped)
        assert end == len(arm)
        ll = b''.join(leg[4*i:4*(i+1)] for i in ids)
        hip, p = take_region(leg, 4*nn, 4, 6, mapped)
        knee, p = take_region(leg, p, 3, 6, mapped)
        assert p == len(leg)
        ll += hip + knee
        blob = pack('<5I', 0x3154534c, count, len(idx)//4, len(aa), len(ll))
        blob += rest + pack(f'<{count}I', *ids) + idx + aa + ll
        (output/f'{subject}.{label}').write_bytes(blob)
        print(subject, label, count, len(idx)//12, len(blob))

    old_idx = fast[4+4*n:]
    assert len(old_idx) % 12 == 0
    assert max(unpack_from(f'<{len(old_idx)//4}I', old_idx)) < n
    old_idx = orient_coincident(body, nn, original, old_idx)[0]
    if canonical_dir is None:
        build(original, old_idx, 'stock')
        return
    data = (canonical_dir/f'{subject}.faces').read_bytes()
    assert len(data) % 12 == 0
    indices = tuple(x for (x,) in iter_unpack('<I', data))
    ids = sorted(set(indices))
    assert ids and max(ids) < nn
    mapped = {i: j for j, i in enumerate(ids)}
    build(ids, pack(f'<{len(indices)}I', *(mapped[i] for i in indices)), 'stock')
    build(original, old_idx, 'study-stock')


if __name__ == '__main__':
    source, output, *canonical_dirs = map(Path, sys.argv[1:])
    for sex in ('female', 'male'):
        pack_stock(source, output, sex, canonical_dirs[0] if canonical_dirs else None)
