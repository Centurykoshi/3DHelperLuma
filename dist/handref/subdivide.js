// Adapted for Luma from HandRef by moayuisuda (Apache-2.0). TypeScript compiled and imports adjusted. See NOTICE.txt.
export function subdivision(index, vertexCount, { hard = ()=>false, fixed = ()=>false } = {}) {
    const edges = new Map();
    const edgeKey = (a, b)=>a < b ? a * vertexCount + b : b * vertexCount + a;
    for(let t = 0; t < index.length; t += 3){
        for(let k = 0; k < 3; k++){
            const a = index[t + k];
            const b = index[t + (k + 1) % 3];
            const c = index[t + (k + 2) % 3];
            const key = edgeKey(a, b);
            const edge = edges.get(key);
            if (edge) {
                edge.opposite.push(c);
                edge.hard = hard(edge.corner, t + (k + 1) % 3);
            } else edges.set(key, {
                a,
                b,
                corner: t + k,
                hard: true,
                opposite: [
                    c
                ],
                vertex: -1
            });
        }
    }
    const start = [
        0
    ], source = [], weight = [];
    const add = (v, w)=>{
        source.push(v);
        weight.push(w);
    };
    const close = ()=>start.push(source.length);
    const neighbors = Array.from({
        length: vertexCount
    }, ()=>[]);
    const hardNeighbors = Array.from({
        length: vertexCount
    }, ()=>[]);
    for (const e of edges.values()){
        for (const list of e.hard ? [
            neighbors,
            hardNeighbors
        ] : [
            neighbors
        ]){
            list[e.a].push(e.b);
            list[e.b].push(e.a);
        }
    }
    for(let v = 0; v < vertexCount; v++){
        const line = hardNeighbors[v];
        if (line.length > 2 || fixed(v)) add(v, 1);
        else if (line.length === 2) {
            add(v, 3 / 4);
            add(line[0], 1 / 8);
            add(line[1], 1 / 8);
        } else {
            const ring = neighbors[v];
            const n = ring.length;
            const beta = n === 3 ? 3 / 16 : 3 / (8 * n);
            add(v, 1 - n * beta);
            for (const u of ring)add(u, beta);
        }
        close();
    }
    let next = vertexCount;
    for (const e of edges.values()){
        e.vertex = next++;
        add(e.a, e.hard ? 1 / 2 : 3 / 8);
        add(e.b, e.hard ? 1 / 2 : 3 / 8);
        if (!e.hard) for (const c of e.opposite)add(c, 1 / 8);
        close();
    }
    const outIndex = new Uint32Array(index.length * 4);
    const mid = (a, b)=>edges.get(edgeKey(a, b)).vertex;
    for(let t = 0; t < index.length; t += 3){
        const a = index[t], b = index[t + 1], c = index[t + 2];
        const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
        outIndex.set([
            a,
            ab,
            ca,
            b,
            bc,
            ab,
            c,
            ca,
            bc,
            ab,
            bc,
            ca
        ], t * 4);
    }
    return {
        index: outIndex,
        count: next,
        start: Uint32Array.from(start),
        source: Uint32Array.from(source),
        weight: Float32Array.from(weight)
    };
}
export function refine({ count, start, source, weight }, data, dim, out = new Float32Array(count * dim)) {
    out.fill(0);
    for(let v = 0; v < out.length / dim; v++){
        for(let k = start[v]; k < start[v + 1]; k++){
            const from = source[k] * dim, w = weight[k];
            for(let d = 0; d < dim; d++)out[v * dim + d] += data[from + d] * w;
        }
    }
    return out;
}
