Cut.wasm is the unmodified ThreadFit 0.4.0-rc.6 browser panel solver from
https://github.com/ycwdjb599-hub/ThreadFit/tree/67181f62510d3e331943fadc99df3eb981a05f3b/ThreadFit/cut
Material constants come from ThreadFit/threadfit_materials/materials.json in that revision.
See LICENSE. No AC03 data is used. The Luma adapter imports low resolution panels into a single
simulation, pins them to the moving pattern, and transfers bounded displacement to the display mesh.
The standalone cutting study has its own simulation and does not edit the garment.

Garment motion follows the same revision of ThreadFit/runtime/src/Dynamics.h,
Flow.cpp and Reach.inl, adapted to Luma's browser worker and Y-up renderer.
The worker applies pose acceleration, neighbor displacement and velocity terms
through cut_impulse before the fixed-step fabric solve. Reconstruction uses
material-space smoothing, signed travel, tangential motion and moving limb
capsules. Luma supplies the reference folds and control charts. The charts
are open at the wrap with a soft constraint across that split. Display contacts
are approximations and do not provide continuous full-body collision detection.
The native multilayer runtime and AC03 motion library are not bundled.
