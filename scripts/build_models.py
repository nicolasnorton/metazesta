import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import numpy as np

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "assets")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_or_make_mat(name, base_color=(0.05, 0.05, 0.06, 1.0), metallic=0.2, roughness=0.2):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = base_color
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
    return mat


def make_obj(name, bm, mat=None, parent=None, smooth=True):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def apply_triplanar_uv(obj, scale=3.2):
    """Assign uniform box/triplanar UVs to any mesh object so tiled PBR textures keep even density."""
    if obj.type != "MESH" or not obj.data.polygons:
        return
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv_layer = mesh.uv_layers.active.data
    verts = mesh.vertices
    sx, sy, sz = obj.scale
    for poly in mesh.polygons:
        nx, ny, nz = abs(poly.normal.x), abs(poly.normal.y), abs(poly.normal.z)
        for li in poly.loop_indices:
            co = verts[mesh.loops[li].vertex_index].co
            vx, vy, vz = co.x * sx, co.y * sy, co.z * sz
            if nz >= nx and nz >= ny:
                uv_layer[li].uv = (vx * scale, vy * scale)
            elif nx >= ny and nx >= nz:
                uv_layer[li].uv = (vy * scale, vz * scale)
            else:
                uv_layer[li].uv = (vx * scale, vz * scale)


def make_empty(name, loc=(0, 0, 0), parent=None):
    emp = bpy.data.objects.new(name, None)
    emp.location = loc
    bpy.context.scene.collection.objects.link(emp)
    if parent:
        emp.parent = parent
    return emp


def add_solidify_bevel_subsurf(obj, thickness=0.02, bevel=0.008, subsurf=1):
    if thickness > 0:
        sol = obj.modifiers.new("Solidify", "SOLIDIFY")
        sol.thickness = thickness
        sol.offset = 0.0
        sol.use_rim = True
    if bevel > 0:
        bev = obj.modifiers.new("Bevel", "BEVEL")
        bev.width = bevel
        bev.segments = 2
        bev.limit_method = "ANGLE"
        bev.angle_limit = math.radians(32)
    if subsurf > 0:
        sub = obj.modifiers.new("Subsurf", "SUBSURF")
        sub.levels = subsurf
        sub.render_levels = subsurf


def add_faceted_armor_modifiers(obj, thickness=0.004, bevel=0.0011, split_deg=24):
    """Crisp flat-faceted stealth armor modifiers with sharp specular chamfers and zero tubular smoothing."""
    if thickness > 0:
        sol = obj.modifiers.new("Solidify", "SOLIDIFY")
        sol.thickness = thickness
        sol.offset = 0.0
        sol.use_rim = True
    if bevel > 0:
        bev = obj.modifiers.new("Bevel", "BEVEL")
        bev.width = bevel
        bev.segments = 2
        bev.limit_method = "ANGLE"
        bev.angle_limit = math.radians(20)
    es = obj.modifiers.new("EdgeSplit", "EDGE_SPLIT")
    es.split_angle = math.radians(split_deg)
    es.use_edge_angle = True


def make_faceted_grid_obj(name, grid_pts, mat, parent, thickness=0.004, bevel=0.0011, split_deg=24):
    """Build a crisp flat-shaded faceted panel object directly from an explicit 2D grid of (x, y, z) coordinates."""
    bm = bmesh.new()
    rows = len(grid_pts)
    cols = len(grid_pts[0])
    verts = [[bm.verts.new(pt) for pt in row] for row in grid_pts]
    bm.verts.ensure_lookup_table()
    uv_layer = bm.loops.layers.uv.verify()
    for r in range(rows - 1):
        for c in range(cols - 1):
            try:
                f = bm.faces.new((verts[r][c], verts[r][c + 1], verts[r + 1][c + 1], verts[r + 1][c]))
                u0, u1 = c / max(1, cols - 1), (c + 1) / max(1, cols - 1)
                v0, v1 = r / max(1, rows - 1), (r + 1) / max(1, rows - 1)
                f.loops[0][uv_layer].uv = (u0, v0)
                f.loops[1][uv_layer].uv = (u1, v0)
                f.loops[2][uv_layer].uv = (u1, v1)
                f.loops[3][uv_layer].uv = (u0, v1)
            except ValueError:
                pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    obj = make_obj(name, bm, mat, parent=parent, smooth=False)
    add_faceted_armor_modifiers(obj, thickness=thickness, bevel=bevel, split_deg=split_deg)
    return obj


def create_lofted_grid(bm, rows, cols, fn, closed_u=False):
    verts = []
    uvs = []
    for ir in range(rows):
        v = ir / max(1, rows - 1)
        row = []
        uv_row = []
        for ic in range(cols):
            u = ic / (cols if closed_u else max(1, cols - 1))
            pt = fn(u, v)
            row.append(bm.verts.new(pt))
            uv_row.append((u, v))
        verts.append(row)
        uvs.append(uv_row)
    bm.verts.ensure_lookup_table()
    uv_layer = bm.loops.layers.uv.verify()
    for ir in range(rows - 1):
        v0_val = ir / max(1, rows - 1)
        v1_val = (ir + 1) / max(1, rows - 1)
        max_c = cols if closed_u else cols - 1
        for ic in range(max_c):
            u0_val = ic / (cols if closed_u else max(1, cols - 1))
            u1_val = (ic + 1) / (cols if closed_u else max(1, cols - 1))
            ic_next = (ic + 1) % cols if closed_u else ic + 1
            v0 = verts[ir][ic]
            v1 = verts[ir][ic_next]
            v2 = verts[ir + 1][ic_next]
            v3 = verts[ir + 1][ic]
            try:
                f = bm.faces.new((v0, v1, v2, v3))
                f.loops[0][uv_layer].uv = (u0_val, v0_val)
                f.loops[1][uv_layer].uv = (u1_val, v0_val)
                f.loops[2][uv_layer].uv = (u1_val, v1_val)
                f.loops[3][uv_layer].uv = (u0_val, v1_val)
            except ValueError:
                pass
    return verts


def export_glb(objects, filepath):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
    )
    print(f"Exported: {filepath} ({os.path.getsize(filepath)} bytes)")


# =============================================================================
# 1. BUILD ASH VEIL HERO AUTOMATON (ash-veil.glb)
# =============================================================================
def build_ryujin():
    clear_scene()
    mat_kasa = get_or_make_mat("Mat_KasaLacquer", (0.04, 0.045, 0.055, 1), 0.25, 0.30)
    mat_lacquer = get_or_make_mat("Mat_Lacquer", (0.015, 0.018, 0.022, 1), 0.22, 0.14)
    mat_titanium = get_or_make_mat("Mat_Titanium", (0.62, 0.65, 0.68, 1), 0.92, 0.22)
    mat_dark = get_or_make_mat("Mat_DarkMetal", (0.06, 0.065, 0.075, 1), 0.85, 0.36)
    mat_wool = get_or_make_mat("Mat_PleatedWool", (0.03, 0.034, 0.04, 1), 0.04, 0.86)
    mat_visor = get_or_make_mat("Mat_VisorEmissive", (1.0, 0.08, 0.05, 1), 0.0, 0.1)
    mat_ocular = get_or_make_mat("Mat_OcularDark", (0.02, 0.01, 0.01, 1), 0.1, 0.05)
    mat_cavity = get_or_make_mat("Mat_CavityDark", (0.014, 0.016, 0.019, 1), 0.20, 0.58)
    mat_crimson_seam = get_or_make_mat("Mat_CrimsonSeam", (0.45, 0.04, 0.03, 1), 0.3, 0.25)

    root = make_empty("RyujinRoot", (0, 0, 0))
    # Heroic ~9-head gunslinger scale:
    # Origin (0,0,0) = base of throat / top of sternum; boots rest on Z = -1.62; cowboy crown apex at Z ~ +0.34.
    # Blender Z-up, -Y-front -> Three.js Y-up, +Z-front.
    HEAD_SCALE = 0.220
    head_pivot = make_empty("HeadPivot", (0, 0, 0.108), parent=root)

    # -------------------------------------------------------------------------
    # A. SCULPTED GUNSLINGER COWBOY HAT (Sweet-Spot Brow Fit, Clear Visor)
    # -------------------------------------------------------------------------
    # Keep anchor name KasaGroup so downstream runtime rain-drip parenting works uniformly.
    kasa_group = make_empty("KasaGroup", (0, 0.002, 0.047), parent=head_pivot)
    kasa_group.rotation_euler = Euler((0.0, 0, 0))

    # 1. Soft Organic Cattleman-Crease Cowboy Crown tailored snugly to brow
    bm_crown = bmesh.new()
    crown_rows = 24
    crown_cols = 64

    def cowboy_crown_fn(u, v):
        theta = u * math.pi * 2.0
        cos_t = math.cos(theta)
        sin_t = math.sin(theta)
        top_taper = 1.0 - 0.26 * math.pow(v, 1.15)
        cap_collapse = 1.0 - 0.94 * math.pow(max(0.0, (v - 0.80) / 0.20), 1.5)
        rx = 0.098 * top_taper * cap_collapse
        ry = 0.115 * top_taper * cap_collapse
        px = cos_t * rx
        py = sin_t * ry

        # Natural front temple pinches
        front_weight = max(0.0, (-py - 0.004) / 0.100)
        pinch_v = math.sin(min(1.0, max(0.0, (v - 0.28) / 0.60)) * math.pi)
        pinch_in = 0.020 * front_weight * pinch_v * (abs(cos_t) ** 0.72)
        px *= (1.0 - pinch_in / max(0.025, rx))

        # Height 0.136m & soft organic cattleman center crease
        h_profile = math.sin(min(1.0, v / 0.88) * math.pi * 0.5) if v < 0.88 else 1.0
        base_z = 0.136 * math.pow(h_profile, 0.86)
        crease_v = max(0.0, (v - 0.45) / 0.55)
        crease_smooth = crease_v * crease_v * (3.0 - 2.0 * crease_v)
        center_dip = 0.026 * math.exp(-((px / 0.034) ** 2)) * crease_smooth
        side_crown_bump = 0.008 * math.exp(-(((abs(px) - 0.042) / 0.022) ** 2)) * crease_smooth
        return (px, py, base_z - center_dip + side_crown_bump)

    create_lofted_grid(bm_crown, crown_rows, crown_cols, cowboy_crown_fn, closed_u=True)
    bm_crown.verts.ensure_lookup_table()
    top_ring = bm_crown.verts[-crown_cols:]
    ridge_center = bm_crown.verts.new((0.0, 0.0, 0.136 - 0.026))
    for i in range(crown_cols):
        bm_crown.faces.new((top_ring[i], top_ring[(i + 1) % crown_cols], ridge_center))
    bmesh.ops.recalc_face_normals(bm_crown, faces=bm_crown.faces[:])
    make_obj("CowboyCrown", bm_crown, mat_kasa, parent=kasa_group)

    # 2. Compact Expressive Saddle Brim (tighter span & curled sides matching reference)
    bm_brim = bmesh.new()
    brim_rows = 22
    brim_cols = 96

    def cowboy_brim_point(theta, v):
        cos_t = math.cos(theta)
        sin_t = math.sin(theta)
        rx = 0.095 + (0.198 - 0.095) * v
        ry = 0.112 + (0.232 - 0.112) * v
        px = cos_t * rx
        py = sin_t * ry
        side_curl = 0.044 * math.pow(v, 1.38) * (cos_t ** 2)
        outer_lip = 0.006 * max(0.0, (v - 0.78) / 0.22) * (cos_t ** 2)
        front_dip = -0.004 * math.pow(v, 1.25) * math.pow(max(0.0, -sin_t), 1.6)
        rear_kick = 0.015 * math.pow(v, 1.30) * math.pow(max(0.0, sin_t), 1.5)
        pz = 0.002 + side_curl + outer_lip + front_dip + rear_kick
        return (px, py, pz)

    def cowboy_brim_fn(u, v):
        return cowboy_brim_point(u * math.pi * 2.0, v)

    create_lofted_grid(bm_brim, brim_rows, brim_cols, cowboy_brim_fn, closed_u=True)
    bmesh.ops.recalc_face_normals(bm_brim, faces=bm_brim.faces[:])
    brim_obj = make_obj("CowboyBrim", bm_brim, mat_kasa, parent=kasa_group)
    add_solidify_bevel_subsurf(brim_obj, thickness=0.0072, bevel=0.0018, subsurf=0)
    brim_obj.modifiers["Solidify"].offset = -1.0

    # 3. Clean Matte Dark Leather Hatband
    bm_band = bmesh.new()
    def hatband_fn(u, v):
        th = u * math.pi * 2.0
        z = 0.002 + v * 0.014
        rx = 0.099 * (1.0 - 0.022 * v)
        ry = 0.116 * (1.0 - 0.022 * v)
        return (math.cos(th) * rx, math.sin(th) * ry, z)
    create_lofted_grid(bm_band, 4, 48, hatband_fn, closed_u=True)
    band_obj = make_obj("CowboyBand", bm_band, mat_dark, parent=kasa_group)
    add_solidify_bevel_subsurf(band_obj, thickness=0.0018, bevel=0.0005, subsurf=0)

    # -------------------------------------------------------------------------
    # B. STEALTH-V CYBER-HELMET HEAD (Reference-Matched Smooth Satin Obsidian)
    # -------------------------------------------------------------------------
    def build_head_shell(parent_obj, prefix="", head_scale=0.220):
        S = head_scale
        parts = []

        # 1. Cranium core dome (narrowed below visor so hollowed sub-cheek recesses stay deep & clean)
        bm_c = bmesh.new()
        bmesh.ops.create_uvsphere(bm_c, u_segments=44, v_segments=28, radius=0.47 * S)
        for v in bm_c.verts:
            v.co.x *= 0.86
            v.co.y *= 1.00
            v.co.z *= 1.10
            if v.co.z < 0.0:
                t = (-v.co.z) / (0.50 * S)
                v.co.x *= max(0.46, 1.0 - t * 0.48)
                v.co.y *= max(0.56, 1.0 - t * 0.36)
            v.co.z += 0.05 * S
        parts.append(make_obj(f"{prefix}CraniumCore", bm_c, mat_dark, parent=parent_obj))

        # 2. Smooth Curved Brow Armor Hood (clean shelf above visor so crimson visor is un-occluded)
        for seg_name, a0, a1 in [("Center", -46, 46), ("L", -104, -47), ("R", 47, 104)]:
            bm_b = bmesh.new()
            def brow_fn(u, v, a_start=a0, a_end=a1, sname=seg_name):
                ang = math.radians(a_start + u * (a_end - a_start))
                up_out = 0.020 * S * (abs(ang) / math.radians(46.0)) ** 1.25
                z = (0.144 + v * 0.34) * S + up_out * (1.0 - v)
                r = 0.478 * S * (1.0 - 0.38 * math.pow(v, 1.65))
                v_peak = max(0.0, 1.0 - abs(ang) / 0.55)
                dip = -0.016 * S * v_peak * (1.0 - v * 0.85)
                hood_jut = (0.016 * S * (1.0 - min(1.0, v * 2.0)) if sname == "Center" else 0.008 * S * (1.0 - v))
                return (math.sin(ang) * (r * 0.90), -math.cos(ang) * (r * 1.04 + hood_jut) - 0.010 * S, z + dip)
            create_lofted_grid(bm_b, 16, 28, brow_fn)
            brow = make_obj(f"{prefix}BrowArmor_{seg_name}", bm_b, mat_lacquer, parent=parent_obj)
            add_solidify_bevel_subsurf(brow, thickness=0.018 * S, bevel=0.005 * S, subsurf=0)
            parts.append(brow)

        # Subtle dark almond ocular pockets recessed cleanly behind visor slit
        for side, name in [(-1, "OcularWellL"), (1, "OcularWellR")]:
            bm_o = bmesh.new()
            bmesh.ops.create_uvsphere(bm_o, u_segments=16, v_segments=10, radius=0.030 * S)
            for v in bm_o.verts:
                v.co.x *= 1.35
                v.co.y *= 0.42
                v.co.z *= 0.36
            oc = make_obj(f"{prefix}{name}", bm_o, mat_ocular, parent=parent_obj)
            oc.location = (side * 0.140 * S, -0.460 * S, 0.094 * S)
            oc.rotation_euler = Euler((math.radians(8), side * math.radians(-14), side * math.radians(18)))
            parts.append(oc)

        # Subtle central forehead seam (clean satin obsidian brow with no silver temple/forehead plates)
        bm_bs = bmesh.new()
        def brow_seam_fn(u, v):
            ang = math.radians(-1.8 + u * 3.6)
            z = (0.144 + v * 0.068) * S
            r = (0.480 - 0.008 * v * v) * S
            return (math.sin(ang) * r * 0.90, -math.cos(ang) * r * 1.04 - 0.008 * S, z)
        create_lofted_grid(bm_bs, 6, 4, brow_seam_fn)
        bseam = make_obj(f"{prefix}BrowSeam", bm_bs, mat_cavity, parent=parent_obj)
        add_solidify_bevel_subsurf(bseam, thickness=0.007 * S, bevel=0.0, subsurf=0)
        parts.append(bseam)

        # 3. Deep Recessed Optical Visor Channel, Machined Bezel Rails & Gull-Wing Crimson LED Slit
        bm_vc = bmesh.new()
        def chamber_fn(u, v):
            ang = math.radians(-48 + u * 96)
            up_sweep = 0.024 * S * (abs(u * 2.0 - 1.0) ** 1.35)
            z = (0.056 + v * 0.096) * S + up_sweep
            r = (0.474 + 0.012 * (1.0 - abs(v - 0.5) * 2.0)) * S
            return (math.sin(ang) * r * 0.90, -math.cos(ang) * r * 1.04, z)
        create_lofted_grid(bm_vc, 6, 22, chamber_fn)
        chamber = make_obj(f"{prefix}VisorChamber", bm_vc, mat_cavity, parent=parent_obj)
        add_solidify_bevel_subsurf(chamber, thickness=0.022 * S, bevel=0.004 * S, subsurf=0)
        parts.append(chamber)

        for bz_name, z0_bz, z1_bz in [("Top", 0.130, 0.148), ("Bot", 0.054, 0.070)]:
            bm_bz = bmesh.new()
            def bezel_fn(u, v, zb0=z0_bz, zb1=z1_bz):
                ang = math.radians(-46 + u * 92)
                up_sweep = 0.025 * S * (abs(u * 2.0 - 1.0) ** 1.35)
                z = (zb0 + v * (zb1 - zb0)) * S + up_sweep
                r = 0.496 * S
                return (math.sin(ang) * r * 0.90, -math.cos(ang) * r * 1.04, z)
            create_lofted_grid(bm_bz, 4, 24, bezel_fn)
            bezel = make_obj(f"{prefix}VisorBezel_{bz_name}", bm_bz, mat_dark, parent=parent_obj)
            add_faceted_armor_modifiers(bezel, thickness=0.009 * S, bevel=0.0018 * S, split_deg=38)
            parts.append(bezel)

        bm_vs = bmesh.new()
        def slit_fn(u, v):
            ang = math.radians(-42 + u * 84)
            taper = 0.24 + 0.76 * math.sin(u * math.pi) ** 0.32
            up_sweep = 0.026 * S * (abs(u * 2.0 - 1.0) ** 1.35)
            z = (0.094 + (v - 0.5) * 0.048 * taper) * S + up_sweep
            r = (0.500 - 0.016 * ((u * 2.0 - 1.0) ** 2)) * S
            return (math.sin(ang) * r * 0.90, -math.cos(ang) * r * 1.04, z)
        create_lofted_grid(bm_vs, 6, 36, slit_fn)
        visor_slit = make_obj(f"{prefix}VisorSlit", bm_vs, mat_visor, parent=parent_obj)
        add_solidify_bevel_subsurf(visor_slit, thickness=0.008 * S, bevel=0.0, subsurf=0)
        parts.append(visor_slit)

        # 4. Shared Stealth-Skull Parametric Surface (Unified Compound Curvature + Zero Gaps)
        def clamp01(val):
            return max(0.0, min(1.0, val))

        def smoothstep(edge0, edge1, x):
            t = clamp01((x - edge0) / (edge1 - edge0))
            return t * t * (3.0 - 2.0 * t)

        def face_pt(ang_deg, z_val, offset=0.0):
            ang = math.radians(ang_deg)
            a_abs = abs(ang_deg)
            t_z = clamp01((0.080 * S - z_val) / (0.495 * S))
            rx = (0.434 - 0.132 * (t_z ** 1.25)) * S
            ry = (0.506 - 0.064 * (t_z ** 1.15)) * S
            under = clamp01((-0.365 * S - z_val) / (0.050 * S))
            tuck = 1.0 - 0.085 * under * under
            nasal = 0.017 * S * math.exp(-((ang_deg / 17.5) ** 2)) * clamp01(1.0 - max(0.0, (-0.210 * S - z_val) / (0.095 * S)))
            cheek = 0.013 * S * math.exp(-(((a_abs - 48.0) / 18.0) ** 2)) * math.exp(-(((z_val - 0.025 * S) / (0.065 * S)) ** 2))
            chin_boss = 0.018 * S * math.exp(-((ang_deg / 15.0) ** 2)) * math.exp(-(((z_val + 0.340 * S) / (0.068 * S)) ** 2))
            jaw_angle = 0.013 * S * math.exp(-(((a_abs - 52.0) / 16.0) ** 2)) * math.exp(-(((z_val + 0.250 * S) / (0.075 * S)) ** 2))
            rad_add = nasal + cheek + chin_boss + jaw_angle + offset
            return Vector((
                math.sin(ang) * (rx * tuck + rad_add * 0.86),
                -math.cos(ang) * (ry * tuck + rad_add),
                z_val,
            ))

        def face_frame(ang_deg, z_val, offset=0.0):
            p0 = face_pt(ang_deg, z_val, offset)
            tu = (face_pt(ang_deg + 0.6, z_val, offset) - face_pt(ang_deg - 0.6, z_val, offset)).normalized()
            tv = (face_pt(ang_deg, z_val + 0.005 * S, offset) - face_pt(ang_deg, z_val - 0.005 * S, offset)).normalized()
            n = tu.cross(tv).normalized()
            radial_ref = Vector((math.sin(math.radians(ang_deg)), -math.cos(math.radians(ang_deg)), 0.0))
            if n.dot(radial_ref) < 0.0:
                n = -n
            return p0, tu, tv, n

        def orient_sheet_outward(bm):
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            if not bm.faces:
                return
            score = 0.0
            for f in bm.faces:
                c = f.calc_center_median()
                radial = Vector((c.x, c.y, 0.0))
                score += f.normal.dot(radial)
            if score < 0.0:
                bmesh.ops.reverse_faces(bm, faces=bm.faces[:])

        def make_surface_panel(name, rows, cols, fn, mat, thickness=0.008 * S, bevel=0.0020 * S, split_deg=34, offset_dir=0.0):
            bm = bmesh.new()
            create_lofted_grid(bm, rows, cols, fn)
            orient_sheet_outward(bm)
            obj = make_obj(name, bm, mat, parent=parent_obj, smooth=True)
            add_faceted_armor_modifiers(obj, thickness=thickness, bevel=bevel, split_deg=split_deg)
            obj.modifiers["Solidify"].offset = offset_dir
            parts.append(obj)
            return obj

        def z_muzzle_top(a_deg):
            a = abs(a_deg)
            visor_arc = 0.036 * (min(1.0, a / 48.0) ** 1.35) + 0.022 * smoothstep(48.0, 86.0, a)
            nasal_dip = -0.008 * math.exp(-((a / 11.0) ** 2))
            return (0.072 + visor_arc + nasal_dip) * S

        def z_muzzle_bot(a_deg):
            a = abs(a_deg)
            chin_arch = -0.214 - 0.014 * (min(1.0, a / 16.5) ** 1.8)
            diag_rise = 0.192 * smoothstep(16.5, 35.0, a)
            cheek_sweep = 0.068 * smoothstep(35.0, 94.0, a)
            return (chin_arch + diag_rise + cheek_sweep) * S

        def z_jaw_bot(a):
            return (-0.398 + 0.088 * smoothstep(17.0, 56.0, a) + 0.185 * smoothstep(56.0, 98.0, a)) * S

        def z_jaw_top(a):
            pocket_mask = smoothstep(33.0, 40.0, a) * (1.0 - smoothstep(64.5, 72.5, a))
            return z_muzzle_bot(a) - (0.004 + 0.146 * pocket_mask) * S

        # 4A. Flush dark-anodized brow/temple trims bridging BrowArmor into EarHub
        for side, sname in [(-1, "L"), (1, "R")]:
            bm_tb = bmesh.new()
            def blade_fn(u, v):
                ang = math.radians(side * (46 + u * 52))
                z = (0.088 + v * 0.056 + u * 0.054) * S
                r = (0.484 + 0.006 * math.sin(u * math.pi)) * S
                return (math.sin(ang) * r * 0.91, -math.cos(ang) * r * 1.01, z)
            create_lofted_grid(bm_tb, 10, 20, blade_fn)
            orient_sheet_outward(bm_tb)
            blade = make_obj(f"{prefix}TempleBlade_{sname}", bm_tb, mat_dark, parent=parent_obj)
            add_solidify_bevel_subsurf(blade, thickness=0.014 * S, bevel=0.003 * S, subsurf=0)
            parts.append(blade)

        # 4B. Continuous Inner Face Liner (seals every panel seam & vent pocket with zero sky/void gaps)
        def liner_fn(u, v):
            ang = -100.0 + u * 200.0
            a = abs(ang)
            zb = (-0.405 + 0.295 * ((a / 100.0) ** 1.65)) * S
            zt = (0.076 + 0.068 * ((a / 100.0) ** 1.10)) * S
            return face_pt(ang, zb + v * (zt - zb), offset=-0.012 * S)
        make_surface_panel(
            f"{prefix}InnerFaceLiner", 16, 40, liner_fn, mat_cavity,
            thickness=0.014 * S, bevel=0.0, split_deg=45, offset_dir=-1.0,
        )

        # 5. Seamless Compound-Curved Stealth Faceplate System
        # 5A. Unified Muzzle & Cheekbone Mask (nose bridge, muzzle & sweeping zygomatic blades extending under EarHub)
        def muzzle_mask_fn(u, v):
            ang = -94.0 + u * 188.0
            zb = z_muzzle_bot(ang)
            zt = z_muzzle_top(ang)
            return face_pt(ang, zb + v * (zt - zb), offset=0.002 * S)
        make_surface_panel(
            f"{prefix}MuzzleMask", 20, 52, muzzle_mask_fn, mat_lacquer,
            thickness=0.008 * S, bevel=0.0020 * S, split_deg=42, offset_dir=0.6,
        )

        # Crisp central beveled nasal spine ridge along MuzzleMask front plane
        def muzzle_bridge_fn(u, v):
            ang = -4.2 + u * 8.4
            zt = 0.068 * S
            zb = -0.175 * S
            crown = 0.0022 * S * math.sin(u * math.pi)
            return face_pt(ang, zb + v * (zt - zb), offset=0.0045 * S + crown)
        make_surface_panel(
            f"{prefix}MuzzleBridge", 10, 6, muzzle_bridge_fn, mat_dark,
            thickness=0.006 * S, bevel=0.0014 * S, split_deg=34, offset_dir=0.6,
        )

        # 5B. Recessed Matte Sub-Cheek Vent Pockets + Solid Flush Mandibles + Countersunk Socket Bolts
        def add_surface_bolt(name, ang_deg, z_val, radius):
            p0, _, _, n = face_frame(ang_deg, z_val, offset=0.0046 * S)
            rot_q = Vector((0.0, 0.0, 1.0)).rotation_difference(n)
            rot_e = rot_q.to_euler()
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=20, radius=radius, depth=0.0045 * S,
                location=tuple(p0 - n * (0.0004 * S)), rotation=rot_e,
            )
            ring = bpy.context.active_object
            ring.name = f"{prefix}{name}_Socket"
            ring.data.materials.append(mat_titanium)
            ring.parent = parent_obj
            parts.append(ring)

            bpy.ops.mesh.primitive_cylinder_add(
                vertices=18, radius=radius * 0.56, depth=0.0048 * S,
                location=tuple(p0 + n * (0.0009 * S)), rotation=rot_e,
            )
            cap = bpy.context.active_object
            cap.name = f"{prefix}{name}"
            cap.data.materials.append(mat_cavity)
            cap.parent = parent_obj
            parts.append(cap)

        for side, sname in [(-1, "L"), (1, "R")]:
            # Recessed Sub-Cheek Vent Panel (gunmetal contrast recess so dark slots & titanium blades pop)
            def pocket_fn(u, v, sd=side):
                a = 30.0 + u * 44.0
                zb = z_jaw_top(a) - 0.022 * S
                zt = z_muzzle_bot(a) + 0.022 * S
                return face_pt(sd * a, zb + v * (zt - zb), offset=-0.0055 * S)
            make_surface_panel(
                f"{prefix}CheekVentPanel_{sname}", 12, 22, pocket_fn, mat_dark,
                thickness=0.008 * S, bevel=0.0014 * S, split_deg=40, offset_dir=-0.2,
            )

            # 4 Crisp Parallel Diagonal Gill Louvers + brushed titanium louver blades
            for vi in range(4):
                vt = vi / 3.0
                a_vent = side * (41.0 + vt * 14.0)
                z_vent = (-0.112 + vt * 0.022) * S
                pv, tu, tv, n = face_frame(a_vent, z_vent, offset=-0.0008 * S)
                slot_dir = (tu * 0.44 * side + tv * 0.90).normalized()
                width_dir = n.cross(slot_dir).normalized()
                rot_mat = Matrix((width_dir, slot_dir, n)).transposed().to_4x4()
                bpy.ops.mesh.primitive_cube_add(
                    size=1.0,
                    location=tuple(pv),
                    rotation=rot_mat.to_euler(),
                )
                vent = bpy.context.active_object
                vent.name = f"{prefix}JawVent_{sname}_{vi}"
                vent.scale = (0.011 * S, 0.054 * S, 0.008 * S)
                vent.data.materials.append(mat_cavity)
                vent.parent = parent_obj
                parts.append(vent)

                bpy.ops.mesh.primitive_cube_add(
                    size=1.0,
                    location=tuple(pv + n * (0.0032 * S) + width_dir * (0.0046 * S)),
                    rotation=rot_mat.to_euler(),
                )
                vfin = bpy.context.active_object
                vfin.name = f"{prefix}JawVentFin_{sname}_{vi}"
                vfin.scale = (0.0035 * S, 0.048 * S, 0.0045 * S)
                vfin.data.materials.append(mat_titanium)
                vfin.parent = parent_obj
                parts.append(vfin)

            # Solid Flush Lower Jawbone (sweeps from ChinPlate edge seamlessly around pocket up behind EarHub)
            def mandible_fn(u, v, sd=side):
                a = 17.2 + u * 80.8
                zb = z_jaw_bot(a)
                zt = z_jaw_top(a)
                return face_pt(sd * a, zb + v * (zt - zb), offset=0.002 * S)
            make_surface_panel(
                f"{prefix}Mandible_{sname}", 16, 40, mandible_fn, mat_lacquer,
                thickness=0.0085 * S, bevel=0.0020 * S, split_deg=42, offset_dir=0.6,
            )

            # Angled brushed-titanium mandible hinge clasp bridging cheek up toward EarHub
            def jaw_hinge_fn(u, v, sd=side):
                a = 62.0 + u * 16.0
                zb = z_jaw_top(a) - 0.022 * S
                zt = z_jaw_top(a) + 0.018 * S
                return face_pt(sd * a, zb + v * (zt - zb), offset=0.0042 * S)
            make_surface_panel(
                f"{prefix}JawHinge_{sname}", 6, 8, jaw_hinge_fn, mat_titanium,
                thickness=0.006 * S, bevel=0.0014 * S, split_deg=34, offset_dir=0.5,
            )

            # 3 Countersunk Circular Machined Socket Bolts (flush perpendicular to face_pt)
            add_surface_bolt(f"FaceBolt_Ear_{sname}", side * 75.5, -0.022 * S, 0.0155 * S)
            add_surface_bolt(f"FaceBolt_Jaw_{sname}", side * 59.0, -0.248 * S, 0.0155 * S)
            add_surface_bolt(f"FaceBolt_Chin_{sname}", side * 23.0, -0.340 * S, 0.0145 * S)

        # 5C. Flush Armored ChinPlate + Recessed Lower Chin Notch + Titanium Chin Guard Accent Rail
        def chin_fn(u, v):
            ang = -16.5 + u * 33.0
            a = abs(ang)
            zb = (-0.415 + 0.017 * ((a / 16.5) ** 1.6)) * S
            zt = z_muzzle_bot(ang) - 0.004 * S
            return face_pt(ang, zb + v * (zt - zb), offset=0.0028 * S)
        make_surface_panel(
            f"{prefix}ChinPlate", 14, 26, chin_fn, mat_lacquer,
            thickness=0.009 * S, bevel=0.0020 * S, split_deg=42, offset_dir=0.6,
        )

        def chin_trim_fn(u, v):
            ang = -7.5 + u * 15.0
            a = abs(ang)
            zb = (-0.414 + 0.006 * ((a / 7.5) ** 1.4)) * S
            zt = (-0.358 - 0.012 * ((a / 7.5) ** 1.4)) * S
            return face_pt(ang, zb + v * (zt - zb), offset=0.0005 * S)
        make_surface_panel(
            f"{prefix}ChinTrim", 8, 16, chin_trim_fn, mat_dark,
            thickness=0.006 * S, bevel=0.0012 * S, split_deg=40, offset_dir=0.2,
        )

        def chin_rail_fn(u, v):
            ang = -16.0 + u * 32.0
            a = abs(ang)
            zb = (-0.420 + 0.018 * ((a / 16.0) ** 1.5)) * S
            zt = zb + 0.028 * S
            return face_pt(ang, zb + v * (zt - zb), offset=0.0056 * S)
        make_surface_panel(
            f"{prefix}ChinGuardRail", 5, 14, chin_rail_fn, mat_titanium,
            thickness=0.0070 * S, bevel=0.0014 * S, split_deg=36, offset_dir=0.4,
        )

        for side in (-1, 1):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=10, radius=0.010 * S, depth=0.14 * S,
                location=(side * 0.12 * S, -0.08 * S, -0.34 * S),
                rotation=(math.radians(32), side * math.radians(-18), 0),
            )
            sub_p = bpy.context.active_object
            sub_p.name = f"{prefix}JawPiston_{side}"
            sub_p.data.materials.append(mat_titanium)
            sub_p.parent = parent_obj
            parts.append(sub_p)

        # 6. Sleek Tucked Circular Ear-Pods (flush inside skull/jaw contour with zero lower lip overhang)
        for side, sname in [(-1, "L"), (1, "R")]:
            bm_ear = bmesh.new()
            profile = [
                (0.0, 0.015), (0.096, 0.015), (0.102, 0.005), (0.114, 0.005),
                (0.120, 0.020), (0.138, 0.020), (0.146, 0.008), (0.146, -0.045), (0.0, -0.045),
            ]
            prev_ring = None
            segs = 40
            for rad, zz in profile:
                ring = []
                for s in range(segs):
                    a = (s / segs) * math.pi * 2.0
                    ring.append(bm_ear.verts.new((math.cos(a) * rad * S, math.sin(a) * rad * S, zz * S)))
                if prev_ring is not None:
                    for s in range(segs):
                        sn = (s + 1) % segs
                        try:
                            bm_ear.faces.new((prev_ring[s], prev_ring[sn], ring[sn], ring[s]))
                        except ValueError:
                            pass
                prev_ring = ring
            ear_obj = make_obj(f"{prefix}EarHub_{sname}", bm_ear, mat_lacquer, parent=parent_obj)
            ear_obj.location = (side * 0.398 * S, 0.022 * S, 0.068 * S)
            ear_obj.rotation_euler = Euler((0, side * math.radians(89), 0))
            parts.append(ear_obj)

            # Stepped brushed-titanium outer acoustic bezel ring
            bpy.ops.mesh.primitive_torus_add(
                major_radius=0.132 * S, minor_radius=0.011 * S,
                major_segments=36, minor_segments=10,
                location=(0.0, 0.0, 0.012 * S),
            )
            ebezel = bpy.context.active_object
            ebezel.name = f"{prefix}EarBezel_{sname}"
            ebezel.data.materials.append(mat_titanium)
            ebezel.parent = ear_obj
            parts.append(ebezel)

            # Raised dark-anodized turbine core cap (flush vertical silhouette)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=32, radius=0.088 * S, depth=0.014 * S,
                location=(0.0, 0.0, 0.015 * S),
            )
            ecap = bpy.context.active_object
            ecap.name = f"{prefix}EarCap_{sname}"
            ecap.data.materials.append(mat_dark)
            ecap.parent = ear_obj
            parts.append(ecap)

            # Crisp dark diagonal acoustic slot across titanium turbine cap
            bpy.ops.mesh.primitive_cube_add(
                size=1.0,
                location=(0.0, 0.0, 0.020 * S),
                rotation=(0, 0, math.radians(-34)),
            )
            eslot = bpy.context.active_object
            eslot.name = f"{prefix}EarSlot_{sname}"
            eslot.scale = (0.114 * S, 0.016 * S, 0.010 * S)
            eslot.data.materials.append(mat_cavity)
            eslot.parent = ear_obj
            parts.append(eslot)

            # Recessed ear-pod outer concentric ring groove + 4 perimeter flange micro-bolts
            bpy.ops.mesh.primitive_torus_add(
                major_radius=0.104 * S, minor_radius=0.005 * S,
                major_segments=32, minor_segments=8,
                location=(0.0, 0.0, 0.018 * S),
            )
            egrove = bpy.context.active_object
            egrove.name = f"{prefix}EarRingSlot_{sname}"
            egrove.data.materials.append(mat_cavity)
            egrove.parent = ear_obj
            parts.append(egrove)

            for ebi in range(4):
                eb_ang = math.radians(45 + ebi * 90)
                bpy.ops.mesh.primitive_cylinder_add(
                    vertices=6, radius=0.0075 * S, depth=0.006 * S,
                    location=(math.cos(eb_ang) * 0.114 * S, math.sin(eb_ang) * 0.114 * S, 0.021 * S),
                )
                ebolt = bpy.context.active_object
                ebolt.name = f"{prefix}EarBolt_{sname}_{ebi}"
                ebolt.data.materials.append(mat_titanium)
                ebolt.parent = ear_obj
                parts.append(ebolt)

            bpy.ops.mesh.primitive_cube_add(
                size=1.0,
                location=(side * 0.376 * S, 0.175 * S, 0.056 * S),
                rotation=(0, 0, side * math.radians(16)),
            )
            elug = bpy.context.active_object
            elug.name = f"{prefix}EarLug_{sname}"
            elug.scale = (0.042 * S, 0.070 * S, 0.068 * S)
            elug.data.materials.append(mat_dark)
            elug.parent = parent_obj
            parts.append(elug)

        return parts

    build_head_shell(head_pivot, prefix="", head_scale=HEAD_SCALE)

    # Exact ocular emitter anchors computed from VisorSlit center formula so laser beams fire dead-center inside VisorSlit
    def visor_point(u_val):
        ang = math.radians(-42 + u_val * 84)
        up_sweep = 0.026 * HEAD_SCALE * (abs(u_val * 2.0 - 1.0) ** 1.35)
        zz = 0.094 * HEAD_SCALE + up_sweep
        rr = 0.506 * HEAD_SCALE
        return (math.sin(ang) * rr * 0.90, -math.cos(ang) * rr * 1.04, zz)

    l_eye_loc = visor_point(0.30)
    r_eye_loc = visor_point(0.70)
    print(f"Computed Visor Eye Anchors: L={l_eye_loc}, R={r_eye_loc}")
    make_empty("LeftEyeAnchor", l_eye_loc, parent=head_pivot)
    make_empty("RightEyeAnchor", r_eye_loc, parent=head_pivot)

    # -------------------------------------------------------------------------
    # C. COMPACT MUSCULAR MECHANICAL NECK & SIGNATURE CLAVICLE V-YOKE
    # -------------------------------------------------------------------------
    neck_group = make_empty("NeckAssembly", (0, 0, 0), parent=root)
    for ni in range(4):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.044 - ni * 0.002, minor_radius=0.011,
            major_segments=24, minor_segments=10,
            location=(0, 0.006, -0.01 + ni * 0.027),
        )
        ring = bpy.context.active_object
        ring.name = f"NeckSpineRing_{ni}"
        ring.data.materials.append(mat_dark)
        for p in ring.data.polygons:
            p.use_smooth = True
        ring.parent = neck_group

    for ni in range(3):
        bpy.ops.mesh.primitive_cube_add(
            size=1.0,
            location=(0, -0.040, 0.004 + ni * 0.024),
            rotation=(math.radians(12), 0, 0),
        )
        tplate = bpy.context.active_object
        tplate.name = f"ThroatPlate_{ni}"
        tplate.scale = (0.044 - ni * 0.003, 0.016, 0.016)
        tplate.data.materials.append(mat_dark)
        add_solidify_bevel_subsurf(tplate, thickness=0, bevel=0.002, subsurf=0)
        tplate.parent = neck_group

    for side in (-1, 1):
        # Compact slanted brushed-titanium hydraulic pistons descending directly into CollarYoke
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=14, radius=0.0092, depth=0.130,
            location=(side * 0.036, -0.046, 0.012),
            rotation=(math.radians(22), side * math.radians(-14), 0),
        )
        pis = bpy.context.active_object
        pis.name = f"NeckPiston_{side}"
        pis.data.materials.append(mat_titanium)
        pis.parent = neck_group

        # Machined titanium clevis collars at upper jaw & lower CollarYoke anchor ends
        for c_tag, c_loc in [("Top", (side * 0.028, -0.025, 0.068)), ("Bot", (side * 0.042, -0.066, -0.032))]:
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=14, radius=0.0145, depth=0.014,
                location=c_loc,
                rotation=(math.radians(22), side * math.radians(-14), 0),
            )
            clev = bpy.context.active_object
            clev.name = f"NeckClevis_{side}_{c_tag}"
            clev.data.materials.append(mat_titanium)
            clev.parent = neck_group

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=14, radius=0.0125, depth=0.056,
            location=(side * 0.042, -0.068, -0.038),
            rotation=(math.radians(22), side * math.radians(-14), 0),
        )
        pslv = bpy.context.active_object
        pslv.name = f"NeckPistonSleeve_{side}"
        pslv.data.materials.append(mat_dark)
        pslv.parent = neck_group

        for hi in range(3):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=10, radius=0.0055, depth=0.125,
                location=(side * (0.044 + hi * 0.009), -0.020 + hi * 0.014, 0.024),
                rotation=(math.radians(-6 + hi * 5), side * math.radians(12), 0),
            )
            hose = bpy.context.active_object
            hose.name = f"NeckHose_{side}_{hi}"
            hose.data.materials.append(mat_dark)
            hose.parent = neck_group

    # -------------------------------------------------------------------------
    # D. TAILORED WAXED-CANVAS GUNSLINGER LONGCOAT + CAPELET + TURN-DOWN COLLAR + SLEEVES
    # -------------------------------------------------------------------------
    # 1. Open-front tailored gunslinger longcoat (broad V-taper chest -> slim waist -> swept fast-draw skirt)
    bm_coat = bmesh.new()
    cols_coat = 140
    rows_coat = 44

    def coat_fn(u, v):
        waist_t = math.exp(-(((v - 0.42) / 0.18) ** 2))
        open_deg = 40.0 + 20.0 * min(1.0, v / 0.18) + 30.0 * max(0.0, (v - 0.18) / 0.82)
        half_gap = math.radians(open_deg)
        ang_start = -math.pi * 0.5 + half_gap
        ang_span = math.pi * 2.0 - half_gap * 2.0
        ang = ang_start + u * ang_span

        front_edge = math.exp(-((min(u, 1.0 - u) * 4.5) ** 2))
        back_vent = math.exp(-(((u - 0.5) * 6.5) ** 2))
        hem_z = -1.46 + 0.16 * front_edge + 0.25 * back_vent

        if v < 0.16:
            t_sh = v / 0.16
            base_z = -0.018 - 0.130 * math.pow(t_sh, 1.10)
            rx = 0.102 + 0.124 * math.sin(t_sh * math.pi * 0.5)
            ry = 0.100 + 0.050 * math.sin(t_sh * math.pi * 0.5)
        elif v < 0.42:
            t_up = (v - 0.16) / 0.26
            base_z = -0.148 - 0.402 * t_up
            rx = 0.224 - 0.066 * math.sin(t_up * math.pi * 0.5)
            ry = 0.148 - 0.034 * math.sin(t_up * math.pi * 0.5)
        else:
            t_low = (v - 0.42) / 0.58
            base_z = -0.550 + (hem_z - (-0.550)) * math.pow(t_low, 0.94)
            rx = 0.158 + 0.240 * math.pow(t_low, 0.85)
            ry = 0.114 + 0.145 * math.pow(t_low, 0.85)

        fold = (
            0.55 * math.sin(u * math.pi * 10.0 + v * 0.5)
            + 0.30 * math.sin(u * math.pi * 18.0 - v * 0.3 + 1.1)
            + 0.15 * math.sin(u * math.pi * 26.0 + 0.7)
        )
        fold_amp = 0.002 + 0.022 * math.pow(max(0.0, (v - 0.28) / 0.72), 1.2)
        edge_taper = min(1.0, min(u, 1.0 - u) * 16.0)
        y_back_shift = 0.105 * max(0.0, (v - 0.22) / 0.78) + 0.022 * waist_t

        px = math.cos(ang) * (rx + fold * fold_amp * edge_taper)
        py = math.sin(ang) * (ry + fold * fold_amp * 0.9 * edge_taper) + y_back_shift
        return (px, py, base_z)

    create_lofted_grid(bm_coat, rows_coat, cols_coat, coat_fn, closed_u=False)
    bmesh.ops.recalc_face_normals(bm_coat, faces=bm_coat.faces[:])
    coat_obj = make_obj("PleatedCloak", bm_coat, mat_wool, parent=root)
    sol_coat = coat_obj.modifiers.new("Solidify", "SOLIDIFY")
    sol_coat.thickness = 0.0085
    sol_coat.offset = 0.0

    # Matte front placket buttons seated flush on actual coat_fn opening edge
    for side, sname in [(-1, "L"), (1, "R")]:
        u_edge = 0.025 if side < 0 else 0.975
        for bi, v_btn in enumerate((0.29, 0.42, 0.56)):
            bx, by, bz = coat_fn(u_edge, v_btn)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=14, radius=0.0072, depth=0.005,
                location=(bx * 1.01, by - 0.004, bz),
                rotation=(math.radians(82), 0, side * math.radians(-28)),
            )
            btn = bpy.context.active_object
            btn.name = f"CoatButton_{sname}_{bi}"
            btn.data.materials.append(mat_dark)
            btn.parent = root

    # 2. Real Tailored Coat Sleeves (split at elbow into UpperCoatSleeve & ForearmCoatSleeve for clean elbow articulation)
    for side, sname in [(-1, "L"), (1, "R")]:
        def sleeve_pt(u, v_full, sd=side):
            ang = u * math.pi * 2.0
            if v_full < 0.52:
                t = v_full / 0.52
                sh_arc = math.pow(min(1.0, t / 0.35), 0.72) if t < 0.35 else 1.0
                cx = sd * (0.198 + 0.048 * sh_arc + 0.058 * t)
                cy = 0.002 + 0.010 * t
                cz = -0.100 - 0.285 * math.pow(t, 0.94)
                r_base = 0.070 * (1.0 - t) + 0.056 * t
            else:
                t = (v_full - 0.52) / 0.48
                cx = sd * (0.304 + 0.020 * t)
                cy = 0.012 - 0.080 * t
                cz = -0.385 - 0.250 * t
                r_base = 0.058 * (1.0 - t) + 0.044 * t
            cuff_bump = 0.0042 * math.exp(-(((v_full - 0.96) / 0.03) ** 2))
            elbow_ripple = 0.0050 * math.exp(-(((v_full - 0.50) / 0.11) ** 2)) * math.sin(v_full * 64.0) * (0.4 + 0.6 * max(0.0, -math.sin(ang)))
            long_fold = (0.0028 * math.sin(ang * 4.0 + v_full * 5.0) + 0.0018 * math.sin(ang * 7.0 - v_full * 3.5)) * math.sin(v_full * math.pi)
            rr = r_base + cuff_bump + elbow_ripple + long_fold
            return (cx + math.cos(ang) * rr * 0.98, cy + math.sin(ang) * rr * 1.03, cz)

        bm_uslv = bmesh.new()
        create_lofted_grid(bm_uslv, 20, 24, lambda u, v: sleeve_pt(u, v * 0.56), closed_u=True)
        bmesh.ops.recalc_face_normals(bm_uslv, faces=bm_uslv.faces[:])
        uslv_obj = make_obj(f"UpperCoatSleeve_{sname}", bm_uslv, mat_wool, parent=root)
        sol_uslv = uslv_obj.modifiers.new("Solidify", "SOLIDIFY")
        sol_uslv.thickness = 0.0062
        sol_uslv.offset = -1.0

        bm_fslv = bmesh.new()
        create_lofted_grid(bm_fslv, 20, 24, lambda u, v: sleeve_pt(u, 0.44 + v * 0.56), closed_u=True)
        bmesh.ops.recalc_face_normals(bm_fslv, faces=bm_fslv.faces[:])
        fslv_obj = make_obj(f"ForearmCoatSleeve_{sname}", bm_fslv, mat_wool, parent=root)
        sol_fslv = fslv_obj.modifiers.new("Solidify", "SOLIDIFY")
        sol_fslv.thickness = 0.0062
        sol_fslv.offset = -1.0

        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=18, ring_count=12, radius=0.056,
            location=(side * 0.304, 0.012, -0.385),
        )
        ecap = bpy.context.active_object
        ecap.name = f"ElbowSleeveBall_{sname}"
        ecap.scale = (0.98, 1.04, 1.05)
        ecap.data.materials.append(mat_wool)
        for p in ecap.data.polygons:
            p.use_smooth = True
        ecap.parent = root

        # Tailored cuff strap ring & dark metal snap
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.046, minor_radius=0.0042,
            major_segments=22, minor_segments=8,
            location=(side * 0.323, -0.064, -0.618),
            rotation=(math.radians(15), side * math.radians(-4), 0),
        )
        cstrap = bpy.context.active_object
        cstrap.name = f"CuffStrap_{sname}"
        cstrap.data.materials.append(mat_dark)
        cstrap.parent = root

    # 3. Tailored Athletic Storm Shoulder Capelet (balanced broad drape covering shoulders with zero collar/front gap)
    bm_cape = bmesh.new()
    def capelet_fn(u, v):
        half_gap = math.radians(16.0 + 34.0 * math.pow(v, 1.05))
        ang_start = -math.pi * 0.5 + half_gap
        ang_span = math.pi * 2.0 - half_gap * 2.0
        ang = ang_start + u * ang_span

        if v <= 0.44:
            t = v / 0.44
            dome_lift = 0.014 * math.sin(t * math.pi)
            zz = -0.004 - 0.096 * math.pow(t, 1.35) + dome_lift
            rx = 0.084 + 0.204 * math.pow(math.sin(t * math.pi * 0.5), 0.72)
            ry = 0.084 + 0.086 * math.pow(math.sin(t * math.pi * 0.5), 0.72)
        else:
            t = (v - 0.44) / 0.56
            front_sweep = 0.016 * math.exp(-((min(u, 1.0 - u) * 3.8) ** 2))
            zz = -0.100 - 0.195 * math.pow(t, 0.92) + front_sweep * t
            rx = 0.288 + 0.016 * t
            ry = 0.170 + 0.010 * t

        ripple = 0.0042 * math.sin(u * math.pi * 16.0) * math.pow(v, 1.25)
        return (math.cos(ang) * (rx + ripple), math.sin(ang) * (ry + ripple) + 0.008 * v, zz)

    create_lofted_grid(bm_cape, 22, 84, capelet_fn, closed_u=False)
    bmesh.ops.recalc_face_normals(bm_cape, faces=bm_cape.faces[:])
    cape_obj = make_obj("DusterCapelet", bm_cape, mat_wool, parent=root)
    sol_cape = cape_obj.modifiers.new("Solidify", "SOLIDIFY")
    sol_cape.thickness = 0.0068
    sol_cape.offset = 1.0

    # Tailored rolled double-stitched hem welt along storm capelet bottom edge
    bm_cw = bmesh.new()
    def cape_welt_fn(u, v):
        pt = capelet_fn(u, 0.94 + v * 0.06)
        return (pt[0] * 1.006, pt[1] * 1.006, pt[2])
    create_lofted_grid(bm_cw, 3, 64, cape_welt_fn, closed_u=False)
    cw_obj = make_obj("CapeWelt", bm_cw, mat_wool, parent=root)
    add_solidify_bevel_subsurf(cw_obj, thickness=0.0045, bevel=0.001, subsurf=0)

    for side, sname in [(-1, "L"), (1, "R")]:
        pt_snap = capelet_fn(0.08 if side < 0 else 0.92, 0.46)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=12, radius=0.0055, depth=0.005,
            location=(pt_snap[0], pt_snap[1] - 0.004, pt_snap[2]),
            rotation=(math.radians(74), 0, side * math.radians(-26)),
        )
        csnap = bpy.context.active_object
        csnap.name = f"CapeSnap_{sname}"
        csnap.data.materials.append(mat_dark)
        csnap.parent = root

    # 4. Crisp Folded Turn-Down Shirt Collar & Surface-Hugging Open-V Notched Lapels
    bm_col = bmesh.new()
    def collar_fn(u, v):
        ang_start = math.radians(-42.0)
        ang_span = math.radians(264.0)
        ang = ang_start + u * ang_span
        back_w = max(0.0, math.sin(ang))
        tip_w = math.exp(-((min(u, 1.0 - u) * 6.0) ** 2))
        if v <= 0.34:
            tv = v / 0.34
            zz = -0.022 + (0.048 + 0.010 * back_w) * tv
            rx = 0.084 + 0.008 * tv
            ry = 0.082 + 0.008 * tv
        else:
            tv = (v - 0.34) / 0.66
            z_crest = 0.026 + 0.010 * back_w
            z_tip = -0.064 + 0.010 * back_w - 0.018 * tip_w
            zz = z_crest + (z_tip - z_crest) * math.pow(tv, 1.05)
            rx = 0.092 + (0.056 + 0.014 * tip_w) * math.pow(tv, 0.85)
            ry = 0.090 + (0.044 + 0.010 * tip_w) * math.pow(tv, 0.85)
        return (math.cos(ang) * rx, math.sin(ang) * ry + 0.006 * v, zz)

    create_lofted_grid(bm_col, 16, 64, collar_fn, closed_u=False)
    bmesh.ops.recalc_face_normals(bm_col, faces=bm_col.faces[:])
    col_obj = make_obj("DusterCollar", bm_col, mat_wool, parent=root)
    add_solidify_bevel_subsurf(col_obj, thickness=0.0052, bevel=0.0014, subsurf=1)

    for side, sname in [(-1, "L"), (1, "R")]:
        bm_lap = bmesh.new()
        def lapel_fn(u, v):
            # Sleek contoured lapel starting cleanly below collar/capelet fold (no protruding upright cardboard tabs)
            zz = -0.072 - v * 0.390
            top_taper = min(1.0, v / 0.12)
            bot_taper = 1.0 - 0.72 * math.pow(max(0.0, (v - 0.62) / 0.38), 1.25)
            notch = 0.014 * math.exp(-(((v - 0.24) / 0.055) ** 2))
            w = (0.056 * top_taper + 0.010 * math.sin(v * math.pi * 0.72) - notch) * bot_taper
            x_in = side * (0.142 + 0.008 * math.sin(v * math.pi * 0.65))
            x_out = x_in + side * w * 0.86
            xx = x_in + (x_out - x_in) * u
            rx_surf = 0.226 - 0.068 * v
            ry_surf = 0.148 - 0.034 * v
            y_ellipse = -ry_surf * math.sqrt(max(0.06, 1.0 - min(0.94, (xx / rx_surf) ** 2)))
            flush_tuck = 0.003 * (1.0 - u) - 0.002 * u
            return (xx, y_ellipse + flush_tuck, zz)

        create_lofted_grid(bm_lap, 18, 12, lapel_fn, closed_u=False)
        bmesh.ops.recalc_face_normals(bm_lap, faces=bm_lap.faces[:])
        lap_obj = make_obj(f"DusterLapel_{sname}", bm_lap, mat_wool, parent=root)
        add_solidify_bevel_subsurf(lap_obj, thickness=0.0048, bevel=0.0013, subsurf=1)

        xx_s = side * 0.166
        y_s = -0.138 * math.sqrt(max(0.06, 1.0 - (xx_s / 0.210) ** 2)) - 0.007
        bpy.ops.mesh.primitive_cube_add(
            size=1.0,
            location=(xx_s, y_s, -0.175),
            rotation=(math.radians(8), side * math.radians(-10), side * math.radians(24)),
        )
        lstitch = bpy.context.active_object
        lstitch.name = f"LapelStitch_{sname}"
        lstitch.scale = (0.015, 0.0025, 0.0030)
        lstitch.data.materials.append(mat_dark)
        lstitch.parent = root

        # Subtle metallic coat lapel stud
        xx_b = side * 0.164
        y_b = -0.130 * math.sqrt(max(0.06, 1.0 - (xx_b / 0.198) ** 2)) - 0.007
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=12, radius=0.0042, depth=0.004,
            location=(xx_b, y_b, -0.270),
            rotation=(math.radians(82), 0, side * math.radians(-18)),
        )
        lstud = bpy.context.active_object
        lstud.name = f"LapelStud_{sname}"
        lstud.data.materials.append(mat_dark)
        lstud.parent = root

    # -------------------------------------------------------------------------
    # E. INTRICATE MULTI-PLATE HUMANOID ROBOT BODY (Boots grounded at Z = -1.62)
    # -------------------------------------------------------------------------
    body_group = make_empty("FullFigureBody", (0, 0, 0), parent=root)

    # 1A. Lean Athletic Inner Torso Chassis (crisp V-taper: defined upper chest -> lean waist)
    bm_chassis = bmesh.new()
    def chassis_fn(u, v):
        ang = u * math.pi * 2.0
        z = -0.005 - v * 0.565
        waist_cinch = 1.0 - 0.44 * math.exp(-((v - 0.88) / 0.26) ** 2)
        chest_b = math.exp(-((v - 0.24) / 0.22) ** 2) * 0.038
        rib_ridge = 0.0035 * math.sin(v * math.pi * 22.0)
        rx = 0.174 * waist_cinch + chest_b * 0.66 + rib_ridge
        ry = 0.098 * waist_cinch + chest_b * 0.68 + rib_ridge
        return (math.cos(ang) * rx, math.sin(ang) * ry, z)
    create_lofted_grid(bm_chassis, 36, 40, chassis_fn, closed_u=True)
    make_obj("InnerTorsoChassis", bm_chassis, mat_dark, parent=body_group)

    # Signature Nested Brushed-Titanium Clavicle V-Yoke (matched to leaner shoulders)
    bm_yoke_c = bmesh.new()
    def yoke_center_fn(u, v):
        ang = math.radians(-14 + u * 28)
        zz = -0.052 - v * 0.028
        rr = 0.094 + 0.007 * v
        return (math.sin(ang) * rr * 1.12, -math.cos(ang) * rr, zz)
    create_lofted_grid(bm_yoke_c, 4, 8, yoke_center_fn)
    yc_obj = make_obj("CollarYoke_Center", bm_yoke_c, mat_dark, parent=body_group)
    add_solidify_bevel_subsurf(yc_obj, thickness=0.010, bevel=0.0025, subsurf=0)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, -0.104, -0.066))
    ylatch = bpy.context.active_object
    ylatch.name = "YokeLatch"
    ylatch.scale = (0.022, 0.013, 0.018)
    ylatch.data.materials.append(mat_titanium)
    add_solidify_bevel_subsurf(ylatch, thickness=0, bevel=0.002, subsurf=0)
    ylatch.parent = body_group

    for side, sname in [(-1, "L"), (1, "R")]:
        bm_yoke = bmesh.new()
        def yoke_wing_fn(u, v, sd=side):
            ang = math.radians(sd * (9 + u * 40))
            z_bot = -0.076 + 0.034 * math.pow(u, 0.9)
            z_top = z_bot + 0.024 - 0.004 * u
            zz = z_bot * (1.0 - v) + z_top * v
            rx = 0.122 + 0.016 * u
            ry = 0.110 + 0.007 * math.sin(u * math.pi)
            return (math.sin(ang) * rx, -math.cos(ang) * ry, zz)
        create_lofted_grid(bm_yoke, 6, 10, yoke_wing_fn)
        yoke_obj = make_obj(f"CollarYoke_{sname}", bm_yoke, mat_titanium, parent=body_group)
        add_solidify_bevel_subsurf(yoke_obj, thickness=0.011, bevel=0.003, subsurf=0)

        # Compact diagonal brushed-titanium clavicle struts bridging yoke to shoulders
        p_c0 = Vector((side * 0.104, -0.088, -0.068))
        p_c1 = Vector((side * 0.184, -0.048, -0.102))
        c_vec = p_c1 - p_c0
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=12, radius=0.0058, depth=c_vec.length,
            location=tuple((p_c0 + p_c1) * 0.5),
            rotation=c_vec.normalized().to_track_quat('Z', 'Y').to_euler(),
        )
        cstrut = bpy.context.active_object
        cstrut.name = f"ClavicleStrut_{sname}"
        cstrut.data.materials.append(mat_titanium)
        cstrut.parent = body_group

        # Twin recessed dark hex bolts per titanium collarbone wing
        for cbi, u_cb in enumerate((0.26, 0.62)):
            ang_b = math.radians(side * (9 + u_cb * 40))
            zz_b = -0.064 + 0.034 * math.pow(u_cb, 0.9)
            rx_b = 0.122 + 0.016 * u_cb
            ry_b = 0.110 + 0.007 * math.sin(u_cb * math.pi)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=6, radius=0.0044, depth=0.006,
                location=(math.sin(ang_b) * rx_b, -math.cos(ang_b) * ry_b - 0.005, zz_b),
                rotation=(math.radians(78), 0, -ang_b),
            )
            cbolt = bpy.context.active_object
            cbolt.name = f"CollarBolt_{sname}_{cbi}"
            cbolt.data.materials.append(mat_dark)
            cbolt.parent = body_group

    # Recessed central sternum channel spine + 3-bar ribbed titanium sternum core + Leaner Chest Plastron
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, -0.130, -0.175))
    sspine = bpy.context.active_object
    sspine.name = "SternumSpine"
    sspine.scale = (0.013, 0.016, 0.185)
    sspine.data.materials.append(mat_dark)
    sspine.parent = body_group

    for sbi, sbz in enumerate((-0.118, -0.168, -0.218)):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, -0.126, sbz))
        sbridge = bpy.context.active_object
        sbridge.name = f"SternumBridge_{sbi}"
        sbridge.scale = (0.030, 0.011, 0.010)
        sbridge.data.materials.append(mat_titanium)
        add_solidify_bevel_subsurf(sbridge, thickness=0, bevel=0.002, subsurf=0)
        sbridge.parent = body_group

    # 1B. Lean Athletic Sculpted Dual Ballistic Chest Plastron + Arched Sub-Pectoral Rib Bridge
    for side, sname in [(-1, "L"), (1, "R")]:
        bm_pec = bmesh.new()
        def pec_fn(u, v):
            ang = math.radians(side * (2.2 + u * 50.0))
            t_in = min(1.0, u / 0.42)
            top_drop = 0.026 * (1.0 - t_in * t_in * (3.0 - 2.0 * t_in))
            outer_drop = 0.022 * max(0.0, (u - 0.65) / 0.35)
            z_top = -0.086 - top_drop - outer_drop
            z_bot = -0.254 - 0.032 * math.pow(u, 0.78)
            zz = z_top * (1.0 - v) + z_bot * v
            pec_swell = 0.025 * math.sin(v * math.pi * 0.80) * math.sin(u * math.pi * 0.86)
            rx = 0.198 + 0.010 * math.sin(v * math.pi * 0.7)
            ry = 0.134 + pec_swell - 0.012 * u
            return (math.sin(ang) * rx, -math.cos(ang) * ry, zz)
        create_lofted_grid(bm_pec, 18, 22, pec_fn)
        pec_obj = make_obj(f"PecPlate_{sname}", bm_pec, mat_lacquer, parent=body_group)
        add_solidify_bevel_subsurf(pec_obj, thickness=0.014, bevel=0.0042, subsurf=1)

        bm_rarch = bmesh.new()
        def ribarch_fn(u, v, sd=side):
            ang = math.radians(sd * (4.0 + u * 44.0))
            z_top = -0.260 - 0.032 * math.pow(u, 0.78)
            z_bot = z_top - 0.034 * (1.0 - 0.22 * u)
            zz = z_top * (1.0 - v) + z_bot * v
            arch_swell = 0.008 * math.sin(v * math.pi)
            return (math.sin(ang) * 0.182, -math.cos(ang) * (0.130 + arch_swell - 0.008 * u), zz)
        create_lofted_grid(bm_rarch, 6, 14, ribarch_fn)
        ra_obj = make_obj(f"RibArch_{sname}", bm_rarch, mat_lacquer, parent=body_group)
        add_solidify_bevel_subsurf(ra_obj, thickness=0.009, bevel=0.0025, subsurf=1)

        bm_subpec = bmesh.new()
        def subpec_fn(u, v, sd=side):
            ang = math.radians(sd * (5.0 + u * 40.0))
            zb = -0.258 - 0.032 * math.pow(u, 0.78) - 0.005
            zt = zb + 0.009
            zz = zb * (1.0 - v) + zt * v
            return (math.sin(ang) * 0.188, -math.cos(ang) * (0.136 - 0.008 * u), zz)
        create_lofted_grid(bm_subpec, 4, 14, subpec_fn)
        sp_obj = make_obj(f"SubPecTrim_{sname}", bm_subpec, mat_titanium, parent=body_group)
        add_solidify_bevel_subsurf(sp_obj, thickness=0.0055, bevel=0.0015, subsurf=0)

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=12, radius=0.0044, depth=0.008,
            location=(side * 0.064, -0.143, -0.098),
            rotation=(math.radians(82), 0, side * math.radians(-14)),
        )
        priv = bpy.context.active_object
        priv.name = f"PecRivet_{sname}"
        priv.data.materials.append(mat_dark)
        priv.parent = body_group

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=12, radius=0.0046, depth=0.008,
            location=(side * 0.122, -0.126, -0.132),
            rotation=(math.radians(82), 0, side * math.radians(-30)),
        )
        ppin = bpy.context.active_object
        ppin.name = f"PecPin_{sname}"
        ppin.data.materials.append(mat_titanium)
        ppin.parent = body_group

    # Central abdominal vertical channel divider
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, -0.120, -0.418))
    abspine = bpy.context.active_object
    abspine.name = "AbSpine"
    abspine.scale = (0.010, 0.013, 0.250)
    abspine.data.materials.append(mat_dark)
    abspine.parent = body_group

    # 1C. Lean V-Tapering 6-Pack Abdominal Plates, Tendon Dividers & Sculpted Oblique Flanks
    ab_row_widths = (0.142, 0.118, 0.094)
    ab_row_fwds = (0.128, 0.118, 0.108)
    for row_i in range(3):
        z_top = -0.292 - row_i * 0.082
        z_bot = z_top - 0.072
        row_w = ab_row_widths[row_i]
        r_fwd = ab_row_fwds[row_i]
        for side, sname in [(-1, "L"), (1, "R")]:
            bm_ab = bmesh.new()
            def ab_fn(u, v, rw=row_w, rf=r_fwd):
                ang = math.radians(side * (2.4 + u * 29.0))
                chevron_dip = -0.018 * (1.0 - u)
                zz = z_top * (1.0 - v) + z_bot * v + chevron_dip
                ab_swell = 0.016 * math.sin(u * math.pi) * math.sin(v * math.pi)
                facet_fwd = 0.005 * (1.0 - u) + ab_swell
                return (math.sin(ang) * rw, -math.cos(ang) * (rf + facet_fwd), zz)
            create_lofted_grid(bm_ab, 10, 12, ab_fn)
            ab_obj = make_obj(f"AbPlate_{row_i}_{sname}", bm_ab, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(ab_obj, thickness=0.011, bevel=0.0036, subsurf=1)

            ang_riv = math.radians(side * 25.0)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=10, radius=0.0034, depth=0.008,
                location=(math.sin(ang_riv) * row_w, -math.cos(ang_riv) * (r_fwd + 0.007), z_top - 0.040),
                rotation=(math.radians(90), 0, -ang_riv),
            )
            abriv = bpy.context.active_object
            abriv.name = f"AbRivet_{row_i}_{sname}"
            abriv.data.materials.append(mat_titanium)
            abriv.parent = body_group

        if row_i < 2:
            bm_ten = bmesh.new()
            def tendon_fn(u, v, rw=row_w, zt=z_bot - 0.002, rf=r_fwd):
                ang = math.radians(-26.0 + u * 52.0)
                zz = zt - v * 0.011 - 0.015 * (1.0 - abs(u * 2.0 - 1.0))
                return (math.sin(ang) * rw * 0.96, -math.cos(ang) * (rf - 0.004), zz)
            create_lofted_grid(bm_ten, 4, 14, tendon_fn)
            ten_obj = make_obj(f"AbTendon_{row_i}", bm_ten, mat_dark, parent=body_group)
            add_solidify_bevel_subsurf(ten_obj, thickness=0.007, bevel=0.0016, subsurf=0)

    serratus_rx_tiers = (0.174, 0.144, 0.116)
    serratus_ry_tiers = (0.120, 0.102, 0.086)
    for side, sname in [(-1, "L"), (1, "R")]:
        for si in range(3):
            bm_rib = bmesh.new()
            z_rib0 = -0.286 - si * 0.074
            rx_s = serratus_rx_tiers[si]
            ry_s = serratus_ry_tiers[si]
            rx_next = serratus_rx_tiers[min(2, si + 1)]
            ry_next = serratus_ry_tiers[min(2, si + 1)]
            def serratus_fn(u, v, zr=z_rib0, r0x=rx_s, r1x=rx_next, r0y=ry_s, r1y=ry_next):
                ang = math.radians(side * (33.0 + u * 54.0))
                zz = zr - 0.032 * u - v * 0.062
                rx_v = r0x * (1.0 - v * 0.72) + r1x * (v * 0.72)
                ry_v = r0y * (1.0 - v * 0.72) + r1y * (v * 0.72)
                swell = 0.007 * math.sin(v * math.pi)
                return (math.sin(ang) * (rx_v + swell), -math.cos(ang) * (ry_v + swell * 0.6), zz)
            create_lofted_grid(bm_rib, 6, 10, serratus_fn)
            rib_obj = make_obj(f"SerratusPlate_{si}_{sname}", bm_rib, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(rib_obj, thickness=0.010, bevel=0.0028, subsurf=1)

            px_s, py_s, pz_s = serratus_fn(0.24, 0.48)
            ang_sr = math.atan2(px_s, -py_s)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.0032, depth=0.007,
                location=(px_s * 1.02, py_s * 1.02, pz_s),
                rotation=(math.radians(90), 0, -ang_sr),
            )
            sriv = bpy.context.active_object
            sriv.name = f"SerratusRivet_{si}_{sname}"
            sriv.data.materials.append(mat_titanium)
            sriv.parent = body_group

    # 2. Cinched Gunslinger Gunbelt, Open Framed Buckle, Dual Drop-Leg Holsters & 2 DL-44 Blasters
    bpy.ops.mesh.primitive_cylinder_add(vertices=36, radius=0.118, depth=0.052, location=(0, 0.0, -0.548))
    belt = bpy.context.active_object
    belt.name = "WaistBelt"
    belt.scale = (1.02, 0.70, 1.0)
    belt.data.materials.append(mat_dark)
    for p in belt.data.polygons:
        p.use_smooth = True
    belt.parent = body_group

    for wz_i, wz in enumerate((-0.523, -0.573)):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.119, minor_radius=0.0036,
            major_segments=36, minor_segments=8,
            location=(0, 0.0, wz),
        )
        bwelt = bpy.context.active_object
        bwelt.name = f"BeltWelt_{wz_i}"
        bwelt.scale = (1.02, 0.70, 1.0)
        bwelt.data.materials.append(mat_cavity)
        bwelt.parent = body_group

    # Open 4-Bar Chamfered Brushed-Titanium Belt Buckle + Center Prong & Strap Keeper (proud & unobstructed)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, -0.090, -0.548))
    bback = bpy.context.active_object
    bback.name = "BeltBuckleBack"
    bback.scale = (0.064, 0.010, 0.048)
    bback.data.materials.append(mat_lacquer)
    bback.parent = body_group

    for bname, bloc, bscale in [
        ("BeltBuckleTop", (0.0, -0.098, -0.524), (0.072, 0.012, 0.009)),
        ("BeltBuckleBot", (0.0, -0.098, -0.572), (0.072, 0.012, 0.009)),
        ("BeltBuckle_L", (-0.032, -0.098, -0.548), (0.009, 0.012, 0.056)),
        ("BeltBuckle_R", (0.032, -0.098, -0.548), (0.009, 0.012, 0.056)),
        ("BeltBuckleProng", (-0.008, -0.100, -0.548), (0.032, 0.007, 0.009)),
        ("BeltKeeper_L", (-0.052, -0.085, -0.548), (0.012, 0.014, 0.058)),
    ]:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=bloc)
        bpart = bpy.context.active_object
        bpart.name = bname
        bpart.scale = bscale
        bpart.data.materials.append(mat_titanium)
        add_solidify_bevel_subsurf(bpart, thickness=0, bevel=0.0022, subsurf=0)
        bpart.parent = body_group

    # Secondary low-slung angled gunbelt descending cleanly over complete HipPlates to holster D-rings
    bm_dbelt = bmesh.new()
    def drop_belt_fn(u, v):
        a = u * math.pi * 2.0
        hip_dip = 0.022 * (math.cos(a) ** 2)
        zz = -0.588 - hip_dip + (v - 0.5) * 0.026
        rx = 0.144 + 0.006 * (math.cos(a) ** 2)
        ry = 0.092
        return (math.cos(a) * rx, math.sin(a) * ry, zz)
    create_lofted_grid(bm_dbelt, 4, 36, drop_belt_fn, closed_u=True)
    dbelt = make_obj("DropGunBelt", bm_dbelt, mat_dark, parent=body_group)
    add_solidify_bevel_subsurf(dbelt, thickness=0.0055, bevel=0.0012, subsurf=0)

    # 8 brushed-titanium kinetic cartridge cells along both sides of the gunbelt
    cell_idx = 0
    for cside in (-1, 1):
        for ci in range(4):
            cang = math.radians(cside * (24 + ci * 16))
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=10, radius=0.0054, depth=0.034,
                location=(math.sin(cang) * 0.124, -math.cos(cang) * 0.086, -0.548),
                rotation=(math.radians(5), cside * math.radians(-4), 0),
            )
            bcell = bpy.context.active_object
            bcell.name = f"BeltCell_{cell_idx}"
            bcell.data.materials.append(mat_titanium)
            bcell.parent = body_group
            cell_idx += 1

    def build_dl44_blaster(side, sname, rig_parent):
        """Detailed Han Solo DL-44 Heavy Blaster inside HolsterRig (barrel -Z, grip +Z/+Y, mag/trigger +Y underside, outer scope +side*X)."""
        # 1. Angular Mauser C96 Receiver + Underside Magazine Box + Side Greeble Plate
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, -0.006, 0.015))
        rec = bpy.context.active_object
        rec.name = f"BlasterReceiver_{sname}"
        rec.scale = (0.025, 0.044, 0.092)
        rec.data.materials.append(mat_lacquer)
        add_solidify_bevel_subsurf(rec, thickness=0, bevel=0.0028, subsurf=0)
        rec.parent = rig_parent

        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.024, -0.008))
        mag = bpy.context.active_object
        mag.name = f"BlasterMagBox_{sname}"
        mag.scale = (0.021, 0.026, 0.042)
        mag.data.materials.append(mat_lacquer)
        add_solidify_bevel_subsurf(mag, thickness=0, bevel=0.0024, subsurf=0)
        mag.parent = rig_parent

        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.038, -0.008))
        mplate = bpy.context.active_object
        mplate.name = f"BlasterMagPlate_{sname}"
        mplate.scale = (0.023, 0.006, 0.044)
        mplate.data.materials.append(mat_titanium)
        mplate.parent = rig_parent

        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(side * 0.013, -0.006, 0.020))
        gplate = bpy.context.active_object
        gplate.name = f"BlasterGreeble_{sname}"
        gplate.scale = (0.004, 0.026, 0.056)
        gplate.data.materials.append(mat_dark)
        gplate.parent = rig_parent

        # Rear cocked hammer spur + underside trigger guard + curved trigger
        bpy.ops.mesh.primitive_cube_add(
            size=1.0, location=(0.0, -0.014, 0.058), rotation=(math.radians(-28), 0, 0)
        )
        ham = bpy.context.active_object
        ham.name = f"BlasterHammer_{sname}"
        ham.scale = (0.008, 0.018, 0.018)
        ham.data.materials.append(mat_titanium)
        ham.parent = rig_parent

        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.016, minor_radius=0.0032,
            major_segments=16, minor_segments=8,
            location=(0.0, 0.020, 0.026),
            rotation=(0, math.pi * 0.5, 0),
        )
        tguard = bpy.context.active_object
        tguard.name = f"BlasterTriggerGuard_{sname}"
        tguard.data.materials.append(mat_dark)
        tguard.parent = rig_parent

        bpy.ops.mesh.primitive_cube_add(
            size=1.0, location=(0.0, 0.018, 0.026), rotation=(math.radians(24), 0, 0)
        )
        trig = bpy.context.active_object
        trig.name = f"BlasterTrigger_{sname}"
        trig.scale = (0.005, 0.012, 0.014)
        trig.data.materials.append(mat_titanium)
        trig.parent = rig_parent

        # 2. Tapered Barrel + 3 Heat-Sink Cooling Fins + Flared Conical Flash Hider Muzzle (-Z)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=18, radius=0.010, depth=0.118, location=(0.0, -0.004, -0.068)
        )
        brl = bpy.context.active_object
        brl.name = f"BlasterBarrel_{sname}"
        brl.data.materials.append(mat_dark)
        brl.parent = rig_parent

        for fi in range(3):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=16, radius=0.0138, depth=0.006, location=(0.0, -0.004, -0.056 - fi * 0.015)
            )
            fin = bpy.context.active_object
            fin.name = f"BlasterFin_{sname}_{fi}"
            fin.data.materials.append(mat_titanium)
            fin.parent = rig_parent

        bm_cone = bmesh.new()
        def cone_fn(u, v):
            a = u * math.pi * 2.0
            zz = -0.116 - v * 0.042
            rr = 0.0105 + 0.0105 * math.pow(v, 0.85)
            return (math.cos(a) * rr, -0.004 + math.sin(a) * rr, zz)
        create_lofted_grid(bm_cone, 6, 20, cone_fn, closed_u=True)
        cone_obj = make_obj(f"BlasterFlashHider_{sname}", bm_cone, mat_titanium, parent=rig_parent)
        add_solidify_bevel_subsurf(cone_obj, thickness=0.0022, bevel=0.0, subsurf=0)

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=16, radius=0.014, depth=0.008, location=(0.0, -0.004, -0.154)
        )
        mbore = bpy.context.active_object
        mbore.name = f"BlasterMuzzleBore_{sname}"
        mbore.data.materials.append(mat_cavity)
        mbore.parent = rig_parent

        # 3. Iconic Weathered Walnut Broomhandle Mauser Grip + 5 Ribs + Titanium Pommel Ring (+Z/+Y)
        bm_grip = bmesh.new()
        def grip_fn(u, v):
            a = u * math.pi * 2.0
            curve = math.pow(v, 1.15)
            cy = 0.008 + 0.056 * curve
            cz = 0.042 + 0.088 * v
            rx = 0.0135 * (1.0 - 0.12 * v + 0.18 * math.exp(-((v - 0.88) / 0.14) ** 2))
            ry = 0.0195 * (1.0 - 0.08 * v + 0.16 * math.exp(-((v - 0.88) / 0.14) ** 2))
            return (math.cos(a) * rx, cy + math.sin(a) * ry, cz)
        create_lofted_grid(bm_grip, 10, 18, grip_fn, closed_u=True)
        grip_obj = make_obj(f"BlasterGrip_{sname}", bm_grip, mat_kasa, parent=rig_parent)

        for gi in range(5):
            tv = 0.18 + gi * 0.14
            gy = 0.008 + 0.056 * math.pow(tv, 1.15)
            gz = 0.042 + 0.088 * tv
            bpy.ops.mesh.primitive_torus_add(
                major_radius=0.016, minor_radius=0.0018,
                major_segments=16, minor_segments=6,
                location=(0.0, gy, gz),
                rotation=(math.radians(32), 0, 0),
            )
            grib = bpy.context.active_object
            grib.name = f"BlasterGripRib_{sname}_{gi}"
            grib.scale = (0.82, 1.18, 1.0)
            grib.data.materials.append(mat_cavity)
            grib.parent = rig_parent

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=16, radius=0.016, depth=0.009,
            location=(0.0, 0.066, 0.132),
            rotation=(math.radians(32), 0, 0),
        )
        pom = bpy.context.active_object
        pom.name = f"BlasterPommel_{sname}"
        pom.data.materials.append(mat_titanium)
        pom.parent = rig_parent

        # 4. Signature Outer Side-Mounted Telescopic Sniper Scope (clearly visible from Front & 3/4)
        sx = side * 0.029
        sy = -0.014
        for mi, mz in enumerate((-0.012, 0.032)):
            bpy.ops.mesh.primitive_cube_add(size=1.0, location=(side * 0.020, sy, mz))
            smnt = bpy.context.active_object
            smnt.name = f"BlasterScopeMount_{sname}_{mi}"
            smnt.scale = (0.020, 0.010, 0.012)
            smnt.data.materials.append(mat_titanium)
            smnt.parent = rig_parent

        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.0105, depth=0.104, location=(sx, sy, 0.012))
        stube = bpy.context.active_object
        stube.name = f"BlasterScopeTube_{sname}"
        stube.data.materials.append(mat_dark)
        stube.parent = rig_parent

        # Front Objective Bell (down, -Z) & Rear Eyepiece Bell (up, +Z)
        bm_obj = bmesh.new()
        def obj_bell_fn(u, v):
            a = u * math.pi * 2.0
            zz = -0.040 - v * 0.022
            rr = 0.0110 + 0.0055 * v
            return (sx + math.cos(a) * rr, sy + math.sin(a) * rr, zz)
        create_lofted_grid(bm_obj, 4, 18, obj_bell_fn, closed_u=True)
        make_obj(f"BlasterScopeFront_{sname}", bm_obj, mat_lacquer, parent=rig_parent)

        bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.013, depth=0.004, location=(sx, sy, -0.060))
        slens = bpy.context.active_object
        slens.name = f"BlasterScopeLens_{sname}"
        slens.data.materials.append(mat_ocular)
        slens.parent = rig_parent

        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.0135, depth=0.018, location=(sx, sy, 0.072))
        seye = bpy.context.active_object
        seye.name = f"BlasterScopeEye_{sname}"
        seye.data.materials.append(mat_lacquer)
        seye.parent = rig_parent

        for ti_k, (tx, ty, tz, rot_k) in enumerate([
            (sx + side * 0.011, sy, 0.012, (0, math.pi * 0.5, 0)),
            (sx, sy - 0.011, 0.012, (math.pi * 0.5, 0, 0)),
        ]):
            bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.0052, depth=0.008, location=(tx, ty, tz), rotation=rot_k)
            turret = bpy.context.active_object
            turret.name = f"BlasterScopeTurret_{sname}_{ti_k}"
            turret.data.materials.append(mat_titanium)
            turret.parent = rig_parent

    # 2 Symmetrical Molded Drop-Leg Holsters + 2 Han Solo DL-44 Heavy Blasters
    for side, sname in [(-1, "L"), (1, "R")]:
        thigh_cx = -0.109 if side < 0 else 0.107
        thigh_cy = -0.014 if side < 0 else 0.005

        # Hip D-Ring & Drop Hanger Strap
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.016, minor_radius=0.0038,
            major_segments=16, minor_segments=8,
            location=(side * 0.168, -0.014, -0.620),
            rotation=(0, math.pi * 0.5, 0),
        )
        dring = bpy.context.active_object
        dring.name = f"HolsterDRing_{sname}"
        dring.data.materials.append(mat_titanium)
        dring.parent = body_group

        bm_susp = bmesh.new()
        def suspender_fn(u, v, sd=side):
            zz = -0.622 - v * 0.108
            yy = -0.014 + (u - 0.5) * 0.030
            xx = sd * (0.150 + v * 0.040 + 0.004 * math.sin(v * math.pi))
            return (xx, yy, zz)
        create_lofted_grid(bm_susp, 8, 4, suspender_fn, closed_u=False)
        susp_obj = make_obj(f"HolsterSuspender_{sname}", bm_susp, mat_dark, parent=body_group)
        add_solidify_bevel_subsurf(susp_obj, thickness=0.005, bevel=0.0014, subsurf=0)

        # Contoured Thigh Rig Strap & Front Quick-Release Titanium Clasp (clean radial clearance outside Thigh_Quad/Outer)
        bm_tstrap = bmesh.new()
        def thigh_strap_fn(u, v, cx=thigh_cx, cy=thigh_cy):
            a = u * math.pi * 2.0
            zz = -0.778 + v * 0.032
            return (cx + math.cos(a) * 0.096, cy + math.sin(a) * 0.108, zz)
        create_lofted_grid(bm_tstrap, 6, 32, thigh_strap_fn, closed_u=True)
        tband = make_obj(f"ThighBand_{sname}", bm_tstrap, mat_dark, parent=body_group)
        add_solidify_bevel_subsurf(tband, thickness=0.005, bevel=0.0014, subsurf=0)

        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(side * 0.132, thigh_cy - 0.106, -0.762))
        tclasp = bpy.context.active_object
        tclasp.name = f"ThighClasp_{sname}"
        tclasp.scale = (0.026, 0.008, 0.024)
        tclasp.data.materials.append(mat_titanium)
        tclasp.parent = body_group

        # Shared HolsterRig empty so scabbard sleeve and DL-44 blaster align with zero clipping
        holster_rig = make_empty(f"HolsterRig_{sname}", (side * 0.198, -0.014, -0.734), parent=body_group)
        holster_rig.rotation_euler = Euler((math.radians(-12), side * math.radians(6), 0))

        # Sculpted open-top & open-bottom tapered scabbard holster wrapping receiver/barrel cleanly
        bm_scab = bmesh.new()
        def scabbard_fn(u, v):
            a = u * math.pi * 2.0
            zz = 0.044 - v * 0.128
            rx = 0.022 * (1.0 - 0.28 * v)
            ry = 0.040 * (1.0 - 0.36 * v)
            cy = 0.008 * (1.0 - v * 0.5)
            return (math.cos(a) * rx, cy + math.sin(a) * ry, zz)
        create_lofted_grid(bm_scab, 10, 22, scabbard_fn, closed_u=True)
        scab_obj = make_obj(f"HolsterBody_{sname}", bm_scab, mat_lacquer, parent=holster_rig)
        add_solidify_bevel_subsurf(scab_obj, thickness=0.0045, bevel=0.0012, subsurf=0)

        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.026, minor_radius=0.0038,
            major_segments=22, minor_segments=8,
            location=(0.0, 0.008, 0.024),
        )
        hstrap = bpy.context.active_object
        hstrap.name = f"HolsterStrap_{sname}"
        hstrap.scale = (0.85, 1.38, 1.0)
        hstrap.data.materials.append(mat_titanium)
        hstrap.parent = holster_rig

        blaster_rig = make_empty(f"BlasterRig_{sname}", (0.0, 0.0, 0.0), parent=holster_rig)
        build_dl44_blaster(side, sname, blaster_rig)
        make_empty(f"MuzzleAnchor_{sname}", (0.0, -0.004, -0.158), parent=blaster_rig)

    # Tightened mechanical pelvis housing bridging slim belt to hip joints
    bm_pel = bmesh.new()
    def pelvis_fn(u, v):
        a = u * math.pi * 2.0
        zz = -0.555 - v * 0.105
        rx = 0.126 * (1.0 - 0.16 * v)
        ry = 0.086 * (1.0 - 0.12 * v)
        return (math.cos(a) * rx, math.sin(a) * ry, zz)
    create_lofted_grid(bm_pel, 6, 24, pelvis_fn, closed_u=True)
    make_obj("PelvisChassis", bm_pel, mat_dark, parent=body_group)

    for side, sname in [(-1, "L"), (1, "R")]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=0.050, location=(side * 0.088, 0.0, -0.608))
        hip_ball = bpy.context.active_object
        hip_ball.name = f"HipBall_{sname}"
        hip_ball.data.materials.append(mat_dark)
        for p in hip_ball.data.polygons:
            p.use_smooth = True
        hip_ball.parent = body_group

    # 3. Clean Contoured 4-Segment V-Chevron Pelvic Tassets & Hip Flex Plates
    for ti in range(4):
        bm_t = bmesh.new()
        w_scale = 1.0 - ti * 0.14
        def tasset_fn(u, v, t_idx=ti, ws=w_scale):
            ang = math.radians(-26 + u * 52)
            zz = -0.585 - t_idx * 0.042 - v * 0.038
            rr = 0.108 - t_idx * 0.005 - v * 0.006
            chevron = -0.014 * (1.0 - abs(u - 0.5) * 2.0) * v
            return (math.sin(ang) * rr * ws, -math.cos(ang) * rr * 0.86, zz + chevron)
        create_lofted_grid(bm_t, 5, 10, tasset_fn)
        t_obj = make_obj(f"Tasset_{ti}", bm_t, mat_lacquer, parent=body_group)
        add_solidify_bevel_subsurf(t_obj, thickness=0.007, bevel=0.0025, subsurf=1)

        if ti < 2:
            bm_tt = bmesh.new()
            def ttrim_fn(u, v, t_idx=ti, ws=w_scale):
                ang = math.radians(-16 + u * 32)
                zz = -0.585 - t_idx * 0.042 - (0.035 + v * 0.005)
                rr = 0.106 - t_idx * 0.005 - 0.005
                chevron = -0.014 * (1.0 - abs(u - 0.5) * 2.0)
                return (math.sin(ang) * rr * ws, -math.cos(ang) * rr * 0.86 - 0.001, zz + chevron)
            create_lofted_grid(bm_tt, 3, 10, ttrim_fn)
            tt_obj = make_obj(f"TassetTrim_{ti}", bm_tt, mat_titanium, parent=body_group)
            add_solidify_bevel_subsurf(tt_obj, thickness=0.003, bevel=0.0008, subsurf=0)

    # Lean Curved Outer-Lateral Hip Plates meeting bottom of abdominal/oblique line & curving into upper thigh
    hip_plate_specs = [
        (-0.535, -0.635, 42.0, 96.0, 0.128, 0.162, 0.088, 0.102),
        (-0.625, -0.715, 48.0, 88.0, 0.162, 0.166, 0.100, 0.104),
    ]
    for side, sname in [(-1, "L"), (1, "R")]:
        for hi, (hz0, hz1, a0, a_span, rx0, rx1, ry0, ry1) in enumerate(hip_plate_specs):
            bm_hip = bmesh.new()
            def hip_fn(u, v, z0=hz0, z1=hz1, ang0=a0, aspan=a_span, r0x=rx0, r1x=rx1, r0y=ry0, r1y=ry1, sd=side, h_idx=hi):
                ang = math.radians(sd * (ang0 + u * aspan))
                zz = z0 + (z1 - z0) * v - 0.022 * (1.0 - u)
                curve = math.pow(v, 0.72)
                top_in = 0.90 + 0.10 * math.sin(min(1.0, v / 0.25) * math.pi * 0.5) if h_idx == 0 else 1.0
                rx_v = (r0x + (r1x - r0x) * curve) * top_in
                ry_v = (r0y + (r1y - r0y) * curve) * top_in
                return (math.sin(ang) * rx_v, -math.cos(ang) * ry_v, zz)
            create_lofted_grid(bm_hip, 8, 14, hip_fn)
            hip_obj = make_obj(f"HipLame_{sname}_{hi}", bm_hip, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(hip_obj, thickness=0.008, bevel=0.0025, subsurf=1)

    # 4. Athletic Broad Shoulders, 3-Tier Deltoids, Lean Muscular Arms & Fast-Draw Hand Clearance
    for side, sname in [(-1, "L"), (1, "R")]:
        # Mechanical shoulder joint & 3-tier Deltoid Pauldron armor concealed inside DusterCapelet
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.036, location=(side * 0.208, 0.0, -0.128))
        sh_ball = bpy.context.active_object
        sh_ball.name = f"ShoulderBall_{sname}"
        sh_ball.data.materials.append(mat_dark)
        for p in sh_ball.data.polygons:
            p.use_smooth = True
        sh_ball.parent = body_group

        for li, (z_off, span, rad_x, scale_z) in enumerate([
            (0.000, 126, 0.044, 0.078),
            (-0.056, 118, 0.040, 0.068),
            (-0.106, 108, 0.035, 0.054),
        ]):
            bm_del = bmesh.new()
            def deltoid_fn(u, v):
                ang = math.radians(side * (24 + u * span))
                zz = -0.126 + z_off - v * scale_z
                curve = math.sin(v * math.pi * 0.8) * 0.007
                return (side * 0.208 + math.sin(ang) * (rad_x + curve), -math.cos(ang) * (rad_x * 0.84 + curve), zz)
            create_lofted_grid(bm_del, 8, 12, deltoid_fn)
            del_obj = make_obj(f"Deltoid_{sname}_{li}", bm_del, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(del_obj, thickness=0.006, bevel=0.0020, subsurf=1)

        bm_sr = bmesh.new()
        def shoulder_rail_fn(u, v):
            ang = math.radians(side * (32 + u * 112))
            zz = -0.168 - v * 0.010
            return (side * 0.208 + math.sin(ang) * 0.043, -math.cos(ang) * 0.037, zz)
        create_lofted_grid(bm_sr, 3, 10, shoulder_rail_fn)
        sr_obj = make_obj(f"ShoulderRail_{sname}", bm_sr, mat_titanium, parent=body_group)
        add_solidify_bevel_subsurf(sr_obj, thickness=0.004, bevel=0.001, subsurf=0)

        # Upper arm inner core + sculpted Bicep/Tricep shells aligned cleanly inside CoatSleeve
        bm_hum = bmesh.new()
        def hum_fn(u, v):
            a = u * math.pi * 2.0
            rr = 0.035 * (1.0 - v) + 0.031 * v
            cx = side * (0.218 + 0.086 * v)
            cy = 0.003 + 0.008 * v
            cz = -0.135 * (1.0 - v) + -0.375 * v
            return (cx + math.cos(a) * rr, cy + math.sin(a) * rr, cz)
        create_lofted_grid(bm_hum, 8, 16, hum_fn, closed_u=True)
        make_obj(f"HumerusCore_{sname}", bm_hum, mat_dark, parent=body_group)

        for sh_name, a0, a1 in [("Bicep", -48, 92), ("Tricep", 104, 232)]:
            bm_arm = bmesh.new()
            def arm_shell_fn(u, v, ang0=a0, ang1=a1):
                ang = math.radians(side * (ang0 + u * (ang1 - ang0)))
                cx = side * (0.218 + 0.086 * v)
                cy = 0.004 + 0.008 * v
                cz = -0.150 * (1.0 - v) + -0.36 * v
                swell = 0.007 * math.sin(v * math.pi)
                rr = 0.039 * (1.0 - 0.16 * v) + swell
                return (cx + math.sin(ang) * rr, cy - math.cos(ang) * rr * 0.94, cz)
            create_lofted_grid(bm_arm, 10, 10, arm_shell_fn)
            arm_obj = make_obj(f"{sh_name}Shell_{sname}", bm_arm, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(arm_obj, thickness=0.0055, bevel=0.0018, subsurf=1)

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=10, radius=0.0054, depth=0.175,
            location=(side * 0.252, -0.006, -0.258),
            rotation=(math.radians(-2), side * math.radians(10), 0),
        )
        b_pis = bpy.context.active_object
        b_pis.name = f"BicepPiston_{sname}"
        b_pis.data.materials.append(mat_titanium)
        b_pis.parent = body_group

        # Exposed mechanical elbow + pin + posterior olecranon armor cap
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=18, radius=0.032, depth=0.056,
            location=(side * 0.304, 0.012, -0.385),
            rotation=(0, math.pi * 0.5, 0),
        )
        elb = bpy.context.active_object
        elb.name = f"ElbowHub_{sname}"
        elb.data.materials.append(mat_dark)
        for p in elb.data.polygons:
            p.use_smooth = True
        elb.parent = body_group

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=16, radius=0.015, depth=0.060,
            location=(side * 0.304, 0.012, -0.385),
            rotation=(0, math.pi * 0.5, 0),
        )
        elb_pin = bpy.context.active_object
        elb_pin.name = f"ElbowPin_{sname}"
        elb_pin.data.materials.append(mat_titanium)
        elb_pin.parent = body_group

        bm_egu = bmesh.new()
        def egu_fn(u, v):
            ang = math.radians(135 + u * 90)
            zz = -0.355 - v * 0.060
            rr = 0.038 + 0.005 * math.sin(v * math.pi)
            return (side * 0.304 + math.sin(ang) * rr * 0.85, 0.012 - math.cos(ang) * rr, zz)
        create_lofted_grid(bm_egu, 5, 8, egu_fn)
        egu_obj = make_obj(f"ElbowGuard_{sname}", bm_egu, mat_lacquer, parent=body_group)
        add_solidify_bevel_subsurf(egu_obj, thickness=0.0055, bevel=0.0018, subsurf=1)

        # Swept Forearm (brachioradialis taper to wrist at side*0.324, -0.072, -0.665)
        bm_fcore = bmesh.new()
        def fcore_fn(u, v):
            a = u * math.pi * 2.0
            bulge = 0.004 * math.exp(-((v - 0.24) / 0.22) ** 2)
            rr = 0.036 * (1.0 - v) + 0.023 * v + bulge
            cx = side * (0.304 + 0.020 * v)
            cy = 0.012 - 0.084 * v
            cz = -0.395 - v * 0.270
            return (cx + math.cos(a) * rr * 0.94, cy + math.sin(a) * rr * 1.04, cz)
        create_lofted_grid(bm_fcore, 10, 16, fcore_fn, closed_u=True)
        make_obj(f"ForearmCore_{sname}", bm_fcore, mat_dark, parent=body_group)

        for v_name, a0, a1 in [("Outer", -12, 165), ("Inner", 178, 336)]:
            bm_vam = bmesh.new()
            def vam_fn(u, v, ang0=a0, ang1=a1):
                ang = math.radians(side * (ang0 + u * (ang1 - ang0)))
                bulge = 0.005 * math.exp(-((v - 0.24) / 0.22) ** 2)
                cx = side * (0.304 + 0.020 * v)
                cy = 0.012 - 0.084 * v
                cz = -0.408 - v * 0.245
                rr = 0.040 * (1.0 - 0.28 * v) + bulge
                return (cx + math.sin(ang) * rr * 0.95, cy - math.cos(ang) * rr * 1.02, cz)
            create_lofted_grid(bm_vam, 8, 12, vam_fn)
            vam_obj = make_obj(f"Vambrace{v_name}_{sname}", bm_vam, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(vam_obj, thickness=0.0055, bevel=0.0018, subsurf=1)

        for ri in range(3):
            tv = 0.22 + ri * 0.28
            ang_r = math.radians(side * 86)
            rr_r = 0.048 * (1.0 - 0.28 * tv)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.0032, depth=0.007,
                location=(side * (0.304 + 0.020 * tv) + math.sin(ang_r) * rr_r * 0.95, 0.012 - 0.084 * tv - math.cos(ang_r) * rr_r, -0.408 - tv * 0.245),
                rotation=(math.radians(90), 0, -ang_r),
            )
            friv = bpy.context.active_object
            friv.name = f"ForearmRivet_{sname}_{ri}"
            friv.data.materials.append(mat_titanium)
            friv.parent = body_group

        # Mechanical Wrist Gimbal (stepped clamp collar, cuff ring, universal joint ball, dorsal tendon rods)
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.027, minor_radius=0.0040,
            major_segments=22, minor_segments=8,
            location=(side * 0.323, -0.066, -0.648),
            rotation=(math.radians(16), side * math.radians(-5), 0),
        )
        wclamp = bpy.context.active_object
        wclamp.name = f"WristClamp_{sname}"
        wclamp.data.materials.append(mat_dark)
        wclamp.parent = body_group

        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.025, minor_radius=0.0052,
            major_segments=22, minor_segments=10,
            location=(side * 0.324, -0.073, -0.662),
            rotation=(math.radians(16), side * math.radians(-5), 0),
        )
        wcuff = bpy.context.active_object
        wcuff.name = f"WristCuff_{sname}"
        wcuff.data.materials.append(mat_titanium)
        for p in wcuff.data.polygons:
            p.use_smooth = True
        wcuff.parent = body_group

        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.024, location=(side * 0.324, -0.075, -0.674))
        wball = bpy.context.active_object
        wball.name = f"WristBall_{sname}"
        wball.data.materials.append(mat_dark)
        for p in wball.data.polygons:
            p.use_smooth = True
        wball.parent = body_group

        for wri, wy_off in enumerate((-0.013, 0.013)):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.0036, depth=0.062,
                location=(side * 0.338, -0.068 + wy_off, -0.652),
                rotation=(math.radians(14), side * math.radians(-8), 0),
            )
            wrod = bpy.context.active_object
            wrod.name = f"WristRod_{sname}_{wri}"
            wrod.data.materials.append(mat_titanium)
            wrod.parent = body_group

        # Enlarged ~1.32x Hero-Detail Articulated 5-Finger Robotic Hand (clear of coat skirt & dual DL-44 blasters)
        hand_grp = make_empty(f"Hand_{sname}", (side * 0.330, -0.078, -0.684), parent=body_group)
        hand_grp.rotation_euler = Euler((math.radians(-6), side * math.radians(-5), side * math.radians(-13)))

        # Contoured trapezoidal ergonomic palm chassis (flares from wrist to knuckles with beveled silhouette)
        bm_palm = bmesh.new()
        def palm_fn(u, v):
            a = u * math.pi * 2.0
            zz = -0.004 - v * 0.078
            taper_w = 0.68 + 0.32 * math.sin(v * math.pi * 0.65)
            rx = 0.0138 * (1.0 - 0.10 * v)
            ry = 0.039 * taper_w
            arch = side * 0.0038 * math.sin(v * math.pi)
            return (arch + math.cos(a) * rx, math.sin(a) * ry, zz)
        create_lofted_grid(bm_palm, 8, 20, palm_fn, closed_u=True)
        make_obj(f"PalmCore_{sname}", bm_palm, mat_dark, parent=hand_grp)

        # Palmar tactile grip cushion + thenar thumb muscle bulge
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(side * -0.009, 0.002, -0.048))
        ppad = bpy.context.active_object
        ppad.name = f"PalmPad_{sname}"
        ppad.scale = (0.008, 0.044, 0.042)
        ppad.data.materials.append(mat_cavity)
        add_solidify_bevel_subsurf(ppad, thickness=0, bevel=0.002, subsurf=0)
        ppad.parent = hand_grp

        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.0185, location=(side * -0.008, -0.019, -0.044))
        thenar = bpy.context.active_object
        thenar.name = f"ThenarPad_{sname}"
        thenar.scale = (0.68, 1.00, 1.48)
        thenar.data.materials.append(mat_dark)
        for p in thenar.data.polygons:
            p.use_smooth = True
        thenar.parent = hand_grp

        # Curved beveled dorsal armor shell over the back of the hand + twin dorsal tendon struts + knuckle bridge
        bm_hd = bmesh.new()
        def hand_dorsal_fn(u, v):
            ang = math.radians(-52 + u * 104)
            zz = -0.009 - v * 0.072
            arch = 0.0078 * math.sin(v * math.pi)
            rx = 0.0165 + arch
            ry = 0.042 - 0.0025 * v
            return (side * (0.006 + math.cos(ang) * rx), math.sin(ang) * ry, zz)
        create_lofted_grid(bm_hd, 6, 10, hand_dorsal_fn)
        hd_obj = make_obj(f"HandDorsal_{sname}", bm_hd, mat_lacquer, parent=hand_grp)
        add_solidify_bevel_subsurf(hd_obj, thickness=0.0058, bevel=0.0022, subsurf=1)

        for tti, ty_off in enumerate((-0.012, 0.012)):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.0026, depth=0.056,
                location=(side * 0.017, ty_off, -0.042),
                rotation=(0, side * math.radians(-5), 0),
            )
            htend = bpy.context.active_object
            htend.name = f"HandTendon_{sname}_{tti}"
            htend.data.materials.append(mat_titanium)
            htend.parent = hand_grp

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=12, radius=0.0072, depth=0.064,
            location=(side * 0.011, 0.0, -0.077),
            rotation=(math.radians(90), 0, 0),
        )
        k_bar = bpy.context.active_object
        k_bar.name = f"KnuckleBridge_{sname}"
        k_bar.data.materials.append(mat_titanium)
        k_bar.parent = hand_grp

        # Opposable 3-Segment Articulated Thumb (~1.32x hero scale)
        thumb_base = Vector((side * -0.009, -0.036, -0.031))
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.0096, location=thumb_base)
        tcmc = bpy.context.active_object
        tcmc.name = f"ThumbCMC_{sname}"
        tcmc.data.materials.append(mat_titanium)
        tcmc.parent = hand_grp

        t_pos = thumb_base.copy()
        t_dirs = [
            (Vector((side * -0.25, -0.68, -0.68)).normalized(), 0.036, 0.0086),
            (Vector((side * -0.44, -0.45, -0.77)).normalized(), 0.031, 0.0074),
            (Vector((side * -0.58, -0.25, -0.77)).normalized(), 0.026, 0.0064),
        ]
        for ti_seg, (tdir, tlen, trad) in enumerate(t_dirs):
            t_mid = t_pos + tdir * (tlen * 0.5)
            t_quat = tdir.to_track_quat('Z', 'Y')
            t_rot = t_quat.to_euler()

            bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=trad * 0.86, depth=tlen * 1.04, location=t_mid, rotation=t_rot)
            tc = bpy.context.active_object
            tc.name = f"ThumbCore_{sname}_{ti_seg}"
            tc.data.materials.append(mat_dark)
            tc.parent = hand_grp

            # Dorsal ceramic guard plate hugging outer thumb edge
            bpy.ops.mesh.primitive_cube_add(size=1.0, location=t_mid + Vector((side * trad * 0.25, -trad * 0.35, 0)), rotation=t_rot)
            ts = bpy.context.active_object
            ts.name = f"ThumbShell_{sname}_{ti_seg}"
            ts.scale = (trad * 1.35, trad * 1.15, tlen * 0.88)
            ts.data.materials.append(mat_lacquer)
            add_solidify_bevel_subsurf(ts, thickness=0, bevel=0.0020, subsurf=1)
            ts.parent = hand_grp

            t_next = t_pos + tdir * tlen
            if ti_seg < 2:
                bpy.ops.mesh.primitive_uv_sphere_add(
                    segments=14, ring_count=10, radius=trad * 1.02,
                    location=t_next,
                )
                tj = bpy.context.active_object
                tj.scale = (1.15, 0.88, 0.88)
                tj.name = f"ThumbJoint_{sname}_{ti_seg}"
                tj.data.materials.append(mat_titanium)
                for p in tj.data.polygons:
                    p.use_smooth = True
                tj.parent = hand_grp
            else:
                bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=trad * 0.90, location=t_next)
                ttip = bpy.context.active_object
                ttip.name = f"ThumbTip_{sname}"
                ttip.data.materials.append(mat_lacquer)
                ttip.parent = hand_grp
            t_pos = t_next

        # 4 Individual 3-Segment Articulated Fingers (~1.32x hero scale + sculpted MCP knuckle caps)
        f_specs = [
            (0.92, -0.026, -0.084, -6.0, [8,  18, 28]),   # Index
            (1.00, -0.009, -0.086, -1.0, [11, 23, 34]),   # Middle
            (0.94,  0.009, -0.084,  4.0, [14, 27, 38]),   # Ring
            (0.76,  0.025, -0.079, 10.0, [18, 30, 42]),   # Pinky
        ]
        for fi, (fscale, fy_base, fz_base, splay_deg, curl_degs) in enumerate(f_specs):
            f_pos = Vector((side * 0.004, fy_base, fz_base))
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=12, radius=0.0090, depth=0.015,
                location=f_pos + Vector((side * 0.004, 0, 0)),
                rotation=(math.radians(90), 0, 0),
            )
            mcp = bpy.context.active_object
            mcp.name = f"KnuckleMCP_{sname}_{fi}"
            mcp.data.materials.append(mat_titanium)
            mcp.parent = hand_grp

            # Sculpted dorsal knuckle shield cap per finger
            bpy.ops.mesh.primitive_cube_add(
                size=1.0,
                location=f_pos + Vector((side * 0.009, 0, 0.003)),
            )
            kcap = bpy.context.active_object
            kcap.name = f"KnuckleCap_{sname}_{fi}"
            kcap.scale = (0.007, 0.012, 0.014)
            kcap.data.materials.append(mat_titanium)
            add_solidify_bevel_subsurf(kcap, thickness=0, bevel=0.0018, subsurf=0)
            kcap.parent = hand_grp

            seg_lens = [0.042 * fscale, 0.030 * fscale, 0.024 * fscale]
            seg_rads = [0.0080, 0.0068, 0.0056]
            splay_rad = math.radians(splay_deg)
            for si in range(3):
                c_rad = math.radians(curl_degs[si])
                fdir = Vector((-side * math.sin(c_rad), math.sin(splay_rad) * 0.35, -math.cos(c_rad))).normalized()
                slen = seg_lens[si]
                srad = seg_rads[si]
                f_mid = f_pos + fdir * (slen * 0.5)
                f_rot = fdir.to_track_quat('Z', 'Y').to_euler()

                bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=srad * 0.85, depth=slen * 1.04, location=f_mid, rotation=f_rot)
                fc = bpy.context.active_object
                fc.name = f"FingerCore_{sname}_{fi}_{si}"
                fc.data.materials.append(mat_dark)
                fc.parent = hand_grp

                bpy.ops.mesh.primitive_cube_add(size=1.0, location=f_mid + Vector((side * srad * 0.35, 0, 0)), rotation=f_rot)
                fs = bpy.context.active_object
                fs.name = f"FingerShell_{sname}_{fi}_{si}"
                fs.scale = (srad * 1.25, srad * 1.70, slen * 0.88)
                fs.data.materials.append(mat_lacquer)
                add_solidify_bevel_subsurf(fs, thickness=0, bevel=0.0016, subsurf=1)
                fs.parent = hand_grp

                f_next = f_pos + fdir * slen
                if si < 2:
                    bpy.ops.mesh.primitive_uv_sphere_add(
                        segments=14, ring_count=10, radius=srad * 1.00,
                        location=f_next,
                    )
                    fj = bpy.context.active_object
                    fj.scale = (1.12, 0.90, 0.90)
                    fj.name = f"FingerJoint_{sname}_{fi}_{si}"
                    fj.data.materials.append(mat_titanium)
                    for p in fj.data.polygons:
                        p.use_smooth = True
                    fj.parent = hand_grp
                else:
                    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=srad * 0.88, location=f_next)
                    ftip = bpy.context.active_object
                    ftip.name = f"FingerTip_{sname}_{fi}"
                    ftip.data.materials.append(mat_lacquer)
                    ftip.parent = hand_grp
                f_pos = f_next

    # 5. Athletic Legs, Split-Patella Knees, Achilles Pistons & Intricate Articulated Feet (Z = -1.62)
    leg_stances = [
        (-1, "L", -0.088, -0.120, -0.036, -0.132, -0.056, -7.0),   # Left leg stepped forward, leaner hip stance
        (1, "R", 0.088, 0.116, 0.014, 0.126, 0.024, 7.0),           # Right leg planted back, leaner hip stance
    ]
    for side, sname, hx, kx, ky, fx, fy, fyaw in leg_stances:
        bm_fcore = bmesh.new()
        def femur_fn(u, v):
            a = u * math.pi * 2.0
            rr = 0.068 * (1.0 - v) + 0.048 * v
            cx = hx * (1.0 - v) + kx * v
            cy = 0.0 * (1.0 - v) + ky * v
            cz = -0.58 * (1.0 - v) + -1.06 * v
            return (cx + math.cos(a) * rr * 0.94, cy + math.sin(a) * rr * 1.04, cz)
        create_lofted_grid(bm_fcore, 10, 18, femur_fn, closed_u=True)
        make_obj(f"FemurCore_{sname}", bm_fcore, mat_dark, parent=body_group)

        for p_name, a0, a1 in [("Quad", -66, 66), ("Outer", 72, 152), ("Rear", 158, 242)]:
            bm_tp = bmesh.new()
            def thigh_plate_fn(u, v, ang0=a0, ang1=a1):
                ang = math.radians(side * (ang0 + u * (ang1 - ang0)))
                muscular_bulge = 0.018 * math.sin(v * math.pi * 0.85)
                top_tuck = 0.72 + 0.28 * math.sin(min(1.0, v / 0.18) * math.pi * 0.5)
                rr = (0.082 * (1.0 - v) + 0.056 * v + muscular_bulge) * top_tuck
                cx = hx * (1.0 - v) + kx * v
                cy = 0.0 * (1.0 - v) + ky * v
                top_weight = 1.0 - min(1.0, v / 0.25)
                hip_crest = (0.024 * abs(math.sin(ang)) - 0.018 * max(0.0, -math.sin(ang) * side)) * top_weight
                cz = -0.555 * (1.0 - v) + -1.035 * v + hip_crest
                return (cx + math.sin(ang) * rr * 0.96, cy - math.cos(ang) * rr * 1.10, cz)
            create_lofted_grid(bm_tp, 14, 14, thigh_plate_fn)
            tp_obj = make_obj(f"Thigh_{p_name}_{sname}", bm_tp, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(tp_obj, thickness=0.0085, bevel=0.0028, subsurf=1)

        bm_ts = bmesh.new()
        def thigh_seam_fn(u, v):
            ang = math.radians(side * (62 + u * 8))
            muscular_bulge = 0.018 * math.sin(v * math.pi * 0.85)
            top_tuck = 0.72 + 0.28 * math.sin(min(1.0, v / 0.18) * math.pi * 0.5)
            rr = (0.084 * (1.0 - v) + 0.058 * v + muscular_bulge) * top_tuck
            cx = hx * (1.0 - v) + kx * v
            cy = 0.0 * (1.0 - v) + ky * v
            top_weight = 1.0 - min(1.0, v / 0.25)
            hip_crest = 0.024 * abs(math.sin(ang)) * top_weight
            cz = -0.565 * (1.0 - v) + -1.015 * v + hip_crest
            return (cx + math.sin(ang) * rr * 0.96, cy - math.cos(ang) * rr * 1.10, cz)
        create_lofted_grid(bm_ts, 12, 4, thigh_seam_fn)
        ts_obj = make_obj(f"ThighSeam_{sname}", bm_ts, mat_titanium, parent=body_group)
        add_solidify_bevel_subsurf(ts_obj, thickness=0.004, bevel=0.0012, subsurf=0)

        for ri in range(5):
            tv = 0.14 + ri * 0.18
            ang_r = math.radians(side * 68)
            rr_r = 0.083 * (1.0 - tv) + 0.057 * tv
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.0040, depth=0.009,
                location=(hx * (1 - tv) + kx * tv + math.sin(ang_r) * rr_r, ky * tv - math.cos(ang_r) * rr_r * 1.10, -0.555 * (1 - tv) - 1.035 * tv),
                rotation=(math.radians(90), 0, -ang_r),
            )
            riv = bpy.context.active_object
            riv.name = f"ThighRivet_{sname}_{ri}"
            riv.data.materials.append(mat_titanium)
            riv.parent = body_group

        # Twin rear hamstring dampers
        for pi, px_off in enumerate((-0.022, 0.022)):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=10, radius=0.0055, depth=0.34,
                location=((hx + kx) * 0.5 + px_off, ky * 0.5 + 0.068, -0.84),
                rotation=(math.radians(-4), 0, 0),
            )
            tpis = bpy.context.active_object
            tpis.name = f"ThighPiston_{sname}_{pi}"
            tpis.data.materials.append(mat_titanium)
            tpis.parent = body_group

        # Detailed Mechanical Knee (Hub + Pin + Twin Split Patella Guards)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=22, radius=0.046, depth=0.098,
            location=(kx, ky, -1.082),
            rotation=(0, math.pi * 0.5, 0),
        )
        knee_hub = bpy.context.active_object
        knee_hub.name = f"KneeHub_{sname}"
        knee_hub.data.materials.append(mat_dark)
        for p in knee_hub.data.polygons:
            p.use_smooth = True
        knee_hub.parent = body_group

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=18, radius=0.020, depth=0.104,
            location=(kx, ky, -1.082),
            rotation=(0, math.pi * 0.5, 0),
        )
        knee_pin = bpy.context.active_object
        knee_pin.name = f"KneePin_{sname}"
        knee_pin.data.materials.append(mat_titanium)
        knee_pin.parent = body_group

        for kside, ksname in [(-1, "L"), (1, "R")]:
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.013, depth=0.014,
                location=(kx + kside * 0.052, ky, -1.082),
                rotation=(0, math.pi * 0.5, 0),
            )
            kbolt = bpy.context.active_object
            kbolt.name = f"KneeBolt_{sname}_{ksname}"
            kbolt.data.materials.append(mat_titanium)
            kbolt.parent = body_group

            bpy.ops.mesh.primitive_torus_add(
                major_radius=0.032, minor_radius=0.0045,
                major_segments=20, minor_segments=8,
                location=(kx + kside * 0.050, ky, -1.082),
                rotation=(0, math.pi * 0.5, 0),
            )
            kbear = bpy.context.active_object
            kbear.name = f"KneeBearing_{sname}_{ksname}"
            kbear.data.materials.append(mat_titanium)
            kbear.parent = body_group

            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.0045, depth=0.075,
                location=(kx + kside * 0.048, ky + 0.014, -1.082),
                rotation=(math.radians(8), 0, 0),
            )
            klink = bpy.context.active_object
            klink.name = f"KneeLink_{sname}_{ksname}"
            klink.data.materials.append(mat_dark)
            klink.parent = body_group

            bpy.ops.mesh.primitive_cube_add(
                size=1.0,
                location=(kx + kside * 0.046, ky - 0.022, -1.078),
                rotation=(math.radians(-8), kside * math.radians(10), 0),
            )
            kflange = bpy.context.active_object
            kflange.name = f"KneeFlange_{sname}_{ksname}"
            kflange.scale = (0.011, 0.042, 0.070)
            kflange.data.materials.append(mat_lacquer)
            add_solidify_bevel_subsurf(kflange, thickness=0, bevel=0.003, subsurf=0)
            kflange.parent = body_group

        for pat_i, (z0_p, pz_len, rr_p) in enumerate([(-1.028, 0.048, 0.068), (-1.084, 0.048, 0.064)]):
            bm_pat = bmesh.new()
            def pat_fn(u, v, z_start=z0_p, z_len=pz_len, rad_p=rr_p):
                ang = math.radians(-42 + u * 84)
                zz = z_start - v * z_len
                rr = rad_p + 0.007 * math.sin(v * math.pi)
                return (kx + math.sin(ang) * rr * 0.90, ky - math.cos(ang) * rr * 1.06, zz)
            create_lofted_grid(bm_pat, 5, 8, pat_fn)
            pat_obj = make_obj(f"Patella_{sname}_{pat_i}", bm_pat, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(pat_obj, thickness=0.009, bevel=0.0030, subsurf=1)

        # Lower Leg (Muscular Calf tapering sharply to narrow ankle + Twin Achilles Pistons)
        bm_tcore = bmesh.new()
        def tcore_fn(u, v):
            a = u * math.pi * 2.0
            rr = 0.048 * (1.0 - v) + 0.027 * v
            cx = kx * (1.0 - v) + fx * v
            cy = ky * (1.0 - v) + fy * v
            cz = -1.11 * (1.0 - v) + -1.525 * v
            return (cx + math.cos(a) * rr * 0.92, cy + math.sin(a) * rr, cz)
        create_lofted_grid(bm_tcore, 10, 18, tcore_fn, closed_u=True)
        make_obj(f"TibiaCore_{sname}", bm_tcore, mat_dark, parent=body_group)

        for p_name, a0, a1 in [("Front", -68, 68), ("Calf", 80, 280)]:
            bm_sg = bmesh.new()
            def sg_fn(u, v, ang0=a0, ang1=a1):
                ang = math.radians(side * (ang0 + u * (ang1 - ang0)))
                calf = 0.032 * math.exp(-((v - 0.25) / 0.21) ** 2) if p_name == "Calf" else 0.0
                rr = 0.062 * (1.0 - v) + 0.034 * v + calf
                crest = 0.012 * math.exp(-(ang * 4.2) ** 2) if p_name == "Front" else 0.0
                cx = kx * (1.0 - v) + fx * v
                cy = ky * (1.0 - v) + fy * v
                cz = -1.125 * (1.0 - v) + -1.500 * v
                return (cx + math.sin(ang) * rr * 0.92, cy - math.cos(ang) * (rr * 1.08 + crest), cz)
            create_lofted_grid(bm_sg, 12, 12, sg_fn)
            sg_obj = make_obj(f"Shin_{p_name}_{sname}", bm_sg, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(sg_obj, thickness=0.0085, bevel=0.0028, subsurf=1)

        for ri in range(4):
            tv = 0.16 + ri * 0.22
            ang_r = math.radians(side * 72)
            rr_r = 0.062 * (1.0 - tv) + 0.034 * tv
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.0038, depth=0.008,
                location=(kx * (1 - tv) + fx * tv + math.sin(ang_r) * rr_r * 0.92, ky * (1 - tv) + fy * tv - math.cos(ang_r) * rr_r * 1.08, -1.125 * (1 - tv) - 1.500 * tv),
                rotation=(math.radians(90), 0, -ang_r),
            )
            sriv = bpy.context.active_object
            sriv.name = f"ShinRivet_{sname}_{ri}"
            sriv.data.materials.append(mat_titanium)
            sriv.parent = body_group

        # Anterior chamfered titanium tibial crest spine
        bm_srib = bmesh.new()
        def srib_fn(u, v):
            ang = math.radians(-8 + u * 16)
            rr = 0.066 * (1.0 - v) + 0.038 * v
            cx = kx * (1.0 - v) + fx * v
            cy = ky * (1.0 - v) + fy * v
            cz = -1.145 * (1.0 - v) + -1.485 * v
            return (cx + math.sin(ang) * rr * 0.92, cy - math.cos(ang) * (rr * 1.12), cz)
        create_lofted_grid(bm_srib, 10, 4, srib_fn)
        srib_obj = make_obj(f"ShinSpine_{sname}", bm_srib, mat_titanium, parent=body_group)
        add_solidify_bevel_subsurf(srib_obj, thickness=0.005, bevel=0.0015, subsurf=0)

        # Twin Vertical Achilles Hydraulic Tendon Rods (-1.40 -> -1.56)
        for ai, ax_off in enumerate((-0.014, 0.014)):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=10, radius=0.0045, depth=0.16,
                location=(fx + ax_off, fy + 0.030, -1.480),
                rotation=(math.radians(-6), 0, 0),
            )
            arod = bpy.context.active_object
            arod.name = f"AchillesRod_{sname}_{ai}"
            arod.data.materials.append(mat_titanium)
            arod.parent = body_group

        # Intricate Multi-Piece Articulated Cyber-Tabi Robotic Foot (Grounded at Z = -1.62)
        boot_grp = make_empty(f"BootGroup_{sname}", (fx, fy, 0), parent=body_group)
        boot_grp.rotation_euler = Euler((0, 0, math.radians(fyaw)))

        # Ankle mechanical clevis + stepped actuator collar + medial & lateral malleolus pivot drums
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.032, minor_radius=0.005,
            major_segments=20, minor_segments=8,
            location=(0, 0.002, -1.505),
        )
        acoll = bpy.context.active_object
        acoll.name = f"AnkleCollar_{sname}"
        acoll.data.materials.append(mat_titanium)
        acoll.parent = boot_grp

        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.030, depth=0.068, location=(0, 0.004, -1.535), rotation=(0, math.pi * 0.5, 0))
        aclev = bpy.context.active_object
        aclev.name = f"AnkleClevis_{sname}"
        aclev.data.materials.append(mat_dark)
        for p in aclev.data.polygons:
            p.use_smooth = True
        aclev.parent = boot_grp

        for mside, mname in [(-1, "M"), (1, "L")]:
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=18, radius=0.024, depth=0.012,
                location=(mside * 0.036, 0.004, -1.535),
                rotation=(0, math.pi * 0.5, 0),
            )
            adrum = bpy.context.active_object
            adrum.name = f"AnkleDrum_{sname}_{mname}"
            adrum.data.materials.append(mat_dark)
            adrum.parent = boot_grp

            bpy.ops.mesh.primitive_cylinder_add(
                vertices=14, radius=0.010, depth=0.014,
                location=(mside * 0.037, 0.004, -1.535),
                rotation=(0, math.pi * 0.5, 0),
            )
            acap = bpy.context.active_object
            acap.name = f"AnkleDrumCap_{sname}_{mname}"
            acap.data.materials.append(mat_titanium)
            acap.parent = boot_grp

        # 1. Sculpted Ceramic Heel Cup + Solid Heel Tread Pad (Z = -1.620 bottom)
        bm_hc = bmesh.new()
        def heel_fn(u, v):
            ang = math.radians(110 + u * 140)
            zz = -1.536 - v * 0.066
            rr = 0.038 + 0.006 * math.sin(v * math.pi * 0.7)
            return (math.sin(ang) * rr * 0.94, 0.012 - math.cos(ang) * rr * 1.15, zz)
        create_lofted_grid(bm_hc, 6, 12, heel_fn)
        hc_obj = make_obj(f"HeelCounter_{sname}", bm_hc, mat_lacquer, parent=boot_grp)
        add_solidify_bevel_subsurf(hc_obj, thickness=0.007, bevel=0.0025, subsurf=1)

        # Contoured rounded Heel Tread Pad (flat ground contact at Z = -1.620)
        bm_hp = bmesh.new()
        def heel_pad_fn(u, v):
            a = u * math.pi * 2.0
            zz = -1.598 - v * 0.022
            chamfer = 0.94 + 0.06 * math.sin(v * math.pi)
            rx = 0.037 * chamfer
            ry = 0.040 * chamfer
            return (math.cos(a) * rx, 0.016 + math.sin(a) * ry, zz)
        create_lofted_grid(bm_hp, 4, 24, heel_pad_fn, closed_u=True)
        bmesh.ops.contextual_create(bm_hp, geom=[v for v in bm_hp.verts if abs(v.co.z + 1.620) < 0.002])
        bmesh.ops.contextual_create(bm_hp, geom=[v for v in bm_hp.verts if abs(v.co.z + 1.598) < 0.002])
        bmesh.ops.recalc_face_normals(bm_hp, faces=bm_hp.faces[:])
        hp_obj = make_obj(f"HeelPad_{sname}", bm_hp, mat_dark, parent=boot_grp)
        for p in hp_obj.data.polygons:
            if abs(p.normal.z) > 0.7:
                p.use_smooth = False

        # 2. Hollowed-out Midfoot Structural Arch Bridge Struts (clear arch gap above Z=-1.62)
        for ax_side, aname in [(-1, "L"), (1, "R")]:
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=10, radius=0.0085, depth=0.115,
                location=(ax_side * 0.022, -0.044, -1.594),
                rotation=(math.radians(87), 0, ax_side * math.radians(-5)),
            )
            astr = bpy.context.active_object
            astr.name = f"ArchStrut_{sname}_{aname}"
            astr.data.materials.append(mat_dark)
            astr.parent = boot_grp

        # 3. Two Overlapping Curved Dorsal Instep Armor Plates + Fastener Pins
        for ii, (y0, y1, z0, z1, r_w) in enumerate([(-0.006, -0.066, -1.522, -1.556, 0.040), (-0.056, -0.116, -1.546, -1.582, 0.043)]):
            bm_in = bmesh.new()
            def instep_fn(u, v, ys=y0, ye=y1, zs=z0, ze=z1, rw=r_w):
                ang = math.radians(-78 + u * 156)
                yy = ys + (ye - ys) * v
                zz = zs + (ze - zs) * v
                arch_z = 0.016 * math.cos(ang * 1.1)
                return (math.sin(ang) * rw, yy, zz + arch_z)
            create_lofted_grid(bm_in, 6, 10, instep_fn)
            in_obj = make_obj(f"InstepPlate_{sname}_{ii}", bm_in, mat_lacquer, parent=boot_grp)
            add_solidify_bevel_subsurf(in_obj, thickness=0.007, bevel=0.0022, subsurf=1)

        for pside, pname in [(-1, "L"), (1, "R")]:
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=10, radius=0.006, depth=0.010,
                location=(pside * 0.042, -0.058, -1.555),
                rotation=(0, math.pi * 0.5, 0),
            )
            ipin = bpy.context.active_object
            ipin.name = f"InstepPin_{sname}_{pname}"
            ipin.data.materials.append(mat_titanium)
            ipin.parent = boot_grp

        # 4. Articulated Metatarsal Flex Hinge & Split Cyber-Tabi Forefoot Toe Armor (hallux always medial = -side)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=14, radius=0.0075, depth=0.078,
            location=(0, -0.118, -1.592),
            rotation=(0, math.pi * 0.5, 0),
        )
        thinge = bpy.context.active_object
        thinge.name = f"ToeHinge_{sname}"
        thinge.data.materials.append(mat_titanium)
        thinge.parent = boot_grp

        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-side * 0.003, -0.136, -1.596))
        tdiv = bpy.context.active_object
        tdiv.name = f"ToeDivider_{sname}"
        tdiv.scale = (0.006, 0.036, 0.012)
        tdiv.data.materials.append(mat_dark)
        tdiv.parent = boot_grp

        # Medial Hallux (big-toe) shell: x from -side*0.042 to -side*0.007 (closed clean nose onto sole)
        bm_hal = bmesh.new()
        def hallux_fn(u, v):
            ang = math.radians(-88 + u * 176)
            yy = -0.118 - v * 0.070
            taper = math.sqrt(max(0.02, 1.0 - math.pow(v, 2.3)))
            cx = -side * 0.023
            rx = 0.018 * taper
            zz_base = -1.602
            zz_top = (-1.576 - v * 0.020) * taper + (-1.600) * (1.0 - taper)
            return (cx + math.sin(ang) * rx, yy, zz_base + math.cos(ang) * max(0.002, zz_top - zz_base))
        create_lofted_grid(bm_hal, 6, 10, hallux_fn)
        hal_obj = make_obj(f"ToeHallux_{sname}", bm_hal, mat_lacquer, parent=boot_grp)
        add_solidify_bevel_subsurf(hal_obj, thickness=0.0055, bevel=0.0018, subsurf=1)

        # Lateral lesser-toes shell: x from side*0.002 to side*0.043
        bm_lat = bmesh.new()
        def lat_toe_fn(u, v):
            ang = math.radians(-88 + u * 176)
            yy = -0.118 - v * 0.064 * (1.0 - 0.14 * u * (1 if side > 0 else 0) - 0.14 * (1 - u) * (1 if side < 0 else 0))
            taper = math.sqrt(max(0.02, 1.0 - math.pow(v, 2.2)))
            cx = side * 0.021
            rx = 0.021 * taper
            zz_base = -1.602
            zz_top = (-1.578 - v * 0.019) * taper + (-1.600) * (1.0 - taper)
            return (cx + math.sin(ang) * rx, yy, zz_base + math.cos(ang) * max(0.002, zz_top - zz_base))
        create_lofted_grid(bm_lat, 6, 10, lat_toe_fn)
        lat_obj = make_obj(f"ToeLateral_{sname}", bm_lat, mat_lacquer, parent=boot_grp)
        add_solidify_bevel_subsurf(lat_obj, thickness=0.0055, bevel=0.0018, subsurf=1)

        # 5. Ergonomic Contoured Forefoot Sole Pad (crisp flat bottom contact at Z = -1.620)
        bm_fp = bmesh.new()
        def forefoot_pad_fn(u, v):
            a = u * math.pi * 2.0
            zz = -1.598 - v * 0.022
            chamfer = 0.94 + 0.06 * math.sin(v * math.pi)
            rx = 0.042 * chamfer * (0.88 if math.sin(a) < 0 else 0.92)
            ry = 0.056 * chamfer if math.sin(a) >= 0 else 0.062 * chamfer * (1.0 - 0.08 * max(0.0, side * math.cos(a)))
            return (math.cos(a) * rx, -0.125 + math.sin(a) * ry, zz)
        create_lofted_grid(bm_fp, 4, 28, forefoot_pad_fn, closed_u=True)
        bmesh.ops.contextual_create(bm_fp, geom=[v for v in bm_fp.verts if abs(v.co.z + 1.620) < 0.002])
        bmesh.ops.contextual_create(bm_fp, geom=[v for v in bm_fp.verts if abs(v.co.z + 1.598) < 0.002])
        bmesh.ops.recalc_face_normals(bm_fp, faces=bm_fp.faces[:])
        fp_obj = make_obj(f"ForefootPad_{sname}", bm_fp, mat_dark, parent=boot_grp)
        for p in fp_obj.data.polygons:
            if abs(p.normal.z) > 0.7:
                p.use_smooth = False

    # -------------------------------------------------------------------------
    # F. HOLOGRAM HEAD GROUP (Keep original 0.36 scale inside HUD viewfinder brackets)
    # -------------------------------------------------------------------------
    holo_group = make_empty("HologramHead", (0, 0, 0))
    build_head_shell(holo_group, prefix="Holo_", head_scale=0.36)

    # Apply uniform triplanar UVs to metallic / armor meshes (preserving custom lofted UVs on cloth/felt)
    all_objs = list(bpy.context.scene.objects)
    for obj in all_objs:
        if obj.type == "MESH" and obj.data.materials:
            m_name = obj.data.materials[0].name
            if m_name in ("Mat_Lacquer", "Mat_Titanium", "Mat_DarkMetal"):
                apply_triplanar_uv(obj, scale=2.6)

    export_glb(all_objs, os.path.join(OUT_DIR, "ryujin.glb"))


# =============================================================================
# 2. BUILD STORY EXPLODED SHELL ASSEMBLY (story-shell.glb)
# =============================================================================
def build_story_shell():
    clear_scene()
    mat_lacquer = get_or_make_mat("Mat_Lacquer", (0.015, 0.018, 0.022, 1), 0.22, 0.14)
    mat_titanium = get_or_make_mat("Mat_Titanium", (0.65, 0.68, 0.72, 1), 0.92, 0.22)
    mat_wool = get_or_make_mat("Mat_PleatedWool", (0.03, 0.034, 0.04, 1), 0.04, 0.86)

    # 1. StoryCollarFan: Sculpted swept pleated charcoal wool collar cowl
    bm_f = bmesh.new()
    pleats = 36
    def fan_fn(u, v):
        ang = math.radians(-110 + u * 165)
        r = 0.30 + v * 1.05
        # Organic curved wave so it feels like folded couture fabric, not a flat pie
        curl = 0.22 * math.sin(v * math.pi * 0.85) + 0.15 * math.cos(u * math.pi)
        pleat = math.sin(u * pleats * math.pi * 2.0) * (0.024 + 0.042 * v)
        x = math.cos(ang) * r
        z = math.sin(ang) * r * 0.86
        y = -curl - pleat
        return (x, y, z)
    create_lofted_grid(bm_f, 24, 180, fan_fn)
    fan_obj = make_obj("StoryCollarFan", bm_f, mat_wool)
    sol_f = fan_obj.modifiers.new("Solidify", "SOLIDIFY")
    sol_f.thickness = 0.016

    # 2. StoryTitaniumCage: Perforated brushed-titanium inner facial armature
    cage_group = make_empty("StoryTitaniumCage", (0, 0, 0))
    # Contoured horizontal armature ribs with eye/visor openings
    for ri, (z_val, rad, span, thick) in enumerate([
        (0.28, 0.56, 175, 0.075),
        (0.08, 0.54, 165, 0.065),
        (-0.14, 0.48, 150, 0.065),
        (-0.34, 0.39, 130, 0.060),
    ]):
        bm_r = bmesh.new()
        def rib_fn(u, v):
            ang = math.radians(-span * 0.5 + u * span)
            zz = z_val + (v - 0.5) * thick
            return (math.sin(ang) * rad * 0.92, -math.cos(ang) * rad, zz)
        create_lofted_grid(bm_r, 5, 28, rib_fn)
        rib = make_obj(f"CageRib_{ri}", bm_r, mat_titanium, parent=cage_group)
        add_solidify_bevel_subsurf(rib, thickness=0.022, bevel=0.005, subsurf=1)

    # Vertical structural struts & nasal bridge
    for si, ang_deg in enumerate([-42, 0, 42]):
        bm_s = bmesh.new()
        ang = math.radians(ang_deg)
        def strut_fn(u, v):
            zz = -0.36 + v * 0.68
            rr = 0.40 + 0.17 * math.pow((zz + 0.36) / 0.68, 0.7)
            a = ang + (u - 0.5) * 0.14
            return (math.sin(a) * rr * 0.92, -math.cos(a) * rr, zz)
        create_lofted_grid(bm_s, 12, 5, strut_fn)
        st = make_obj(f"CageStrut_{si}", bm_s, mat_titanium, parent=cage_group)
        add_solidify_bevel_subsurf(st, thickness=0.024, bevel=0.005, subsurf=1)

    # Machined temple pivot ring on left side
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.16, minor_radius=0.026,
        major_segments=36, minor_segments=12,
        location=(-0.53, 0.04, 0.16),
        rotation=(0, math.pi * 0.5, 0),
    )
    ring = bpy.context.active_object
    ring.name = "CageTempleRing"
    ring.data.materials.append(mat_titanium)
    for p in ring.data.polygons:
        p.use_smooth = True
    ring.parent = cage_group

    # 3. StoryChinShell: Detached glossy black lacquer chin/faceplate shell
    bm_sh = bmesh.new()
    def chin_shell_fn(u, v):
        ang = math.radians(-82 + u * 164)
        z = -0.38 + v * 0.52
        chin_t = 1.0 - v
        r = 0.49 * (1.0 - 0.32 * math.pow(chin_t, 1.15))
        # Upper mounting tabs on left/right corners
        if v > 0.88 and (u < 0.12 or u > 0.88):
            z += 0.06
        chin_fwd = 0.07 * math.exp(-((u - 0.5) * 3.0) ** 2) * chin_t
        return (math.sin(ang) * r * 0.90, -math.cos(ang) * r * 1.05 - chin_fwd, z)
    create_lofted_grid(bm_sh, 18, 36, chin_shell_fn)
    sh_obj = make_obj("StoryChinShell", bm_sh, mat_lacquer)
    add_solidify_bevel_subsurf(sh_obj, thickness=0.024, bevel=0.008, subsurf=1)

    export_glb(list(bpy.context.scene.objects), os.path.join(OUT_DIR, "story-shell.glb"))


# =============================================================================
# 3. BUILD WITNESS CRYSTAL PRISM SHARDS (witness-prism.glb)
# =============================================================================
def build_witness_prism():
    clear_scene()
    mat_crystal = get_or_make_mat("Mat_Crystal", (0.95, 0.97, 1.0, 1), 0.0, 0.04)

    # Create 4 interlocking faceted jewel-cut shards forming a sleek diamond prism (~1.55 tall)
    shard_defs = [
        # Top cap pyramid shard
        ([(-0.46, -0.04, 0.22), (0.48, -0.06, 0.16), (0.04, 0.44, 0.18), (-0.02, -0.44, 0.20), (0.02, 0.02, 0.88)], "Shard_0"),
        # Upper-left angular wedge
        ([(-0.56, 0.02, 0.18), (-0.04, -0.42, 0.16), (0.06, 0.38, 0.14), (-0.08, -0.02, -0.34), (-0.42, -0.14, -0.22)], "Shard_1"),
        # Right faceted rhomboid shard
        ([(0.02, -0.40, 0.14), (0.54, -0.04, 0.14), (0.06, 0.42, 0.12), (0.42, 0.04, -0.32), (0.04, -0.06, -0.44)], "Shard_2"),
        # Bottom pointed shard
        ([(-0.42, -0.10, -0.24), (0.38, 0.02, -0.30), (-0.02, -0.36, -0.28), (0.04, 0.34, -0.26), (-0.03, 0.0, -0.92)], "Shard_3"),
    ]

    for pts, sname in shard_defs:
        bm = bmesh.new()
        for p in pts:
            bm.verts.new(p)
        bmesh.ops.convex_hull(bm, input=bm.verts)
        obj = make_obj(sname, bm, mat_crystal, smooth=False)
        bev = obj.modifiers.new("Bevel", "BEVEL")
        bev.width = 0.015
        bev.segments = 2

    export_glb(list(bpy.context.scene.objects), os.path.join(OUT_DIR, "witness-prism.glb"))


# =============================================================================
# 4. CONVERT optical-receiver.png -> TRUE TRANSPARENT RGBA optical-receiver-alpha.png
# =============================================================================
def build_transparent_receiver():
    src_path = os.path.join(OUT_DIR, "optical-receiver.png")
    dst_path = os.path.join(OUT_DIR, "optical-receiver-alpha.png")
    if not os.path.exists(src_path):
        print(f"Skipping transparent receiver conversion ({src_path} not present)")
        return
    img = bpy.data.images.load(src_path)
    w, h = img.size
    pixels = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))

    rgb = pixels[:, :, :3]
    lum = rgb[:, :, 0] * 0.299 + rgb[:, :, 1] * 0.587 + rgb[:, :, 2] * 0.114
    chroma = np.max(rgb, axis=2) - np.min(rgb, axis=2)

    # Background is high-luminance (~0.92) low-chroma cream paper; ink is dark, red lens has chroma
    ink_alpha = np.clip((0.88 - lum) / 0.34, 0.0, 1.0)
    chroma_alpha = np.clip((chroma - 0.06) / 0.18, 0.0, 1.0)
    alpha = np.maximum(ink_alpha, chroma_alpha)

    # Clean dark ink RGB & boost crimson lens visibility without white halo
    out_rgb = np.copy(rgb)
    # Darken pale fringe pixels so they don't leave cream halos on #d8dadb
    dark_mask = chroma < 0.08
    out_rgb[dark_mask] = np.clip(out_rgb[dark_mask] * 0.45, 0.0, 1.0)

    out = np.dstack([out_rgb, alpha]).astype(np.float32)

    out_img = bpy.data.images.new("ReceiverAlpha", width=w, height=h, alpha=True)
    out_img.pixels.foreach_set(out.ravel())
    out_img.filepath_raw = dst_path
    out_img.file_format = "PNG"
    out_img.save()
    print(f"Exported transparent PNG: {dst_path} ({os.path.getsize(dst_path)} bytes)")


if __name__ == "__main__":
    build_ryujin()
    if os.environ.get("ONLY_RYUJIN") != "1":
        build_story_shell()
        build_witness_prism()
        build_transparent_receiver()
