"""
Render 4 Print-First Light-Studio Blender 5.3.1 Cycles 3D NAND Physics Plates
(Program, Read, GC Relocation, Block Erase) on transparent white-studio cyclorama
for the printable A4 Engineering Handbook.
"""
import math
import os
import bpy
from mathutils import Euler, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(SCRIPT_DIR, "assets")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for col in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for item in list(col):
            if item.users == 0:
                col.remove(item)


def make_mat(name, color, metallic=0.12, roughness=0.34, emission=None, em_str=0.0, alpha=1.0, coat=0.12):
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


def configure_light_studio():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 36
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
        scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    except Exception:
        pass
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 460
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
        scene.view_settings.exposure = -0.25
    except Exception:
        pass
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        if any(d.type == "METAL" for d in prefs.devices):
            for d in prefs.devices:
                d.use = (d.type == "METAL")
            scene.cycles.device = "GPU"
    except Exception:
        scene.cycles.device = "CPU"

    world = scene.world or bpy.data.worlds.new("PrintStudio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.94, 0.96, 1.0, 1.0)
        bg.inputs["Strength"].default_value = 0.28

    bpy.ops.mesh.primitive_plane_add(size=1.5, location=(0.0, 0.0, -0.0001))
    catcher = bpy.context.active_object
    catcher.is_shadow_catcher = True

    for lname, loc, rot, energy, size, col in [
        ("Key", (0.16, -0.24, 0.34), (math.radians(34), math.radians(14), math.radians(18)), 1.65, 0.24, (1.0, 0.99, 0.97)),
        ("Fill", (-0.26, 0.14, 0.24), (math.radians(52), math.radians(-14), math.radians(-120)), 0.65, 0.28, (0.86, 0.93, 1.0)),
        ("Rim", (0.22, 0.26, 0.18), (math.radians(66), 0.0, math.radians(140)), 0.95, 0.20, (0.92, 0.96, 1.0)),
    ]:
        ld = bpy.data.lights.new(lname, type="AREA")
        ld.energy, ld.size, ld.color = energy, size, col
        lo = bpy.data.objects.new(lname, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = Euler(rot, "XYZ")

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 0.184
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    target = Vector((0.002, -0.001, 0.011))
    cam_dir = Vector((0.36, -0.94, 0.64)).normalized()
    cam_obj.location = target + cam_dir * 0.45
    cam_obj.rotation_euler = (target - cam_obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj


def render_state(state_name):
    clear_scene()
    configure_light_studio()

    m_sub = make_mat("Sub", (0.06, 0.32, 0.28), metallic=0.18, roughness=0.38)
    m_gold = make_mat("Gold", (0.88, 0.66, 0.18), metallic=0.92, roughness=0.24)
    m_copper = make_mat("Copper", (0.78, 0.44, 0.18), metallic=0.88, roughness=0.28)
    m_ctrl = make_mat("Ctrl", (0.14, 0.22, 0.34), metallic=0.38, roughness=0.30)
    m_die = [
        make_mat("Die0", (0.10, 0.20, 0.34), metallic=0.30, roughness=0.30),
        make_mat("Die1", (0.12, 0.30, 0.48), metallic=0.32, roughness=0.28),
        make_mat("Die2", (0.10, 0.42, 0.60), metallic=0.34, roughness=0.26),
        make_mat("Die3", (0.08, 0.54, 0.70), metallic=0.36, roughness=0.24),
    ]
    m_plane_std = make_mat("PlaneStd", (0.16, 0.36, 0.54), metallic=0.25, roughness=0.30)
    m_free = make_mat("Free", (0.76, 0.81, 0.87), metallic=0.05, roughness=0.42)
    m_valid = make_mat("Valid", (0.06, 0.58, 0.38), metallic=0.12, roughness=0.28)
    m_stale = make_mat("Stale", (0.76, 0.12, 0.24), metallic=0.10, roughness=0.30)
    m_prog = make_mat("Prog", (0.06, 0.44, 0.92), metallic=0.14, roughness=0.24, emission=(0.08, 0.48, 0.96), em_str=0.4)
    m_read = make_mat("Read", (0.05, 0.70, 0.44), metallic=0.14, roughness=0.24, emission=(0.06, 0.76, 0.48), em_str=0.4)
    m_gc = make_mat("GC", (0.92, 0.48, 0.06), metallic=0.14, roughness=0.24, emission=(0.95, 0.50, 0.06), em_str=0.4)
    m_erase = make_mat("Erase", (0.56, 0.20, 0.88), metallic=0.14, roughness=0.24, emission=(0.62, 0.24, 0.94), em_str=0.45)
    m_well = make_mat("Well", (0.16, 0.22, 0.30), metallic=0.25, roughness=0.35)
    m_chan = make_mat("Chan", (0.65, 0.72, 0.80), metallic=0.72, roughness=0.24)
    m_nitride = make_mat("Nitride", (0.10, 0.38, 0.62), metallic=0.15, roughness=0.25, alpha=0.72)
    m_bridge = make_mat("Bridge", (0.14, 0.48, 0.76), metallic=0.35, roughness=0.28)

    op_mat = {"program": m_prog, "read": m_read, "gc": m_gc, "erase": m_erase}[state_name]

    add_box("ONFI_Bridge", -76.0, 0.0, 0.0, 8.0, 42.0, 6.0, m_ctrl, bevel=0.3)
    for ch in range(4):
        cy = -15.0 + ch * 10.0
        act = (state_name in ("program", "gc", "erase") and ch in (0, 1)) or (state_name == "read" and ch in (0, 2))
        add_box(f"Ch_{ch}", -59.0, cy, 1.2, 26.0, 2.6, 1.4, op_mat if act else m_copper, bevel=0.15)
        if act:
            for k in range(3):
                add_sphere(f"Pkt_{ch}_{k}", -67.0 + k * 7.5, cy, 3.2, 1.35, op_mat)

    add_box("Pkg", -24.0, 0.0, 0.0, 40.0, 48.0, 2.4, m_sub, bevel=0.25)
    add_box("TSV", -41.5, 0.0, 2.4, 2.2, 36.0, 1.2, m_gold)
    for lun in range(4):
        add_box(f"Die_{lun}", -25.8 + lun * 1.4, -2.2 + lun * 1.2, 2.4 + lun * 2.5, 31.0, 38.0, 2.3, m_die[lun], bevel=0.16)
    TOP_Z = 12.4
    for pidx, (dx, dy) in enumerate([(-7.2, -8.8), (7.2, -8.8), (-7.2, 8.8), (7.2, 8.8)]):
        p_active = (state_name == "gc" and pidx in (0, 1)) or (state_name in ("program", "read", "erase") and pidx == 0)
        add_box(f"Plane_{pidx}", -21.6 + dx, 1.4 + dy, TOP_Z, 12.6, 15.2, 1.5, op_mat if p_active else m_plane_std, bevel=0.18)
        add_box(f"Reg_{pidx}", -21.6 + dx, 1.4 + dy - 8.4, TOP_Z, 11.6, 1.4, 1.1, op_mat if p_active else m_gold)

    add_box("B1", 0.5, -6.5, 13.6, 16.5, 0.55, 0.55, m_bridge)
    add_box("B2", 60.5, -5.0, 14.5, 11.5, 0.55, 0.55, m_bridge)

    if state_name == "program":
        b0 = [m_valid, m_valid, m_stale, m_valid, m_prog, m_free]
        b1 = [m_free] * 6
    elif state_name == "read":
        b0 = [m_valid, m_read, m_stale, m_valid, m_valid, m_free]
        b1 = [m_free] * 6
    elif state_name == "gc":
        b0 = [m_stale, m_gc, m_stale, m_gc, m_stale, m_stale]
        b1 = [m_gc, m_gc, m_free, m_free, m_free, m_free]
    else:
        b0 = [m_erase] * 6
        b1 = [m_valid, m_valid, m_free, m_free, m_free, m_free]

    for b_idx, (bx, pstates) in enumerate([(19.0, b0), (45.0, b1)]):
        wmat = m_erase if (state_name == "erase" and b_idx == 0) else m_well
        add_box(f"Well_{b_idx}", bx, 0.0, 0.0, 21.0, 32.0, 2.2, wmat, bevel=0.25)
        for wl, pmat in enumerate(pstates):
            add_box(f"B{b_idx}_WL{wl}", bx, 0.0, 3.2 + wl * 3.6, 18.4, 28.0, 1.9, pmat, bevel=0.14)
        for r in range(3):
            for c in range(4):
                add_cyl(f"B{b_idx}_P_{r}_{c}", bx - 6.0 + r * 6.0, -10.5 + c * 7.0, 2.2, 0.72, 23.6, m_chan, verts=12)
            add_box(f"B{b_idx}_BL_{r}", bx - 6.0 + r * 6.0, 0.0, 25.8, 1.2, 28.5, 0.9, m_gold)

    if state_name == "gc":
        for step in range(9):
            t = step / 8.0
            add_sphere(f"Arc_{step}", 19.0 + 26.0 * t, -6.0, 26.8 + math.sin(t * math.pi) * 9.5, 1.35 if step % 2 == 0 else 0.95, m_gc)

    CX = 74.0
    add_cyl("CellBase", CX, 0.0, 0.0, 11.0, 2.2, m_sub, verts=28)
    add_cyl("CellCore", CX, 0.0, 2.2, 3.2, 26.0, m_chan, verts=24)
    for ri in range(3):
        rz = 5.0 + ri * 7.5
        rmat = op_mat if (state_name == "erase" or (state_name in ("program", "read") and ri == 1)) else m_gold
        add_cyl(f"Gate_{ri}", CX, 0.0, rz, 8.8, 2.8, rmat, verts=28)
        add_cyl(f"Trap_{ri}", CX, 0.0, rz - 0.6, 5.4, 4.0, m_nitride, verts=24)

    e_count, e_rad = (12, 5.6) if state_name == "program" else (8, 5.6) if state_name == "read" else (9, 5.6) if state_name == "gc" else (10, 9.5)
    for ei in range(e_count):
        ang = (2.0 * math.pi * ei) / e_count
        add_sphere(f"E_{ei}", CX + math.cos(ang) * e_rad, math.sin(ang) * e_rad, 6.4 + (ei % 3) * 7.5, 1.05, op_mat)

    out_png = os.path.join(OUT_DIR, f"nand-light-{state_name}.png")
    bpy.context.scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)


for st in ("program", "read", "gc", "erase"):
    render_state(st)
bpy.context.scene.render.filepath = "//"
print("HANDBOOK_LIGHT_NAND_4_COMPLETE")
