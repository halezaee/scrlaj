#!/usr/bin/env python3
"""Builds web/index.html from web/src (shell + css + fonts + js parts)."""
import os, glob
H = os.path.dirname(os.path.abspath(__file__)); S = os.path.join(H, 'src')
rd = lambda n: open(os.path.join(S, n), encoding='utf-8').read()
LOGO = '<svg viewBox="18 18 72 72" aria-hidden="true"><rect x="18" y="18" width="72" height="72" rx="17" fill="#CDB088"/><g transform="translate(8.240 6.480) scale(0.88)"><path d="M46.00,27.00 h32.00 a6,6 0 0 1 6,6 v42.00 a6,6 0 0 1 -6,6 h-32.00 a6,6 0 0 1 -6,-6 v-42.00 a6,6 0 0 1 6,-6 z" fill="#0E0E0E" fill-opacity="0.25"/><path d="M38.00,25.00 h32.00 a6,6 0 0 1 6,6 v46.00 a6,6 0 0 1 -6,6 h-32.00 a6,6 0 0 1 -6,-6 v-46.00 a6,6 0 0 1 6,-6 z" fill="#0E0E0E" fill-opacity="0.5"/><path d="M26.00,22.00 h34.00 a6,6 0 0 1 6,6 v52.00 a6,6 0 0 1 -6,6 h-34.00 a6,6 0 0 1 -6,-6 v-52.00 a6,6 0 0 1 6,-6 z" fill="#FFFFFF"/><path d="M27.00,26.00 h16.04 a3,3 0 0 1 3,3 v24.80 a3,3 0 0 1 -3,3 h-16.04 a3,3 0 0 1 -3,-3 v-24.80 a3,3 0 0 1 3,-3 z" fill="#0E0E0E"/><path d="M26.61,35.86 a4.00,4.00 0 1 0 8.01,0 a4.00,4.00 0 1 0 -8.01,0 z" fill="#FFFFFF"/><path d="M24.00,56.80 l8.82,-12.94 l5.51,6.78 l7.71,-9.24 v15.40 z" fill="#FFFFFF" fill-opacity="0.55"/><path d="M52.04,26.00 h6.96 a3,3 0 0 1 3,3 v7.90 a3,3 0 0 1 -3,3 h-6.96 a3,3 0 0 1 -3,-3 v-7.90 a3,3 0 0 1 3,-3 z" fill="#0E0E0E"/><path d="M52.04,42.90 h6.96 a3,3 0 0 1 3,3 v7.90 a3,3 0 0 1 -3,3 h-6.96 a3,3 0 0 1 -3,-3 v-7.90 a3,3 0 0 1 3,-3 z" fill="#0E0E0E"/><path d="M27.00,59.80 h7.68 a3,3 0 0 1 3,3 v16.20 a3,3 0 0 1 -3,3 h-7.68 a3,3 0 0 1 -3,-3 v-16.20 a3,3 0 0 1 3,-3 z" fill="#0E0E0E"/><path d="M43.68,59.80 h15.32 a3,3 0 0 1 3,3 v16.20 a3,3 0 0 1 -3,3 h-15.32 a3,3 0 0 1 -3,-3 v-16.20 a3,3 0 0 1 3,-3 z" fill="#CDB088"/><path d="M47.34,65.90 l9,5 l-9,5 z" fill="#FFFFFF"/></g></svg>'
SHUF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h3.5c4 0 5.5 10 10 10H21M18 14l3 3-3 3M3 17h3.5c1.7 0 2.9-1.6 3.9-3.5M13.6 9.6C14.6 8.1 15.7 7 17.5 7H21M18 4l3 3-3 3"/></svg>'
js = '\n'.join(rd(os.path.basename(p)) for p in sorted(glob.glob(os.path.join(S, 'part*.js'))))
out = rd('shell.html').replace('/*@@FONTS@@*/', rd('fonts.css')).replace('/*@@CSS@@*/', rd('app.css')).replace('/*@@JS@@*/', js)
import time as _t
BUILD = int(_t.time())
out = out.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="sj-build" content="%d">\n<meta name="sj-native" content="1">' % BUILD, 1)
# MP4 demuxer + muxer for frame-by-frame web/iPhone video saving (loaded only when saving a video)
libs = '<script type="text/plain" id="libMp4box">' + rd('lib_mp4box.js') + '</script>\n<script type="text/plain" id="libMuxer">' + rd('lib_muxer.js') + '</script>\n'
assert '</script' not in rd('lib_mp4box.js') and '</script' not in rd('lib_muxer.js')
out = out.replace('</body>', libs + '</body>', 1)
out = out.replace('@@LOGO@@', LOGO).replace('@@SHUF@@', SHUF)
open(os.path.join(H, 'index.html'), 'w', encoding='utf-8').write(out)
open(os.path.join(H, 'app.check.js'), 'w', encoding='utf-8').write(js)
print('index.html', len(out))
