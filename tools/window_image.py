"""Screenshot of a native window by handle (Windows): python window_image.py HWND OUT.png"""
import ctypes
import ctypes.wintypes as w
import sys

from PIL import Image

u = ctypes.windll.user32
g = ctypes.windll.gdi32
u.SetProcessDPIAware()
h = int(sys.argv[1])
out = sys.argv[2]
r = w.RECT()
u.GetWindowRect(h, ctypes.byref(r))
W = r.right - r.left
H = r.bottom - r.top
dc = u.GetWindowDC(h)
mdc = g.CreateCompatibleDC(dc)
bm = g.CreateCompatibleBitmap(dc, W, H)
g.SelectObject(mdc, bm)
u.PrintWindow(h, mdc, 2)


class BI(ctypes.Structure):
    _fields_ = [('s', w.DWORD), ('w', w.LONG), ('h', w.LONG), ('p', w.WORD), ('b', w.WORD), ('c', w.DWORD),
                ('si', w.DWORD), ('x', w.LONG), ('y', w.LONG), ('u', w.DWORD), ('i', w.DWORD)]


bi = BI(40, W, -H, 1, 32, 0, 0, 0, 0, 0, 0)
buf = ctypes.create_string_buffer(W * H * 4)
g.GetDIBits(mdc, bm, 0, H, buf, ctypes.byref(bi), 0)
Image.frombuffer('RGBA', (W, H), buf, 'raw', 'BGRA', 0, 1).convert('RGB').save(out)
print(W, H)
