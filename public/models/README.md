# Custom crocodile: `crocodile_rigged.glb`
Put the file in this folder. Without it, the procedural crocodile is used.

## Blender / AI generator checklist
AI tools (Meshy, Tripo) usually export one fused mesh: split and rename it in Blender first.

- [ ] `JawUpper`: empty or bone at the hinge, parent of the upper head, upper teeth and eyes. Rotating +X must close it.
- [ ] Export with the mouth **open** (about 57°).
- [ ] `Tooth_00` … `Tooth_15`: separate, unparented meshes, left to right, origin at each tooth's centre, +Y up. The count must match the game setting (12, 16 or 20), or built-in teeth are used instead.
- [ ] `Eye_L`, `Eye_R`: red emissive material (for bloom).
- [ ] Optional clip `Chomp` (about 1.3 s, open → shut → open). It replaces the built-in jaw motion.
- [ ] Facing +Z, Y up, about 3 units wide and 4 long, base of the body at y = 0.4, hinge near (0, 1.35, -1).
- [ ] Apply scale and rotation, then export glTF Binary (Draco is supported).
