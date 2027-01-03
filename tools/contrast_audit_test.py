"""Tests of the pure parts of tools/contrast_audit.py (colour parsing, WCAG ratio, the verdict over a rendered sample).

    python tools/contrast_audit_test.py
"""
from __future__ import annotations

import importlib.util
import pathlib
import sys
import unittest

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("contrast_audit", HERE / "contrast_audit.py")
ca = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ca)


class Colours(unittest.TestCase):
    def test_parse_rgb_forms(self):
        self.assertEqual(ca.parse_color("rgb(255, 0, 10)"), (255.0, 0.0, 10.0, 1.0))
        self.assertEqual(ca.parse_color("rgba(1, 2, 3, 0.5)"), (1.0, 2.0, 3.0, 0.5))
        r, g, b, a = ca.parse_color("color(srgb 0.5 0.25 1 / 0.4)")
        self.assertAlmostEqual(r, 127.5)
        self.assertAlmostEqual(g, 63.75)
        self.assertAlmostEqual(b, 255.0)
        self.assertAlmostEqual(a, 0.4)
        self.assertEqual(ca.parse_color("color(srgb 0 0 0)")[3], 1.0)
        self.assertEqual(ca.parse_color("transparent"), (0.0, 0.0, 0.0, 1.0))   # no numbers: opaque black, never a crash

    def test_wcag_reference_values(self):
        white, black = (255, 255, 255), (0, 0, 0)
        self.assertAlmostEqual(ca.contrast(white, black), 21.0, places=2)
        self.assertAlmostEqual(ca.contrast(black, white), 21.0, places=2)
        self.assertAlmostEqual(ca.contrast(white, white), 1.0, places=6)
        # #767676 on white is the classic 4.54:1 AA boundary
        self.assertAlmostEqual(ca.contrast((0x76, 0x76, 0x76), white), 4.54, places=2)

    def test_amber_tokens_of_the_app(self):
        """The status dot amber must never carry text on a light card; the text amber and the badge fill must (task 2b39)."""
        paper, white = (247, 249, 252), (255, 255, 255)
        self.assertLess(ca.contrast((0xF5, 0xB8, 0x3D), paper), 2.0)          # --st-wait as text: fails
        self.assertGreaterEqual(ca.contrast((0x8A, 0x5A, 0x00), paper), 4.5)   # --warn (light) as text: passes
        self.assertGreaterEqual(ca.contrast(white, (0x9A, 0x62, 0x00)), 3.0)   # white icon on --warn-fill: passes
        self.assertGreaterEqual(ca.contrast((0xF5, 0xB8, 0x3D), (20, 34, 50)), 4.5)   # --warn (dark) on the dark ground

    def test_composite(self):
        self.assertEqual(ca.composite((255, 255, 255), 1.0, (0, 0, 0)), (255, 255, 255))
        self.assertEqual(ca.composite((255, 255, 255), 0.0, (0, 0, 0)), (0, 0, 0))
        self.assertEqual(ca.composite((200, 100, 0), 0.5, (0, 100, 200)), (100, 100, 100))

    def test_required_ratio(self):
        self.assertEqual(ca.required_ratio(15, 400, False), 4.5)
        self.assertEqual(ca.required_ratio(24, 400, False), 3.0)
        self.assertEqual(ca.required_ratio(18.66, 700, False), 3.0)
        self.assertEqual(ca.required_ratio(18.66, 400, False), 4.5)
        self.assertEqual(ca.required_ratio(12, 400, True), 3.0)


class Verdict(unittest.TestCase):
    def _image(self, colour, size=(100, 60)):
        from PIL import Image
        return Image.new("RGB", size, colour)

    def test_judge_reads_the_rendered_background(self):
        try:
            import PIL  # noqa: F401
        except ImportError:
            self.skipTest("Pillow missing")
        items = [
            {"t": "ok", "cls": "a", "color": "rgb(0, 0, 0)", "fs": 15, "fw": 400, "op": 1, "x": 2, "y": 2, "w": 20, "h": 10},
            {"t": "faint", "cls": "b", "color": "rgb(0, 0, 0)", "fs": 15, "fw": 400, "op": 0.3, "x": 2, "y": 14, "w": 20, "h": 10},
            {"t": "ghost", "cls": "c", "color": "rgba(0, 0, 0, 0.01)", "fs": 15, "fw": 400, "op": 1, "x": 2, "y": 26, "w": 20, "h": 10},
            {"t": "tiny", "cls": "d", "color": "rgb(0, 0, 0)", "fs": 15, "fw": 400, "op": 1, "x": 2, "y": 40, "w": 0.4, "h": 0.4},
            {"t": "[icon]", "cls": "e", "color": "rgb(120, 120, 120)", "fs": 24, "fw": 700, "op": 1, "x": 30, "y": 2, "w": 10, "h": 10, "icon": 1},
        ]
        bad = ca.judge(items, self._image((255, 255, 255)), scale=1)
        names = [m["t"] for m in bad]
        self.assertEqual(names, ["faint"])            # black at 30 % opacity on white is about 2.7:1
        self.assertEqual(bad[0]["need"], 4.5)
        self.assertLess(bad[0]["ratio"], 3.0)
        # the ghost (alpha 0.01) and the sub-pixel box are skipped, the grey icon reaches 3:1 (3.95)

    def test_judge_samples_the_median_pixel(self):
        try:
            import PIL  # noqa: F401
        except ImportError:
            self.skipTest("Pillow missing")
        img = self._image((255, 255, 255))
        for x in range(0, 10):          # a dark stripe under a third of the word must not decide alone
            for y in range(0, 10):
                img.putpixel((x, y), (0, 0, 0))
        items = [{"t": "word", "cls": "a", "color": "rgb(0, 0, 0)", "fs": 15, "fw": 400, "op": 1, "x": 0, "y": 0, "w": 30, "h": 10}]
        self.assertEqual(ca.judge(items, img, scale=1), [])
        items[0]["w"] = 12                # now most of the box is black: black text fails
        self.assertEqual(len(ca.judge(items, img, scale=1)), 1)


if __name__ == "__main__":
    sys.exit(unittest.main(verbosity=1))
