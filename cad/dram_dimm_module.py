from build123d import *

# Parametric DDR5-6400 ECC RDIMM / LPDDR5 DRAM Module (mm)
solids = []

# 0: Dark Cyan-Slate Memory Carrier PCB
PCB_L, PCB_W, PCB_T = 84.0, 32.0, 1.8
with BuildPart() as pcb_bp:
    Box(PCB_L, PCB_W, PCB_T, align=(Align.CENTER, Align.CENTER, Align.MIN))
    with Locations((2.0, -PCB_W / 2 + 2.2, 0)):
        Box(2.2, 4.4, PCB_T, align=(Align.CENTER, Align.CENTER, Align.MIN), mode=Mode.SUBTRACT)
pcb = pcb_bp.part
pcb.label = "dram_pcb_slate"
pcb.color = Color(0.08, 0.26, 0.34)
solids.append(pcb)

# 1: Gold Edge Connector Strip (south edge)
with BuildPart() as gold_bp:
    with Locations((-20.0, -PCB_W / 2 + 2.0, PCB_T)):
        Box(38.0, 3.6, 0.3, align=(Align.CENTER, Align.CENTER, Align.MIN))
    with Locations((22.0, -PCB_W / 2 + 2.0, PCB_T)):
        Box(36.0, 3.6, 0.3, align=(Align.CENTER, Align.CENTER, Align.MIN))
gold = gold_bp.part
gold.label = "gold_edge_fingers"
gold.color = Color(0.88, 0.70, 0.24)
solids.append(gold)

# 2: 8x Matte Charcoal DRAM FBGA Packages + Central RCD / PMIC Chip
with BuildPart() as ics_bp:
    for i in range(4):
        x = -33.0 + i * 8.6
        with Locations((x, 4.5, PCB_T)):
            Box(6.8, 12.5, 2.0, align=(Align.CENTER, Align.CENTER, Align.MIN))
    for i in range(4):
        x = 11.0 + i * 8.6
        with Locations((x, 4.5, PCB_T)):
            Box(6.8, 12.5, 2.0, align=(Align.CENTER, Align.CENTER, Align.MIN))
ics = ics_bp.part
ics.label = "dram_fbga_charcoal"
ics.color = Color(0.14, 0.17, 0.22)
solids.append(ics)

# 3: Central DDR5 Registering Clock Driver (RCD) + On-DIMM PMIC
with BuildPart() as rcd_bp:
    with Locations((1.5, 4.5, PCB_T)):
        Box(9.2, 13.0, 2.4, align=(Align.CENTER, Align.CENTER, Align.MIN))
rcd = rcd_bp.part
rcd.label = "rcd_silver_lid"
rcd.color = Color(0.68, 0.74, 0.80)
solids.append(rcd)

# 4: Brushed Aluminum Top Thermal Spreader Bar
with BuildPart() as hs_bp:
    with Locations((0.0, 13.2, PCB_T)):
        Box(80.0, 3.8, 4.2, align=(Align.CENTER, Align.CENTER, Align.MIN))
hs = hs_bp.part
hs.label = "spreader_teal_steel"
hs.color = Color(0.10, 0.56, 0.68)
solids.append(hs)

result = Compound(children=solids)
