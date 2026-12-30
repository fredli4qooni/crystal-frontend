"""Procedural low-poly anatomical brain generator for Blender 4.2 Headless Mode.

Usage:
  blender --background --factory-startup --python scripts/generate_brain_glb.py -- --output public/models/neural-brain.glb
"""

import argparse
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Generate neural-brain.glb via Blender headless.")
    parser.add_argument(
        "--output",
        default="public/models/neural-brain.glb",
        help="Destination path for exported GLB file.",
    )
    return parser.parse_args(argv)


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def apply_spherical_uvs(
    bm: bmesh.types.BMesh,
    center: Vector,
    scale_u: float = 2.0,
    scale_v: float = 1.5,
) -> None:
    """Assign seamless spherical UVs around center with meridian wrap fix."""
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        raw_us = []
        raw_vs = []
        for loop in face.loops:
            rel = loop.vert.co - center
            dist = rel.length
            if dist > 1e-6:
                u = (math.atan2(rel.y, rel.x) / (2.0 * math.pi)) + 0.5
                v = (math.asin(max(-1.0, min(1.0, rel.z / dist))) / math.pi) + 0.5
            else:
                u, v = 0.5, 0.5
            raw_us.append(u)
            raw_vs.append(v)

        if max(raw_us) - min(raw_us) > 0.5:
            raw_us = [u + 1.0 if u < 0.5 else u for u in raw_us]

        for loop, u, v in zip(face.loops, raw_us, raw_vs):
            loop[uv_layer].uv = (u * scale_u, v * scale_v)


def apply_cylindrical_uvs(bm: bmesh.types.BMesh, scale_u: float = 1.5, scale_v: float = 1.0) -> None:
    """Assign seamless cylindrical UVs along Z axis for the brainstem."""
    uv_layer = bm.loops.layers.uv.verify()
    zs = [v.co.z for v in bm.verts]
    z_min = min(zs) if zs else 0.0
    z_span = max(1e-5, (max(zs) - z_min) if zs else 1.0)
    cx = sum(v.co.x for v in bm.verts) / max(1, len(bm.verts))
    cy = sum(v.co.y for v in bm.verts) / max(1, len(bm.verts))

    for face in bm.faces:
        raw_us = []
        raw_vs = []
        for loop in face.loops:
            dx = loop.vert.co.x - cx
            dy = loop.vert.co.y - cy
            u = (math.atan2(dy, dx) / (2.0 * math.pi)) + 0.5
            v = (loop.vert.co.z - z_min) / z_span
            raw_us.append(u)
            raw_vs.append(v)

        if max(raw_us) - min(raw_us) > 0.5:
            raw_us = [u + 1.0 if u < 0.5 else u for u in raw_us]

        for loop, u, v in zip(face.loops, raw_us, raw_vs):
            loop[uv_layer].uv = (u * scale_u, v * scale_v)


def make_mesh_object(name: str, bm: bmesh.types.BMesh) -> bpy.types.Object:
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_hemisphere(side: int) -> bpy.types.Object:
    """Build one cerebral hemisphere. side = -1 (left) or +1 (right)."""
    bm = bmesh.new()
    # In Blender 4.2 bmesh, subdivisions=4 yields 642 verts / 1280 tris per hemisphere
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)

    seed_offset = Vector((side * 1.73, 0.41, -0.87))

    for v in bm.verts:
        nx, ny, nz = v.co.x, v.co.y, v.co.z

        # Base anatomical ellipsoid: X=width, Y=frontal(+)/occipital(-), Z=height
        x = nx * 0.62
        y = ny * 1.16
        z = nz * 0.74

        # Soft medial flattening so left/right lobes form a cohesive narrow fissure
        if nx * side < 0.0:
            x *= 0.44

        # Subtle frontal fullness and occipital taper
        frontal_factor = smoothstep(-0.2, 0.9, ny)
        occipital_factor = smoothstep(0.1, -0.95, ny)
        x *= 1.0 - 0.14 * frontal_factor - 0.16 * occipital_factor
        z *= 1.0 + 0.05 * math.exp(-((ny - 0.15) ** 2) / 0.28) - 0.18 * occipital_factor

        # Slight downward arch at the back and raised lower base in front
        z += 0.08 * frontal_factor - 0.06 * occipital_factor

        # Lateral temporal lobe bulge
        lateral = max(0.0, nx * side)
        temporal = (
            math.exp(-((ny + 0.02) ** 2) / 0.20)
            * math.exp(-((nz + 0.42) ** 2) / 0.16)
            * lateral
        )
        x += side * 0.18 * temporal
        z -= 0.11 * temporal

        # Gentle lateral Sylvian groove separating temporal and frontal/parietal lobes
        sylvian = (
            math.exp(-((nz + 0.06 - 0.14 * ny) ** 2) / 0.028)
            * smoothstep(-0.35, 0.1, ny)
            * smoothstep(0.72, 0.28, ny)
            * smoothstep(0.2, 0.75, lateral)
        )
        x -= side * 0.065 * sylvian

        # Attenuate cortical folds near the medial fissure so hemispheres never collide
        medial_mask = smoothstep(-0.08, 0.42, nx * side)

        # Organic gyri and sulci ridge modulation
        sample_pt = Vector((nx * 2.25, ny * 2.15, nz * 2.25)) + seed_offset
        warp = noise.noise(sample_pt)
        n_detail = noise.noise(sample_pt * 1.85 + Vector((3.1, -1.7, 2.4)))
        ridge_a = math.sin(ny * 7.2 + nz * 3.1 + warp * 3.4)
        ridge_b = math.sin(nx * 5.8 - ny * 4.4 + n_detail * 2.6)
        fold = (0.048 * (abs(ridge_a) ** 0.72 - 0.46)) + (0.024 * ridge_b) + (0.032 * warp)

        pos = Vector((x, y, z))
        radial_dir = pos.normalized() if pos.length > 1e-5 else Vector((0.0, 0.0, 1.0))
        pos += radial_dir * (fold * medial_mask)

        # Slight hollowing on lower middle base to cradle cerebellum & brainstem
        under_occ = (
            smoothstep(-0.25, -0.85, ny)
            * smoothstep(-0.15, -0.68, nz)
        )
        pos.z += 0.15 * under_occ

        # Offset outward along X to form cohesive longitudinal fissure
        pos.x += side * 0.29
        v.co = pos

    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    apply_spherical_uvs(bm, Vector((side * 0.28, 0.0, 0.0)), scale_u=2.0, scale_v=1.5)
    obj = make_mesh_object("Hemisphere_R" if side > 0 else "Hemisphere_L", bm)
    return obj


def build_cerebellum() -> bpy.types.Object:
    """Build two tucked rear-lower cerebellar lobes with subtle horizontal folia."""
    parts = []
    for side in (-1, 1):
        bm = bmesh.new()
        # In Blender 4.2 bmesh, subdivisions=3 yields 162 verts / 320 tris per lobe
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
        for v in bm.verts:
            nx, ny, nz = v.co.x, v.co.y, v.co.z
            x = nx * 0.34
            y = ny * 0.30
            z = nz * 0.23

            # Horizontal cerebellar folia grooves
            folia_noise = noise.noise(Vector((nx * 2.0 + side * 1.4, ny * 2.0, nz * 2.0)))
            folia = 0.017 * math.sin(nz * 17.0 + folia_noise * 1.3)
            pos = Vector((x, y, z))
            pos += pos.normalized() * folia
            pos += Vector((side * 0.22, -0.60, -0.44))
            v.co = pos
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        apply_spherical_uvs(bm, Vector((side * 0.22, -0.60, -0.44)), scale_u=1.6, scale_v=1.2)
        parts.append(make_mesh_object(f"Cerebellum_{side}", bm))

    return join_objects(parts, "BrainCerebellum")


def build_brainstem() -> bpy.types.Object:
    """Build compact tapered brainstem descending from the midbrain."""
    bm = bmesh.new()
    rings = 7
    segments = 12
    ring_verts = []

    for i in range(rings):
        t = i / (rings - 1)  # 0=top (midbrain), 1=bottom (medulla/spinal entry)
        z = -0.30 - t * 0.50
        y = -0.18 - t * 0.20 - 0.03 * math.sin(t * math.pi)
        # Pons bulge near upper third, tapering toward medulla
        radius_x = 0.16 * (1.0 - 0.34 * t) + 0.03 * math.exp(-((t - 0.28) ** 2) / 0.04)
        radius_y = 0.14 * (1.0 - 0.30 * t) + 0.04 * math.exp(-((t - 0.26) ** 2) / 0.045)

        current_ring = []
        for s in range(segments):
            angle = (2.0 * math.pi * s) / segments
            vx = math.cos(angle) * radius_x
            vy = y + math.sin(angle) * radius_y
            vz = z
            current_ring.append(bm.verts.new((vx, vy, vz)))
        ring_verts.append(current_ring)

    bm.verts.ensure_lookup_table()
    for i in range(rings - 1):
        r0 = ring_verts[i]
        r1 = ring_verts[i + 1]
        for s in range(segments):
            s_next = (s + 1) % segments
            bm.faces.new((r0[s], r0[s_next], r1[s_next], r1[s]))

    # Cap top and bottom cleanly
    bm.faces.new(tuple(reversed(ring_verts[0])))
    bm.faces.new(tuple(ring_verts[-1]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    apply_cylindrical_uvs(bm, scale_u=1.5, scale_v=1.0)
    return make_mesh_object("BrainStem", bm)


def join_objects(objs: list[bpy.types.Object], name: str) -> bpy.types.Object:
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    joined.data.name = name
    return joined


def center_and_normalize(objs: list[bpy.types.Object], target_radius: float = 1.35) -> None:
    min_co = Vector((float("inf"), float("inf"), float("inf")))
    max_co = Vector((float("-inf"), float("-inf"), float("-inf")))

    for obj in objs:
        for v in obj.data.vertices:
            w = obj.matrix_world @ v.co
            min_co.x = min(min_co.x, w.x)
            min_co.y = min(min_co.y, w.y)
            min_co.z = min(min_co.z, w.z)
            max_co.x = max(max_co.x, w.x)
            max_co.y = max(max_co.y, w.y)
            max_co.z = max(max_co.z, w.z)

    center = (min_co + max_co) * 0.5

    max_dist = 0.0
    for obj in objs:
        for v in obj.data.vertices:
            d = ((obj.matrix_world @ v.co) - center).length
            if d > max_dist:
                max_dist = d

    scale = target_radius / max_dist if max_dist > 1e-6 else 1.0
    xform = Matrix.Scale(scale, 4) @ Matrix.Translation(-center)

    for obj in objs:
        obj.data.transform(xform)
        obj.data.update()


def main() -> None:
    args = parse_args()
    output_path = os.path.abspath(args.output)
    os.makedirs(os.path.dirname(output_path), exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)

    left = build_hemisphere(-1)
    right = build_hemisphere(1)
    cortex = join_objects([left, right], "BrainCortex")
    cerebellum = build_cerebellum()
    stem = build_brainstem()

    all_objs = [cortex, cerebellum, stem]
    center_and_normalize(all_objs, target_radius=1.18)

    total_verts = 0
    total_tris = 0
    for obj in all_objs:
        total_verts += len(obj.data.vertices)
        for poly in obj.data.polygons:
            total_tris += max(0, len(poly.vertices) - 2)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in all_objs:
        obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_tangents=True,
        export_materials="NONE",
        use_selection=True,
    )

    size_bytes = os.path.getsize(output_path)
    print(f"EXPORTED: {output_path}")
    print(f"VERTICES: {total_verts}")
    print(f"TRIANGLES: {total_tris}")
    print(f"SIZE_BYTES: {size_bytes} ({size_bytes / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
