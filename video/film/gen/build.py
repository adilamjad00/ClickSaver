import os, sys
ROOT = sys.argv[1]
os.makedirs(os.path.join(ROOT, 'compositions'), exist_ok=True)

FONTS = '''@font-face{font-family:"Bricolage";src:url("assets/fonts/bricolage.woff2") format("woff2");font-weight:200 800;}
@font-face{font-family:"Geist";src:url("assets/fonts/geist.woff2") format("woff2");font-weight:100 900;}
@font-face{font-family:"Geist Mono";src:url("assets/fonts/geist-mono.woff2") format("woff2");font-weight:100 900;}'''

BASE = '''#root{position:absolute;inset:0;overflow:hidden;font-family:"Geist",sans-serif;color:#111311;}
.cam{position:absolute;left:0;top:0;width:1920px;height:1080px;}
.cam video{position:absolute;left:0;top:0;width:1920px;height:1080px;object-fit:cover;}
.sup{position:absolute;left:80px;top:872px;display:flex;gap:0 .24em;align-items:baseline;background:#d4ff3f;color:#111311;font:800 70px/1 "Bricolage",sans-serif;letter-spacing:-.035em;padding:20px 30px 26px;border-radius:18px;box-shadow:0 18px 44px rgba(17,19,17,.22);white-space:nowrap;}
.w{display:inline-block;}
.cursor{position:absolute;left:0;top:0;width:64px;height:64px;z-index:20;filter:drop-shadow(0 6px 10px rgba(0,0,0,.3));}
.type{font-family:"Bricolage",sans-serif;font-weight:800;letter-spacing:-.045em;line-height:.98;color:#111311;}'''

HELPERS = '''
const tl = gsap.timeline({ paused: true });
const W = 1920, H = 1080;
function cam(cx, cy, s) {
  const x = Math.min(0, Math.max(W - W * s, W / 2 - cx * s));
  const y = Math.min(0, Math.max(H - H * s, H / 2 - cy * s));
  return { x, y, scale: s };
}
function supIn(sel, t) {
  const el = document.querySelector(sel);
  tl.fromTo(el, { opacity: 1, clipPath: "inset(0% 100% 0% 0% round 18px)" },
    { clipPath: "inset(0% 0% 0% 0% round 18px)", duration: 0.32, ease: "expo.out" }, t);
  tl.fromTo(el.querySelectorAll(".w"), { opacity: 0, filter: "blur(6px)" },
    { opacity: 1, filter: "blur(0px)", duration: 0.13, stagger: 0.067, ease: "power2.out" }, t + 0.06);
}
function out(sel, t, d = 0.16) {
  tl.to(sel, { opacity: 0, filter: "blur(8px)", duration: d, ease: "power3.in" }, t);
}
function words(sel, t, stagger = 0.067) {
  tl.fromTo(document.querySelectorAll(sel + " .w"), { opacity: 0, filter: "blur(8px)" },
    { opacity: 1, filter: "blur(0px)", duration: 0.16, stagger, ease: "power2.out" }, t);
}
function click(sel, t) {
  tl.to(sel, { scale: 0.84, duration: 0.07, ease: "power2.out", transformOrigin: "16% 10%" }, t);
  tl.to(sel, { scale: 1, duration: 0.14, ease: "power2.out" }, t + 0.08);
}
// The cursor's tip sits at (10.7, 6.7) inside its 64 px box.
const tip = (x, y) => ({ x: x - 10.7, y: y - 6.7 });
'''

CURSOR = '<svg viewBox="0 0 24 24" width="64" height="64"><path d="M4 2.5 20 13l-7.2 1.4L9 21.2z" fill="#111311" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>'

def w(text):
    return ' '.join(f'<span class="w">{t}</span>' for t in text.split(' '))

def scene(cid, css, markup, script):
    html = f'''<template>
  <style>
{FONTS}
{BASE}
{css}
  </style>
  <div id="root" data-composition-id="{cid}" data-width="1920" data-height="1080">
{markup}
  </div>
  <script>
{HELPERS}
{script}
    window.__timelines["{cid}"] = tl;
  </script>
</template>
'''
    with open(os.path.join(ROOT, 'compositions', cid + '.html'), 'w', encoding='utf-8') as f:
        f.write(html)

# 1 chore 0-6.0 -------------------------------------------------------------
scene('chore', '''
#s1-same{position:absolute;left:1290px;top:196px;font:800 84px/1.05 "Bricolage";letter-spacing:-.04em;display:flex;gap:.24em;}
#s1-roll{display:inline-block;height:1.05em;overflow:hidden;}
#s1-roll-in span{display:block;height:1.05em;}
#s1-count{position:absolute;left:1262px;top:300px;width:600px;height:400px;font:800 380px/1 "Bricolage";letter-spacing:-.06em;}
#s1-count .x{position:absolute;left:0;top:96px;font-size:200px;}
#s1-count .n{position:absolute;left:150px;top:0;}
#s1-speed{position:absolute;left:1296px;top:760px;font:600 30px "Geist";color:#596057;}
''', f'''
    <div id="s1-cam" class="cam"><video id="s1-vid" class="clip" data-start="0" data-duration="6.82" data-media-start="0.5" data-playback-rate="3.83" data-track-index="0" muted playsinline src="assets/footage/01-learn.mp4"></video></div>
    <div id="s1-same"><span>Same</span><span id="s1-roll" data-layout-allow-overflow><span id="s1-roll-in"><span>report.</span><span>filters.</span><span>clicks.</span></span></span></div>
    <div id="s1-count"><span class="x">×</span><span id="s1-n1" class="n">1</span><span id="s1-n2" class="n">2</span><span id="s1-n3" class="n">3</span></div>
    <div id="s1-speed">Real recording, sped up</div>
''', '''
gsap.set(["#s1-n2", "#s1-n3"], { opacity: 0 });
const swap = (from, to, t, shift) => {
  tl.to(from, { opacity: 0, y: -60, filter: "blur(10px)", duration: 0.14, ease: "power3.in" }, t);
  tl.fromTo(to, { opacity: 0, scale: 1.35, filter: "blur(10px)" }, { opacity: 1, scale: 1, filter: "blur(0px)", duration: 0.42, ease: "back.out(2)", transformOrigin: "30% 60%" }, t + 0.1);
  tl.to("#s1-roll-in", { y: shift, duration: 0.3, ease: "back.out(1.6)" }, t);
};
swap("#s1-n1", "#s1-n2", 3.04, "-1.05em");
swap("#s1-n2", "#s1-n3", 4.89, "-2.1em");
''')

# 2 notice 6.0-11.55 ----------------------------------------------------------
scene('notice', '', f'''
    <div id="s2-cam" class="cam"><video id="s2-vid" class="clip" data-start="0" data-duration="6.9" data-media-start="26.4" data-track-index="0" muted playsinline src="assets/footage/01-learn.mp4"></video></div>
    <div id="s2-sup1" class="sup">{w("It noticed.")}</div>
    <div id="s2-sup2" class="sup">{w("No record button.")}</div>
''', '''
tl.set("#s2-cam", { transformOrigin: "0 0", x: 0, y: 0, scale: 1 }, 0);
tl.to("#s2-cam", { ...cam(1632, 708, 1.45), duration: 0.65, ease: "power2.inOut" }, 0.3);
supIn("#s2-sup1", 0.4); out("#s2-sup1", 3.5);
supIn("#s2-sup2", 3.85);
''')

# 3 tagline 11.2-13.8 ---------------------------------------------------------
scene('tagline', '''
#s3-ground{position:absolute;inset:0;background:#d4ff3f;}
#s3-l1{position:absolute;left:150px;top:290px;font-size:172px;}
#s3-l2{position:absolute;left:150px;top:500px;font-size:172px;display:flex;gap:0 .22em;align-items:baseline;}
#s3-box{display:inline-block;background:#111311;color:#d4ff3f;padding:.02em .2em .1em;border-radius:28px;}
''', f'''
    <div id="s3-ground"></div>
    <div id="s3-l1" class="type">{w("Do it three times.")}</div>
    <div id="s3-l2" class="type"><span class="w">Then</span><span id="s3-box"><span class="w">never</span> <span class="w">again.</span></span></div>
''', '''
tl.fromTo("#s3-ground", { clipPath: "circle(0px at 1291px 851px)" }, { clipPath: "circle(2300px at 1291px 851px)", duration: 0.32, ease: "power2.in" }, 0);
words("#s3-l1", 0.22);
words("#s3-l2", 0.85);
tl.fromTo("#s3-box", { clipPath: "inset(0% 100% 0% 0% round 28px)" }, { clipPath: "inset(0% 0% 0% 0% round 28px)", duration: 0.34, ease: "expo.out" }, 0.92);
''')

# 4 ask 13.8-16.9 -------------------------------------------------------------
scene('ask', '''
#s4-ground{position:absolute;inset:0;background:#d4ff3f;}
#s4-left{position:absolute;left:150px;top:330px;font-size:124px;}
#s4-zoom{position:absolute;left:0;top:0;width:1920px;height:1080px;}
#s4-morph{position:absolute;left:1080px;top:50px;width:734px;height:980px;background:#121412;border-radius:34px;}
.pop{position:absolute;left:1080px;top:50px;width:734px;height:980px;border-radius:34px;box-shadow:0 40px 90px rgba(17,19,17,.28);}
#s4-flash{position:absolute;inset:0;background:#d4ff3f;opacity:0;}
''', f'''
    <div id="s4-ground"></div>
    <div id="s4-left" class="type"><div>{w("It asks")}</div><div>{w("what changes.")}</div></div>
    <div id="s4-zoom">
      <div id="s4-morph"></div>
      <img id="s4-pop1" class="pop" src="assets/footage/popup-3-shortcut.png" alt="">
      <img id="s4-pop2" class="pop" src="assets/footage/popup-4-answered.png" alt="">
      <div id="s4-cursor" class="cursor">{CURSOR}</div>
    </div>
    <div id="s4-flash"></div>
''', '''
// The ink box from the tagline grows into the popup.
gsap.set(["#s4-pop1", "#s4-pop2"], { opacity: 0 });
tl.to("#s4-ground", { backgroundColor: "#eceee7", duration: 0.45, ease: "power2.inOut" }, 0.05);
tl.fromTo("#s4-morph", { x: -470, y: 460, scaleX: 1.27, scaleY: 0.2, transformOrigin: "0 0" },
  { x: 0, y: 0, scaleX: 1, scaleY: 1, duration: 0.55, ease: "power3.inOut" }, 0);
tl.to("#s4-pop1", { opacity: 1, duration: 0.18, ease: "power1.out" }, 0.45);
words("#s4-left", 0.5);
tl.fromTo("#s4-cursor", tip(760, 1200), { ...tip(1405, 750), duration: 0.8, ease: "power2.inOut" }, 1.75);
click("#s4-cursor", 2.7);
tl.set("#s4-pop2", { opacity: 1 }, 2.75);
tl.to("#s4-cursor", { ...tip(1701, 611), duration: 0.5, ease: "power2.inOut" }, 2.95);
click("#s4-cursor", 3.55);
// Zoom through the Run button: its lime fill becomes the next frame.
tl.to("#s4-cursor", { opacity: 0, duration: 0.1 }, 3.72);
tl.to("#s4-left", { opacity: 0, filter: "blur(10px)", duration: 0.2, ease: "power3.in" }, 3.72);
tl.fromTo("#s4-zoom", { scale: 1, transformOrigin: "1701px 611px" }, { scale: 16, duration: 0.5, ease: "power3.in" }, 3.75);
tl.to("#s4-flash", { opacity: 1, duration: 0.12 }, 4.15);
''')

# 5 run 16.9-21.0 -------------------------------------------------------------
scene('run', '''#s5-flash{position:absolute;inset:0;background:#d4ff3f;}''', f'''
    <div id="s5-cam" class="cam"><video id="s5-vid" class="clip" data-start="0" data-duration="4.66" data-media-start="0.45" data-track-index="0" muted playsinline src="assets/footage/02-run.mp4"></video></div>
    <div id="s5-flash"></div>
    <div id="s5-sup1" class="sup">{w("One click.")}</div>
    <div id="s5-sup2" class="sup">{w("5 steps. Under a second.")}</div>
''', '''
tl.fromTo("#s5-flash", { opacity: 1 }, { opacity: 0, duration: 0.22, ease: "power2.out" }, 0);
tl.set("#s5-cam", { transformOrigin: "0 0", x: 0, y: 0, scale: 1 }, 0);
tl.to("#s5-cam", { ...cam(1632, 860, 1.5), duration: 0.6, ease: "power2.inOut" }, 1.15);
supIn("#s5-sup1", 0.25); out("#s5-sup1", 1.4);
supIn("#s5-sup2", 1.55);
''')

# 6 changed 20.7-22.1 ---------------------------------------------------------
scene('changed', '''
#s6-ground{position:absolute;inset:0;background:#d4ff3f;}
#s6-line{position:absolute;left:150px;top:420px;font-size:146px;}
''', f'''
    <div id="s6-ground"></div>
    <div id="s6-line" class="type">{w("Site changed a button?")}</div>
''', '''
tl.fromTo("#s6-ground", { x: 1920, filter: "blur(20px)" }, { x: 0, filter: "blur(0px)", duration: 0.3, ease: "power3.out" }, 0);
tl.fromTo("#s6-line", { x: 500, opacity: 0, filter: "blur(14px)" }, { x: 0, opacity: 1, filter: "blur(0px)", duration: 0.32, ease: "expo.out" }, 0.1);
''')

# 7 repair 22.1-31.5 ----------------------------------------------------------
scene('repair', '', f'''
    <div id="s7-cam" class="cam">
      <video id="s7-a" class="clip" data-start="0" data-duration="2.69" data-media-start="4.9" data-playback-rate="1.6" data-track-index="0" muted playsinline src="assets/footage/03-repair.mp4"></video>
      <video id="s7-b" class="clip" data-start="2.69" data-duration="1.68" data-media-start="9.6" data-playback-rate="1.25" data-track-index="0" muted playsinline src="assets/footage/03-repair.mp4"></video>
      <video id="s7-c" class="clip" data-start="4.37" data-duration="2.65" data-media-start="14.0" data-track-index="0" muted playsinline src="assets/footage/03-repair.mp4"></video>
    </div>
    <div id="s7-sup1" class="sup">{w("It stops. Never guesses.")}</div>
    <div id="s7-sup2" class="sup">{w("Point at the new button.")}</div>
    <div id="s7-sup3" class="sup">{w("Fixed for good.")}</div>
''', '''
tl.set("#s7-cam", { transformOrigin: "0 0", x: 0, y: 0, scale: 1 }, 0);
tl.to("#s7-cam", { ...cam(1632, 808, 1.5), duration: 0.55, ease: "power2.inOut" }, 0.25);
tl.set("#s7-cam", cam(1000, 330, 1.6), 2.69);
tl.set("#s7-cam", cam(1632, 845, 1.5), 4.37);
supIn("#s7-sup1", 0.55); out("#s7-sup1", 2.5);
supIn("#s7-sup2", 2.8); out("#s7-sup2", 4.25);
supIn("#s7-sup3", 4.5);
''')

# 8 handoff 31.5-37.2 ---------------------------------------------------------
scene('handoff', '', f'''
    <div id="s8-cam" class="cam"><video id="s8-vid" class="clip" data-start="0" data-duration="4.66" data-media-start="0.3" data-track-index="0" muted playsinline src="assets/footage/04-handoff.mp4"></video></div>
    <div id="s8-sup1" class="sup">{w("It never presses Send.")}</div>
    <div id="s8-sup2" class="sup">{w("That click stays yours.")}</div>
''', '''
tl.set("#s8-cam", { transformOrigin: "0 0", x: 0, y: 0, scale: 1 }, 0);
tl.to("#s8-cam", { ...cam(460, 482, 1.9), duration: 0.55, ease: "power2.inOut" }, 0.35);
tl.to("#s8-cam", { ...cam(1632, 808, 1.5), duration: 0.55, ease: "power2.inOut" }, 2.35);
supIn("#s8-sup1", 0.6); out("#s8-sup1", 2.25);
supIn("#s8-sup2", 2.6);
''')

# 9 privacy 36.9-42.5 ---------------------------------------------------------
scene('privacy', '''
#s9-ground{position:absolute;inset:0;background:#d4ff3f;}
#s9-a{position:absolute;left:150px;top:300px;font-size:160px;}
#s9-b{position:absolute;left:150px;top:150px;font-size:150px;}
#s9-b div{height:166px;}
#s9-foot{position:absolute;left:150px;top:690px;width:1104px;height:150px;border-radius:24px;box-shadow:0 24px 60px rgba(17,19,17,.25);}
''', f'''
    <div id="s9-ground"></div>
    <div id="s9-a" class="type"><div>{w("What you type")}</div><div>{w("is never saved.")}</div></div>
    <div id="s9-b" class="type"><div id="s9-b1">No account.</div><div id="s9-b2">No server.</div><div id="s9-b3">No tracking.</div></div>
    <img id="s9-foot" src="assets/footage/popup-footer.png" alt="">
''', '''
tl.fromTo("#s9-ground", { clipPath: "circle(0px at 874px 540px)" }, { clipPath: "circle(2300px at 874px 540px)", duration: 0.32, ease: "power2.in" }, 0);
words("#s9-a", 0.3);
out("#s9-a", 1.95, 0.2);
["#s9-b1", "#s9-b2", "#s9-b3"].forEach((sel, i) => {
  tl.fromTo(sel, { opacity: 0, scale: 1.25, filter: "blur(10px)" }, { opacity: 1, scale: 1, filter: "blur(0px)", duration: 0.32, ease: "back.out(2)", transformOrigin: "0% 60%" }, 2.15 + i * 0.75);
});
tl.fromTo("#s9-foot", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.45, ease: "expo.out" }, 4.3);
''')

# 10 built 42.5-49.9 ----------------------------------------------------------
LINES = [
 "ok 7 - two matching occurrences do not qualify and the third does",
 "ok 8 - a dropdown that changed between repeats becomes a choice",
 "ok 16 - a text field becomes a question and its value is never part",
 "ok 2 - CS-03 Save stores one durable shortcut even when repeated",
 "ok 3 - CS-05 missing, ambiguous and disabled targets stop without dispatch",
 "ok 7 - Smart variables: a choice and typed text are asked for each run",
 "ok 8 - One-click repair: point at the renamed control and the run",
 "ok 9 - Risky steps are handed back: Send is highlighted, never clicked",
 "ok 22 - labels with personal data are refused",
]
term = '\n'.join(f'        <div class="tl" id="s10-l{i}"><b>ok</b>{l[2:]}</div>' for i, l in enumerate(LINES))
scene('built', '''
#s10-ground{position:absolute;inset:0;background:#eceee7;}
#s10-term{position:absolute;left:130px;top:170px;width:960px;height:740px;background:#111311;border-radius:28px;padding:34px 36px;box-sizing:border-box;box-shadow:0 30px 70px rgba(17,19,17,.25);overflow:hidden;}
#s10-term .bar{display:flex;gap:10px;margin-bottom:26px;}
#s10-term .bar i{width:14px;height:14px;border-radius:50%;background:#3a3f38;display:block;}
#s10-term .bar span{margin-left:14px;font:500 28px "Geist Mono";color:#8b9187;}
.tl{font:500 28px/1.55 "Geist Mono";color:#c9cec3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.tl b{color:#d4ff3f;font-weight:600;}
.sum{font:600 30px/1.6 "Geist Mono";margin-top:14px;color:#fff;}
.sum b{color:#d4ff3f;}
#s10-r1{position:absolute;left:1150px;top:330px;font-size:124px;}
#s10-r2{position:absolute;left:1150px;top:470px;font-size:124px;}
#s10-by{position:absolute;left:192px;top:300px;font:600 46px "Geist";color:#3a3f38;}
#s10-name{position:absolute;left:180px;top:370px;font-size:236px;}
#s10-split{position:absolute;left:192px;top:820px;font:600 40px "Geist";color:#3a3f38;}
#s10-claude{position:absolute;left:192px;top:660px;display:flex;align-items:center;gap:18px;background:#111311;color:#d4ff3f;font:800 64px/1 "Bricolage";letter-spacing:-.03em;padding:22px 36px 28px;border-radius:999px;}
''', f'''
    <div id="s10-ground"></div>
    <div id="s10-term">
      <div class="bar"><i></i><i></i><i></i><span>npm test · fresh clone of the repo</span></div>
{term}
      <div class="sum" id="s10-s1"># tests <b>40</b> · pass <b>40</b> · fail <b>0</b></div>
    </div>
    <div id="s10-r1" class="type">{w("40 tests.")}</div>
    <div id="s10-r2" class="type">{w("0 failures.")}</div>
    <div id="s10-by"><span class="w">Built</span> <span class="w">by</span></div>
    <div id="s10-name" class="type">{''.join(f'<span class="w">{c if c != " " else "&nbsp;"}</span>' for c in "Adil Amjad")}</div>
    <div id="s10-claude"><span>with Claude</span></div>
    <div id="s10-split">Idea, product and core logic by Adil. Claude helped write the code.</div>
''', '''
tl.fromTo("#s10-term", { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.45, ease: "expo.out" }, 0);
tl.fromTo(".tl", { opacity: 0 }, { opacity: 1, duration: 0.05, stagger: 0.11 }, 0.25);
tl.fromTo("#s10-s1", { opacity: 0 }, { opacity: 1, duration: 0.08 }, 1.35);
words("#s10-r1", 0.5);
words("#s10-r2", 1.5);
tl.to("#s10-term", { x: -1300, filter: "blur(16px)", duration: 0.36, ease: "power3.in" }, 2.4);
out("#s10-r1", 2.4, 0.2); out("#s10-r2", 2.45, 0.2);
words("#s10-by", 2.6);
tl.fromTo("#s10-name .w", { opacity: 0, filter: "blur(6px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.2, stagger: 0.05, ease: "power2.out" }, 2.72);
tl.fromTo("#s10-claude", { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.45, ease: "back.out(2.2)", transformOrigin: "10% 50%" }, 3.95);
tl.fromTo("#s10-split", { opacity: 0, filter: "blur(6px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.25, ease: "power2.out" }, 4.6);
''')

# 11 end 49.9-56.9 ------------------------------------------------------------
scene('endcard', '''
#s11-ground{position:absolute;inset:0;background:#eceee7;}
#s11-lock{position:absolute;left:400px;top:330px;width:1120px;height:240px;}
#s11-mark{position:absolute;left:0;top:10px;width:220px;height:220px;}
#s11-word{position:absolute;left:260px;top:12px;font-size:196px;line-height:1;}
#s11-tag{position:absolute;left:0;width:1920px;top:620px;text-align:center;font:700 64px "Bricolage";letter-spacing:-.03em;}
#s11-cta{position:absolute;left:0;width:1920px;top:740px;display:flex;justify-content:center;}
#s11-cta span{background:#111311;color:#d4ff3f;font:600 46px/1 "Geist";padding:24px 40px 26px;border-radius:999px;}
#s11-sub{position:absolute;left:0;width:1920px;top:850px;text-align:center;font:600 30px "Geist";color:#3a3f38;}
#s11-music{position:absolute;left:0;width:1920px;top:960px;text-align:center;font:500 28px "Geist";color:#4a5a12;}
''', f'''
    <div id="s11-ground"></div>
    <div id="s11-lock">
      <img id="s11-mark" src="assets/brand/mark.svg" alt="">
      <div id="s11-word" class="type">ClickSaver</div>
    </div>
    <div id="s11-tag">{w("Do it three times. Then never again.")}</div>
    <div id="s11-cta"><span id="s11-url">clicksaver123xyz.vercel.app</span></div>
    <div id="s11-sub">Free Chrome extension · code on GitHub</div>
    <div id="s11-music">Music: Sascha Ende, ende.app (CC BY 4.0)</div>
    <div id="s11-cursor" class="cursor">{CURSOR}</div>
''', '''
tl.to("#s11-ground", { backgroundColor: "#d4ff3f", duration: 0.4, ease: "power2.inOut" }, 0);
tl.fromTo("#s11-cursor", tip(2050, 760), { ...tip(510, 450), duration: 0.45, ease: "power2.inOut" }, 0.05);
click("#s11-cursor", 0.52);
tl.fromTo("#s11-mark", { scale: 0, rotation: -25 }, { scale: 1, rotation: 0, duration: 0.55, ease: "back.out(2.2)", transformOrigin: "50% 50%" }, 0.58);
tl.to("#s11-cursor", { x: "+=40", y: "+=160", opacity: 0, duration: 0.3, ease: "power2.in" }, 0.85);
tl.fromTo("#s11-word", { clipPath: "inset(0% 100% 0% 0%)", x: -40 }, { clipPath: "inset(0% 0% 0% 0%)", x: 0, duration: 0.5, ease: "expo.out" }, 0.9);
words("#s11-tag", 2.05);
tl.fromTo("#s11-cta span", { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.45, ease: "back.out(2)" }, 3.6);
tl.fromTo("#s11-sub", { opacity: 0 }, { opacity: 1, duration: 0.3 }, 4.1);
tl.fromTo("#s11-music", { opacity: 0 }, { opacity: 1, duration: 0.3 }, 4.4);
''')
print('scenes written')
