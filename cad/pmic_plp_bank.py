from build123d import *

# Parametric Enterprise PMIC & Tantalum PLP Hold-Up Capacitor Bank (mm)
solids = []

# 0: Heavy-Copper Power Stage PCB
PCB_L, PCB_W, PCB_T = 76.0, 52.0, 2.0
with BuildPart() as pcb_bp:
    Box(PCB_L, PCB_W, PCB_T, align=(Align.CENTER, Align.CENTER, Align.MIN))
pcb = pcb_bp.part
pcb.label = "power_pcb_slate"
pcb.color = Color(0.11, 0.25, 0.23)
solids.append(pcb)

# 1: 5x Molded Enterprise Tantalum PLP Hold-Up Capacitors (amber body)
with BuildPart() as caps_bp:
    for i in range(5):
        cx = -25.0 + i * 12.5
        with Locations((cx, 10.5, PCB_T)):
            Box(8.6, 15.0, 6.4, align=(Align.CENTER, Align.CENTER, Align.MIN))
caps = caps_bp.part
caps.label = "tantalum_caps_amber"
caps.color = Color(0.86, 0.50, 0.10)
solids.append(caps)

# 2: Silver Cathode / Anode End-Caps seated flush beside tantalum bodies
with BuildPart() as ends_bp:
    for i in range(5):
        cx = -25.0 + i * 12.5
        with Locations((cx, 10.5 + 7.5 + 0.6, PCB_T)):
            Box(8.6, 1.2, 6.0, align=(Align.CENTER, Align.CENTER, Align.MIN))
        with Locations((cx, 10.5 - 7.5 - 0.6, PCB_T)):
            Box(8.6, 1.2, 6.0, align=(Align.CENTER, Align.CENTER, Align.MIN))
ends = ends_bp.part
ends.label = "cap_terminals_silver"
ends.color = Color(0.78, 0.82, 0.86)
solids.append(ends)

# 3: Multi-Phase Buck PMIC QFN + 3x Shielded Ferrite Power Inductors
with BuildPart() as pmic_bp:
    with Locations((-20.0, -13.0, PCB_T)):
        Box(14.0, 14.0, 2.4, align=(Align.CENTER, Align.CENTER, Align.MIN))
pmic = pmic_bp.part
pmic.label = "pmic_ic_charcoal"
pmic.color = Color(0.14, 0.17, 0.22)
solids.append(pmic)

with BuildPart() as ind_bp:
    for i in range(3):
        ix = 2.0 + i * 13.5
        with Locations((ix, -13.0, PCB_T)):
            Box(10.5, 10.5, 5.8, align=(Align.CENTER, Align.CENTER, Align.MIN))
ind = ind_bp.part
ind.label = "inductors_gunmetal"
ind.color = Color(0.32, 0.37, 0.44)
solids.append(ind)

# 4: Copper Power Busbar
with BuildPart() as bus_bp:
    with Locations((0.0, -1.5, PCB_T)):
        Box(64.0, 2.8, 0.6, align=(Align.CENTER, Align.CENTER, Align.MIN))
bus = bus_bp.part
bus.label = "copper_power_busbar"
bus.color = Color(0.82, 0.48, 0.24)
solids.append(bus)

result = Compound(children=solids)
