Cut.wasm is the unmodified ThreadFit 0.4.0-rc.6 browser panel solver from
https://github.com/ycwdjb599-hub/ThreadFit/tree/67181f62510d3e331943fadc99df3eb981a05f3b/ThreadFit/cut
Material constants come from ThreadFit/threadfit_materials/materials.json in that revision.
See LICENSE. No AC03 data is used. The Luma adapter imports low resolution panels into a single
simulation, pins them to the moving pattern, and transfers bounded displacement to the display mesh.
The standalone cutting study has its own simulation and does not edit the garment.
