#!/usr/bin/env python3
"""Generate the 1200x630 link preview with the site's exact title and scores."""
import subprocess
from PIL import Image, ImageDraw, ImageFont
from research_data import load, stats, ROOT


def face(size, weight=500):
    font = ImageFont.truetype(str(ROOT / 'assets/fonts/inter-tight-latin.woff'), size)
    font.set_variation_by_axes([weight])
    return font


def main():
    d = load()
    k = stats(d)
    w, h = 1200, 630
    # Typeset over a frame from the web release using the same bundled font.
    data = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', str(ROOT / 'assets/memory.mp4'), '-frames:v', '1',
        '-vf', 'scale=778:630,pad=1200:630:422:0:color=0x050810',
        '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'])
    frame = Image.frombytes('RGB', (w, h), data)
    p = ImageDraw.Draw(frame)
    white, ice = '#f7f9ff', '#abccff'
    for n, color in enumerate([white, '#c8d0de', '#7f8a9c']):
        x = 66 + n*10
        p.polygon([(x,82),(x+14,52),(x+21,52),(x+7,82)],fill=color)
    p.text((121,77),'CAMG-RL',font=face(28,620),anchor='ls',fill=white)
    p.text((66,147),d['affiliation']+'    /    Why use Bash for memory?',font=face(20,460),fill=ice,anchor='ls')
    title=d['project'].rsplit(' ',2)
    for i,line in enumerate(title):
        p.text((62,247+92*i),line,anchor='ls',font=face(86,510),fill=white)
    p.line((66,488,564,488),fill='#354158',width=1)
    scores={row[0]:row[-1] for row in d['main']['rows']}
    gap=scores['CAMG-RL']-scores['AgeMem']
    for x,metric,label in [(66,k['MAIN_AVG']+'%','average task success'),(330,f'+{gap:.1f} pp','vs. AgeMem tools')]:
        p.text((x,546),metric,font=face(37,530),fill=white,anchor='ls')
        p.text((x,578),label,font=face(20,420),fill=ice,anchor='ls')
    frame.save(ROOT/'assets/social-card.png',optimize=True)


if __name__=='__main__':
    main()
