from build123d import *

# Exact SNIA SFF-TA-1008 (E3.S 1T) + SFF-TA-1002 (2C, 0.6mm pitch) Enterprise NVMe SSD PCB Assembly (mm)
# Verified via Firecrawl from SNIA SSD Form Factors & TE Sliver SFF-TA-1002 datasheet:
#   - E3.S Envelope: 112.75 x 76.0 x 7.5 mm (1T) | Internal PCB: 104.9 x 76.0 x 1.6 mm
#   - SFF-TA-1002 Card Edge: 0.6mm pitch, 1C (56-pos x4) / 2C (84-pos x8) segmented power + signal gold bays
PCB_L, PCB_W, PCB_T = 104.9, 76.0, 1.6
solids = []

# 0: Exact SNIA E3.S 104.9 x 76.0 x 1.6 mm Enterprise FR4 PCB with asymmetric SFF-TA-1002 card-edge tongue
with BuildPart() as pcb_bp:
    Box(PCB_L, PCB_W, PCB_T, align=(Align.CENTER, Align.CENTER, Align.MIN))
    # Cut upper/lower edge shoulders leaving authentic 33.5mm SFF-TA-1002 2C card-edge tab on -X
    with Locations((-PCB_L / 2 + 4.8, PCB_W / 2 - 11.2, 0)):
        Box(9.6, 22.4, PCB_T, align=(Align.CENTER, Align.CENTER, Align.MIN), mode=Mode.SUBTRACT)
    with Locations((-PCB_L / 2 + 4.8, -PCB_W / 2 + 10.0, 0)):
        Box(9.6, 20.0, PCB_T, align=(Align.CENTER, Align.CENTER, Align.MIN), mode=Mode.SUBTRACT)
    # SFF-TA-1002 dual keying notches (separating 1C Power/Sideband, 1C Signal, and 2C Extension bays)
    with Locations((-PCB_L / 2 + 4.0, -7.2, 0)):
        Box(8.0, 1.6, PCB_T, align=(Align.CENTER, Align.CENTER, Align.MIN), mode=Mode.SUBTRACT)
    with Locations((-PCB_L / 2 + 4.0, 7.6, 0)):
        Box(8.0, 1.6, PCB_T, align=(Align.CENTER, Align.CENTER, Align.MIN), mode=Mode.SUBTRACT)
    # Four SNIA E3.S clamshell mounting & alignment holes
    for mx, my in [(PCB_L / 2 - 5.5, PCB_W / 2 - 5.5), (PCB_L / 2 - 5.5, -PCB_W / 2 + 5.5), (-PCB_L / 2 + 14.5, PCB_W / 2 - 5.0), (-PCB_L / 2 + 14.5, -PCB_W / 2 + 5.0)]:
        with Locations((mx, my, 0)):
            Cylinder(radius=1.6, height=PCB_T, align=(Align.CENTER, Align.CENTER, Align.MIN), mode=Mode.SUBTRACT)
pcb = pcb_bp.part
pcb.label = "e3s_pcb_104p9x76"
pcb.color = Color(0.06, 0.36, 0.28)
solids.append(pcb)

# 1..3: SFF-TA-1002 2C Segmented Gold Card-Edge Contact Bays (Power/OOB + PCIe x4 1C + x8 2C)
for y_off, h_len in [(-13.2, 9.6), (0.2, 12.6), (12.4, 7.2)]:
    with BuildPart() as f_bp:
        with Locations((-PCB_L / 2 + 4.4, y_off, PCB_T)):
            Box(7.8, h_len, 0.3, align=(Align.CENTER, Align.CENTER, Align.MIN))
    fp = f_bp.part
    fp.label = "sff_ta_1002_gold_bay"
    fp.color = Color(0.88, 0.70, 0.24)
    solids.append(fp)

# 4: 16-Channel Enterprise NVMe Controller ASIC FCBGA Substrate (25x25 mm)
ASIC_X, ASIC_Y = -12.0, 0.0
with BuildPart() as asic_sub_bp:
    with Locations((ASIC_X, ASIC_Y, PCB_T)):
        Box(25.0, 25.0, 1.3, align=(Align.CENTER, Align.CENTER, Align.MIN))
asic_sub = asic_sub_bp.part
asic_sub.label = "nvme_asic_substrate"
asic_sub.color = Color(0.08, 0.24, 0.32)
solids.append(asic_sub)

# 5: Chamfered Brushed-Nickel Controller Heatspreader Lid (20x20x2.4 mm)
with BuildPart() as asic_lid_bp:
    with Locations((ASIC_X, ASIC_Y, PCB_T + 1.3)):
        Box(20.0, 20.0, 2.4, align=(Align.CENTER, Align.CENTER, Align.MIN))
    top_edges = asic_lid_bp.edges().filter_by(lambda e: abs(e.center().Z - (PCB_T + 3.7)) < 0.05)
    chamfer(top_edges, length=0.65)
asic_lid = asic_lid_bp.part
asic_lid.label = "nvme_asic_ihs"
asic_lid.color = Color(0.76, 0.81, 0.86)
solids.append(asic_lid)

# 6..7: Dual LPDDR5-6400 DRAM Packages (upper & lower beside Controller for 1 GiB/TiB L2P)
for dy in (-23.0, 23.0):
    with BuildPart() as d_bp:
        with Locations((-12.0, dy, PCB_T)):
            Box(15.0, 11.5, 1.8, align=(Align.CENTER, Align.CENTER, Align.MIN))
    dp = d_bp.part
    dp.label = "lpddr5_dram"
    dp.color = Color(0.14, 0.19, 0.27)
    solids.append(dp)

# 8..25: 6x Polymer Tantalum PLP Hold-Up Capacitors (front-side rail near rear/top per enterprise E3.S layout)
for i in range(6):
    cx = -24.0 + i * 9.5
    with BuildPart() as c_bp:
        with Locations((cx, 32.2, PCB_T)):
            Box(7.0, 4.2, 2.8, align=(Align.CENTER, Align.CENTER, Align.MIN))
    cp = c_bp.part
    cp.label = f"plp_cap_{i}"
    cp.color = Color(0.88, 0.50, 0.12)
    solids.append(cp)
    for sx in (-3.85, 3.85):
        with BuildPart() as t_bp:
            with Locations((cx + sx, 32.2, PCB_T)):
                Box(0.7, 4.2, 2.6, align=(Align.CENTER, Align.CENTER, Align.MIN))
        tp = t_bp.part
        tp.label = f"cap_term_{i}"
        tp.color = Color(0.80, 0.84, 0.88)
        solids.append(tp)

# 26..28: PMIC Power Controller + Dual Shielded Ferrite Inductors (near 12V SFF-TA-1002 power bay)
with BuildPart() as pmic_bp:
    with Locations((-33.0, -14.0, PCB_T)):
        Box(7.5, 7.5, 1.5, align=(Align.CENTER, Align.CENTER, Align.MIN))
pmic = pmic_bp.part
pmic.label = "pmic_qfn"
pmic.color = Color(0.16, 0.20, 0.28)
solids.append(pmic)

for iy in (10.0, 21.0):
    with BuildPart() as ind_bp:
        with Locations((-33.0, iy, PCB_T)):
            Box(7.0, 7.0, 3.4, align=(Align.CENTER, Align.CENTER, Align.MIN))
    ind = ind_bp.part
    ind.label = "pmic_inductor"
    ind.color = Color(0.36, 0.42, 0.49)
    solids.append(ind)

# 29: Dual-Slot QSPI NOR Secure Boot Flash
with BuildPart() as nor_bp:
    with Locations((4.0, -29.0, PCB_T)):
        Box(6.0, 5.2, 1.2, align=(Align.CENTER, Align.CENTER, Align.MIN))
nor = nor_bp.part
nor.label = "qspi_nor"
nor.color = Color(0.22, 0.27, 0.35)
solids.append(nor)

# 30..35: 6x 3D NAND BGA-152/316 Packages (3x2 enterprise array on right half of 104.9x76mm E3.S PCB: 14x18 mm each)
for c in range(2):
    for r in range(3):
        nx = 18.0 + c * 21.0
        ny = -20.5 + r * 20.5
        with BuildPart() as n_bp:
            with Locations((nx, ny, PCB_T)):
                Box(14.5, 17.5, 2.4, align=(Align.CENTER, Align.CENTER, Align.MIN))
        np_s = n_bp.part
        np_s.label = f"nand_bga_{c}_{r}"
        np_s.color = Color(0.13, 0.17, 0.24)
        solids.append(np_s)

# 36..39: Copper ONFI 5.1 / Toggle DDR Flash Channel Traces (Controller -> NAND array)
for i in range(4):
    ty = -10.5 + i * 7.0
    with BuildPart() as tr_bp:
        with Locations((5.6, ty, PCB_T)):
            Box(8.2, 1.1, 0.25, align=(Align.CENTER, Align.CENTER, Align.MIN))
    tr = tr_bp.part
    tr.label = f"onfi_trace_{i}"
    tr.color = Color(0.84, 0.54, 0.26)
    solids.append(tr)

result = Compound(children=solids)
