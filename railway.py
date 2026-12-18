"""Draw original pixel art for the two-stop railway. Optional: uv run --with pillow railway.py"""
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw, ImageFont

out = Path(__file__).parent / 'public/lab'
out.mkdir(exist_ok=True)
rng = Random(82)
ink, wine, red, coral, gold, snow = '#201441', '#7e193f', '#d31937', '#ff6945', '#ffc936', '#fffdeb'
scene = Image.new('RGB', (208, 96), '#68cfff')
d = ImageDraw.Draw(scene)
r, p, l, e = d.rectangle, d.polygon, d.line, d.ellipse
for y, color in [(11, '#7cdbff'), (22, '#9eeaff'), (32, '#c6f6ff'), (45, '#fff3b9')]:
    r((0,y,207,70), color)
for x,y,k in [(13,13,6), (50,18,4), (104,8,4), (178,16,6), (205,8,4)]:
    for i, color in [(2,'#baceff'),(0, snow)]:
        for a,b in [(-2,1.1),(0,1.6),(1.6,.9)]:
            c, rad = round(x+a*k), round(b*k)
            e((c-rad,y+i-rad,c+rad,y+i+rad),color)
        r((x-k*4,y+k//2+i,x+k*3,y+k+i),color)
        r((x-k*5,y+k+i,x+k*5,y+k+i),color)
e((135,5,157,27),'#fffbb0');e((137,7,155,25),'#ffdf51')
for x,y,w in [(28,24,51),(176,21,51),(115,16,52),(66,5,60),(89,23,47),(-6,22,44),(199,27,42)]:
    p([(x-w,66),(x-w//2,y+22),(x-11,y+10),(x-5,y+7),(x,y),(x+14,y+16),(x+18,y+17),(x+w,66)],'#8784d4')
    p([(x,y),(x-3,y+14),(x+2,y+16),(x-5,y+41),(x+12,y+25),(x+32,62),(x+w,66),(x+18,y+17),(x+14,y+16)],'#5255a4')
    p([(x-22,y+20),(x-11,y+10),(x-5,y+7),(x,y),(x+14,y+16),(x+18,y+17),(x+22,y+24),(x+8,y+13),(x+6,y+17),(x-1,y+10),(x-9,y+21),(x-8,y+14)],snow)
    p([(x,y+2),(x+14,y+16),(x+18,y+17),(x+22,y+24),(x+8,y+13),(x+6,y+17),(x-1,y+10)],'#b9dbff')
    l([(x-13,y+20),(x-18,y+23),(x-29,y+37)],'#c0b9f4',2)
for x in range(-10,225,12):
    y=rng.randrange(41,54)
    e((x-17,y,x+17,y+40),'#137787')
    for j in range(7):
        a=x+rng.randrange(-7,8); b=y+rng.randrange(-6,4)
        p([(a,b),(a-3,b+9),(a+2,b+9)],'#137787')
r((0,55,207,95),'#58c7d6')
for i in range(87):
    x=rng.randrange(208);y=rng.randrange(55,96);l((x,y,x+rng.randint(2,17),y),rng.choice(['#2da8c6','#a9f5fc','#fffac5']))
for x,y,h in [(0,68,31),(11,69,21),(24,68,16),(83,68,19),(92,68,22),(102,68,35),(112,65,21),(125,69,13),(174,68,15),(199,68,25),(207,68,34)]:
    r((x-1,y-h+5,x+1,y),ink)
    for f in [0,.22,.46]:
        a=y-h+round(f*h); w=round(h*(.16+f*.23))
        p([(x,a),(x-w,a+h*.4),(x,a+h*.36),(x+w,a+h*.4)],'#144565')
        p([(x,a),(x-w,a+h*.4),(x,a+h*.28)],'#22a076')
# Riveted rail bridge
for x in range(-22,220,43):
    for dy,col in [(2,ink),(0,'#a24e56')]:
        l([(x,78+dy),(x+21,96+dy),(x+43,78+dy)],col,3)
    r((x-3,77,x+3,95),ink);r((x-2,80,x,95),'#ce6351')
r((0,73,207,80),ink);r((0,74,207,74),'#fcf2d4');r((0,76,207,78),'#a16a72')
for x in range(0,208,7):r((x,76,x+2,77),'#fac889')
for state in ('off','on'):
    train = Image.new('RGBA',(80,48))
    d=ImageDraw.Draw(train);r,p,l,e=d.rectangle,d.polygon,d.line,d.ellipse
    # Cab and boiler
    r((3,33,71,41),ink);r((6,34,69,35),gold)
    r((9,13,35,34),ink);r((11,14,33,33),red);r((12,16,32,28),wine)
    for x in (13,24):
        r((x,17,x+7,26),ink);r((x+1,18,x+6,25),'#6ddaff');l((x+1,22,x+5,18),snow,2)
    r((6,11,38,15),ink);r((8,12,36,13),'#446992');r((8,14,36,14),'#28456e')
    r((12,30,31,31),gold)
    for x in (42,57):
        r((x,13,x+7,23),ink);r((x+2,14,x+4,20),'#426294')
        r((x-2,10,x+9,14),ink);r((x,11,x+7,12),gold)
    r((34,20,69,35),ink);r((35,22,65,33),red);r((35,22,65,24),coral);r((35,31,65,33),wine)
    for x in (38,51,63):
        r((x,21,x+1,33),ink);r((x,23,x,30),gold)
    r((68,24,72,30),ink);r((70,25,71,28),snow)
    p([(67,37),(72,37),(79,46),(67,46)],ink);p([(69,38),(71,38),(76,44),(69,44)],red)
    for x,rad in [(15,7),(33,7),(50,6),(62,5)]:
        y=47-rad
        for i,col in [(0,ink),(2,'#91a2bc'),(3,ink),(rad-1,coral)]:
            a=rad-i;e((x-a,y-a,x+a,y+a),col)
    r((14,39,51,41),ink);l((15,40,50,40),snow)
    for x in (15,33,50):r((x-1,39,x+1,41),gold)
    # Lamp
    r((14,8,30,11),ink);e((15,0,29,13),ink);e((17,2,27,11),gold if state=='on' else '#4e4b7c')
    if state=='on':
        e((19,3,25,9),'#fffee6');l((9,6,13,6),gold,2);l((31,6,35,6),gold,2)
        l((11,0,14,2),gold,2);l((30,2,33,0),gold,2)
    else:l((19,5,21,3),'#9794bf')
    for x,station in [(12,'west'),(116,'east')]:
        frame=scene.copy(); frame.paste(train,(x,25),train);frame.save(out/f'{station}-{state}.png',optimize=True)

# Social preview: two observations from the chapter's opening exercise.
cover = Image.new('RGB',(1200,630),'#f8f6ff')
d = ImageDraw.Draw(cover)
font = lambda name, size: ImageFont.truetype(f'{name}-Bold.ttf', size)
d.rectangle((0,0,1199,66),'#431378')
d.text((42,33),'JEPA.wiki',font=font('LiberationSerif',45),anchor='lm',fill=snow)
d.text((1158,33),'THE TRAIN SET',font=font('LiberationMono',32),anchor='rm',fill=gold)
d.text((600,174),'What is JEPA?',font=font('LiberationSerif',138),anchor='mm',fill=ink)
for i,(state,caption) in enumerate([('west-on','Context'),('east-off','Target')]):
    left=44+i*592
    d.rectangle((left-4,279,left+523,526),ink)
    cover.paste(Image.open(out/f'{state}.png').resize((520,240),Image.Resampling.NEAREST),(left,283))
    d.text((left+260,570),caption,font=font('LiberationMono',38),anchor='mm',fill=ink)
d.polygon([(572,395),(607,395),(607,383),(630,403),(607,423),(607,411),(572,411)],red)
cover.save(out/'cover.png', optimize=True)
