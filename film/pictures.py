# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow"]
# ///
# From the photographs of the pages: the film's sides, and the small pictures the live cube uses.
import sys
from PIL import Image

shots, cube = sys.argv[1:3]
if '--text' in sys.argv:
    for i in range(5):
        Image.open(f'{shots}/ink{i}.png').convert('RGBA').save(f'{cube}/text{i}.webp', quality=86, alpha_quality=90, method=5)
    sys.exit()
mini = Image.new('RGB', (1536, 256), '#05070a')
sides = Image.new('RGB', (3072, 512), '#05070a')
for i in range(5):
    side = Image.open(f'{shots}/full{i}.png').convert('RGB')
    face = Image.new('RGB', (2400, 2400), '#04050a')
    face.paste(side.resize((2120, 2120), Image.LANCZOS), (140, 140))
    face.save(f'{shots}/face{i}.png')
    mini.paste(side.resize((256, 256), Image.LANCZOS), (256 * i, 0))
    sides.paste(face.resize((512, 512), Image.LANCZOS), (512 * i, 0))
    for shape in ('', '-tall'):
        Image.open(f'{shots}/arrive{i}{shape}.png').convert('RGB').save(f'{cube}/arrive{i}{shape}.webp', quality=88, method=5)
    if i == 1:
        side.resize((1200, 1200), Image.LANCZOS).save(f'{cube}/projects.webp', quality=82)
mini.paste(Image.open(f'{cube}/doors.webp').convert('RGB').resize((256, 256)), (1280, 0))
mini.save(f'{cube}/mini.webp', quality=84)
doors = Image.new('RGB', (2400, 2400), '#04050a')
doors.paste(Image.open(f'{cube}/doors.webp').convert('RGB').resize((2120, 2120), Image.LANCZOS), (140, 140))
sides.paste(doors.resize((512, 512), Image.LANCZOS), (2560, 0))
sides.save(f'{cube}/sides.webp', quality=86)
