import json
import sys
from playwright.sync_api import sync_playwright

URL = "http://localhost:3000/_qa-player"

def css(loc, prop):
    return loc.evaluate("(el, p) => getComputedStyle(el).getPropertyValue(p)", prop)

def run():
    failures = []
    results = []
    def check(name, actual, expected):
        ok = actual == expected
        results.append((ok, name, actual, expected))
        if not ok:
            failures.append((name, actual, expected))

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        for label, width, height, mobile in [("desktop", 1440, 900, False), ("mobile", 390, 844, True)]:
            ctx = browser.new_context(viewport={"width": width, "height": height})
            page = ctx.new_page()
            page.set_default_timeout(60000)
            console_errors = []
            page_errors = []
            page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda err: page_errors.append(str(err)))

            page.goto(URL, wait_until="domcontentloaded", timeout=90000)
            page.wait_for_selector(".ah-player .ah-ctlbar", timeout=90000)
            page.wait_for_timeout(1500)

            # --- no hydration mismatch / runtime errors
            hydration = [e for e in console_errors if "hydrat" in e.lower() or "server rendered" in e.lower() or "did not match" in e.lower()]
            check(f"{label} hydration errors", hydration, [])
            check(f"{label} page errors", page_errors, [])
            # console may include favicon/media 404 errors; report separately
            non_hyd = [e for e in console_errors if e not in hydration]
            results.append((True, f"{label} console errors (info)", non_hyd, "info"))

            standalone = page.locator('[data-qa="standalone"]')
            island = standalone.locator(".ah-island")
            ctlb = standalone.locator(".ah-ctlbar")
            center = standalone.locator(".ah-ctl-center")

            exp = {
                "island_ml": "6px" if mobile else "10px",
                "island_mb": "6px" if mobile else "8px",
                "island_pt": "4px",
                "island_pl": "10px",
                "island_pr": "8px" if mobile else "14px",
                "island_pb": "4px" if mobile else "6px",
                "ctl_gap": "4px" if mobile else "8px",
                "center_gap": "8px" if mobile else "14px",
                "dur_display": "none" if mobile else "inline",
                "buf_display": "none" if mobile else "inline",
                "chcount_display": "none" if mobile else "inline",
                "long_display": "none" if mobile else "inline",
                "short_display": "inline" if mobile else "none",
                "audio_maxw": "84px" if mobile else "140px",
            }
            check(f"{label} island margin-left", css(island, "margin-left"), exp["island_ml"])
            check(f"{label} island margin-bottom", css(island, "margin-bottom"), exp["island_mb"])
            check(f"{label} island padding-top", css(island, "padding-top"), exp["island_pt"])
            check(f"{label} island padding-left", css(island, "padding-left"), exp["island_pl"])
            check(f"{label} island padding-right", css(island, "padding-right"), exp["island_pr"])
            check(f"{label} island padding-bottom", css(island, "padding-bottom"), exp["island_pb"])
            check(f"{label} ctlbar gap", css(ctlb, "column-gap"), exp["ctl_gap"])
            check(f"{label} ctlbar margin-top", css(ctlb, "margin-top"), "1px")
            check(f"{label} center gap", css(center, "column-gap"), exp["center_gap"])
            check(f"{label} duration display", css(standalone.locator(".ah-ctl-dur").first, "display"), exp["dur_display"])
            check(f"{label} buffering display", css(standalone.locator(".ah-ctl-buffering").first, "display"), exp["buf_display"])
            check(f"{label} chapter count display", css(standalone.locator(".ah-ctl-chcount").first, "display"), exp["chcount_display"])
            check(f"{label} chapter count text", standalone.locator(".ah-ctl-chcount").first.inner_text(), "2")
            check(f"{label} long chapter label display", css(standalone.locator(".ah-ch-long").first, "display"), exp["long_display"])
            check(f"{label} short chapter label display", css(standalone.locator(".ah-ch-short").first, "display"), exp["short_display"])
            prev_btn = standalone.locator('button[aria-label="Previous chapter"]')
            next_btn = standalone.locator('button[aria-label="Next chapter"]')
            check(f"{label} prev chapter rendered text", prev_btn.inner_text().strip(), "‹" if mobile else "‹CH")
            check(f"{label} next chapter rendered text", next_btn.inner_text().strip(), "›" if mobile else "CH›")
            audio_chip = standalone.locator("button.ah-chip-audio")
            check(f"{label} audio chip max-width", css(audio_chip, "max-width"), exp["audio_maxw"])

            # volume slider: closed = 0; hover opens only at desktop
            vol_slider = standalone.locator(".ah-vol-slider")
            check(f"{label} volume width at rest", css(vol_slider, "width"), "0px")
            standalone.locator('button[aria-label="Mute"]').hover()
            page.wait_for_timeout(350)
            vol_open = css(vol_slider, "width")
            check(f"{label} volume width on hover", vol_open, "0px" if mobile else "56px")
            data_open = vol_slider.get_attribute("data-open")
            check(f"{label} volume data-open", data_open, "true")
            page.mouse.move(0, 0)

            # --- real VideoPlayer: Shaka loaded, chapters panel layout, overflow
            player = page.locator(".ah-player")
            check(f"{label} player loaded controls visible", player.locator(".ah-ctlbar").is_visible(), True)
            check(f"{label} player duration display", css(player.locator(".ah-ctl-dur").first, "display"), "none" if mobile else "inline")
            check(f"{label} player long chapter label", css(player.locator(".ah-ch-long").first, "display"), "none" if mobile else "inline")

            overflow = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check(f"{label} page horizontal overflow <= 1", overflow <= 1, True)
            island_box = island.bounding_box()
            check(f"{label} standalone island within viewport", island_box["x"] + island_box["width"] <= width + 1, True)

            # open chapters panel via real player chip
            chip = player.locator('button[aria-label="Show chapters"]')
            check(f"{label} chapters chip visible", chip.is_visible(), True)
            chip.click()
            panel = player.locator('.ah-side-panel[data-overlay="auto"]')
            panel.wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(400)
            check(f"{label} panel data-overlay", panel.get_attribute("data-overlay"), "auto")
            check(f"{label} panel position", css(panel, "position"), "absolute" if mobile else "relative")
            pbox = panel.bounding_box()
            check(f"{label} panel width", round(pbox["width"], 1), round(min(400, 0.86 * width), 1))
            stage = player.locator(":scope > div").first
            sbox = stage.bounding_box()
            exp_stage = width if mobile else width - 400
            check(f"{label} stage width", round(sbox["width"]), exp_stage)
            body = panel.locator(".ah-side-panel-body")
            check(f"{label} panel body padding-bottom", css(body, "padding-bottom"), "12px" if mobile else "16px")
            if mobile:
                check(f"{label} panel overlays right edge", round(pbox["x"] + pbox["width"]), width)
                ptop = pbox["y"]
                player_box = player.bounding_box()
                check(f"{label} panel aligned to player top", round(ptop - player_box["y"]) <= 1, True)

            # Escape closes it (and after exit transition the panel unmounts)
            page.keyboard.press("Escape")
            page.wait_for_timeout(450)
            check(f"{label} panel unmounted after escape", player.locator('.ah-side-panel[data-overlay="auto"]').count(), 0)

            ctx.close()
        browser.close()

    for ok, name, actual, expected in results:
        mark = "PASS" if ok else "FAIL"
        print(f"[{mark}] {name}: {actual!r} (expected {expected!r})")
    print(f"\nTOTAL {len(results)} checks, {len(failures)} failures")
    if failures:
        for name, actual, expected in failures:
            print(f"FAILED {name}: {actual!r} != {expected!r}")
        sys.exit(1)

if __name__ == "__main__":
    run()
