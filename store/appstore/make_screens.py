"""Builds App Store screenshots (1320x2868, iPhone 6.9") from the Play screenshots."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import glob
W, H = 1320, 2868
pf = glob.glob('frontend/node_modules/@expo-google-fonts/playfair-display/700Bold/*.ttf')[0]
sans = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
caps = [("Miss & Mr Teen India", "Auditions across India since 1997"),
        ("Find auditions near you", "Teen, Kids and Mrs India events"),
        ("Browse every event", "Dates, cities and fees in one place"),
        ("Apply in minutes", "Upload photos and track your application")]
for (t, s), f in zip(caps, sorted(glob.glob('store/play/screenshots/*.png'))):
    bg = Image.new('RGB', (W, H), '#FBF6EC')
    d = ImageDraw.Draw(bg)
    for y in range(0, 700):
        a = y / 700
        d.line([(0, y), (W, y)], fill=(int(212*(1-a)+251*a), int(175*(1-a)+246*a), int(55*(1-a)+236*a)))
    ft = ImageFont.truetype(pf, 96); fs = ImageFont.truetype(sans, 50)
    def center(text, font, y, fill):
        d.text(((W - d.textlength(text, font=font)) / 2, y), text, font=font, fill=fill)
    center(t, ft, 170, '#1A1A1A'); center(s, fs, 320, '#3A3A3A')
    shot = Image.open(f).convert('RGB')
    sw = 1160; sh = int(shot.height * sw / shot.width)
    shot = shot.resize((sw, sh), Image.LANCZOS)
    x = (W - sw) // 2; y = 520; pad = 26; r = 90
    shadow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([x-pad+10, y-pad+30, x+sw+pad+10, y+sh+pad+30], r, fill=(0, 0, 0, 90))
    shadow = shadow.filter(ImageFilter.GaussianBlur(30))
    bg.paste(shadow, (0, 0), shadow)
    ImageDraw.Draw(bg).rounded_rectangle([x-pad, y-pad, x+sw+pad, y+sh+pad], r, fill='#111111')
    mask = Image.new('L', (sw, sh), 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, sw-1, sh-1], r-pad, fill=255)
    bg.paste(shot, (x, y), mask)
    out = f.replace('store/play/screenshots', 'store/appstore/screenshots-6.9')
    bg.save(out); print(out, y + sh)
