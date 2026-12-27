"""
Blender 5.3+ Cycles Studio Renderer — Ultra-Detailed Enterprise Storage Hardware Boards
Inspired by ssd-3d PBR craftsmanship (2048px silkscreen + serpentine copper traces +
ENIG gold vias + SMD MLCC arrays + crystal oscillator + status LEDs + laser-etched ICs).

Outputs transparent true-30-degree orthographic isometric PNGs into ../public/cad-sprites/
matching OneStorageWiki's isometric grid (`az=45 deg`, `el=35.264 deg`).
"""
import math
import os
import bpy
from mathutils import Euler, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_DIR = os.path.dirname(SCRIPT_DIR)
TEX_DIR = os.path.join(SCRIPT_DIR, "textures")
OUT_DIR = os.path.join(REPO_DIR, "public", "cad-sprites")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_all_objects():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in list(bpy.data.meshes):
        if block.users == 0:
            bpy.data.meshes.remove(block)
    for mat in list(bpy.data.materials):
        if mat.users == 0:
            bpy.data.materials.remove(mat)


def configure_cycles_transparent(res_x=960, res_y=640, samples=32):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.025
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
        scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    except Exception:
        pass
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transparent_max_bounces = 4
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Standard"
    scene.view_settings.exposure = -0.2
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    # Prefer Apple Metal GPU on macOS, safely falling back to CPU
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


def make_pbr_mat(name, color, metallic=0.0, roughness=0.4, coat=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs and coat > 0:
        bsdf.inputs["Coat Weight"].default_value = coat
    if emission is not None and emission_strength > 0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (emission[0], emission[1], emission[2], 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_textured_mat(name, tex_filename, metallic=0.1, roughness=0.36, coat=0.15):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    tex_path = os.path.join(TEX_DIR, tex_filename)
    if os.path.exists(tex_path):
        img = bpy.data.images.load(tex_path, check_existing=True)
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = img
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def add_box(name, cx, cy, z0, sx, sy, sz, mat, bevel=0.0, top_decal_mat=None, uv_bounds_mm=None):
    """Add a millimeter-scaled box (converted to meters) seated flush at z0."""
    S = 0.001  # mm -> m
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(cx * S, cy * S, (z0 + sz * 0.5) * S))
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (sx * S, sy * S, sz * S)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if top_decal_mat is not None:
        obj.data.materials.append(top_decal_mat)
        # Assign top (+Z) face to material slot 1 with clean planar UV [0..1]
        mesh = obj.data
        if not mesh.uv_layers:
            mesh.uv_layers.new(name="UVMap")
        uv_layer = mesh.uv_layers.active.data
        if uv_bounds_mm is not None:
            bx0, bx1, by0, by1 = uv_bounds_mm
            span_x = max(bx1 - bx0, 1e-6)
            span_y = max(by1 - by0, 1e-6)
            for poly in mesh.polygons:
                if poly.normal.z > 0.7:
                    poly.material_index = 1
                    for li in poly.loop_indices:
                        v = mesh.vertices[mesh.loops[li].vertex_index].co
                        wx = cx + v.x / S
                        wy = cy + v.y / S
                        uv_layer[li].uv = ((wx - bx0) / span_x, (wy - by0) / span_y)
        else:
            xs = [v.co.x for v in mesh.vertices]
            ys = [v.co.y for v in mesh.vertices]
            min_x, max_x = min(xs), max(xs)
            min_y, max_y = min(ys), max(ys)
            span_x = max(max_x - min_x, 1e-6)
            span_y = max(max_y - min_y, 1e-6)
            for poly in mesh.polygons:
                if poly.normal.z > 0.7:
                    poly.material_index = 1
                    for li in poly.loop_indices:
                        v = mesh.vertices[mesh.loops[li].vertex_index].co
                        uv_layer[li].uv = ((v.x - min_x) / span_x, (v.y - min_y) / span_y)
    if bevel > 0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel * S
        mod.segments = 2
        mod.limit_method = "ANGLE"
    return obj


def add_cylinder(name, cx, cy, z0, radius, height, mat, verts=24):
    S = 0.001
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius * S, depth=height * S, location=(cx * S, cy * S, (z0 + height * 0.5) * S))
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def add_smd_mlcc_row(prefix, start_x, start_y, z0, count, step_x, step_y, mat_body, mat_cap):
    for i in range(count):
        x = start_x + i * step_x
        y = start_y + i * step_y
        add_box(f"{prefix}_b_{i}", x, y, z0, 1.8, 1.0, 0.85, mat_body)
        add_box(f"{prefix}_c1_{i}", x - 1.05, y, z0, 0.35, 1.0, 0.85, mat_cap)
        add_box(f"{prefix}_c2_{i}", x + 1.05, y, z0, 0.35, 1.0, 0.85, mat_cap)


def setup_studio_lighting_and_iso_camera(ortho_scale_m, center_m=(0.0, 0.0, 0.004), shadow_catcher_z=0.0):
    scene = bpy.context.scene
    # Soft studio world ambient
    world = scene.world or bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.85, 0.90, 0.98, 1.0)
        bg.inputs["Strength"].default_value = 0.22

    # Transparent shadow catcher floor plane for real soft Cycles contact shadow
    bpy.ops.mesh.primitive_plane_add(size=1.2, location=(center_m[0], center_m[1], shadow_catcher_z - 0.0001))
    catcher = bpy.context.active_object
    catcher.name = "ShadowCatcher"
    catcher.is_shadow_catcher = True

    # 3-Point Softbox Studio Rig (calibrated for 0.35m tabletop macro scale!)
    lights = [
        ("KeyLight", (0.18, -0.22, 0.36), (math.radians(34), math.radians(20), math.radians(28)), 1.85, 0.22, (1.0, 0.98, 0.95)),
        ("FillLight", (-0.26, 0.16, 0.24), (math.radians(52), math.radians(-12), math.radians(-125)), 0.72, 0.28, (0.82, 0.90, 1.0)),
        ("RimLight", (0.24, 0.24, 0.18), (math.radians(66), math.radians(0), math.radians(135)), 1.05, 0.18, (0.90, 0.95, 1.0)),
    ]
    for lname, loc, rot, energy, size, col in lights:
        ldata = bpy.data.lights.new(name=lname, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = col
        lobj = bpy.data.objects.new(name=lname, object_data=ldata)
        bpy.context.collection.objects.link(lobj)
        lobj.location = loc
        lobj.rotation_euler = Euler(rot, "XYZ")

    # Exact True-30-Degree Isometric Orthographic Camera looking from (+X, -Y, +Z) -> center
    # (+X runs down-right matching ELK flow axis; +Y runs up-right; silkscreen reads left-to-right upright!)
    cam_data = bpy.data.cameras.new(name="IsoCamera")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale_m
    cam_obj = bpy.data.objects.new(name="IsoCamera", object_data=cam_data)
    bpy.context.collection.objects.link(cam_obj)
    dist = 0.50
    cam_dir = Vector((1.0, -1.0, 1.1547005)).normalized()  # exact 35.264 deg elevation, -45 deg az -> upright 2:1 iso
    cam_obj.location = Vector(center_m) + cam_dir * dist
    direction = Vector(center_m) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj


def shared_materials():
    return {
        "pcb_edge_emerald": make_pbr_mat("PCBEdgeEmerald", (0.04, 0.22, 0.16), metallic=0.18, roughness=0.45),
        "pcb_edge_navy": make_pbr_mat("PCBEdgeNavy", (0.06, 0.13, 0.24), metallic=0.18, roughness=0.45),
        "gold": make_pbr_mat("GoldENIG", (0.90, 0.70, 0.22), metallic=0.95, roughness=0.22),
        "copper": make_pbr_mat("Copper", (0.82, 0.48, 0.22), metallic=0.92, roughness=0.26),
        "nickel": make_pbr_mat("BrushedNickel", (0.78, 0.82, 0.86), metallic=0.88, roughness=0.24),
        "aluminum": make_pbr_mat("AnodizedAl", (0.72, 0.77, 0.83), metallic=0.85, roughness=0.28),
        "steel": make_pbr_mat("ShieldSteel", (0.64, 0.69, 0.75), metallic=0.84, roughness=0.30),
        "epoxy_dark": make_pbr_mat("EpoxyCharcoal", (0.07, 0.09, 0.13), metallic=0.05, roughness=0.32, coat=0.20),
        "substrate_teal": make_pbr_mat("SubstrateTeal", (0.05, 0.20, 0.26), metallic=0.10, roughness=0.42),
        "tantalum": make_pbr_mat("TantalumAmber", (0.86, 0.42, 0.06), metallic=0.08, roughness=0.28, coat=0.30),
        "ferrite": make_pbr_mat("FerriteInductor", (0.22, 0.25, 0.30), metallic=0.35, roughness=0.48),
        "mlcc_tan": make_pbr_mat("MLCCTan", (0.62, 0.46, 0.28), metallic=0.05, roughness=0.38),
        "ddr_teal": make_pbr_mat("DDR5Teal", (0.06, 0.46, 0.62), metallic=0.55, roughness=0.28),
        "ddr_blue": make_pbr_mat("DDR5Blue", (0.10, 0.34, 0.56), metallic=0.55, roughness=0.28),
        "rc_blue": make_pbr_mat("RCBlueAl", (0.20, 0.42, 0.70), metallic=0.78, roughness=0.28),
        "led_green": make_pbr_mat("LEDGreen", (0.12, 0.92, 0.42), roughness=0.15, emission=(0.15, 1.0, 0.45), emission_strength=4.5),
        "led_amber": make_pbr_mat("LEDAmber", (0.98, 0.62, 0.08), roughness=0.15, emission=(1.0, 0.65, 0.10), emission_strength=4.0),
        "ssd_pcb_top": make_textured_mat("SSD_PCB_Top", "ssd_pcb_top.png", metallic=0.15, roughness=0.34, coat=0.22),
        "host_pcb_top": make_textured_mat("Host_PCB_Top", "host_pcb_top.png", metallic=0.15, roughness=0.34, coat=0.20),
        "pcie_pcb_top": make_textured_mat("PCIe_PCB_Top", "pcie_pcb_top.png", metallic=0.15, roughness=0.34, coat=0.20),
        "decal_asic": make_textured_mat("DecalASIC", "decal_nvme_asic.png", metallic=0.42, roughness=0.42, coat=0.08),
        "decal_cpu": make_textured_mat("DecalCPU", "decal_host_cpu.png", metallic=0.42, roughness=0.42, coat=0.08),
        "decal_nand": make_textured_mat("DecalNAND", "decal_nand_bga.png", metallic=0.08, roughness=0.30, coat=0.25),
        "decal_dram": make_textured_mat("DecalDRAM", "decal_lpddr5.png", metallic=0.08, roughness=0.32, coat=0.22),
    }


def build_and_render_ssd():
    clear_all_objects()
    M = shared_materials()
    PCB_T = 1.8
    # Main E3.S 104.9x76 PCB body (right section 95.3mm + SFF-TA-1002 edge tongue 9.6mm)
    add_box("SSD_PCB_Main", 4.8, 0.0, 0.0, 95.3, 76.0, PCB_T, M["pcb_edge_emerald"], bevel=0.2, top_decal_mat=M["ssd_pcb_top"], uv_bounds_mm=(-52.45, 52.45, -38.0, 38.0))
    add_box("SSD_PCB_Tongue", -47.65, 0.6, 0.0, 9.6, 33.6, PCB_T, M["pcb_edge_emerald"], bevel=0.15, top_decal_mat=M["ssd_pcb_top"], uv_bounds_mm=(-52.45, 52.45, -38.0, 38.0))
    # 12-Layer Copper Laminate Side Accent Strip
    add_box("SSD_Copper_MidLayer", 4.8, 0.0, PCB_T * 0.45, 95.4, 76.1, 0.22, M["copper"])
    # SFF-TA-1002 2C Individual Gold Edge Finger Pins (3 segmented bays)
    for bay_y0, count in [(-15.6, 8), (-4.8, 10), (9.0, 6)]:
        for i in range(count):
            fy = bay_y0 + i * 1.15
            add_box(f"GoldPin_{bay_y0}_{i}", -48.0, fy, PCB_T, 7.6, 0.65, 0.25, M["gold"])

    # 16-Channel NVMe Controller ASIC FCBGA + Chamfered Laser-Etched Nickel IHS
    add_box("ASIC_Sub", -12.0, 0.0, PCB_T, 25.0, 25.0, 1.3, M["substrate_teal"], bevel=0.25)
    add_box("ASIC_IHS", -12.0, 0.0, PCB_T + 1.3, 20.5, 20.5, 2.6, M["nickel"], bevel=0.55, top_decal_mat=M["decal_asic"])
    # Decoupling MLCC ring around Controller ASIC
    add_smd_mlcc_row("ASIC_MLCC_W", -26.0, -7.5, PCB_T, 5, 0.0, 3.6, M["mlcc_tan"], M["nickel"])
    add_smd_mlcc_row("ASIC_MLCC_E", 2.2, -7.5, PCB_T, 5, 0.0, 3.6, M["mlcc_tan"], M["nickel"])

    # Dual LPDDR5-6400 ECC DRAM Packages (laser-etched)
    for idx, dy in enumerate((-23.0, 23.0)):
        add_box(f"LPDDR5_{idx}", -12.0, dy, PCB_T, 15.5, 11.8, 2.0, M["epoxy_dark"], bevel=0.3, top_decal_mat=M["decal_dram"])

    # 6x Enterprise Polymer Tantalum PLP Hold-Up Capacitors (amber body + silver terminals + polarity stripe)
    for i in range(6):
        cx = -24.0 + i * 9.5
        add_box(f"PLP_Cap_{i}", cx, 32.2, PCB_T, 6.8, 4.4, 3.0, M["tantalum"], bevel=0.25)
        add_box(f"PLP_Stripe_{i}", cx - 2.3, 32.2, PCB_T + 3.0, 1.2, 4.2, 0.14, M["gold"])
        add_box(f"PLP_TermL_{i}", cx - 3.75, 32.2, PCB_T, 0.75, 4.4, 2.8, M["nickel"])
        add_box(f"PLP_TermR_{i}", cx + 3.75, 32.2, PCB_T, 0.75, 4.4, 2.8, M["nickel"])

    # PMIC QFN + Dual Shielded Ferrite Inductors + 25MHz TCXO Crystal + QSPI NOR + Status LEDs
    add_box("PMIC_QFN", -33.0, -14.0, PCB_T, 8.0, 8.0, 1.6, M["epoxy_dark"], bevel=0.2)
    for iy in (10.0, 21.0):
        add_box(f"Inductor_{iy}", -33.0, iy, PCB_T, 7.4, 7.4, 3.8, M["ferrite"], bevel=0.4)
    add_box("TCXO_25MHz", -27.5, 1.0, PCB_T, 4.2, 3.2, 1.5, M["nickel"], bevel=0.2)
    add_box("QSPI_NOR", 4.0, -29.0, PCB_T, 6.2, 5.4, 1.3, M["epoxy_dark"], bevel=0.2)
    # Front-edge Activity (Green) & Fault/PLP (Amber) LEDs
    add_box("LED_Activity", 48.0, -24.0, PCB_T, 2.2, 1.6, 1.2, M["led_green"])
    add_box("LED_Status", 48.0, -20.5, PCB_T, 2.2, 1.6, 1.2, M["led_amber"])

    # 6x Laser-Etched 3D NAND BGA-316 Packages (3x2 enterprise array)
    for c in range(2):
        for r in range(3):
            nx, ny = 18.0 + c * 21.0, -20.5 + r * 20.5
            add_box(f"NAND_Sub_{c}_{r}", nx, ny, PCB_T, 15.0, 18.0, 0.55, M["substrate_teal"])
            add_box(f"NAND_Pkg_{c}_{r}", nx, ny, PCB_T + 0.55, 14.4, 17.4, 2.2, M["epoxy_dark"], bevel=0.3, top_decal_mat=M["decal_nand"])

    # Gold M3 Corner Standoff Rings
    for mx, my in [(46.95, 32.5), (46.95, -32.5), (-37.95, 33.0), (-37.95, -33.0)]:
        add_cylinder(f"Standoff_{mx}_{my}", mx, my, PCB_T, 2.2, 0.35, M["gold"])

    configure_cycles_transparent(960, 640, samples=48)
    setup_studio_lighting_and_iso_camera(ortho_scale_m=0.146, center_m=(0.0, 0.0, 0.0028))
    bpy.context.scene.render.filepath = os.path.join(OUT_DIR, "ssd-controller-soc.png")
    bpy.ops.render.render(write_still=True)


def build_and_render_host():
    clear_all_objects()
    M = shared_materials()
    PCB_T = 2.2
    add_box("Host_PCB", 0.0, 0.0, 0.0, 128.0, 96.0, PCB_T, M["pcb_edge_navy"], bevel=0.25, top_decal_mat=M["host_pcb_top"])
    add_box("Host_Copper_Mid", 0.0, 0.0, PCB_T * 0.45, 128.1, 96.1, 0.25, M["copper"])

    # LGA CPU Socket + Retention Frame + Stepped Brushed-Nickel Laser-Etched IHS
    CPU_X, CPU_Y = -14.0, 8.0
    add_box("CPU_Socket", CPU_X, CPU_Y, PCB_T, 40.5, 44.5, 2.6, M["epoxy_dark"], bevel=0.35)
    add_box("CPU_Latch_L", CPU_X - 20.5, CPU_Y, PCB_T + 2.6, 1.4, 42.0, 0.9, M["steel"])
    add_box("CPU_Latch_R", CPU_X + 20.5, CPU_Y, PCB_T + 2.6, 1.4, 42.0, 0.9, M["steel"])
    add_box("CPU_IHS_Base", CPU_X, CPU_Y, PCB_T + 2.6, 33.5, 36.5, 2.2, M["nickel"], bevel=0.45)
    add_box("CPU_IHS_Top", CPU_X, CPU_Y, PCB_T + 4.8, 27.5, 30.5, 2.0, M["nickel"], bevel=0.55, top_decal_mat=M["decal_cpu"])

    # 4x Vertical DDR5-6400 ECC RDIMM Slots + Blades with Top Spreader Ribs & Latches
    for i in range(4):
        dx = 22.0 + i * 7.8
        add_box(f"DIMM_Slot_{i}", dx, 8.0, PCB_T, 3.4, 62.0, 3.6, M["epoxy_dark"], bevel=0.2)
        add_box(f"DIMM_LatchN_{i}", dx, 39.8, PCB_T, 3.2, 2.2, 5.2, M["steel"])
        add_box(f"DIMM_LatchS_{i}", dx, -23.8, PCB_T, 3.2, 2.2, 5.2, M["steel"])
        add_box(f"DIMM_Blade_{i}", dx, 8.0, PCB_T + 3.6, 1.9, 58.0, 16.5, M["ddr_teal"] if i % 2 == 0 else M["ddr_blue"], bevel=0.25)
        add_box(f"DIMM_TopBar_{i}", dx, 8.0, PCB_T + 20.1, 2.3, 58.0, 1.1, M["aluminum"], bevel=0.15)

    # Reinforced Steel-Armored PCIe Gen6 x16 Expansion Slot
    add_box("PCIe_Slot_L", -16.0, -32.6, PCB_T, 56.0, 2.4, 6.6, M["steel"], bevel=0.25)
    add_box("PCIe_Slot_R", -16.0, -27.4, PCB_T, 56.0, 2.4, 6.6, M["steel"], bevel=0.25)
    add_box("PCIe_Slot_Base", -16.0, -30.0, PCB_T, 56.0, 7.6, 2.2, M["epoxy_dark"])
    add_box("PCIe_Slot_Gold", -16.0, -30.0, PCB_T + 2.2, 50.0, 1.6, 0.6, M["gold"])

    # Root Complex / IOMMU Finned Anodized Blue-Aluminum Heatsink
    RC_X, RC_Y = 30.0, -31.0
    add_box("RC_Base", RC_X, RC_Y, PCB_T, 24.5, 20.5, 2.4, M["rc_blue"], bevel=0.3)
    for i in range(6):
        add_box(f"RC_Fin_{i}", RC_X - 10.0 + i * 4.0, RC_Y, PCB_T + 2.4, 1.4, 19.2, 5.2, M["rc_blue"], bevel=0.18)

    # Out-of-Band BMC IC + VRM Power Stage (chokes + MLCCs + LEDs)
    add_box("BMC_IC", -48.0, 14.0, PCB_T, 14.5, 14.5, 2.4, M["epoxy_dark"], bevel=0.25)
    for vy in (-4.0, -14.0, -24.0):
        add_box(f"VRM_Choke_{vy}", -48.0, vy, PCB_T, 8.2, 8.2, 4.4, M["ferrite"], bevel=0.35)
    add_smd_mlcc_row("Host_MLCC", -36.5, -2.0, PCB_T, 6, 0.0, 4.0, M["mlcc_tan"], M["nickel"])
    add_box("Host_LED_Pwr", -56.0, -34.0, PCB_T, 2.4, 1.8, 1.3, M["led_green"])
    for mx, my in [(-58.5, 42.5), (58.5, 42.5), (-58.5, -42.5), (58.5, -42.5)]:
        add_cylinder(f"Host_Ring_{mx}_{my}", mx, my, PCB_T, 2.4, 0.4, M["gold"])

    configure_cycles_transparent(960, 640, samples=48)
    setup_studio_lighting_and_iso_camera(ortho_scale_m=0.178, center_m=(0.0, 0.0, 0.0085))
    bpy.context.scene.render.filepath = os.path.join(OUT_DIR, "host-server-board.png")
    bpy.ops.render.render(write_still=True)


def build_and_render_pcie():
    clear_all_objects()
    M = shared_materials()
    PCB_T = 2.0
    add_box("PCIe_PCB", 0.0, 0.0, 0.0, 104.0, 74.0, PCB_T, M["pcb_edge_navy"], bevel=0.2, top_decal_mat=M["pcie_pcb_top"])
    add_box("PCIe_Copper_Mid", 0.0, 0.0, PCB_T * 0.45, 104.1, 74.1, 0.22, M["copper"])

    # Central PCIe 6.0 Switch ASIC Substrate + CNC Finned Silver Heatsink
    add_box("SW_Sub", 0.0, 0.0, PCB_T, 30.0, 30.0, 1.6, M["substrate_teal"], bevel=0.3)
    add_box("SW_HS_Base", 0.0, 0.0, PCB_T + 1.6, 26.0, 26.0, 2.0, M["aluminum"], bevel=0.3)
    for i in range(7):
        add_box(f"SW_Fin_{i}", 0.0, -10.8 + i * 3.6, PCB_T + 3.6, 25.2, 1.35, 5.2, M["aluminum"], bevel=0.18)

    # 4x PAM4 64 GT/s Retimer BGAs + Decoupling MLCCs
    for rx in (-27.0, 27.0):
        for ry in (-12.0, 12.0):
            add_box(f"RT_{rx}_{ry}", rx, ry, PCB_T, 11.2, 11.2, 2.3, M["epoxy_dark"], bevel=0.28)
            add_box(f"RT_Mark_{rx}_{ry}", rx - 3.6, ry - 3.6, PCB_T + 2.3, 1.6, 1.6, 0.12, M["gold"])
    add_smd_mlcc_row("SW_MLCC_N", -11.0, 19.5, PCB_T, 6, 4.4, 0.0, M["mlcc_tan"], M["nickel"])
    add_smd_mlcc_row("SW_MLCC_S", -11.0, -19.5, PCB_T, 6, 4.4, 0.0, M["mlcc_tan"], M["nickel"])

    # Dual Steel-Shielded EDSFF SFF-TA-1002 Connectors
    for side, cx in [("Up", -46.0), ("Down", 46.0)]:
        add_box(f"Conn_{side}_L", cx - 2.4, 0.0, PCB_T, 2.4, 46.0, 7.8, M["steel"], bevel=0.25)
        add_box(f"Conn_{side}_R", cx + 2.4, 0.0, PCB_T, 2.4, 46.0, 7.8, M["steel"], bevel=0.25)
        add_box(f"Conn_{side}_B", cx, 0.0, PCB_T, 7.2, 46.0, 2.4, M["epoxy_dark"])
        add_box(f"Conn_{side}_G", cx, 0.0, PCB_T + 2.4, 1.6, 41.0, 0.6, M["gold"])

    # Gold differential lanes & Link Status LEDs
    for ly in (-16.0, -8.0, 8.0, 16.0):
        for lx in (-37.5, 37.5):
            add_box(f"Lane_{lx}_{ly}", lx, ly, PCB_T, 8.2, 1.1, 0.26, M["gold"])
    add_box("PCIe_LED_Link", 0.0, -28.0, PCB_T, 2.4, 1.8, 1.3, M["led_green"])
    for mx, my in [(-47.0, 32.0), (47.0, 32.0), (-47.0, -32.0), (47.0, -32.0)]:
        add_cylinder(f"PCIe_Ring_{mx}_{my}", mx, my, PCB_T, 2.2, 0.35, M["gold"])

    configure_cycles_transparent(960, 640, samples=48)
    setup_studio_lighting_and_iso_camera(ortho_scale_m=0.146, center_m=(0.0, 0.0, 0.004))
    bpy.context.scene.render.filepath = os.path.join(OUT_DIR, "pcie-fabric-switch.png")
    bpy.ops.render.render(write_still=True)


def build_and_render_dram():
    clear_all_objects()
    M = shared_materials()
    PCB_T = 1.8
    add_box("DRAM_PCB", 0.0, 0.0, 0.0, 84.0, 32.0, PCB_T, M["substrate_teal"], bevel=0.15)
    for i in range(18):
        add_box(f"DGoldL_{i}", -37.5 + i * 2.0, -14.0, PCB_T, 1.2, 3.6, 0.28, M["gold"])
        add_box(f"DGoldR_{i}", 5.5 + i * 2.0, -14.0, PCB_T, 1.2, 3.6, 0.28, M["gold"])
    for idx, x in enumerate([-33.0, -24.4, -15.8, -7.2, 11.0, 19.6, 28.2, 36.8]):
        add_box(f"DRAM_IC_{idx}", x, 4.5, PCB_T, 6.8, 12.6, 2.1, M["epoxy_dark"], bevel=0.22, top_decal_mat=M["decal_dram"])
    add_box("RCD_PMIC", 1.8, 4.5, PCB_T, 9.2, 13.0, 2.5, M["nickel"], bevel=0.3)
    add_box("Spreader", 0.0, 13.4, PCB_T, 81.0, 3.8, 4.4, M["ddr_teal"], bevel=0.35)
    add_smd_mlcc_row("DRAM_MLCC", -34.0, -6.5, PCB_T, 10, 7.5, 0.0, M["mlcc_tan"], M["nickel"])

    configure_cycles_transparent(720, 480, samples=28)
    setup_studio_lighting_and_iso_camera(ortho_scale_m=0.102, center_m=(0.0, 0.0, 0.0025))
    bpy.context.scene.render.filepath = os.path.join(OUT_DIR, "dram-dimm.png")
    bpy.ops.render.render(write_still=True)


def build_and_render_pmic():
    clear_all_objects()
    M = shared_materials()
    PCB_T = 2.0
    add_box("Pwr_PCB", 0.0, 0.0, 0.0, 76.0, 52.0, PCB_T, M["pcb_edge_emerald"], bevel=0.2)
    add_box("Copper_Bus", 0.0, -1.5, PCB_T, 66.0, 3.2, 0.65, M["copper"])
    for i in range(5):
        cx = -25.0 + i * 12.5
        add_box(f"TCap_{i}", cx, 10.5, PCB_T, 8.6, 15.0, 6.4, M["tantalum"], bevel=0.35)
        add_box(f"TCap_Band_{i}", cx, 15.0, PCB_T + 6.4, 8.4, 2.2, 0.16, M["gold"])
        add_box(f"TTermN_{i}", cx, 18.6, PCB_T, 8.6, 1.2, 6.0, M["nickel"], bevel=0.15)
        add_box(f"TTermS_{i}", cx, 2.4, PCB_T, 8.6, 1.2, 6.0, M["nickel"], bevel=0.15)
    add_box("PMIC_Main", -20.0, -13.0, PCB_T, 14.0, 14.0, 2.4, M["epoxy_dark"], bevel=0.3)
    for i in range(3):
        add_box(f"Choke_{i}", 2.0 + i * 13.5, -13.0, PCB_T, 10.6, 10.6, 5.8, M["ferrite"], bevel=0.45)
    add_smd_mlcc_row("Pwr_MLCC", -28.0, -23.0, PCB_T, 8, 7.6, 0.0, M["mlcc_tan"], M["nickel"])
    add_box("PLP_LED", -32.0, 21.0, PCB_T, 2.4, 1.8, 1.4, M["led_amber"])

    configure_cycles_transparent(720, 480, samples=28)
    setup_studio_lighting_and_iso_camera(ortho_scale_m=0.106, center_m=(0.0, 0.0, 0.0038))
    bpy.context.scene.render.filepath = os.path.join(OUT_DIR, "capacitor-pmic.png")
    bpy.ops.render.render(write_still=True)


def build_and_render_nand_stack():
    clear_all_objects()
    M = shared_materials()
    SUB_T = 2.4
    add_box("BGA_Sub", 0.0, 0.0, 0.0, 46.0, 56.0, SUB_T, M["substrate_teal"], bevel=0.25)
    add_box("Gold_TSV_Rail", -20.0, 0.0, SUB_T, 2.6, 40.0, 1.2, M["gold"])
    die_mats = [
        make_pbr_mat("Die0", (0.10, 0.22, 0.36), metallic=0.35, roughness=0.28),
        make_pbr_mat("Die1", (0.12, 0.34, 0.50), metallic=0.38, roughness=0.26),
        make_pbr_mat("Die2", (0.10, 0.48, 0.62), metallic=0.40, roughness=0.24),
        make_pbr_mat("Die3", (0.06, 0.62, 0.72), metallic=0.42, roughness=0.22),
    ]
    DIE_T = 2.2
    for i in range(4):
        ox, oy = -2.4 + i * 1.6, -2.4 + i * 1.6
        add_box(f"LUN_{i}", ox, oy, SUB_T + i * DIE_T, 34.0, 42.0, DIE_T, die_mats[i], bevel=0.18)
    TOP_Z = SUB_T + 4 * DIE_T
    TOP_OX, TOP_OY = 2.4, 2.4
    p_active = make_pbr_mat("PlaneActive", (0.10, 0.74, 0.52), metallic=0.35, roughness=0.24)
    p_std = make_pbr_mat("PlaneStd", (0.18, 0.54, 0.78), metallic=0.35, roughness=0.26)
    for idx, (px, py) in enumerate([(-7.8, -9.5), (7.8, -9.5), (-7.8, 9.5), (7.8, 9.5)]):
        add_box(f"Plane_{idx}", TOP_OX + px, TOP_OY + py, TOP_Z, 13.5, 16.5, 1.3, p_active if idx == 0 else p_std, bevel=0.18)
    # 3D Charge-Trap Erase Block with vertical pillar columns on Plane 0
    blk_mat = make_pbr_mat("BlockAmber", (0.90, 0.52, 0.10), metallic=0.22, roughness=0.26, coat=0.25)
    add_box("Block_Base", TOP_OX - 7.8, TOP_OY - 9.5, TOP_Z + 1.3, 11.2, 13.6, 4.8, blk_mat, bevel=0.25)
    for r in range(3):
        for c in range(3):
            add_cylinder(f"Pillar_{r}_{c}", TOP_OX - 10.8 + c * 3.0, TOP_OY - 13.0 + r * 3.5, TOP_Z + 6.1, 0.65, 1.6, M["gold"], verts=14)

    configure_cycles_transparent(720, 540, samples=28)
    setup_studio_lighting_and_iso_camera(ortho_scale_m=0.082, center_m=(0.0, 0.0, 0.008))
    bpy.context.scene.render.filepath = os.path.join(OUT_DIR, "nand-3d-stack.png")
    bpy.ops.render.render(write_still=True)


build_and_render_host()
build_and_render_pcie()
build_and_render_dram()
build_and_render_pmic()
build_and_render_nand_stack()
# Render SSD last so saved .blend holds the hero E3.S SSD assembly ready for inspection!
build_and_render_ssd()
bpy.context.scene.render.filepath = "//"  # relative: never embed absolute host paths in saved .blend
print("BLENDER_HW_BOARDS_ALL_6_COMPLETE")
