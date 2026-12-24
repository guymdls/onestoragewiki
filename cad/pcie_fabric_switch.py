from build123d import *

# Parametric PCIe 6.0 Switch, Retimer & EDSFF Interconnect Backplane with XCAF Studio Colors (mm)
PCB_L, PCB_W, PCB_T = 104.0, 74.0, 2.0
solids = []

# 0: High-Speed Blue-Indigo PCIe 6.0 Interconnect PCB
with BuildPart() as pcb_bp:
    Box(PCB_L, PCB_W, PCB_T, align=(Align.CENTER, Align.CENTER, Align.MIN))
    for sx in (-PCB_L / 2 + 5.0, PCB_L / 2 - 5.0):
        for sy in (-PCB_W / 2 + 5.0, PCB_W / 2 - 5.0):
            with Locations((sx, sy, 0)):
                Cylinder(radius=1.8, height=PCB_T, align=(Align.CENTER, Align.CENTER, Align.MIN), mode=Mode.SUBTRACT)
pcb = pcb_bp.part
pcb.label = "pcb_pcie_indigo"
pcb.color = Color(0.12, 0.23, 0.42)
solids.append(pcb)

# 1: Central PCIe 6.0 Switch ASIC Substrate + Finned Silver Heatsink
with BuildPart() as sw_sub_bp:
    with Locations((0.0, 0.0, PCB_T)):
        Box(30.0, 30.0, 1.6, align=(Align.CENTER, Align.CENTER, Align.MIN))
sw_sub = sw_sub_bp.part
sw_sub.label = "switch_substrate"
sw_sub.color = Color(0.10, 0.34, 0.46)
solids.append(sw_sub)

with BuildPart() as sw_hs_bp:
    with Locations((0.0, 0.0, PCB_T + 1.6)):
        Box(26.0, 26.0, 1.8, align=(Align.CENTER, Align.CENTER, Align.MIN))
    for i in range(7):
        fy = -10.8 + i * 3.6
        with Locations((0.0, fy, PCB_T + 3.4)):
            Box(25.0, 1.3, 4.8, align=(Align.CENTER, Align.CENTER, Align.MIN))
sw_hs = sw_hs_bp.part
sw_hs.label = "switch_heatsink_silver"
sw_hs.color = Color(0.76, 0.82, 0.88)
solids.append(sw_hs)

# 2: 4x PCIe 6.0 PAM4 64 GT/s Retimer FCBGA Packages
for rx in (-27.0, 27.0):
    for ry in (-12.0, 12.0):
        with BuildPart() as rt_bp:
            with Locations((rx, ry, PCB_T)):
                Box(11.0, 11.0, 2.2, align=(Align.CENTER, Align.CENTER, Align.MIN))
        rt = rt_bp.part
        rt.label = "retimer_ic"
        rt.color = Color(0.15, 0.20, 0.28)
        solids.append(rt)

# 3: Upstream Host & Downstream EDSFF SFF-TA-1002 Steel-Shielded Connectors
for cx in (-PCB_L / 2 + 6.0, PCB_L / 2 - 6.0):
    with BuildPart() as c_bp:
        with Locations((cx, 0.0, PCB_T)):
            Box(7.2, 46.0, 7.6, align=(Align.CENTER, Align.CENTER, Align.MIN))
        with Locations((cx, 0.0, PCB_T + 2.5)):
            Box(2.4, 41.0, 5.1, align=(Align.CENTER, Align.CENTER, Align.MIN), mode=Mode.SUBTRACT)
    cn = c_bp.part
    cn.label = "edsff_connector_steel"
    cn.color = Color(0.70, 0.76, 0.82)
    solids.append(cn)

# 4: Gold Differential PCIe Gen6 Lane Pairs
for ly in (-16.0, -8.0, 8.0, 16.0):
    for lx in (-37.5, 37.5):
        with BuildPart() as ln_bp:
            with Locations((lx, ly, PCB_T)):
                Box(8.0, 1.2, 0.3, align=(Align.CENTER, Align.CENTER, Align.MIN))
        ln = ln_bp.part
        ln.label = "gold_lane"
        ln.color = Color(0.88, 0.70, 0.24)
        solids.append(ln)

result = Compound(children=solids)
