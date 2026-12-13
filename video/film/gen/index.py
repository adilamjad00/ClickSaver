import json, subprocess
TOTAL = 60.0
SCENES = [('chore',0,6.82),('notice',6.82,6.9),('tagline',13.37,2.18),('ask',15.55,4.37),('run',19.92,4.38),
  ('changed',24.0,2.0),('repair',26.0,7.02),('handoff',33.02,4.66),('privacy',37.38,5.22),('built',42.6,7.3),('endcard',49.9,10.1)]
VO_START = [0.5,7.1,15.7,20.4,25.0,33.4,37.7,43.0,51.3]
def dur(f): return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f]).decode().strip())
VO = [(f'vo{i+1}', s, round(dur(f'assets/vo/vo{i+1}.wav'),3)) for i,s in enumerate(VO_START)]
SFX = [  # file, start, volume
 ('impactSoft_medium_001.ogg',3.04,.7),('impactSoft_medium_001.ogg',4.89,.7),('pop.mp3',7.07,.5),('click.mp3',10.49,.7),
 ('whoosh-short.mp3',13.37,.45),('card-slide-1.ogg',15.55,.55),('click.mp3',18.25,.7),('click.mp3',19.1,.7),
 ('whoosh-cinematic.mp3',19.3,.4),('ping.mp3',20.53,.35),('card-slide-1.ogg',24.0,.55),('click.mp3',28.51,.7),
 ('click.mp3',30.15,.7),('click.mp3',30.75,.7),('whoosh.mp3',33.02,.35),('ping.mp3',33.53,.35),('whoosh-short.mp3',37.38,.45),
 ('impactSoft_medium_001.ogg',39.53,.7),('impactSoft_medium_001.ogg',40.28,.7),('impactSoft_medium_001.ogg',41.03,.7),
 ('card-slide-1.ogg',42.6,.55),('pop.mp3',46.55,.5),('click.mp3',50.42,.7),('impactBell_heavy_000.ogg',50.48,.45)]
BED, DUCK = 0.55, 0.2
pts = [{'t':0,'v':BED}]
i = 0
while i < len(VO):
    s, e = VO[i][1], VO[i][1]+VO[i][2]
    while i+1 < len(VO) and VO[i+1][1]-e < 2.0:
        i += 1; e = VO[i][1]+VO[i][2]
    pts += [{'t':round(max(0.01,s-0.35),2),'v':BED},{'t':round(s,2),'v':DUCK},{'t':round(e,2),'v':DUCK},{'t':round(e+0.5,2),'v':BED}]
    i += 1
pts += [{'t':58.4,'v':BED},{'t':59.95,'v':0}]
auto = json.dumps({'version':1,'lanes':[{'target':'volume','points':pts}]}).replace('"','&quot;')
hosts = '\n'.join(f'      <div id="{i}" data-composition-id="{i}" data-composition-src="compositions/{i}.html" data-start="{s}" data-duration="{d}" data-track-index="{1 + n % 2}" data-track-kind="graphics" data-width="1920" data-height="1080" style="z-index:{n+1}"></div>' for n,(i,s,d) in enumerate(SCENES))
sd = {f: dur('assets/sfx/'+f) for f,_,_ in SFX}
clips = sorted([(s, s+min(sd[f],2.0), f, v) for f,s,v in SFX])
ends, lines = {}, []
for n,(s,e,f,v) in enumerate(clips):
    lane = 12
    while ends.get(lane,-1) > s: lane += 1
    ends[lane] = e
    lines.append(f'      <audio id="sfx-{n:02d}" class="clip" data-start="{s}" data-duration="{round(e-s,3)}" data-track-index="{lane}" data-volume="{v}" src="assets/sfx/{f}"></audio>')
lines.append(f'      <audio id="sfx-riser" class="clip" data-start="47.48" data-duration="3.0" data-media-start="1.5" data-track-index="{max(ends)+1}" data-volume="0.3" src="assets/sfx/riser.mp3"></audio>')
vo = '\n'.join(f'      <audio id="{i}" class="clip" data-start="{s}" data-duration="{d}" data-track-index="11" data-volume="1" src="assets/vo/{i}.wav"></audio>' for i,s,d in VO)
html = f'''<!doctype html>
<html lang="en" data-composition-variables='[
  {{"id":"color-lime","type":"color","label":"Lime","default":"#d4ff3f"}},
  {{"id":"color-ink","type":"color","label":"Ink","default":"#111311"}}
]'>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #d4ff3f; }}
      #root {{ position: relative; width: 100%; height: 100%; }}
    </style>
  </head>
  <body>
    <!-- ClickSaver demo, 60 s, cut to "Happy Beats / Business Moves Vol. 10" (110 BPM, bars every 2.18 s). Narration: Kokoro af_heart. -->
    <div id="root" data-composition-id="main" data-start="0" data-duration="{TOTAL}" data-width="1920" data-height="1080">
{hosts}
      <audio id="music" class="clip" data-start="0" data-duration="{TOTAL}" data-track-index="10" data-volume="1" data-automation="{auto}" src="assets/music/bed.mp3"></audio>
{vo}
{chr(10).join(lines)}
    </div>
    <script>
      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = gsap.timeline({{ paused: true }});
    </script>
  </body>
</html>
'''
open('index.html','w',encoding='utf-8').write(html)
print('index ok', VO)
