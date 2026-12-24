"""Biped iskeletini (Bip01) oturtur, ayakta durdurur ya da başka iskeletin duruşuna sokar."""
import bpy
from mathutils import Matrix, Vector


def bone(arm, part): return arm.pose.bones[f"Bip01 {part}"]


def head(arm, part): return arm.matrix_world @ bone(arm, part).head


def facing(arm):
    """Kişinin baktığı yön ve sol eli."""
    left = (head(arm, "L Thigh") - head(arm, "R Thigh")); left.z = 0; left.normalize()
    return left.cross(Vector((0, 0, 1))).normalized(), left


def aim(arm, part, child, direction):
    """Kemiği, ucu verilen dünya yönüne bakacak biçimde çevirir."""
    b = bone(arm, part); inv = arm.matrix_world.inverted().to_3x3()
    now = bone(arm, child).head - b.head
    turn = now.rotation_difference(inv @ direction).to_matrix().to_4x4()
    b.matrix = Matrix.Translation(b.head) @ turn @ Matrix.Translation(-b.head) @ b.matrix
    bpy.context.view_layer.update()


def reach(arm, side, wrist, bend):
    """Bileği verilen noktaya götürür; dirsek bend yönüne kırılır."""
    start, elbow, hand = (head(arm, f"{side} {part}") for part in ("UpperArm", "Forearm", "Hand"))
    a, b = (elbow - start).length, (hand - elbow).length; way = wrist - start; d = min(way.length, a + b - .004); way.normalize()
    along = (a * a - b * b + d * d) / (2 * d); out = (bend - way * bend.dot(way)).normalized()
    joint = way * along + out * max(0, a * a - along * along) ** .5
    aim(arm, f"{side} UpperArm", f"{side} Forearm", joint); aim(arm, f"{side} Forearm", f"{side} Hand", way * d - joint)


def drive(arm):
    """Sürücü: sol el kolçaktaki kumandada, sağ el dizinin üstünde, ayaklar yerde."""
    ahead, left = facing(arm); down = Vector((0, 0, -1)); hip = head(arm, "Pelvis"); sit(arm)
    reach(arm, "L", hip + left * .33 + ahead * .3 - down * .16, down + left * .5 - ahead * .3)
    reach(arm, "R", hip - left * .17 + ahead * .33 - down * .13, down - left * .6 - ahead * .4)


def sit(arm):
    ahead, left = facing(arm); down = Vector((0, 0, -1))
    flat = {s: (head(arm, f"{s} Toe0") - head(arm, f"{s} Foot")).normalized() for s in "LR"}  # düz basan ayak
    for side, s in (("L", 1), ("R", -1)):
        aim(arm, f"{side} Thigh", f"{side} Calf", ahead + down * .16 + left * s * .1)
        aim(arm, f"{side} Calf", f"{side} Foot", down + ahead * .12)
        aim(arm, f"{side} Foot", f"{side} Toe0", flat[side])
        aim(arm, f"{side} UpperArm", f"{side} Forearm", down + ahead * .35 + left * s * .12)
        aim(arm, f"{side} Forearm", f"{side} Hand", ahead + down * .25 - left * s * .35)
    return ahead


def stand(arm):
    """Ayakta duruş: bacaklar düz, kollar yanda."""
    ahead, left = facing(arm); down = Vector((0, 0, -1))
    for side, s in (("L", 1), ("R", -1)):
        aim(arm, f"{side} Thigh", f"{side} Calf", down + ahead * .02 + left * s * .05)
        aim(arm, f"{side} Calf", f"{side} Foot", down - ahead * .03 + left * s * .02)
        aim(arm, f"{side} UpperArm", f"{side} Forearm", down - ahead * .02 + left * s * .2)
        aim(arm, f"{side} Forearm", f"{side} Hand", down + ahead * .16 + left * s * .06)


def copy_pose(source, arm, shift):
    """Kaynak iskeletin duruşunu dünya yönleriyle aktarır; iki iskeletin başlangıç duruşu aynı olmak zorunda değildir."""
    inv = arm.matrix_world.inverted(); placed = {}
    for b in arm.pose.bones:  # üst kemik her zaman önce gelir
        rest = b.bone.matrix_local
        still = placed[b.parent.name] @ b.parent.bone.matrix_local.inverted() @ rest if b.parent else rest.copy()
        twin = source.pose.bones.get(b.name)
        if twin:
            turn = (inv @ source.matrix_world @ twin.matrix).to_quaternion()
            spot = inv @ (source.matrix_world @ twin.head + shift) if b.name.endswith("Pelvis") else still.to_translation()
            placed[b.name] = Matrix.LocRotScale(spot, turn, None)
        else: placed[b.name] = still
        b.matrix_basis = still.inverted() @ placed[b.name]
    bpy.context.view_layer.update()
