import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import release_summary


class TestReleaseSummary(unittest.TestCase):
    def test_infer_board_from_range(self):
        self.assertEqual(
            release_summary.infer_board_from_range("example-led/v0.1.0..v0.2.0"),
            "example-led",
        )
        self.assertEqual(
            release_summary.infer_board_from_range("zigbee-garland-controller/v1.0.0"),
            "zigbee-garland-controller",
        )
        self.assertIsNone(release_summary.infer_board_from_range("v0.1.0..v0.2.0"))

    def test_resolve_range_shorthand_and_single_tag(self):
        tags = ["example-led/v0.3.0", "example-led/v0.2.0", "example-led/v0.1.0"]
        git_range, target = release_summary.resolve_range(
            "example-led", "v0.1.0..v0.2.0", all_tags=tags
        )
        self.assertEqual(git_range, "example-led/v0.1.0..example-led/v0.2.0")
        self.assertEqual(target, "example-led/v0.2.0")

        git_range, target = release_summary.resolve_range(
            "example-led", "example-led/v0.2.0", all_tags=tags
        )
        self.assertEqual(git_range, "example-led/v0.1.0..example-led/v0.2.0")
        self.assertEqual(target, "example-led/v0.2.0")

        git_range, target = release_summary.resolve_range(
            "example-led", "v0.1.0", all_tags=tags
        )
        self.assertEqual(git_range, "example-led/v0.1.0")
        self.assertEqual(target, "example-led/v0.1.0")

        git_range, target = release_summary.resolve_range(
            "example-led", "v0.1.0 to v0.3.0", all_tags=tags
        )
        self.assertEqual(git_range, "example-led/v0.1.0..example-led/v0.3.0")
        self.assertEqual(target, "example-led/v0.3.0")

    def test_categorization_and_skips_release_bump(self):
        commits = [
            ("chore(release): bump example-led to v0.2.0", ""),
            ("feat(example-led): add test points", ""),
            ("fix(example-led): widen power trace", ""),
            ("refactor(power): simplify rail layout", ""),
            ("docs(example-led): document pinout", ""),
            ("chore(deps): update tscircuit", ""),
            ("conductor checkpoint", ""),
        ]
        out = release_summary.build_summary(
            commits,
            "example-led/v0.1.0..example-led/v0.2.0",
            "nicholaswilde/tscircuit-boards",
        )
        self.assertIn("### 🚀 **New Features**\n\n- `example-led`: Add test points", out)
        self.assertIn("### 🐛 **Bug Fixes**\n\n- `example-led`: Widen power trace", out)
        self.assertIn("### ✨ **Improvements**\n\n- `power`: Simplify rail layout", out)
        self.assertIn("### 📝 **Documentation**\n\n- `example-led`: Document pinout", out)
        self.assertNotIn("bump example-led", out)
        self.assertNotIn("update tscircuit", out)
        self.assertNotIn("conductor", out)
        self.assertIn(
            "**Full Changelog**: https://github.com/nicholaswilde/tscircuit-boards/compare/example-led/v0.1.0...example-led/v0.2.0",
            out,
        )

    def test_ref_extraction_and_inline_merge(self):
        commits = [
            (
                "feat(board): add usb-c (#10)",
                "Closes #12\nSee https://github.com/nicholaswilde/tscircuit-boards/pull/10",
            ),
            (
                "fix(board): fix footprint",
                "Fixes https://github.com/nicholaswilde/tscircuit-boards/issues/14",
            ),
            ("chore(ci): update action (#20)", "Refs #21"),
        ]
        out = release_summary.build_summary(
            commits,
            "example-led/v0.1.0..example-led/v0.2.0",
            "nicholaswilde/tscircuit-boards",
        )
        self.assertIn("- `board`: Add usb-c (#10, #12)", out)
        self.assertIn("- `board`: Fix footprint (#14)", out)
        self.assertIn("**Related Issues & PRs**: #20, #21", out)

    def test_special_thanks_formatting(self):
        self.assertEqual(
            release_summary.format_special_thanks("Alice", "hardware testing"),
            "Huge thanks to **Alice** for hardware testing!",
        )
        self.assertEqual(
            release_summary.format_special_thanks("Huge thanks to **Bob** for review!"),
            "Huge thanks to **Bob** for review!",
        )
        out = release_summary.build_summary(
            [("feat(led): bright mode", "")],
            "example-led/v0.1.0",
            "nicholaswilde/tscircuit-boards",
            thanks="Alice",
            thanks_reason="bringup help",
        )
        self.assertIn("### 🙏 **Special Thanks**\n\nHuge thanks to **Alice** for bringup help!", out)
        self.assertIn(
            "**Full Changelog**: https://github.com/nicholaswilde/tscircuit-boards/commits/example-led/v0.1.0",
            out,
        )

    def test_empty_commits_fallback(self):
        out = release_summary.build_summary(
            [("chore(release): bump example-led to v0.1.0", "")],
            "HEAD",
            "nicholaswilde/tscircuit-boards",
        )
        self.assertIn("_Initial release / maintenance update._", out)
        self.assertIn(
            "**Full Changelog**: https://github.com/nicholaswilde/tscircuit-boards/commits/HEAD",
            out,
        )


if __name__ == "__main__":
    unittest.main()
