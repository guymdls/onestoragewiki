"""
Blender 5.3+ Cycles Studio — 3D NAND Physical Architecture & Cell Physics Visualizer
Visualizes: ONFI/Toggle Channels -> Stacked Silicon Dies (LUN 0..3) -> 4-Plane Top Die
+ Page/Cache Registers -> Hero 3D Charge-Trap Erase Block 0 (Victim) & Block 1 (Open RU)
with real 3D vertical SONOS Channel Pillars, Wordline Strata, and magnified 3D TLC Cell
Charge-Trap Electron Pillar across 5 live physical operations:
  1. idle    — Steady-state NAND array & TLC charge distribution
  2. program — Host Write / ISPP Program (tPROG 0.3-3ms): data pulse -> WL -> electron injection
  3. read    — Multi-Plane Independent Read (tR 35-90us, IPR): emerald read sense -> ONFI egress
  4. gc      — Garbage Collection & Valid-Page Relocation (WAF): Victim Block 0 -> Open Block 1
  5. erase   — High-Voltage Block Erase (tBERS 3-15ms): violet substrate pulse flushing electrons

Outputs 5 studio Cycles renders into ../public/cad-sprites/nand-sim/ and exports .blend + .glb.
"""
import math
import os
import bpy
from mathutils import Euler, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_DIR = os.path.dirname(SCRIPT_DIR)
OUT_DIR = os.path.join(REPO_DIR, "public", "cad-sprites", "nand-sim")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for col in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for item in list(col):
            if item.users == 0:
                col.remove(item)


def make_mat(name, color, metallic=0.15, roughness=0.32, emission=None, em_str=0.0, alpha=1.0, coat=0.15):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Alpha" in bsdf.inputs and alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission is not None and em_str > 0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (emission[0], emission[1], emission[2], 1.0)
        bsdf.inputs["Emission Strength"].default_value = em_str
    return mat


def add_box(name, cx, cy, z0, sx, sy, sz, mat, bevel=0.0):
    S = 0.001
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(cx * S, cy * S, (z0 + sz * 0.5) * S))
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (sx * S, sy * S, sz * S)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel * S
        mod.segments = 2
    return obj


def add_cyl(name, cx, cy, z0, r, h, mat, verts=18):
    S = 0.001
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r * S, depth=h * S, location=(cx * S, cy * S, (z0 + h * 0.5) * S))
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def add_sphere(name, cx, cy, cz, r, mat):
    S = 0.001
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=r * S, location=(cx * S, cy * S, cz * S))
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def configure_cycles(res_x=960, res_y=540, samples=48):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
        scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    except Exception:
        pass
    scene.cycles.max_bounces = 6
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Punchy"
        scene.view_settings.exposure = -0.25
    except Exception:
        pass
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        metal_devs = [d for d in prefs.devices if d.type == "METAL"]
        if metal_devs:
            for d in prefs.devices:
                d.use = (d.type == "METAL")
            scene.cycles.device = "GPU"
        else:
            prefs.compute_device_type = "NONE"
            scene.cycles.device = "CPU"
    except Exception:
        scene.cycles.device = "CPU"


def setup_scene_and_camera():
    scene = bpy.context.scene
    world = scene.world or bpy.data.worlds.new("NandStudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        # Deep architectural studio slate matching both Light card & Blueprint Dark cleanly
        bg.inputs["Color"].default_value = (0.012, 0.022, 0.044, 1.0)
        bg.inputs["Strength"].default_value = 0.22

    # Seamless deep satin architectural studio floor (oversized so zero corner seams appear)
    floor_mat = make_mat("StudioPlinth", (0.014, 0.024, 0.046), metallic=0.14, roughness=0.55)
    add_box("StudioBase", 0.0, 0.0, -3.0, 520.0, 380.0, 3.0, floor_mat)

    lights = [
        ("Key", (0.14, -0.24, 0.32), (math.radians(36), math.radians(12), math.radians(16)), 1.45, 0.22, (0.96, 0.98, 1.0)),
        ("Fill", (-0.24, 0.14, 0.22), (math.radians(54), math.radians(-14), math.radians(-120)), 0.55, 0.26, (0.72, 0.88, 1.0)),
        ("Rim", (0.22, 0.26, 0.18), (math.radians(68), 0.0, math.radians(142)), 0.95, 0.18, (0.85, 0.95, 1.0)),
    ]
    for lname, loc, rot, energy, size, col in lights:
        ld = bpy.data.lights.new(lname, type="AREA")
        ld.energy = energy
        ld.size = size
        ld.color = col
        lo = bpy.data.objects.new(lname, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = Euler(rot, "XYZ")

    cam_data = bpy.data.cameras.new("NandCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 0.188
    cam_obj = bpy.data.objects.new("NandCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    target = Vector((0.004, -0.002, 0.011))
    cam_dir = Vector((0.42, -0.92, 0.68)).normalized()
    cam_obj.location = target + cam_dir * 0.45
    cam_obj.rotation_euler = (target - cam_obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj


def build_nand_state(state_name):
    clear_scene()
    setup_scene_and_camera()

    # Palette
    m_sub = make_mat("BGA_Sub", (0.04, 0.26, 0.24), metallic=0.22, roughness=0.38)
    m_gold = make_mat("Gold", (0.92, 0.72, 0.22), metallic=0.95, roughness=0.22)
    m_copper = make_mat("Copper", (0.84, 0.50, 0.22), metallic=0.90, roughness=0.26)
    m_die = [
        make_mat("Die0", (0.09, 0.18, 0.30), metallic=0.35, roughness=0.30),
        make_mat("Die1", (0.11, 0.28, 0.44), metallic=0.38, roughness=0.28),
        make_mat("Die2", (0.10, 0.40, 0.56), metallic=0.40, roughness=0.26),
        make_mat("Die3", (0.07, 0.52, 0.66), metallic=0.42, roughness=0.24),
    ]
    m_plane_std = make_mat("PlaneStd", (0.08, 0.22, 0.38), metallic=0.32, roughness=0.28)
    m_plane_act = make_mat("PlaneAct", (0.04, 0.56, 0.38), metallic=0.30, roughness=0.22, emission=(0.05, 0.82, 0.52), em_str=1.2)
    m_plane_prog = make_mat("PlaneProg", (0.04, 0.38, 0.86), metallic=0.30, roughness=0.22, emission=(0.08, 0.52, 1.0), em_str=1.35)
    m_plane_gc = make_mat("PlaneGC", (0.84, 0.42, 0.05), metallic=0.30, roughness=0.22, emission=(0.98, 0.50, 0.06), em_str=1.35)
    m_plane_erase = make_mat("PlaneErase", (0.50, 0.16, 0.88), metallic=0.30, roughness=0.22, emission=(0.64, 0.24, 1.0), em_str=1.6)

    m_free = make_mat("PageFree", (0.10, 0.15, 0.22), metallic=0.14, roughness=0.40)
    m_valid = make_mat("PageValid", (0.05, 0.54, 0.36), metallic=0.22, roughness=0.26, emission=(0.05, 0.70, 0.44), em_str=0.55)
    m_stale = make_mat("PageStale", (0.64, 0.10, 0.20), metallic=0.20, roughness=0.32, emission=(0.78, 0.12, 0.24), em_str=0.55)
    m_prog_glow = make_mat("PageProgGlow", (0.06, 0.48, 0.98), metallic=0.22, roughness=0.18, emission=(0.10, 0.60, 1.0), em_str=2.6)
    m_read_glow = make_mat("PageReadGlow", (0.04, 0.82, 0.48), metallic=0.22, roughness=0.18, emission=(0.08, 0.94, 0.56), em_str=2.6)
    m_gc_glow = make_mat("PageGCGlow", (0.96, 0.48, 0.06), metallic=0.22, roughness=0.18, emission=(1.0, 0.54, 0.08), em_str=2.6)
    m_erase_glow = make_mat("PageEraseGlow", (0.58, 0.20, 0.96), metallic=0.22, roughness=0.18, emission=(0.68, 0.26, 1.0), em_str=2.8)

    m_channel_core = make_mat("SiliconChannel", (0.68, 0.76, 0.86), metallic=0.78, roughness=0.22)
    m_nitride = make_mat("ChargeTrapNitride", (0.10, 0.24, 0.42), metallic=0.22, roughness=0.24, alpha=0.62)
    m_electron = make_mat("ElectronGlow", (0.08, 0.78, 1.0), roughness=0.12, emission=(0.10, 0.85, 1.0), em_str=3.8)
    m_electron_hot = make_mat("ElectronHot", (1.0, 0.62, 0.08), roughness=0.12, emission=(1.0, 0.66, 0.10), em_str=3.8)
    m_electron_eject = make_mat("ElectronEject", (0.76, 0.34, 1.0), roughness=0.12, emission=(0.82, 0.38, 1.0), em_str=3.8)

    # ================================================================
    # ZONE 1 (LEFT, X=-74..-46): 4x ONFI 5.1 / Toggle DDR Flash Channels
    # ================================================================
    bus_glow = {
        "idle": m_copper,
        "program": m_prog_glow,
        "read": m_read_glow,
        "gc": m_gc_glow,
        "erase": m_erase_glow,
    }[state_name]
    add_box("ONFI_HostBridge", -76.0, 0.0, 0.0, 8.0, 42.0, 6.0, make_mat("CtrlBlock", (0.12, 0.22, 0.34), metallic=0.45, roughness=0.30), bevel=0.3)
    for ch in range(4):
        cy = -15.0 + ch * 10.0
        is_active_ch = (state_name in ("program", "gc", "erase") and ch in (0, 1)) or (state_name == "read" and ch in (0, 2))
        add_box(f"ONFI_Ch_{ch}", -59.0, cy, 1.2, 26.0, 2.6, 1.4, bus_glow if is_active_ch else m_copper, bevel=0.15)
        if is_active_ch:
            # Data transfer packet beads on active channel
            for k in range(3):
                px = -67.0 + k * 7.5
                add_sphere(f"ChPkt_{ch}_{k}", px, cy, 3.2, 1.35, bus_glow)

    # ================================================================
    # ZONE 2 (CENTER-LEFT, X=-44..-4): 4x Stacked Silicon Dies (LUN 0..3) + 4 Planes + Page Regs
    # ================================================================
    add_box("Package_BGA", -24.0, 0.0, 0.0, 40.0, 48.0, 2.4, m_sub, bevel=0.25)
    add_box("TSV_Stair_Rail", -41.5, 0.0, 2.4, 2.2, 36.0, 1.2, m_gold)
    for lun in range(4):
        ox = -25.8 + lun * 1.4
        oy = -2.2 + lun * 1.2
        add_box(f"NAND_Die_LUN{lun}", ox, oy, 2.4 + lun * 2.5, 31.0, 38.0, 2.3, m_die[lun], bevel=0.16)

    TOP_Z = 2.4 + 4 * 2.5
    TOP_X, TOP_Y = -21.6, 1.4
    plane_coords = [(-7.2, -8.8), (7.2, -8.8), (-7.2, 8.8), (7.2, 8.8)]
    for pidx, (dx, dy) in enumerate(plane_coords):
        pmat = m_plane_std
        if state_name == "program" and pidx == 0:
            pmat = m_plane_prog
        elif state_name == "read" and pidx == 0:
            pmat = m_plane_act
        elif state_name == "gc" and pidx in (0, 1):
            pmat = m_plane_gc
        elif state_name == "erase" and pidx == 0:
            pmat = m_plane_erase
        add_box(f"Die_Plane_{pidx}", TOP_X + dx, TOP_Y + dy, TOP_Z, 12.6, 15.2, 1.5, pmat, bevel=0.18)
        # 16 KiB Page / Cache Register bar at front of each plane
        reg_mat = bus_glow if pmat is not m_plane_std else m_gold
        add_box(f"PageReg_{pidx}", TOP_X + dx, TOP_Y + dy - 8.4, TOP_Z, 11.6, 1.4, 1.1, reg_mat)

    # Visual Zoom Connector Bridges: Die Plane 0 -> Hero Erase Block 0 -> Magnified TLC Cell
    m_bridge = make_mat("ZoomBridge", (0.28, 0.62, 0.88), metallic=0.45, roughness=0.24, emission=(0.24, 0.68, 0.98), em_str=1.2)
    add_box("Bridge_DieToBlk_Top", 0.5, -6.5, 13.6, 16.5, 0.55, 0.55, m_bridge)
    add_box("Bridge_DieToBlk_Bot", 0.5, 6.5, 3.2, 16.5, 0.55, 0.55, m_bridge)
    add_box("Bridge_BlkToCell_Top", 60.5, -5.0, 14.5, 11.5, 0.55, 0.55, m_bridge)
    add_box("Bridge_BlkToCell_Bot", 60.5, 5.0, 7.5, 11.5, 0.55, 0.55, m_bridge)

    # ================================================================
    # ZONE 3 (CENTER-RIGHT, X=8..54): Hero 3D Erase Blocks (Block 0 Victim & Block 1 Open RU)
    #   Showing 3D Wordline Strata (WL0..WL5), Vertical Channel Pillars & Live Page States!
    # ================================================================
    # Define 6 physical wordline pages for Block 0 (left) and Block 1 (right) per operation state
    # One monotonic story across the Play cycle (stale never becomes valid without erase):
    #   idle    : B0 WL0-1 valid, WL2 stale, WL3 valid, WL4-5 free;   B1 empty (open RU)
    #   program : host write lands on next free wordline B0 WL4
    #   read    : host read senses B0 WL1
    #   gc      : after host overwrites invalidate WL0/WL4/WL5, valid WL1+WL3 relocate -> B1 WL0+WL1
    #   erase   : victim B0 erased (all free); B1 holds the 2 relocated valid pages
    if state_name == "idle":
        b0_states = [m_valid, m_valid, m_stale, m_valid, m_free, m_free]
        b1_states = [m_free] * 6
    elif state_name == "program":
        b0_states = [m_valid, m_valid, m_stale, m_valid, m_prog_glow, m_free]
        b1_states = [m_free] * 6
    elif state_name == "read":
        b0_states = [m_valid, m_read_glow, m_stale, m_valid, m_valid, m_free]
        b1_states = [m_free] * 6
    elif state_name == "gc":
        b0_states = [m_stale, m_gc_glow, m_stale, m_gc_glow, m_stale, m_stale]
        b1_states = [m_gc_glow, m_gc_glow, m_free, m_free, m_free, m_free]
    else:  # erase
        b0_states = [m_erase_glow] * 6
        b1_states = [m_valid, m_valid, m_free, m_free, m_free, m_free]

    for b_idx, (bx, pstates) in enumerate([(19.0, b0_states), (45.0, b1_states)]):
        # Erase Block Substrate Well (P-Well / Substrate Erase Bias)
        well_mat = m_erase_glow if (state_name == "erase" and b_idx == 0) else make_mat(f"BlockWell_{b_idx}", (0.08, 0.14, 0.22), metallic=0.35, roughness=0.34)
        add_box(f"BlockWell_{b_idx}", bx, 0.0, 0.0, 21.0, 32.0, 2.2, well_mat, bevel=0.25)

        # 6 Wordline Page Strata stacked in Z (WL0..WL5)
        for wl, pmat in enumerate(pstates):
            z_wl = 3.2 + wl * 3.6
            add_box(f"Blk{b_idx}_WL{wl}", bx, 0.0, z_wl, 18.4, 28.0, 1.9, pmat, bevel=0.14)

        # 3x4 Vertical 3D Charge-Trap Channel Pillars piercing all Wordlines
        for r in range(3):
            for c in range(4):
                px = bx - 6.0 + r * 6.0
                py = -10.5 + c * 7.0
                add_cyl(f"Blk{b_idx}_Pillar_{r}_{c}", px, py, 2.2, 0.72, 23.6, m_channel_core, verts=12)

        # Top Metal Bitline Rails (BL0..BL2)
        for r in range(3):
            px = bx - 6.0 + r * 6.0
            add_box(f"Blk{b_idx}_BL_{r}", px, 0.0, 25.8, 1.2, 28.5, 0.9, m_gold)

    # Visual Bridge Arc for GC Relocation (Block 0 -> Block 1)
    if state_name == "gc":
        for step in range(9):
            t = step / 8.0
            ax = 19.0 + (45.0 - 19.0) * t
            az = 26.8 + math.sin(t * math.pi) * 9.5
            add_sphere(f"GC_Arc_{step}", ax, -6.0, az, 1.35 if step % 2 == 0 else 0.95, m_gc_glow)

    # ================================================================
    # ZONE 4 (RIGHT, X=66..86): Magnified 3D TLC Charge-Trap Cell Cutaway
    #   Control Gate Rings + Nitride Trap Layer + Electron Spheres (Vth Shift!)
    # ================================================================
    CELL_X, CELL_Y = 74.0, 0.0
    add_cyl("Cell_Base", CELL_X, CELL_Y, 0.0, 11.0, 2.2, m_sub, verts=28)
    # Central Polysilicon Vertical Channel Pillar
    add_cyl("Cell_ChannelCore", CELL_X, CELL_Y, 2.2, 3.2, 26.0, m_channel_core, verts=24)
    # 3 Stacked TLC Control Gate / Wordline Rings
    for ring_i in range(3):
        rz = 5.0 + ring_i * 7.5
        rmat = m_gold
        if state_name == "program" and ring_i == 1:
            rmat = m_prog_glow
        elif state_name == "read" and ring_i == 1:
            rmat = m_read_glow
        elif state_name == "erase":
            rmat = m_erase_glow
        add_cyl(f"Cell_GateRing_{ring_i}", CELL_X, CELL_Y, rz, 8.8, 2.8, rmat, verts=28)
        # Oxide/Nitride Charge-Trap Collar
        add_cyl(f"Cell_Nitride_{ring_i}", CELL_X, CELL_Y, rz - 0.6, 5.4, 4.0, m_nitride, verts=24)

    # Trapped Electrons inside Charge-Trap Nitride (count & radius visually reflect Vth physics!)
    if state_name == "idle":
        e_count, e_rad, e_mat = 6, 5.6, m_electron
    elif state_name == "program":
        e_count, e_rad, e_mat = 12, 5.6, m_electron_hot  # High-Vth ISPP electron injection!
    elif state_name == "read":
        e_count, e_rad, e_mat = 8, 5.6, m_read_glow      # Vread sensing threshold
    elif state_name == "gc":
        e_count, e_rad, e_mat = 10, 5.6, m_electron_hot  # Valid charge being copied out
    else:  # erase
        e_count, e_rad, e_mat = 10, 9.6, m_electron_eject  # Electrons flushed outward out of trap!

    for ei in range(e_count):
        ang = (2.0 * math.pi * ei) / e_count
        rz = 6.4 + (ei % 3) * 7.5
        ex = CELL_X + math.cos(ang) * e_rad
        ey = CELL_Y + math.sin(ang) * e_rad
        add_sphere(f"Electron_{ei}", ex, ey, rz, 1.05, e_mat)

    configure_cycles(960, 540, samples=48)
    out_png = os.path.join(OUT_DIR, f"nand-state-{state_name}.png")
    bpy.context.scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    return out_png


rendered = []
for st in ("idle", "read", "gc", "erase", "program"):
    rendered.append(build_nand_state(st))

# Save the final interactive Program scene as .blend + .glb for direct Blender & CAD Viewport use!
blend_out = os.path.join(SCRIPT_DIR, "nand_physics_studio.blend")
glb_out = os.path.join(SCRIPT_DIR, "nand_physics_studio.glb")
bpy.context.scene.render.filepath = "//"  # relative: never embed absolute host paths in .blend
bpy.ops.wm.save_as_mainfile(filepath=blend_out)
bpy.ops.export_scene.gltf(filepath=glb_out, export_format="GLB", export_image_format="AUTO")
print("BLENDER_NAND_PHYSICS_COMPLETE:", rendered, blend_out, glb_out)
