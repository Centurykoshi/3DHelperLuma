import fs from 'node:fs'
const load=path=>import(new URL('../dist/'+path,import.meta.url))
const T=await load('three.js'),{loadAtlas}=await load('female-atlas.js'),{buildEcorche}=await load('ecorche-preview.js')
global.fetch=async url=>new Response(fs.readFileSync(url.split('?')[0]))
const info=[],parts=await loadAtlas(info),v=buildEcorche(T,parts,x=>x,info)
const {bindFemale}=await load('female-bind.js')
const body=await (await fetch('female.body')).arrayBuffer()
const base=new Float32Array(body,4,new Uint32Array(body)[0]*5)
const deform=bindFemale(await (await fetch('female-bind.bin')).arrayBuffer(),base,v.items)
// Run in dist. Transfer the rest fit through homologous body vertices.
const male=new Float32Array((await (await fetch('male.body')).arrayBuffer()),4,base.length)
const target=new Float32Array(base.length/5*3)
for(let i=0;i<target.length;i++)target[i]=male[5*Math.floor(i/3)+i%3]
deform(target,false)
const out=fs.readFileSync('female-atlas.bin')
let offset=0
for(let i=0;i<v.items.length;i+=2){
 const g=v.items[i].geometry,p=g.attributes.position.array,r=v.items[i+1].geometry.attributes.position.array
 for(let j=0;j<p.length;j++)p[j]=(p[j]+(j%3===0?-1:1)*r[j])*.5
 Buffer.from(p.buffer).copy(out,offset)
 offset+=p.byteLength+g.index.count*2
 offset=(offset+3)&~3
}
fs.writeFileSync('male-atlas.bin',out)
