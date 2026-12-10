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
    HEAD_SCALE = 0.215
    head_pivot = make_empty("HeadPivot", (0, 0, 0.148), parent=root)

    # -------------------------------------------------------------------------
    # A. SCULPTED GUNSLINGER COWBOY HAT (Cattleman Crease + Rolled Saddle Brim)
    # -------------------------------------------------------------------------
    # Keep anchor name KasaGroup so downstream runtime rain-drip parenting works uniformly.
    kasa_group = make_empty("KasaGroup", (0, 0.004, 0.064), parent=head_pivot)
    kasa_group.rotation_euler = Euler((math.radians(-1.2), 0, 0))

    # 1. Soft Organic Cattleman-Crease Cowboy Crown tailored to compact cranium
    bm_crown = bmesh.new()
    crown_rows = 24
    crown_cols = 64

    def cowboy_crown_fn(u, v):
        theta = u * math.pi * 2.0
        cos_t = math.cos(theta)
        sin_t = math.sin(theta)
        top_taper = 1.0 - 0.23 * math.pow(v, 1.15)
        cap_collapse = 1.0 - 0.94 * math.pow(max(0.0, (v - 0.82) / 0.18), 1.5)
        rx = 0.098 * top_taper * cap_collapse
        ry = 0.116 * top_taper * cap_collapse
        px = cos_t * rx
        py = sin_t * ry

        # Natural front temple pinches
        front_weight = max(0.0, (-py - 0.008) / 0.100)
        pinch_v = math.sin(min(1.0, max(0.0, (v - 0.34) / 0.56)) * math.pi)
        pinch_in = 0.015 * front_weight * pinch_v * (abs(cos_t) ** 0.72)
        px *= (1.0 - pinch_in / max(0.025, rx))

        # Height 0.132m & soft rounded twin top ridges flanking cattleman crease
        h_profile = math.sin(min(1.0, v / 0.90) * math.pi * 0.5) if v < 0.90 else 1.0
        base_z = 0.132 * math.pow(h_profile, 0.88)
        crease_v = max(0.0, (v - 0.50) / 0.50)
        crease_smooth = crease_v * crease_v * (3.0 - 2.0 * crease_v)
        center_dip = 0.022 * math.exp(-((px / 0.036) ** 2)) * crease_smooth
        side_crown_bump = 0.007 * math.exp(-(((abs(px) - 0.043) / 0.024) ** 2)) * crease_smooth
        return (px, py, base_z - center_dip + side_crown_bump)

    create_lofted_grid(bm_crown, crown_rows, crown_cols, cowboy_crown_fn, closed_u=True)
    bm_crown.verts.ensure_lookup_table()
    top_ring = bm_crown.verts[-crown_cols:]
    ridge_center = bm_crown.verts.new((0.0, 0.0, 0.132 - 0.022))
    for i in range(crown_cols):
        bm_crown.faces.new((top_ring[i], top_ring[(i + 1) % crown_cols], ridge_center))
    bmesh.ops.recalc_face_normals(bm_crown, faces=bm_crown.faces[:])
    make_obj("CowboyCrown", bm_crown, mat_kasa, parent=kasa_group)

    # 2. Smooth Gentle Saddle Brim (authentic wool-felt edge)
    bm_brim = bmesh.new()
    brim_rows = 22
    brim_cols = 96

    def cowboy_brim_point(theta, v):
        cos_t = math.cos(theta)
        sin_t = math.sin(theta)
        rx = 0.095 + (0.242 - 0.095) * v
        ry = 0.113 + (0.280 - 0.113) * v
        px = cos_t * rx
        py = sin_t * ry
        side_curl = 0.048 * math.pow(v, 1.45) * (cos_t ** 2)
        outer_lip = 0.0055 * max(0.0, (v - 0.82) / 0.18) * (cos_t ** 2)
        front_dip = -0.008 * math.pow(v, 1.25) * math.pow(max(0.0, -sin_t), 1.6)
        rear_kick = 0.015 * math.pow(v, 1.30) * math.pow(max(0.0, sin_t), 1.5)
        pz = 0.002 + side_curl + outer_lip + front_dip + rear_kick
        return (px, py, pz)

    def cowboy_brim_fn(u, v):
        return cowboy_brim_point(u * math.pi * 2.0, v)

    create_lofted_grid(bm_brim, brim_rows, brim_cols, cowboy_brim_fn, closed_u=True)
    bmesh.ops.recalc_face_normals(bm_brim, faces=bm_brim.faces[:])
    brim_obj = make_obj("CowboyBrim", bm_brim, mat_kasa, parent=kasa_group)
    add_solidify_bevel_subsurf(brim_obj, thickness=0.006, bevel=0.0016, subsurf=0)
    brim_obj.modifiers["Solidify"].offset = -1.0

    # 3. Matte Leather Hatband + Machined Titanium Left-Temple Buckle Keeper
    bm_band = bmesh.new()
    def hatband_fn(u, v):
        th = u * math.pi * 2.0
        z = 0.002 + v * 0.016
        rx = 0.099 * (1.0 - 0.025 * v)
        ry = 0.117 * (1.0 - 0.025 * v)
        return (math.cos(th) * rx, math.sin(th) * ry, z)
    create_lofted_grid(bm_band, 4, 48, hatband_fn, closed_u=True)
    band_obj = make_obj("CowboyBand", bm_band, mat_dark, parent=kasa_group)
    add_solidify_bevel_subsurf(band_obj, thickness=0.0022, bevel=0.0007, subsurf=0)

    bpy.ops.mesh.primitive_cube_add(
        size=1.0,
        location=(-0.098, -0.024, 0.010),
        rotation=(0, 0, math.radians(-14)),
    )
    hat_clasp = bpy.context.active_object
    hat_clasp.name = "HatBandClasp"
    hat_clasp.scale = (0.005, 0.014, 0.020)
    hat_clasp.data.materials.append(mat_titanium)
    add_solidify_bevel_subsurf(hat_clasp, thickness=0, bevel=0.001, subsurf=0)
    hat_clasp.parent = kasa_group

    # -------------------------------------------------------------------------
    # B. FACETED CYBER-HELMET HEAD (Parametric Heroic ~8.3-Head Scale)
    # -------------------------------------------------------------------------
    def build_head_shell(parent_obj, prefix="", head_scale=0.255):
        S = head_scale
        parts = []

        # 1. Cranium core dome
        bm_c = bmesh.new()
        bmesh.ops.create_uvsphere(bm_c, u_segments=44, v_segments=28, radius=0.48 * S)
        for v in bm_c.verts:
            v.co.x *= 0.88
            v.co.y *= 1.02
            v.co.z *= 1.15
            if v.co.z < -0.15 * S:
                t = (-0.15 * S - v.co.z) / (0.45 * S)
                v.co.x *= max(0.55, 1.0 - t * 0.35)
                v.co.y *= max(0.65, 1.0 - t * 0.25)
            v.co.z += 0.06 * S
        parts.append(make_obj(f"{prefix}CraniumCore", bm_c, mat_dark, parent=parent_obj))

        # 2. Sharp Angular V-Dipped Brow Visor Hood + Temple Shields (sits cleanly ABOVE VisorSlit)
        for seg_name, a0, a1 in [("Center", -44, 44), ("L", -104, -45), ("R", 45, 104)]:
            bm_b = bmesh.new()
            def brow_fn(u, v, a_start=a0, a_end=a1, sname=seg_name):
                ang = math.radians(a_start + u * (a_end - a_start))
                up_out = 0.020 * S * (abs(ang) / math.radians(44.0)) ** 1.3
                z = (0.140 + v * 0.41) * S + up_out * (1.0 - v)
                r = 0.474 * S * (1.0 - 0.36 * math.pow(v, 1.65))
                # Sharp V-dip at center bridge ending cleanly at 0.114*S above the slit
                v_peak = max(0.0, 1.0 - abs(ang) / 0.62)
                dip = -0.026 * S * v_peak * (1.0 - v * 0.85)
                hood_jut = (0.026 * S * (1.0 - min(1.0, v * 2.2)) if sname == "Center" else 0.012 * S * (1.0 - v))
                return (math.sin(ang) * (r * 0.91), -math.cos(ang) * (r * 1.04 + hood_jut) - 0.014 * S, z + dip)
            create_lofted_grid(bm_b, 12, 16, brow_fn)
            brow = make_obj(f"{prefix}BrowArmor_{seg_name}", bm_b, mat_lacquer, parent=parent_obj)
            add_solidify_bevel_subsurf(brow, thickness=0.020 * S, bevel=0.005 * S, subsurf=0)
            parts.append(brow)

        # Subtle dark almond ocular pockets recessed cleanly behind visor slit (aligned to slit height!)
        for side, name in [(-1, "OcularWellL"), (1, "OcularWellR")]:
            bm_o = bmesh.new()
            bmesh.ops.create_uvsphere(bm_o, u_segments=16, v_segments=10, radius=0.032 * S)
            for v in bm_o.verts:
                v.co.x *= 1.35
                v.co.y *= 0.42
                v.co.z *= 0.36
            oc = make_obj(f"{prefix}{name}", bm_o, mat_ocular, parent=parent_obj)
            oc.location = (side * 0.140 * S, -0.460 * S, 0.104 * S)
            oc.rotation_euler = Euler((math.radians(8), side * math.radians(-14), side * math.radians(18)))
            parts.append(oc)

        # Forehead center ridge rib + twin brow bolts on BrowArmor
        bm_frib = bmesh.new()
        def frib_fn(u, v):
            ang = math.radians(-3.2 + u * 6.4)
            z = (0.148 + v * 0.38) * S
            r = 0.484 * S * (1.0 - 0.35 * math.pow(v, 1.65))
            hood_jut = 0.032 * S * (1.0 - min(1.0, v * 2.2))
            return (math.sin(ang) * r * 0.91, -math.cos(ang) * (r * 1.04 + hood_jut) - 0.015 * S, z - 0.018 * S * (1.0 - v * 0.85))
        create_lofted_grid(bm_frib, 8, 4, frib_fn)
        frib = make_obj(f"{prefix}ForeheadRib", bm_frib, mat_titanium, parent=parent_obj)
        add_solidify_bevel_subsurf(frib, thickness=0.010 * S, bevel=0.002 * S, subsurf=0)
        parts.append(frib)

        for side, sname in [(-1, "L"), (1, "R")]:
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=6, radius=0.016 * S, depth=0.018 * S,
                location=(side * 0.14 * S, -0.492 * S, 0.22 * S),
                rotation=(math.radians(78), 0, side * math.radians(-16)),
            )
            bb = bpy.context.active_object
            bb.name = f"{prefix}BrowBolt_{sname}"
            bb.data.materials.append(mat_titanium)
            bb.parent = parent_obj
            parts.append(bb)

        # 3. Recessed dark optical visor chamber & continuous gull-wing crimson LED slit + lower titanium bezel rim
        bm_vc = bmesh.new()
        def chamber_fn(u, v):
            ang = math.radians(-46 + u * 92)
            up_sweep = 0.020 * S * (abs(u * 2.0 - 1.0) ** 1.4)
            z = (0.062 + v * 0.088) * S + up_sweep
            r = (0.474 + 0.014 * (1.0 - abs(v - 0.5) * 2.0)) * S
            return (math.sin(ang) * r * 0.90, -math.cos(ang) * r * 1.04, z)
        create_lofted_grid(bm_vc, 6, 22, chamber_fn)
        chamber = make_obj(f"{prefix}VisorChamber", bm_vc, mat_cavity, parent=parent_obj)
        add_solidify_bevel_subsurf(chamber, thickness=0.024 * S, bevel=0.004 * S, subsurf=0)
        parts.append(chamber)

        bm_vs = bmesh.new()
        def slit_fn(u, v):
            ang = math.radians(-39 + u * 78)
            taper = 0.20 + 0.80 * math.sin(u * math.pi) ** 0.38
            up_sweep = 0.022 * S * (abs(u * 2.0 - 1.0) ** 1.45)
            z = (0.096 + (v - 0.5) * 0.030 * taper) * S + up_sweep
            r = 0.502 * S
            return (math.sin(ang) * r * 0.90, -math.cos(ang) * r * 1.04, z)
        create_lofted_grid(bm_vs, 4, 28, slit_fn)
        visor_slit = make_obj(f"{prefix}VisorSlit", bm_vs, mat_visor, parent=parent_obj)
        add_solidify_bevel_subsurf(visor_slit, thickness=0.008 * S, bevel=0.0, subsurf=0)
        parts.append(visor_slit)

        # Crisp machined titanium lower visor rim bezel + sharp angular nose bridge wedge
        bm_vrim = bmesh.new()
        def vrim_fn(u, v):
            ang = math.radians(-42 + u * 84)
            up_sweep = 0.022 * S * (abs(u * 2.0 - 1.0) ** 1.45)
            z = (0.056 + v * 0.018) * S + up_sweep
            r = (0.494 + 0.008 * v) * S
            return (math.sin(ang) * r * 0.90, -math.cos(ang) * r * 1.04, z)
        create_lofted_grid(bm_vrim, 4, 24, vrim_fn)
        vrim = make_obj(f"{prefix}VisorLowerRim", bm_vrim, mat_titanium, parent=parent_obj)
        add_solidify_bevel_subsurf(vrim, thickness=0.012 * S, bevel=0.003 * S, subsurf=0)
        parts.append(vrim)

        # Sharp sculpted nose bridge rib dropping cleanly beneath VisorLowerRim
        bm_nb = bmesh.new()
        def nb_fn(u, v):
            ang = math.radians(-5.5 + u * 11.0)
            z = (-0.08 + v * 0.145) * S
            r = 0.486 * S * (0.94 + 0.08 * v)
            ridge = 0.022 * S * (1.0 - abs(u * 2.0 - 1.0))
            return (math.sin(ang) * r * 0.85, -math.cos(ang) * r * 1.06 - ridge, z)
        create_lofted_grid(bm_nb, 6, 5, nb_fn)
        nb_obj = make_obj(f"{prefix}NoseBridge", bm_nb, mat_titanium, parent=parent_obj)
        add_solidify_bevel_subsurf(nb_obj, thickness=0.012 * S, bevel=0.003 * S, subsurf=0)
        parts.append(nb_obj)

        # 4. Flush dark-anodized brow/temple trims
        for side, sname in [(-1, "L"), (1, "R")]:
            bm_tb = bmesh.new()
            def blade_fn(u, v):
                ang = math.radians(side * (44 + u * 54))
                z = (0.095 + v * 0.062 + u * 0.065) * S
                r = (0.476 + 0.010 * math.sin(u * math.pi)) * S
                return (math.sin(ang) * r * 0.92, -math.cos(ang) * r * 1.01, z)
            create_lofted_grid(bm_tb, 6, 14, blade_fn)
            blade = make_obj(f"{prefix}TempleBlade_{sname}", bm_tb, mat_dark, parent=parent_obj)
            add_solidify_bevel_subsurf(blade, thickness=0.014 * S, bevel=0.004 * S, subsurf=0)
            parts.append(blade)

        # 5. Faceted Facial Armor (Angular Nasal/Muzzle Wedge + Faceted Cheekbones + 3 Jaw Vents + Split Chin)
        bm_mz = bmesh.new()
        def muzzle_fn(u, v):
            ang = math.radians(-24 + u * 48)
            z = (-0.31 + v * 0.36) * S
            chin_t = 1.0 - v
            r = 0.466 * S * (1.0 - 0.34 * math.pow(chin_t, 1.15))
            nose_ridge = 0.028 * S * (1.0 - abs(u * 2.0 - 1.0)) * (0.4 + 0.6 * v)
            chin_fwd = 0.072 * S * (1.0 - abs(u - 0.5) * 1.5) * chin_t
            return (math.sin(ang) * r * (0.86 - 0.16 * chin_t), -math.cos(ang) * r * 1.05 - chin_fwd - nose_ridge, z)
        create_lofted_grid(bm_mz, 10, 12, muzzle_fn)
        muzzle = make_obj(f"{prefix}MuzzlePlate", bm_mz, mat_lacquer, parent=parent_obj)
        add_solidify_bevel_subsurf(muzzle, thickness=0.020 * S, bevel=0.006 * S, subsurf=0)
        parts.append(muzzle)

        for side, sname in [(-1, "L"), (1, "R")]:
            bm_cs = bmesh.new()
            def cheek_fn(u, v):
                ang = math.radians(side * (26 + u * 38))
                z = (-0.25 + v * 0.31) * S
                chin_t = 1.0 - v
                r = 0.468 * S * (1.0 - 0.22 * math.pow(chin_t, 1.1))
                cheek_facet = 0.016 * S * math.sin(v * math.pi) * (1.0 - u * 0.4)
                return (math.sin(ang) * (r * 0.92 + cheek_facet), -math.cos(ang) * (r * 1.04 + cheek_facet * 0.6), z)
            create_lofted_grid(bm_cs, 8, 10, cheek_fn)
            cs = make_obj(f"{prefix}CheekShield_{sname}", bm_cs, mat_lacquer, parent=parent_obj)
            add_solidify_bevel_subsurf(cs, thickness=0.020 * S, bevel=0.005 * S, subsurf=0)
            parts.append(cs)

            bm_jaw = bmesh.new()
            def jaw_fn(u, v):
                ang = math.radians(side * (65 + u * 34))
                z = (-0.29 + v * 0.35) * S
                r = 0.454 * S * (1.0 - 0.18 * (1.0 - v))
                return (math.sin(ang) * r * 0.94, -math.cos(ang) * r * 0.98, z)
            create_lofted_grid(bm_jaw, 8, 8, jaw_fn)
            jaw = make_obj(f"{prefix}Mandible_{sname}", bm_jaw, mat_dark, parent=parent_obj)
            add_solidify_bevel_subsurf(jaw, thickness=0.022 * S, bevel=0.005 * S, subsurf=0)
            parts.append(jaw)

            # 3 Recessed Diagonal Gill/Vent Slots along lower jaw flanks (non-emissive cavity)
            for vi in range(3):
                ang_v = math.radians(side * (50 + vi * 5.8))
                zz_v = (-0.095 - vi * 0.032) * S
                rr_v = 0.458 * S
                vx = math.sin(ang_v) * rr_v * 0.93
                vy = -math.cos(ang_v) * rr_v * 1.01
                bpy.ops.mesh.primitive_cube_add(
                    size=1.0,
                    location=(vx, vy, zz_v),
                    rotation=(math.radians(12), side * math.radians(24), -ang_v),
                )
                vent = bpy.context.active_object
                vent.name = f"{prefix}JawVent_{sname}_{vi}"
                vent.scale = (0.016 * S, 0.018 * S, 0.056 * S)
                vent.data.materials.append(mat_cavity)
                vent.parent = parent_obj
                parts.append(vent)

        # 3 Recessed Horizontal Acoustic / Breath Intake Slats across central muzzle faceplate
        for mi in range(3):
            bpy.ops.mesh.primitive_cube_add(
                size=1.0,
                location=(0.0, -0.468 * S + mi * 0.024 * S, (-0.175 - mi * 0.036) * S),
                rotation=(math.radians(-18), 0, 0),
            )
            mslat = bpy.context.active_object
            mslat.name = f"{prefix}MouthGrille_{mi}"
            mslat.scale = ((0.145 - mi * 0.020) * S, 0.016 * S, 0.013 * S)
            mslat.data.materials.append(mat_cavity)
            mslat.parent = parent_obj
            parts.append(mslat)

        # Beveled Split Chin/Muzzle Guard (two crisp angled chin facets + recessed dark center core)
        bm_cg_core = bmesh.new()
        def chin_core_fn(u, v):
            ang = math.radians(-18 + u * 36)
            z = (-0.415 + v * 0.125) * S
            r = 0.335 * S * (1.0 - 0.14 * (1.0 - v))
            return (math.sin(ang) * r * 0.82, -math.cos(ang) * r * 1.13 - 0.042 * S, z)
        create_lofted_grid(bm_cg_core, 5, 8, chin_core_fn)
        chin_core = make_obj(f"{prefix}ChinGuardCore", bm_cg_core, mat_dark, parent=parent_obj)
        add_solidify_bevel_subsurf(chin_core, thickness=0.020 * S, bevel=0.004 * S, subsurf=0)
        parts.append(chin_core)

        for side, sname in [(-1, "L"), (1, "R")]:
            bm_cg = bmesh.new()
            def chin_half_fn(u, v, sd=side):
                ang = math.radians(sd * (4 + u * 22))
                z = (-0.405 + v * 0.115) * S
                r = 0.352 * S * (1.0 - 0.15 * (1.0 - v))
                return (math.sin(ang) * r * 0.85, -math.cos(ang) * r * 1.15 - 0.046 * S, z)
            create_lofted_grid(bm_cg, 5, 6, chin_half_fn)
            chin = make_obj(f"{prefix}ChinGuard_{sname}", bm_cg, mat_lacquer, parent=parent_obj)
            add_solidify_bevel_subsurf(chin, thickness=0.022 * S, bevel=0.005 * S, subsurf=0)
            parts.append(chin)

            bpy.ops.mesh.primitive_cylinder_add(
                vertices=10, radius=0.011 * S, depth=0.14 * S,
                location=(side * 0.14 * S, -0.22 * S, -0.34 * S),
                rotation=(math.radians(32), side * math.radians(-18), 0),
            )
            sub_p = bpy.context.active_object
            sub_p.name = f"{prefix}JawPiston_{side}"
            sub_p.data.materials.append(mat_titanium)
            sub_p.parent = parent_obj
            parts.append(sub_p)

        # 6. Flush Dark Circular Ear-Pods with Clean Machined Diagonal Slot Groove
        for side, sname in [(-1, "L"), (1, "R")]:
            bm_ear = bmesh.new()
            profile = [
                (0.0, 0.018), (0.125, 0.018), (0.132, 0.008), (0.146, 0.008),
                (0.152, 0.028), (0.178, 0.028), (0.188, 0.012), (0.188, -0.045), (0.0, -0.045),
            ]
            prev_ring = None
            segs = 36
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
            ear_obj.location = (side * 0.432 * S, 0.032 * S, 0.058 * S)
            ear_obj.rotation_euler = Euler((0, side * math.pi * 0.5, 0))
            parts.append(ear_obj)

            # Single clean machined diagonal slot groove across the ear-pod face (non-emissive cavity)
            bpy.ops.mesh.primitive_cube_add(
                size=1.0,
                location=(side * 0.452 * S, 0.032 * S, 0.058 * S),
                rotation=(math.radians(34), 0, 0),
            )
            eslot = bpy.context.active_object
            eslot.name = f"{prefix}EarSlot_{sname}"
            eslot.scale = (0.014 * S, 0.145 * S, 0.022 * S)
            eslot.data.materials.append(mat_cavity)
            eslot.parent = parent_obj
            parts.append(eslot)

            # Titanium inner audio-array ring & 4 micro perimeter bolts per ear-pod
            bpy.ops.mesh.primitive_torus_add(
                major_radius=0.145 * S, minor_radius=0.008 * S,
                major_segments=24, minor_segments=8,
                location=(side * 0.452 * S, 0.032 * S, 0.058 * S),
                rotation=(0, side * math.pi * 0.5, 0),
            )
            ering = bpy.context.active_object
            ering.name = f"{prefix}EarRing_{sname}"
            ering.data.materials.append(mat_titanium)
            ering.parent = parent_obj
            parts.append(ering)

            for ei in range(4):
                ea = math.radians(45 + ei * 90)
                bpy.ops.mesh.primitive_cylinder_add(
                    vertices=6, radius=0.011 * S, depth=0.012 * S,
                    location=(side * 0.454 * S, 0.032 * S + math.cos(ea) * 0.162 * S, 0.058 * S + math.sin(ea) * 0.162 * S),
                    rotation=(0, side * math.pi * 0.5, 0),
                )
                eb = bpy.context.active_object
                eb.name = f"{prefix}EarStud_{sname}_{ei}"
                eb.data.materials.append(mat_titanium)
                eb.parent = parent_obj
                parts.append(eb)

        return parts

    build_head_shell(head_pivot, prefix="", head_scale=HEAD_SCALE)

    # Exact ocular emitter anchors computed from VisorSlit center formula so laser beams fire dead-center inside VisorSlit
    def visor_point(u_val):
        ang = math.radians(-39 + u_val * 78)
        up_sweep = 0.022 * HEAD_SCALE * (abs(u_val * 2.0 - 1.0) ** 1.45)
        zz = 0.096 * HEAD_SCALE + up_sweep
        rr = 0.506 * HEAD_SCALE
        return (math.sin(ang) * rr * 0.90, -math.cos(ang) * rr * 1.04, zz)

    l_eye_loc = visor_point(0.30)
    r_eye_loc = visor_point(0.70)
    print(f"Computed Visor Eye Anchors: L={l_eye_loc}, R={r_eye_loc}")
    make_empty("LeftEyeAnchor", l_eye_loc, parent=head_pivot)
    make_empty("RightEyeAnchor", r_eye_loc, parent=head_pivot)

    # -------------------------------------------------------------------------
    # C. DETAILED MECHANICAL NECK & SIGNATURE CLAVICLE V-YOKE
    # -------------------------------------------------------------------------
    neck_group = make_empty("NeckAssembly", (0, 0, 0), parent=root)
    for ni in range(4):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.038 - ni * 0.0018, minor_radius=0.009,
            major_segments=24, minor_segments=10,
            location=(0, 0.006, -0.01 + ni * 0.038),
        )
        ring = bpy.context.active_object
        ring.name = f"NeckSpineRing_{ni}"
        ring.data.materials.append(mat_dark)
        for p in ring.data.polygons:
            p.use_smooth = True
        ring.parent = neck_group

    for side in (-1, 1):
        # Twin slanted brushed-steel hydraulic pistons descending cleanly into the Clavicle V-Yoke
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=14, radius=0.0085, depth=0.185,
            location=(side * 0.036, -0.044, 0.045),
            rotation=(math.radians(15), side * math.radians(-11), 0),
        )
        pis = bpy.context.active_object
        pis.name = f"NeckPiston_{side}"
        pis.data.materials.append(mat_titanium)
        pis.parent = neck_group

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=14, radius=0.0115, depth=0.068,
            location=(side * 0.031, -0.056, -0.012),
            rotation=(math.radians(15), side * math.radians(-11), 0),
        )
        pslv = bpy.context.active_object
        pslv.name = f"NeckPistonSleeve_{side}"
        pslv.data.materials.append(mat_dark)
        pslv.parent = neck_group

        for hi in range(3):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=10, radius=0.005, depth=0.165,
                location=(side * (0.042 + hi * 0.008), -0.022 + hi * 0.014, 0.050),
                rotation=(math.radians(-6 + hi * 5), side * math.radians(12), 0),
            )
            hose = bpy.context.active_object
            hose.name = f"NeckHose_{side}_{hi}"
            hose.data.materials.append(mat_dark)
            hose.parent = neck_group

    # -------------------------------------------------------------------------
    # D. TAILORED WAXED-CANVAS GUNSLINGER LONGCOAT + CAPELET + TURN-DOWN COLLAR + SLEEVES
    # -------------------------------------------------------------------------
    # 1. Open-front tailored gunslinger longcoat (snug armpits so CoatSleeve joins cleanly)
    bm_coat = bmesh.new()
    cols_coat = 240
    rows_coat = 64

    def coat_fn(u, v):
        waist_t = math.exp(-(((v - 0.42) / 0.18) ** 2))
        open_deg = 24.0 + 28.0 * min(1.0, v / 0.18) + 16.0 * max(0.0, (v - 0.18) / 0.82)
        half_gap = math.radians(open_deg)
        ang_start = -math.pi * 0.5 + half_gap
        ang_span = math.pi * 2.0 - half_gap * 2.0
        ang = ang_start + u * ang_span

        front_edge = math.exp(-((min(u, 1.0 - u) * 4.5) ** 2))
        back_vent = math.exp(-(((u - 0.5) * 6.5) ** 2))
        hem_z = -1.46 + 0.16 * front_edge + 0.25 * back_vent

        if v < 0.16:
            t_sh = v / 0.16
            base_z = 0.002 - 0.150 * math.pow(t_sh, 1.10)
            rx = 0.104 + 0.104 * math.sin(t_sh * math.pi * 0.5)
            ry = 0.102 + 0.048 * math.sin(t_sh * math.pi * 0.5)
        elif v < 0.42:
            t_up = (v - 0.16) / 0.26
            base_z = -0.148 - 0.402 * t_up
            rx = 0.208 - 0.012 * math.sin(t_up * math.pi * 0.5)
            ry = 0.150 - 0.016 * math.sin(t_up * math.pi * 0.5)
        else:
            t_low = (v - 0.42) / 0.58
            base_z = -0.550 + (hem_z - (-0.550)) * math.pow(t_low, 0.94)
            rx = 0.200 + 0.215 * math.pow(t_low, 0.85)
            ry = 0.134 + 0.145 * math.pow(t_low, 0.85)

        fold = (
            0.55 * math.sin(u * math.pi * 10.0 + v * 0.5)
            + 0.30 * math.sin(u * math.pi * 18.0 - v * 0.3 + 1.1)
            + 0.15 * math.sin(u * math.pi * 26.0 + 0.7)
        )
        fold_amp = 0.002 + 0.022 * math.pow(max(0.0, (v - 0.28) / 0.72), 1.2)
        edge_taper = min(1.0, min(u, 1.0 - u) * 16.0)
        y_back_shift = 0.095 * max(0.0, (v - 0.22) / 0.78) + 0.018 * waist_t

        px = math.cos(ang) * (rx + fold * fold_amp * edge_taper)
        py = math.sin(ang) * (ry + fold * fold_amp * 0.9 * edge_taper) + y_back_shift
        return (px, py, base_z)

    create_lofted_grid(bm_coat, rows_coat, cols_coat, coat_fn, closed_u=False)
    bmesh.ops.recalc_face_normals(bm_coat, faces=bm_coat.faces[:])
    coat_obj = make_obj("PleatedCloak", bm_coat, mat_wool, parent=root)
    sol_coat = coat_obj.modifiers.new("Solidify", "SOLIDIFY")
    sol_coat.thickness = 0.0085
    sol_coat.offset = 0.0

    # Matte front placket buttons along coat opening edges
    for side, sname in [(-1, "L"), (1, "R")]:
        for bi in range(3):
            bz = -0.34 - bi * 0.18
            bx = side * (0.148 + bi * 0.008)
            by = -0.142 + bi * 0.006
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=14, radius=0.0072, depth=0.0045,
                location=(bx, by, bz),
                rotation=(math.radians(82), 0, side * math.radians(-18)),
            )
            btn = bpy.context.active_object
            btn.name = f"CoatButton_{sname}_{bi}"
            btn.data.materials.append(mat_dark)
            btn.parent = root

    # 2. Real Tailored Coat Sleeves (wrapping shoulders -> elbows -> tapered wrist cuffs at z=-0.635)
    for side, sname in [(-1, "L"), (1, "R")]:
        bm_slv = bmesh.new()
        def sleeve_fn(u, v, sd=side):
            ang = u * math.pi * 2.0
            # Centerline tracks anatomical arm from shoulder to wrist cuff
            if v < 0.52:
                t = v / 0.52
                cx = sd * (0.205 + 0.073 * t)
                cy = 0.000 + 0.012 * t
                cz = -0.072 - 0.313 * t
                r_base = 0.080 * (1.0 - t) + 0.064 * t
            else:
                t = (v - 0.52) / 0.48
                cx = sd * (0.278 + 0.025 * t)
                cy = 0.012 - 0.078 * t
                cz = -0.385 - 0.250 * t
                r_base = 0.064 * (1.0 - t) + 0.043 * t
            # Tailored cuff flare near v = 0.96..1.0
            cuff_bump = 0.0045 * math.exp(-(((v - 0.96) / 0.03) ** 2))
            # Elbow bend cloth ripples + longitudinal sleeve drape folds
            elbow_ripple = 0.0055 * math.exp(-(((v - 0.50) / 0.11) ** 2)) * math.sin(v * 64.0) * (0.4 + 0.6 * max(0.0, -math.sin(ang)))
            long_fold = (0.0032 * math.sin(ang * 4.0 + v * 5.0) + 0.0020 * math.sin(ang * 7.0 - v * 3.5)) * math.sin(v * math.pi)
            rr = r_base + cuff_bump + elbow_ripple + long_fold
            return (cx + math.cos(ang) * rr * 0.98, cy + math.sin(ang) * rr * 1.03, cz)

        create_lofted_grid(bm_slv, 44, 32, sleeve_fn, closed_u=True)
        bmesh.ops.recalc_face_normals(bm_slv, faces=bm_slv.faces[:])
        slv_obj = make_obj(f"CoatSleeve_{sname}", bm_slv, mat_wool, parent=root)
        sol_slv = slv_obj.modifiers.new("Solidify", "SOLIDIFY")
        sol_slv.thickness = 0.0065
        sol_slv.offset = -1.0

    # 3. Natural Draped Storm Shoulder Capelet (rests flat & flush over shoulders & upper sleeves)
    bm_cape = bmesh.new()
    def capelet_fn(u, v):
        half_gap = math.radians(46.0 + 36.0 * v)
        ang_start = -math.pi * 0.5 + half_gap
        ang_span = math.pi * 2.0 - half_gap * 2.0
        ang = ang_start + u * ang_span

        front_sweep = 0.032 * math.exp(-((min(u, 1.0 - u) * 4.0) ** 2))
        zz = -0.006 - 0.228 * math.pow(v, 0.92) + front_sweep * v
        rx = 0.114 + 0.214 * math.pow(math.sin(v * math.pi * 0.5), 0.72)
        ry = 0.106 + 0.066 * math.pow(math.sin(v * math.pi * 0.5), 0.72)
        ripple = 0.0055 * math.sin(u * math.pi * 12.0) * math.pow(v, 1.4)
        return (math.cos(ang) * (rx + ripple), math.sin(ang) * (ry + ripple) + 0.014 * v, zz)

    create_lofted_grid(bm_cape, 18, 84, capelet_fn, closed_u=False)
    bmesh.ops.recalc_face_normals(bm_cape, faces=bm_cape.faces[:])
    cape_obj = make_obj("DusterCapelet", bm_cape, mat_wool, parent=root)
    sol_cape = cape_obj.modifiers.new("Solidify", "SOLIDIFY")
    sol_cape.thickness = 0.0075
    sol_cape.offset = 1.0

    # 4. Folded Shirt-Style Turn-Down Collar & Wide Notched Lapels (flush onto capelet, zero gap)
    bm_col = bmesh.new()
    def collar_fn(u, v):
        ang_start = math.radians(-58.0)
        ang_span = math.radians(296.0)
        ang = ang_start + u * ang_span
        back_w = max(0.0, math.sin(ang))
        tip_w = math.exp(-((min(u, 1.0 - u) * 6.5) ** 2))
        if v <= 0.34:
            tv = v / 0.34
            zz = -0.024 + (0.050 + 0.012 * back_w) * tv
            rx = 0.088 + 0.010 * tv
            ry = 0.088 + 0.010 * tv
        else:
            tv = (v - 0.34) / 0.66
            z_crest = 0.026 + 0.012 * back_w
            z_tip = -0.054 + 0.008 * back_w - 0.018 * tip_w
            zz = z_crest + (z_tip - z_crest) * math.pow(tv, 1.10)
            rx = 0.098 + (0.064 + 0.014 * tip_w) * math.pow(tv, 0.85)
            ry = 0.098 + (0.048 + 0.010 * tip_w) * math.pow(tv, 0.85)
        return (math.cos(ang) * rx, math.sin(ang) * ry + 0.008 * v, zz)

    create_lofted_grid(bm_col, 14, 56, collar_fn, closed_u=False)
    bmesh.ops.recalc_face_normals(bm_col, faces=bm_col.faces[:])
    col_obj = make_obj("DusterCollar", bm_col, mat_wool, parent=root)
    add_solidify_bevel_subsurf(col_obj, thickness=0.0065, bevel=0.0016, subsurf=1)

    for side, sname in [(-1, "L"), (1, "R")]:
        bm_lap = bmesh.new()
        def lapel_fn(u, v):
            # Wide notched lapel flowing seamlessly from collar into open front coat panel
            zz = -0.014 - v * 0.295
            notch = 0.024 * math.exp(-(((v - 0.22) / 0.055) ** 2))
            x_in = side * (0.092 + 0.054 * math.pow(v, 0.90))
            x_out = side * (0.184 + 0.038 * math.sin(v * math.pi * 0.78) - notch)
            xx = x_in + (x_out - x_in) * u
            yy = -0.114 - 0.044 * math.sin(v * math.pi * 0.68) + 0.028 * math.pow(u, 1.15)
            return (xx, yy, zz)

        create_lofted_grid(bm_lap, 12, 8, lapel_fn, closed_u=False)
        bmesh.ops.recalc_face_normals(bm_lap, faces=bm_lap.faces[:])
        lap_obj = make_obj(f"DusterLapel_{sname}", bm_lap, mat_wool, parent=root)
        add_solidify_bevel_subsurf(lap_obj, thickness=0.0065, bevel=0.0016, subsurf=1)

        # Subtle stitched buttonhole detail bar on upper lapel
        bpy.ops.mesh.primitive_cube_add(
            size=1.0,
            location=(side * 0.156, -0.146, -0.105),
            rotation=(math.radians(8), side * math.radians(-10), side * math.radians(16)),
        )
        lstitch = bpy.context.active_object
        lstitch.name = f"LapelStitch_{sname}"
        lstitch.scale = (0.020, 0.003, 0.0035)
        lstitch.data.materials.append(mat_dark)
        lstitch.parent = root

        # Brushed titanium shoulder-capelet storm snap buttons
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=10, radius=0.0062, depth=0.005,
            location=(side * 0.195, -0.098, -0.068),
            rotation=(math.radians(66), side * math.radians(14), 0),
        )
        csnap = bpy.context.active_object
        csnap.name = f"CapeletSnap_{sname}"
        csnap.data.materials.append(mat_titanium)
        csnap.parent = root

    # -------------------------------------------------------------------------
    # E. INTRICATE MULTI-PLATE HUMANOID ROBOT BODY (Boots grounded at Z = -1.62)
    # -------------------------------------------------------------------------
    body_group = make_empty("FullFigureBody", (0, 0, 0), parent=root)

    # 1A. Dark Mechanical Ribbed Inner Torso Chassis (visible in every gap between plates)
    bm_chassis = bmesh.new()
    def chassis_fn(u, v):
        ang = u * math.pi * 2.0
        z = -0.02 - v * 0.55
        waist_cinch = 1.0 - 0.28 * math.exp(-((v - 0.88) / 0.28) ** 2)
        chest_b = math.exp(-((v - 0.26) / 0.22) ** 2) * 0.045
        rib_ridge = 0.004 * math.sin(v * math.pi * 22.0)
        rx = 0.168 * waist_cinch + chest_b * 0.72 + rib_ridge
        ry = 0.104 * waist_cinch + chest_b * 0.75 + rib_ridge
        return (math.cos(ang) * rx, math.sin(ang) * ry, z)
    create_lofted_grid(bm_chassis, 36, 40, chassis_fn, closed_u=True)
    make_obj("InnerTorsoChassis", bm_chassis, mat_dark, parent=body_group)

    # Signature Brushed-Titanium Clavicle V-Yoke + 4 Recessed Dark Hex Bolts
    bm_yoke_c = bmesh.new()
    def yoke_center_fn(u, v):
        ang = math.radians(-16 + u * 32)
        zz = -0.048 - v * 0.032
        rr = 0.102 + 0.012 * v
        return (math.sin(ang) * rr * 1.15, -math.cos(ang) * rr, zz)
    create_lofted_grid(bm_yoke_c, 4, 8, yoke_center_fn)
    yc_obj = make_obj("CollarYoke_Center", bm_yoke_c, mat_dark, parent=body_group)
    add_solidify_bevel_subsurf(yc_obj, thickness=0.010, bevel=0.0025, subsurf=0)

    for side, sname in [(-1, "L"), (1, "R")]:
        bm_yoke = bmesh.new()
        def yoke_wing_fn(u, v, sd=side):
            ang = math.radians(sd * (10 + u * 44))
            # Sweeps outward and upward from sternum notch (-0.072) to collarbone (-0.028)
            z_bot = -0.076 + 0.040 * math.pow(u, 0.9)
            z_top = z_bot + 0.028 - 0.004 * u
            zz = z_bot * (1.0 - v) + z_top * v
            rx = 0.145 + 0.022 * u
            ry = 0.122 + 0.008 * math.sin(u * math.pi)
            return (math.sin(ang) * rx, -math.cos(ang) * ry, zz)
        create_lofted_grid(bm_yoke, 6, 10, yoke_wing_fn)
        yoke_obj = make_obj(f"CollarYoke_{sname}", bm_yoke, mat_titanium, parent=body_group)
        add_solidify_bevel_subsurf(yoke_obj, thickness=0.012, bevel=0.003, subsurf=0)

        # 2 recessed dark hex fastener bolts per titanium collar wing
        for bi, u_b in enumerate((0.24, 0.58)):
            ang_b = math.radians(side * (10 + u_b * 44))
            zz_b = -0.062 + 0.040 * math.pow(u_b, 0.9)
            rx_b = 0.145 + 0.022 * u_b
            ry_b = 0.122 + 0.008 * math.sin(u_b * math.pi) + 0.007
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=6, radius=0.0052, depth=0.006,
                location=(math.sin(ang_b) * rx_b, -math.cos(ang_b) * ry_b, zz_b),
                rotation=(math.radians(78), 0, -ang_b),
            )
            cbolt = bpy.context.active_object
            cbolt.name = f"CollarBolt_{sname}_{bi}"
            cbolt.data.materials.append(mat_dark)
            cbolt.parent = body_group

    # 1B. Faceted Ballistic Chest Plastron (Central Pentagonal Sternum Shield + Flat-Faceted Chest Plates)
    bm_stern = bmesh.new()
    def sternum_fn(u, v):
        # Pentagonal upper sternum plate seated cleanly beneath Clavicle V-Yoke
        half_w = 0.048 * (1.0 - 0.35 * v)
        xx = (-1.0 + u * 2.0) * half_w
        zz = -0.078 - v * 0.095 + 0.012 * (1.0 - abs(u * 2.0 - 1.0)) * v
        yy = -0.124 - 0.024 * math.sin(v * math.pi * 0.6) + 0.008 * abs(u * 2.0 - 1.0)
        return (xx, yy, zz)
    create_lofted_grid(bm_stern, 6, 8, sternum_fn)
    stern_obj = make_obj("SternumShield", bm_stern, mat_lacquer, parent=body_group)
    add_solidify_bevel_subsurf(stern_obj, thickness=0.013, bevel=0.0035, subsurf=0)

    # Recessed Hexagonal Sternum Telemetry Core Bezel + Inner Cavity Sensor
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=6, radius=0.018, depth=0.010,
        location=(0.0, -0.149, -0.122),
        rotation=(math.radians(82), 0, 0),
    )
    score_ring = bpy.context.active_object
    score_ring.name = "SternumCoreBezel"
    score_ring.data.materials.append(mat_titanium)
    score_ring.parent = body_group

    bpy.ops.mesh.primitive_cylinder_add(
        vertices=6, radius=0.010, depth=0.011,
        location=(0.0, -0.151, -0.122),
        rotation=(math.radians(82), 0, 0),
    )
    score_in = bpy.context.active_object
    score_in.name = "SternumCoreSensor"
    score_in.data.materials.append(mat_cavity)
    score_in.parent = body_group

    for side, sname in [(-1, "L"), (1, "R")]:
        bm_pec = bmesh.new()
        def pec_fn(u, v):
            ang = math.radians(side * (6 + u * 48))
            # Stepped diagonal upper neckline bevel framing the central sternum shield
            top_drop = 0.048 * max(0.0, 1.0 - u * 2.4)
            z_top = -0.082 - top_drop
            z_bot = -0.268 - 0.014 * (1.0 - u)
            zz = z_top * (1.0 - v) + z_bot * v
            rx = 0.190 + 0.012 * math.sin(v * math.pi * 0.7)
            ry = 0.140 + 0.016 * math.sin(v * math.pi * 0.7) - 0.010 * u
            return (math.sin(ang) * rx, -math.cos(ang) * ry, zz)
        create_lofted_grid(bm_pec, 8, 10, pec_fn)
        pec_obj = make_obj(f"PecPlate_{sname}", bm_pec, mat_lacquer, parent=body_group)
        add_solidify_bevel_subsurf(pec_obj, thickness=0.013, bevel=0.004, subsurf=0)

        # Twin upper pectoral cooling louvre slots
        for pvi in range(2):
            bpy.ops.mesh.primitive_cube_add(
                size=1.0,
                location=(side * (0.072 + pvi * 0.022), -0.146 + pvi * 0.005, -0.128 - pvi * 0.012),
                rotation=(math.radians(-6), side * math.radians(14), side * math.radians(-18)),
            )
            pvent = bpy.context.active_object
            pvent.name = f"PecVent_{sname}_{pvi}"
            pvent.scale = (0.022, 0.008, 0.0045)
            pvent.data.materials.append(mat_cavity)
            pvent.parent = body_group

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=6, radius=0.0038, depth=0.008,
            location=(side * 0.068, -0.146, -0.102),
            rotation=(math.radians(82), 0, side * math.radians(-14)),
        )
        priv = bpy.context.active_object
        priv.name = f"PecRivet_{sname}"
        priv.data.materials.append(mat_titanium)
        priv.parent = body_group

    # 1C. Chevron-Angled Segmented Abdominal Armor Plates + Oblique Rib Plates
    for row_i in range(3):
        z_top = -0.278 - row_i * 0.088
        z_bot = z_top - 0.074
        taper_w = 1.0 - row_i * 0.11
        r_fwd = 0.138 - row_i * 0.008
        for side, sname in [(-1, "L"), (1, "R")]:
            bm_ab = bmesh.new()
            def ab_fn(u, v):
                ang = math.radians(side * (4 + u * 28) * taper_w)
                chevron_dip = -0.018 * (1.0 - u)
                zz = z_top * (1.0 - v) + z_bot * v + chevron_dip
                facet_fwd = 0.005 * (1.0 - u)
                return (math.sin(ang) * 0.174 * taper_w, -math.cos(ang) * (r_fwd + facet_fwd), zz)
            create_lofted_grid(bm_ab, 5, 6, ab_fn)
            ab_obj = make_obj(f"AbPlate_{row_i}_{sname}", bm_ab, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(ab_obj, thickness=0.012, bevel=0.003, subsurf=0)

            # Outer abdominal hex fastener rivet
            ang_riv = math.radians(side * 24 * taper_w)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=6, radius=0.0032, depth=0.008,
                location=(math.sin(ang_riv) * 0.174 * taper_w, -math.cos(ang_riv) * (r_fwd + 0.004), z_top - 0.042),
                rotation=(math.radians(90), 0, -ang_riv),
            )
            abriv = bpy.context.active_object
            abriv.name = f"AbRivet_{row_i}_{sname}"
            abriv.data.materials.append(mat_titanium)
            abriv.parent = body_group

    for side, sname in [(-1, "L"), (1, "R")]:
        bm_rib = bmesh.new()
        def rib_fn(u, v):
            ang = math.radians(side * (40 + u * 48))
            zz = -0.27 - v * 0.25
            taper = 1.0 - 0.18 * v
            return (math.sin(ang) * 0.182 * taper, -math.cos(ang) * 0.128 * taper, zz)
        create_lofted_grid(bm_rib, 8, 8, rib_fn)
        rib_obj = make_obj(f"RibPlate_{sname}", bm_rib, mat_lacquer, parent=body_group)
        add_solidify_bevel_subsurf(rib_obj, thickness=0.011, bevel=0.003, subsurf=1)

    # 2. Gunslinger Tactical Gunbelt, Machined Buckle, Cell Loops & Drop-Leg Strap
    bpy.ops.mesh.primitive_cylinder_add(vertices=36, radius=0.143, depth=0.048, location=(0, 0.0, -0.560))
    belt = bpy.context.active_object
    belt.name = "WaistBelt"
    belt.scale = (1.04, 0.69, 1.0)
    belt.data.materials.append(mat_dark)
    for p in belt.data.polygons:
        p.use_smooth = True
    belt.parent = body_group

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, -0.102, -0.560))
    clasp = bpy.context.active_object
    clasp.name = "BeltClasp"
    clasp.scale = (0.064, 0.018, 0.048)
    clasp.data.materials.append(mat_dark)
    add_solidify_bevel_subsurf(clasp, thickness=0, bevel=0.004, subsurf=0)
    clasp.parent = body_group

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, -0.112, -0.560))
    clasp_core = bpy.context.active_object
    clasp_core.name = "BeltClaspCore"
    clasp_core.scale = (0.028, 0.008, 0.026)
    clasp_core.data.materials.append(mat_titanium)
    clasp_core.parent = body_group

    # 6 kinetic cell cartridges arrayed along front-lateral gunbelt flanks
    cell_idx = 0
    for cside in (-1, 1):
        for ci in range(3):
            cang = math.radians(cside * (26 + ci * 18))
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=10, radius=0.0062, depth=0.036,
                location=(math.sin(cang) * 0.148, -math.cos(cang) * 0.104, -0.558),
                rotation=(math.radians(5), cside * math.radians(-4), 0),
            )
            bcell = bpy.context.active_object
            bcell.name = f"BeltCell_{cell_idx}"
            bcell.data.materials.append(mat_titanium)
            bcell.parent = body_group
            cell_idx += 1

    # Right thigh tactical holster drop-strap + gunmetal clasp
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.084, minor_radius=0.011,
        major_segments=28, minor_segments=10,
        location=(0.106, -0.004, -0.742),
    )
    tband = bpy.context.active_object
    tband.name = "ThighBand_R"
    tband.scale = (0.98, 1.08, 1.35)
    tband.data.materials.append(mat_dark)
    for p in tband.data.polygons:
        p.use_smooth = True
    tband.parent = body_group

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.188, -0.010, -0.742))
    tclasp = bpy.context.active_object
    tclasp.name = "ThighClasp_R"
    tclasp.scale = (0.014, 0.032, 0.028)
    tclasp.data.materials.append(mat_titanium)
    tclasp.parent = body_group

    # Contoured mechanical pelvis housing bridging belt to hip joints (eliminates gap)
    bm_pel = bmesh.new()
    def pelvis_fn(u, v):
        a = u * math.pi * 2.0
        zz = -0.555 - v * 0.105
        rx = 0.148 * (1.0 - 0.18 * v)
        ry = 0.094 * (1.0 - 0.12 * v)
        return (math.cos(a) * rx, math.sin(a) * ry, zz)
    create_lofted_grid(bm_pel, 6, 24, pelvis_fn, closed_u=True)
    make_obj("PelvisChassis", bm_pel, mat_dark, parent=body_group)

    for side, sname in [(-1, "L"), (1, "R")]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=0.068, location=(side * 0.096, 0.0, -0.608))
        hip_ball = bpy.context.active_object
        hip_ball.name = f"HipBall_{sname}"
        hip_ball.data.materials.append(mat_dark)
        for p in hip_ball.data.polygons:
            p.use_smooth = True
        hip_ball.parent = body_group

    # 3. Clean Contoured 3-Segment Pelvic Armor & Hip Flex Plates (no distracting red hip dots)
    for ti in range(3):
        bm_t = bmesh.new()
        w_scale = 1.0 - ti * 0.14
        def tasset_fn(u, v):
            ang = math.radians(-26 + u * 52)
            zz = -0.585 - ti * 0.048 - v * 0.044
            rr = 0.116 - ti * 0.006 - v * 0.008
            chevron = -0.012 * (1.0 - abs(u - 0.5) * 2.0) * v
            return (math.sin(ang) * rr * w_scale, -math.cos(ang) * rr * 0.88, zz + chevron)
        create_lofted_grid(bm_t, 5, 10, tasset_fn)
        t_obj = make_obj(f"Tasset_{ti}", bm_t, mat_lacquer, parent=body_group)
        add_solidify_bevel_subsurf(t_obj, thickness=0.007, bevel=0.0025, subsurf=1)

    for side, sname in [(-1, "L"), (1, "R")]:
        for hi in range(2):
            bm_hip = bmesh.new()
            def hip_fn(u, v):
                ang = math.radians(side * (46 + u * 68))
                zz = -0.58 - hi * 0.072 - v * 0.066
                rr = 0.150 + hi * 0.006 - v * 0.008
                return (math.sin(ang) * rr * 1.04, -math.cos(ang) * rr * 0.72, zz)
            create_lofted_grid(bm_hip, 5, 10, hip_fn)
            hip_obj = make_obj(f"HipLame_{sname}_{hi}", bm_hip, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(hip_obj, thickness=0.008, bevel=0.0025, subsurf=1)

    # 4. Sculpted Anatomical Arms, Mechanical Wrist Gimbal & Hero-Detail 5-Finger Hands
    for side, sname in [(-1, "L"), (1, "R")]:
        # Mechanical shoulder ball joint tucked completely inside CoatSleeve & DusterCapelet
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.040, location=(side * 0.205, 0.0, -0.108))
        sh_ball = bpy.context.active_object
        sh_ball.name = f"ShoulderBall_{sname}"
        sh_ball.data.materials.append(mat_dark)
        for p in sh_ball.data.polygons:
            p.use_smooth = True
        sh_ball.parent = body_group

        for li, (z_off, span, rad_x, scale_z) in enumerate([(0.0, 130, 0.034, 0.092), (-0.070, 112, 0.032, 0.078)]):
            bm_del = bmesh.new()
            def deltoid_fn(u, v):
                ang = math.radians(side * (16 + u * span))
                zz = -0.102 + z_off - v * scale_z
                curve = math.sin(v * math.pi * 0.8) * 0.008
                return (side * 0.204 + math.sin(ang) * (rad_x + curve), -math.cos(ang) * (rad_x * 0.86 + curve), zz)
            create_lofted_grid(bm_del, 8, 12, deltoid_fn)
            del_obj = make_obj(f"Deltoid_{sname}_{li}", bm_del, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(del_obj, thickness=0.006, bevel=0.002, subsurf=1)

        # Upper arm inner core + sculpted Bicep/Tricep shells + inner piston (tucked cleanly inside sleeve)
        bm_hum = bmesh.new()
        def hum_fn(u, v):
            a = u * math.pi * 2.0
            rr = 0.038 * (1.0 - v) + 0.032 * v
            cx = side * (0.238 + 0.040 * v)
            cy = 0.004 + 0.008 * v
            cz = -0.14 * (1.0 - v) + -0.375 * v
            return (cx + math.cos(a) * rr, cy + math.sin(a) * rr, cz)
        create_lofted_grid(bm_hum, 8, 16, hum_fn, closed_u=True)
        make_obj(f"HumerusCore_{sname}", bm_hum, mat_dark, parent=body_group)

        for sh_name, a0, a1 in [("Bicep", -48, 92), ("Tricep", 104, 232)]:
            bm_arm = bmesh.new()
            def arm_shell_fn(u, v, ang0=a0, ang1=a1):
                ang = math.radians(side * (ang0 + u * (ang1 - ang0)))
                cx = side * (0.238 + 0.040 * v)
                cy = 0.004 + 0.008 * v
                cz = -0.155 * (1.0 - v) + -0.36 * v
                swell = 0.007 * math.sin(v * math.pi)
                rr = 0.043 * (1.0 - 0.16 * v) + swell
                return (cx + math.sin(ang) * rr, cy - math.cos(ang) * rr * 0.94, cz)
            create_lofted_grid(bm_arm, 10, 10, arm_shell_fn)
            arm_obj = make_obj(f"{sh_name}Shell_{sname}", bm_arm, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(arm_obj, thickness=0.006, bevel=0.002, subsurf=1)

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=10, radius=0.0055, depth=0.175,
            location=(side * 0.214, -0.018, -0.258),
            rotation=(math.radians(-2), side * math.radians(9), 0),
        )
        b_pis = bpy.context.active_object
        b_pis.name = f"BicepPiston_{sname}"
        b_pis.data.materials.append(mat_titanium)
        b_pis.parent = body_group

        # Exposed mechanical elbow + pin + posterior olecranon armor cap
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=18, radius=0.032, depth=0.058,
            location=(side * 0.278, 0.012, -0.385),
            rotation=(0, math.pi * 0.5, 0),
        )
        elb = bpy.context.active_object
        elb.name = f"ElbowHub_{sname}"
        elb.data.materials.append(mat_dark)
        for p in elb.data.polygons:
            p.use_smooth = True
        elb.parent = body_group

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=16, radius=0.016, depth=0.062,
            location=(side * 0.278, 0.012, -0.385),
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
            rr = 0.038 + 0.006 * math.sin(v * math.pi)
            return (side * 0.278 + math.sin(ang) * rr * 0.85, 0.012 - math.cos(ang) * rr, zz)
        create_lofted_grid(bm_egu, 5, 8, egu_fn)
        egu_obj = make_obj(f"ElbowGuard_{sname}", bm_egu, mat_lacquer, parent=body_group)
        add_solidify_bevel_subsurf(egu_obj, thickness=0.006, bevel=0.002, subsurf=1)

        # Swept Forearm (brachioradialis taper to wrist at side*0.305, -0.072, -0.665)
        bm_fcore = bmesh.new()
        def fcore_fn(u, v):
            a = u * math.pi * 2.0
            bulge = 0.004 * math.exp(-((v - 0.24) / 0.22) ** 2)
            rr = 0.033 * (1.0 - v) + 0.022 * v + bulge
            cx = side * (0.278 + 0.027 * v)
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
                cx = side * (0.278 + 0.027 * v)
                cy = 0.012 - 0.084 * v
                cz = -0.408 - v * 0.245
                rr = 0.037 * (1.0 - 0.28 * v) + bulge
                return (cx + math.sin(ang) * rr * 0.95, cy - math.cos(ang) * rr * 1.02, cz)
            create_lofted_grid(bm_vam, 8, 12, vam_fn)
            vam_obj = make_obj(f"Vambrace{v_name}_{sname}", bm_vam, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(vam_obj, thickness=0.006, bevel=0.002, subsurf=1)

        for ri in range(3):
            tv = 0.22 + ri * 0.28
            ang_r = math.radians(side * 86)
            rr_r = 0.046 * (1.0 - 0.28 * tv)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.0032, depth=0.007,
                location=(side * (0.278 + 0.027 * tv) + math.sin(ang_r) * rr_r * 0.95, 0.012 - 0.084 * tv - math.cos(ang_r) * rr_r, -0.408 - tv * 0.245),
                rotation=(math.radians(90), 0, -ang_r),
            )
            friv = bpy.context.active_object
            friv.name = f"ForearmRivet_{sname}_{ri}"
            friv.data.materials.append(mat_titanium)
            friv.parent = body_group

        # Mechanical Wrist Gimbal (muscular collar ring, universal joint ball, twin dorsal tendon rods)
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.025, minor_radius=0.0052,
            major_segments=22, minor_segments=10,
            location=(side * 0.305, -0.073, -0.662),
            rotation=(math.radians(16), side * math.radians(-5), 0),
        )
        wcuff = bpy.context.active_object
        wcuff.name = f"WristCuff_{sname}"
        wcuff.data.materials.append(mat_titanium)
        for p in wcuff.data.polygons:
            p.use_smooth = True
        wcuff.parent = body_group

        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.024, location=(side * 0.305, -0.075, -0.674))
        wball = bpy.context.active_object
        wball.name = f"WristBall_{sname}"
        wball.data.materials.append(mat_dark)
        for p in wball.data.polygons:
            p.use_smooth = True
        wball.parent = body_group

        for wri, wy_off in enumerate((-0.013, 0.013)):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.0038, depth=0.062,
                location=(side * 0.319, -0.068 + wy_off, -0.652),
                rotation=(math.radians(14), side * math.radians(-8), 0),
            )
            wrod = bpy.context.active_object
            wrod.name = f"WristRod_{sname}_{wri}"
            wrod.data.materials.append(mat_titanium)
            wrod.parent = body_group

        # Enlarged ~1.32x Hero-Detail Articulated 5-Finger Robotic Hand (clean clearance from coat skirt)
        hand_grp = make_empty(f"Hand_{sname}", (side * 0.312, -0.078, -0.684), parent=body_group)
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
        (-1, "L", -0.098, -0.126, -0.036, -0.138, -0.056, -7.0),   # Left leg stepped forward, subtle symmetrical outward stance
        (1, "R", 0.098, 0.122, 0.014, 0.132, 0.024, 7.0),           # Right leg planted back, subtle symmetrical outward stance
    ]
    for side, sname, hx, kx, ky, fx, fy, fyaw in leg_stances:
        bm_fcore = bmesh.new()
        def femur_fn(u, v):
            a = u * math.pi * 2.0
            rr = 0.068 * (1.0 - v) + 0.046 * v
            cx = hx * (1.0 - v) + kx * v
            cy = 0.0 * (1.0 - v) + ky * v
            cz = -0.59 * (1.0 - v) + -1.06 * v
            return (cx + math.cos(a) * rr * 0.94, cy + math.sin(a) * rr * 1.04, cz)
        create_lofted_grid(bm_fcore, 10, 18, femur_fn, closed_u=True)
        make_obj(f"FemurCore_{sname}", bm_fcore, mat_dark, parent=body_group)

        for p_name, a0, a1 in [("Quad", -66, 66), ("Outer", 72, 152), ("Rear", 158, 242)]:
            bm_tp = bmesh.new()
            def thigh_plate_fn(u, v, ang0=a0, ang1=a1):
                ang = math.radians(side * (ang0 + u * (ang1 - ang0)))
                muscular_bulge = 0.013 * math.sin(v * math.pi * 0.85)
                rr = 0.085 * (1.0 - v) + 0.055 * v + muscular_bulge
                cx = hx * (1.0 - v) + kx * v
                cy = 0.0 * (1.0 - v) + ky * v
                cz = -0.61 * (1.0 - v) + -1.035 * v
                return (cx + math.sin(ang) * rr * 0.96, cy - math.cos(ang) * rr * 1.10, cz)
            create_lofted_grid(bm_tp, 10, 10, thigh_plate_fn)
            tp_obj = make_obj(f"Thigh_{p_name}_{sname}", bm_tp, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(tp_obj, thickness=0.009, bevel=0.0025, subsurf=1)

        for ri in range(5):
            tv = 0.14 + ri * 0.18
            ang_r = math.radians(side * 68)
            rr_r = 0.086 * (1.0 - tv) + 0.056 * tv
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.0038, depth=0.009,
                location=(hx * (1 - tv) + kx * tv + math.sin(ang_r) * rr_r, ky * tv - math.cos(ang_r) * rr_r * 1.10, -0.61 * (1 - tv) - 1.035 * tv),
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

        for pat_i, (z0_p, pz_len, rr_p) in enumerate([(-1.028, 0.048, 0.063), (-1.084, 0.048, 0.059)]):
            bm_pat = bmesh.new()
            def pat_fn(u, v, z_start=z0_p, z_len=pz_len, rad_p=rr_p):
                ang = math.radians(-42 + u * 84)
                zz = z_start - v * z_len
                rr = rad_p + 0.006 * math.sin(v * math.pi)
                return (kx + math.sin(ang) * rr * 0.90, ky - math.cos(ang) * rr * 1.06, zz)
            create_lofted_grid(bm_pat, 5, 8, pat_fn)
            pat_obj = make_obj(f"Patella_{sname}_{pat_i}", bm_pat, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(pat_obj, thickness=0.0085, bevel=0.0025, subsurf=1)

        # Lower Leg (Muscular Calf tapering sharply to narrow ankle + Twin Achilles Pistons)
        bm_tcore = bmesh.new()
        def tcore_fn(u, v):
            a = u * math.pi * 2.0
            rr = 0.044 * (1.0 - v) + 0.026 * v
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
                calf = 0.026 * math.exp(-((v - 0.25) / 0.21) ** 2) if p_name == "Calf" else 0.0
                rr = 0.056 * (1.0 - v) + 0.032 * v + calf
                crest = 0.011 * math.exp(-(ang * 4.2) ** 2) if p_name == "Front" else 0.0
                cx = kx * (1.0 - v) + fx * v
                cy = ky * (1.0 - v) + fy * v
                cz = -1.125 * (1.0 - v) + -1.500 * v
                return (cx + math.sin(ang) * rr * 0.92, cy - math.cos(ang) * (rr * 1.08 + crest), cz)
            create_lofted_grid(bm_sg, 12, 12, sg_fn)
            sg_obj = make_obj(f"Shin_{p_name}_{sname}", bm_sg, mat_lacquer, parent=body_group)
            add_solidify_bevel_subsurf(sg_obj, thickness=0.008, bevel=0.0025, subsurf=1)

        for ri in range(4):
            tv = 0.16 + ri * 0.22
            ang_r = math.radians(side * 72)
            rr_r = 0.056 * (1.0 - tv) + 0.032 * tv
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.0036, depth=0.008,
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
            rr = 0.060 * (1.0 - v) + 0.036 * v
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
            adrum.data.materials.append(mat_titanium)
            adrum.parent = boot_grp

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
            astr.data.materials.append(mat_titanium)
            astr.parent = boot_grp

        # 3. Two Overlapping Curved Dorsal Instep Armor Plates + Fastener Pins
        for ii, (y0, y1, z0, z1, r_w) in enumerate([(-0.006, -0.066, -1.522, -1.556, 0.040), (-0.056, -0.116, -1.546, -1.582, 0.043)]):
            bm_in = bmesh.new()
            def instep_fn(u, v, ys=y0, ye=y1, zs=z0, ze=z1, rw=r_w):
                ang = math.radians(-78 + u * 156)
                yy = ys + (ye - ys) * v
                zz = zs + (ze - zs) * v
                arch_z = 0.012 * math.cos(ang * 1.1)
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
    build_story_shell()
    build_witness_prism()
    build_transparent_receiver()
