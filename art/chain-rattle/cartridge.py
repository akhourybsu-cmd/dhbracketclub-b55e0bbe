"""Draw the original Chain Rattle Pocket label on a native 192 x 124 dot grid.

Run with Python and Pillow. The plate is indexed, local, and needs no fonts.
"""
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw

out = Path(__file__).resolve().parents[2] / "public/games/chain-rattle/cartridge.png"
image = Image.new("RGB", (192,124), "#a7bba0")
d = ImageDraw.Draw(image)
rng = Random(1971)

def poly(color, points): d.polygon(points, fill=color)
def line(color, points, width=1): d.line(points, fill=color, width=width)
def rect(color, box): d.rectangle(box, fill=color)
def oval(color, box): d.ellipse(box, fill=color)

# A valley cut in layers, the low sun clipping the ridgeline at upper right.
rect("#c8c6a1", (0,24,191,49))
rect("#e4c395", (0,50,191,73))
oval("#eed4a2",(132,-11,200,57))
oval("#f4dca7",(138,-7,194,51))
for x,y,w in [(2,15,30),(22,13,35),(4,19,45),(84,8,26),(78,11,43),(66,28,23),(106,27,18),(170,44,17)]:
    line("#d5d1ac",[(x,y),(x+w,y)])
poly("#829f8c",[(0,62),(13,52),(24,49),(38,42),(50,44),(75,28),(82,31),(94,26),(108,34),(121,28),(126,30),(150,11),(158,16),(176,17),(192,6),(192,124),(0,124)])
poly("#668d7d",[(0,63),(24,51),(38,43),(32,53),(54,48),(72,32),(63,47),(79,37),(103,30),(98,38),(78,49),(82,50),(129,37),(150,13),(141,31),(167,21),(158,35),(192,15),(192,124),(0,124)])
poly("#56816d",[(0,77),(18,71),(41,67),(56,60),(71,63),(86,55),(108,56),(124,46),(145,49),(167,37),(192,36),(192,124),(0,124)])
poly("#3e6655",[(0,82),(21,80),(45,74),(61,75),(87,62),(102,63),(114,58),(128,61),(144,49),(160,48),(174,49),(192,39),(192,124),(0,124)])
# A moving tree line; the foreground fairway winds under the shot.
for x in range(0,192,4):
    y=83-round(x*.18)+rng.randrange(-2,3)
    h=rng.randrange(3,10)
    poly("#3d6553",[(x-3,y+1),(x,y-h),(x+3,y+1)])
poly("#76915d",[(0,89),(25,83),(52,78),(88,80),(110,75),(130,68),(162,62),(192,63),(192,124),(0,124)])
poly("#a5ab73",[(0,102),(31,92),(62,89),(102,88),(139,76),(176,71),(192,70),(192,77),(146,85),(124,95),(95,104),(46,108),(13,119),(0,120)])
poly("#586f4c",[(0,117),(27,110),(68,107),(98,107),(138,98),(192,77),(192,124),(0,124)])
for _ in range(345):
    x,y=rng.randrange(192),rng.randrange(79,124)
    c=image.getpixel((x,y))
    line(tuple(min(255,v+8) for v in c),[(x,y),(x+rng.randrange(1,6),y)])
def pine(x,y,h):
    w=h//3
    rect("#283e37",(x-1,y-h//2,x+1,y))
    for shift, width in [(0,.63),(.2,.82),(.39,1)]:
        y1=round(y-h+h*shift); y2=round(y1+.56*h)
        poly("#254c40", [(x,y1),(x-int(w*width),y2),(x+int(w*width),y2)])
        poly("#355b46", [(x,y1),(x-int(w*width),y2),(x-1,y2-3)])
for x,y,h in [(2,111,25),(12,108,18),(18,106,13),(182,90,14),(189,90,21)]: pine(x,y,h)

# Hand lettering: condensed, rising right edge, park-sign offset shadow.
letters = {
    'C':["01111","11000","11000","11000","11000","11000","01111"],
    'H':["11011","11011","11011","11111","11011","11011","11011"],
    'A':["01110","11011","11011","11111","11011","11011","11011"],
    'I':["111","010","010","010","010","010","111"],
    'N':["11011","11011","11111","11111","11011","11011","11011"],
    'R':["11110","11011","11011","11110","11100","11010","11011"],
    'T':["11111","00100","00100","00100","00100","00100","00100"],
    'L':["11000","11000","11000","11000","11000","11000","11111"],
    'E':["11111","11000","11000","11110","11000","11000","11111"],
}
def typeword(word, x,y, color):
    for ch in word:
        rows=letters[ch]
        for row,bits in enumerate(rows):
            for col,bit in enumerate(bits):
                if bit=='1':
                    xx=x+col*2+(6-row)//3
                    rect(color,(xx,y+row*2,xx+1,y+row*2+1))
        x+=len(rows[0])*2+2
# Local recreation-department badge, unbranded.
poly("#284c40",[(0,4),(76,4),(79,7),(76,22),(84,22),(81,43),(0,43)])
poly("#325b49",[(0,6),(72,6),(72,7),(0,7)])
line("#d58852",[(7,39),(73,39),(79,30)])
for text,x,y in [("CHAIN",7,7),("RATTLE",6,23)]:
    typeword(text,x+1,y+2,"#142e2b")
    typeword(text,x,y,"#f5dfaa")

# Basket in close perspective, the bright orange band at the top, wires fixed
# above and gathered under the incoming disc. Keep the shaft readable at icon size.
oval("#445f47",(132,116,184,122))
rect("#354c45",(143,60,149,120))
rect("#a8b8a7",(144,62,146,120))
rect("#d7d5b6",(144,66,144,117))
ink="#263f39"; light="#ebddbb"; steel="#a5b8a7"; steel2="#71897e"
oval(ink,(109,76,183,87))
oval(steel2,(111,77,181,84))
oval("#3d5a4d",(114,79,177,82))
for i,x in enumerate(range(118,181,6)):
    low=(137+(x-118)*19//62,79+abs(i-5)//2)
    mid=(x-2 if i<5 else x+1,52+abs(i-5))
    line(ink,[(x,30),mid,low],2)
    line(steel2,[(x,30),(mid[0],mid[1]),low])
    # Individual alternating link highlights instead of a featureless wire net.
    for seg,(a,b) in enumerate([((x,31),mid),(mid,low)]):
        count=6
        for n in range(count):
            t=n/count; t2=min(1,(n+.48)/count)
            v=lambda f:(round(a[0]+(b[0]-a[0])*f),round(a[1]+(b[1]-a[1])*f))
            line(light if i%3==0 else "#cfccac",[v(t),v(t2)])
for x in range(111,184,7):
    inner=round(146+(x-146)*.67)
    line(ink,[(x,83),(inner,99)],2); line(steel,[(x,82),(inner,97)])
oval(ink,(120,94,170,102)); oval(steel2,(122,95,168,99)); oval("#49604d",(126,95,166,97))
line(ink,[(108,79),(110,84),(124,88),(163,89),(179,86),(184,82)],3)
line(light,[(109,79),(112,83),(126,86),(164,87),(180,83)],2)
poly(ink,[(108,23),(118,18),(147,15),(174,16),(185,20),(185,29),(173,34),(141,36),(117,34),(108,30)])
poly("#af643c",[(110,24),(136,22),(168,18),(182,20),(182,28),(171,31),(139,34),(116,32),(110,29)])
poly("#e7954c",[(110,22),(122,19),(151,16),(174,17),(181,20),(166,23),(141,26),(119,26)])
line("#f7ca75",[(111,23),(125,20),(153,17),(173,18)],2)
line("#d98646",[(120,29),(140,30),(168,27),(177,25)])
rect("#365146",(145,13,148,16))
# A spinning tilted cream disc, contrasted underside, inset concentric top
# plate, chain recoil and very light trajectory strokes.
for c,coords in [
    ("#c6ca94",[(9,88),(46,77),(70,72)]),
    ("#eed9a0",[(32,87),(62,76),(86,68)]),
    ("#ead7a0",[(19,91),(44,83),(57,81)]),
    ("#ced09c",[(49,85),(74,77)])]: line(c,coords)
poly(ink,[(56,80),(61,72),(79,62),(103,54),(123,49),(136,49),(141,52),(139,56),(127,65),(103,75),(77,82),(63,84),(57,83)])
poly("#b38c58",[(59,80),(74,76),(113,61),(138,51),(139,55),(126,63),(101,74),(75,80),(61,82)])
poly("#f5dfab",[(58,79),(64,72),(84,62),(106,55),(124,50),(135,50),(137,52),(129,57),(108,66),(83,74),(65,79)])
poly("#e5bd83",[(69,74),(87,65),(114,56),(129,53),(119,58),(100,65),(80,72)])
line("#fff3c9",[(62,76),(77,67),(104,57),(125,51),(134,50)],2)
line("#cc995e",[(112,64),(126,58),(132,54)])
for points in [[(137,43),(134,37)],[(143,45),(146,39)],[(146,49),(152,46)],[(139,59),(142,64)]]:
    line("#ffe8ae",points,2)
out.parent.mkdir(parents=True,exist_ok=True)
image.convert("P",palette=Image.Palette.ADAPTIVE,colors=128).save(out,optimize=True)
