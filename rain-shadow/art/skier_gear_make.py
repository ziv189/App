# Makes everything the skier wears that isn't cloth: one net and two pictures (skier_hard.json, skier_shape.webp,
# skier_paint.webp).
#
#   python art/skier_gear_make.py <folder with bones.json, from tools/bones.mjs> <folder for the game>      about a minute
#   ... --fast       without working out how much sky each spot sees
import sys
import skier_bones as bones
from skier_hard import Hard

Hard(bones.Bones(sys.argv[1])).save(sys.argv[2], fast='--fast' in sys.argv)
