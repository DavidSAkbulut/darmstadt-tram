"""Biped iskeletini (Bip01) oturtur."""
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


def sit(arm):
    ahead, left = facing(arm); down = Vector((0, 0, -1))
    for side, s in (("L", 1), ("R", -1)):
        aim(arm, f"{side} Thigh", f"{side} Calf", ahead + down * .06 + left * s * .1)
        aim(arm, f"{side} Calf", f"{side} Foot", down + ahead * .12)
        aim(arm, f"{side} Foot", f"{side} Toe0", ahead + down * .35 + left * s * .1)
        aim(arm, f"{side} UpperArm", f"{side} Forearm", down + ahead * .35 + left * s * .12)
        aim(arm, f"{side} Forearm", f"{side} Hand", ahead + down * .25 - left * s * .35)
    return ahead


def swing(arm):
    """Kollar gövdenin yanında, karşı bacakla birlikte sallanır."""
    ahead, left = facing(arm); down = Vector((0, 0, -1))
    step = {s: (head(arm, f"{s} Calf") - head(arm, f"{s} Thigh")).normalized().dot(ahead) for s in "LR"}
    for side, other, s in (("L", "R", 1), ("R", "L", -1)):
        reach = step[other] * .7 - .05
        aim(arm, f"{side} UpperArm", f"{side} Forearm", down + ahead * reach + left * s * .16)
        aim(arm, f"{side} Forearm", f"{side} Hand", down + ahead * (reach + .28) + left * s * .02)
