from build123d import *

# Parametric 3D NAND Multi-Die BGA Stack & Plane/Block Cutaway (mm)
solids = []

# 0: Emerald-Teal BGA Package Substrate
SUB_L, SUB_W, SUB_T = 46.0, 56.0, 2.4
with BuildPart() as sub_bp:
    Box(SUB_L, SUB_W, SUB_T, align=(Align.CENTER, Align.CENTER, Align.MIN))
sub = sub_bp.part
sub.label = "bga_substrate_teal"
sub.color = Color(0.06, 0.46, 0.43)
solids.append(sub)

# 1: Stacked 4x Stepped Silicon Dies (LUN 0..3) with stair-step wirebond/TSV offset
DIE_L, DIE_W, DIE_T = 34.0, 42.0, 2.2
die_colors = [
    Color(0.14, 0.25, 0.38),
    Color(0.18, 0.35, 0.50),
    Color(0.16, 0.48, 0.62),
    Color(0.08, 0.62, 0.72),
]
for i in range(4):
    z0 = SUB_T + i * DIE_T
    ox = -2.4 + i * 1.6
    oy = -2.4 + i * 1.6
    with BuildPart() as die_bp:
        with Locations((ox, oy, z0)):
            Box(DIE_L, DIE_W, DIE_T, align=(Align.CENTER, Align.CENTER, Align.MIN))
    d = die_bp.part
    d.label = f"nand_die_lun{i}"
    d.color = die_colors[i]
    solids.append(d)

# 2: Top Die Exposed 4-Plane Silicon Quadrants (P0..P3) seated flush on LUN 3 top
TOP_Z = SUB_T + 4 * DIE_T
TOP_OX, TOP_OY = -2.4 + 3 * 1.6, -2.4 + 3 * 1.6
plane_offsets = [(-7.8, -9.5), (7.8, -9.5), (-7.8, 9.5), (7.8, 9.5)]
for idx, (px, py) in enumerate(plane_offsets):
    with BuildPart() as pl_bp:
        with Locations((TOP_OX + px, TOP_OY + py, TOP_Z)):
            Box(13.5, 16.5, 1.3, align=(Align.CENTER, Align.CENTER, Align.MIN))
    pl = pl_bp.part
    pl.label = f"nand_plane_{idx}"
    pl.color = Color(0.15, 0.74, 0.56) if idx == 0 else Color(0.22, 0.58, 0.78)
    solids.append(pl)

# 3: Raised 3D Charge-Trap Vertical Pillar Cutaway Block on Plane 0
with BuildPart() as blk_bp:
    bx, by = TOP_OX - 7.8, TOP_OY - 9.5
    with Locations((bx, by, TOP_Z + 1.3)):
        Box(11.0, 13.5, 4.6, align=(Align.CENTER, Align.CENTER, Align.MIN))
blk = blk_bp.part
blk.label = "nand_3d_block_amber"
blk.color = Color(0.88, 0.55, 0.14)
solids.append(blk)

# 4: Gold Wire-Bond / TSV Stair Bus Rail along West Edge
with BuildPart() as rail_bp:
    with Locations((-SUB_L / 2 + 2.8, 0.0, SUB_T)):
        Box(2.4, 38.0, 1.0, align=(Align.CENTER, Align.CENTER, Align.MIN))
rail = rail_bp.part
rail.label = "gold_bond_rail"
rail.color = Color(0.86, 0.68, 0.22)
solids.append(rail)

result = Compound(children=solids)
