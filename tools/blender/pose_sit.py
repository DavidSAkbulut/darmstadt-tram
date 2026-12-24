"""Mixamo iskeletini oturtur."""
import bpy
from mathutils import Matrix, Vector


def bone(arm, part): return next(b for b in arm.pose.bones if f":{part}_" in b.name)


def head(arm, part): return arm.matrix_world @ bone(arm, part).head


def facing(arm):
    """Kişinin baktığı yön ve sol eli."""
    left = (head(arm, "LeftUpLeg") - head(arm, "RightUpLeg")); left.z = 0; left.normalize()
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
    for side, s in (("Left", 1), ("Right", -1)):
        aim(arm, f"{side}UpLeg", f"{side}Leg", ahead + down * .06 + left * s * .1)
        aim(arm, f"{side}Leg", f"{side}Foot", down + ahead * .12)
        aim(arm, f"{side}Arm", f"{side}ForeArm", down + ahead * .35 + left * s * .12)
        fore = bone(arm, f"{side}ForeArm"); inv = arm.matrix_world.inverted().to_3x3()
        now = fore.y_axis; want = inv @ (ahead + down * .25 - left * s * .35)
        fore.matrix = Matrix.Translation(fore.head) @ now.rotation_difference(want).to_matrix().to_4x4() @ Matrix.Translation(-fore.head) @ fore.matrix
        bpy.context.view_layer.update()
    return ahead
