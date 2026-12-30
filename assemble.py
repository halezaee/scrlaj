#!/usr/bin/env python3
"""Builds web/index.html from web/src (shell + css + fonts + js parts)."""
import os, glob
H = os.path.dirname(os.path.abspath(__file__)); S = os.path.join(H, 'src')
rd = lambda n: open(os.path.join(S, n), encoding='utf-8').read()
LOGO = '<svg viewBox="0 0 512 512" aria-hidden="true"><defs><linearGradient id="sjlbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26241F"/><stop offset="1" stop-color="#0E0E0E"/></linearGradient><linearGradient id="sjlsw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFC24A"/><stop offset="1" stop-color="#F28C00"/></linearGradient><linearGradient id="sjlcd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFC94F"/><stop offset="1" stop-color="#F59E0B"/></linearGradient><linearGradient id="sjlph" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A3836"/><stop offset="1" stop-color="#1C1B1A"/></linearGradient><filter id="sjlsh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#000" flood-opacity=".45"/></filter><clipPath id="sjlr"><rect width="512" height="512" rx="115"/></clipPath></defs><g clip-path="url(#sjlr)"><rect width="512" height="512" fill="url(#sjlbg)"/><path d="M-20 420 C 120 470, 330 400, 540 250 L540 540 L-20 540 Z" fill="url(#sjlsw)"/><path d="M-20 455 C 140 500, 340 440, 540 300 L540 330 C 340 470, 140 525, -20 485 Z" fill="#FFFFFF" opacity=".08"/><g transform="rotate(-8 290 230)" filter="url(#sjlsh)"><rect x="150" y="110" width="270" height="215" rx="22" fill="url(#sjlcd)"/></g><g transform="rotate(-14 245 260)" filter="url(#sjlsh)"><rect x="100" y="150" width="300" height="225" rx="22" fill="#F3EDE3"/><rect x="124" y="174" width="252" height="177" rx="10" fill="url(#sjlph)"/><path d="M134 340 L215 245 L262 295 L292 262 L366 340 Z" fill="#8E8A85"/><circle cx="300" cy="222" r="21" fill="#FFB020"/></g><path d="M420 70 Q 426 106 456 112 Q 426 118 420 154 Q 414 118 384 112 Q 414 106 420 70 Z" fill="#FFB020"/></g></svg>'
SHUF = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M19.28 4.72a.75.75 0 1 0-1.06 1.06L19.44 7h-.19c-3.92 0-6.42 2.3-8.7 4.39l-.06.06C8.15 13.6 6.04 15.5 2.75 15.5a.75.75 0 0 0 0 1.5c3.92 0 6.42-2.3 8.7-4.39l.06-.06c2.34-2.15 4.45-4.05 7.74-4.05h.19l-1.22 1.22a.75.75 0 1 0 1.06 1.06l2.5-2.5a.75.75 0 0 0 0-1.06zM2.75 7c3.25 0 5.52 1.58 7.5 3.31l-.3.28-.13.12-.68.62C7.28 9.73 5.4 8.5 2.75 8.5a.75.75 0 1 1 0-1.5m16.5 10c-3.25 0-5.52-1.58-7.5-3.31l.3-.28.13-.12.68-.62c1.86 1.6 3.74 2.83 6.39 2.83h.19l-1.22-1.22a.75.75 0 0 1 1.06-1.06l2.5 2.5a.75.75 0 0 1 0 1.06l-2.5 2.5a.75.75 0 1 1-1.06-1.06L19.44 17z"/></svg>'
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
