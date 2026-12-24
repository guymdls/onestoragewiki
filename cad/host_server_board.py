from build123d import *

# Parametric Enterprise Host Server Compute Board with XCAF Studio Colors (mm)
PCB_L, PCB_W, PCB_T = 128.0, 96.0, 2.2
solids = []

# 0: Deep Slate-Navy Enterprise Server Motherboard PCB
with BuildPart() as pcb_bp:
    Box(PCB_L, PCB_W, PCB_T, align=(Align.CENTER, Align.CENTER, Align.MIN))
    for sx in (-PCB_L / 2 + 5.5, PCB_L / 2 - 5.5):
        for sy in (-PCB_W / 2 + 5.5, PCB_W / 2 - 5.5):
            with Locations((sx, sy, 0)):
                Cylinder(radius=2.0, height=PCB_T, align=(Align.CENTER, Align.CENTER, Align.MIN), mode=Mode.SUBTRACT)
pcb = pcb_bp.part
pcb.label = "pcb_slate_navy"
pcb.color = Color(0.11, 0.20, 0.34)
solids.append(pcb)

# 1: LGA CPU Socket Frame (dark anodized titanium)
CPU_X, CPU_Y = -14.0, 8.0
with BuildPart() as sock_bp:
    with Locations((CPU_X, CPU_Y, PCB_T)):
        Box(40.0, 44.0, 2.6, align=(Align.CENTER, Align.CENTER, Align.MIN))
sock = sock_bp.part
sock.label = "cpu_socket_frame"
sock.color = Color(0.18, 0.24, 0.33)
solids.append(sock)

# 2: Multi-Core Server CPU Brushed Nickel IHS Lid
with BuildPart() as ihs_bp:
    with Locations((CPU_X, CPU_Y, PCB_T + 2.6)):
        Box(33.0, 36.0, 2.2, align=(Align.CENTER, Align.CENTER, Align.MIN))
    with Locations((CPU_X, CPU_Y, PCB_T + 4.8)):
        Box(27.0, 30.0, 2.0, align=(Align.CENTER, Align.CENTER, Align.MIN))
    top_e = ihs_bp.edges().filter_by(lambda e: abs(e.center().Z - (PCB_T + 6.8)) < 0.05)
    chamfer(top_e, length=0.6)
ihs = ihs_bp.part
ihs.label = "cpu_ihs_silver"
ihs.color = Color(0.78, 0.83, 0.89)
solids.append(ihs)

# 3: 4x Vertical DDR5-6400 ECC RDIMM Slots + Blades
for i in range(4):
    dx = 22.0 + i * 7.8
    with BuildPart() as sl_bp:
        with Locations((dx, 8.0, PCB_T)):
            Box(3.4, 62.0, 3.6, align=(Align.CENTER, Align.CENTER, Align.MIN))
    sl = sl_bp.part
    sl.label = f"dimm_slot_{i}"
    sl.color = Color(0.13, 0.17, 0.23)
    solids.append(sl)

    with BuildPart() as bl_bp:
        with Locations((dx, 8.0, PCB_T + 3.6)):
            Box(1.8, 58.0, 16.5, align=(Align.CENTER, Align.CENTER, Align.MIN))
    bl = bl_bp.part
    bl.label = f"ddr5_dimm_{i}"
    bl.color = Color(0.08, 0.56, 0.72) if i % 2 == 0 else Color(0.14, 0.44, 0.64)
    solids.append(bl)

# 4: Reinforced Metal-Shielded PCIe Gen6 x16 Slot
with BuildPart() as pcie_slot_bp:
    with Locations((-16.0, -30.0, PCB_T)):
        Box(56.0, 7.6, 6.4, align=(Align.CENTER, Align.CENTER, Align.MIN))
    with Locations((-16.0, -30.0, PCB_T + 2.2)):
        Box(51.0, 2.4, 4.2, align=(Align.CENTER, Align.CENTER, Align.MIN), mode=Mode.SUBTRACT)
pcie_slot = pcie_slot_bp.part
pcie_slot.label = "pcie_slot_steel"
pcie_slot.color = Color(0.72, 0.77, 0.83)
solids.append(pcie_slot)

# 5: Root Complex / IOMMU Heatsink Base + Micro-Fins
RC_X, RC_Y = 30.0, -31.0
with BuildPart() as rc_hs_bp:
    with Locations((RC_X, RC_Y, PCB_T)):
        Box(24.0, 20.0, 2.2, align=(Align.CENTER, Align.CENTER, Align.MIN))
    for i in range(6):
        fx = RC_X - 10.0 + i * 4.0
        with Locations((fx, RC_Y, PCB_T + 2.2)):
            Box(1.4, 19.0, 5.0, align=(Align.CENTER, Align.CENTER, Align.MIN))
rc_hs = rc_hs_bp.part
rc_hs.label = "rc_heatsink"
rc_hs.color = Color(0.28, 0.48, 0.74)
solids.append(rc_hs)

# 6: Out-of-Band BMC Management Controller IC + VRM
with BuildPart() as bmc_bp:
    with Locations((-48.0, 14.0, PCB_T)):
        Box(14.0, 14.0, 2.4, align=(Align.CENTER, Align.CENTER, Align.MIN))
bmc = bmc_bp.part
bmc.label = "bmc_ic"
bmc.color = Color(0.16, 0.21, 0.29)
solids.append(bmc)

with BuildPart() as vrm_bp:
    with Locations((-48.0, -6.0, PCB_T)):
        Box(11.0, 12.0, 4.2, align=(Align.CENTER, Align.CENTER, Align.MIN))
vrm = vrm_bp.part
vrm.label = "vrm_choke"
vrm.color = Color(0.84, 0.52, 0.14)
solids.append(vrm)

# 7: Copper High-Speed PCIe Differential Traces
for i in range(5):
    tx = -26.0 + i * 6.0
    with BuildPart() as tr_bp:
        with Locations((tx, -19.5, PCB_T)):
            Box(1.4, 11.0, 0.3, align=(Align.CENTER, Align.CENTER, Align.MIN))
    tr = tr_bp.part
    tr.label = f"copper_trace_{i}"
    tr.color = Color(0.86, 0.58, 0.26)
    solids.append(tr)

result = Compound(children=solids)
