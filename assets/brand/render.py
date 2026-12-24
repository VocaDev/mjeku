"""Render the Pika PNGs from the repository root with Python Playwright and Edge."""

from pathlib import Path

from playwright.sync_api import sync_playwright

BRAND = Path("assets/brand")
IMAGES = Path("assets/images")
ASSETS = (
    ("c-pika-ios.svg", "icon.png", 1024, False),
    ("c-pika-android-foreground.svg", "android-icon-foreground.png", 1024, True),
    ("c-pika-android-monochrome.svg", "android-icon-monochrome.png", 1024, True),
    ("c-pika-mark.svg", "splash-icon.png", 1024, True),
    ("c-pika-mark.svg", "splash-icon-dark.png", 1024, True),
    ("favicon.svg", "favicon.png", 196, True),
)


def main() -> None:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel='msedge')
        page = browser.new_page(device_scale_factor=1)
        for source, output, size, transparent in ASSETS:
            svg = (BRAND / source).read_text(encoding="utf-8")
            if output == "splash-icon-dark.png":
                svg = svg.replace("#0B7A4B", "#3CCB82")
            page.set_viewport_size({"width": size, "height": size})
            page.set_content(
                '<!doctype html><style>html,body{margin:0}svg{display:block;width:100vw;height:100vh}</style>'
                + svg
            )
            page.screenshot(path=IMAGES / output, omit_background=transparent)
        browser.close()


if __name__ == "__main__":
    main()
