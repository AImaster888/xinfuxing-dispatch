"""產生測試用照片：python3 make_photos.py <資料夾>（需要 Pillow）"""
import os,sys
from PIL import Image,ImageDraw
O=sys.argv[1];os.makedirs(O,exist_ok=True)
for n,wall,done in(('mark','#c9c2b4',0),('before','#c9c2b4',0),('after','#dfe6e8',1)):
    im=Image.new('RGB',(4000,3000),wall);d=ImageDraw.Draw(im);d.rectangle((0,2300,4000,3000),fill='#8b8578')
    if done:
        for x in range(0,4000,400):d.line((x,0,x,2300),fill='#b5c0c3',width=10)
        for y in range(0,2300,400):d.line((0,y,4000,y),fill='#b5c0c3',width=10)
    d.line((700,2300,700,900,2600,900),fill='#6d7f88' if done else '#8f8472',width=100)
    Image.blend(im,Image.merge('RGB',[Image.effect_noise((4000,3000),60)]*3),.15).save(f'{O}/{n}.jpg',quality=92)
