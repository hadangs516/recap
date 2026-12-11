"""Devpost screenshots. python3 tests/shots.py"""
import pathlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "screenshots"; OUT.mkdir(exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1360, "height": 1000}, device_scale_factor=2)
    pg.goto((ROOT / "index.html").as_uri()); pg.wait_for_timeout(300)
    pg.click("#sampleBtn"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(OUT / "01-paste.png"), full_page=True)
    pg.click("#makeBtn"); pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / "02-question.png"), full_page=True)
    ans = pg.evaluate("() => window.__recap.state.cards[0].answer")
    opts = pg.locator(".opt")
    for i in range(opts.count()):
        if opts.nth(i).inner_text().strip() != ans:
            opts.nth(i).click(); break
    pg.wait_for_timeout(300)
    pg.screenshot(path=str(OUT / "03-feedback.png"), full_page=True)
    total = int(pg.locator("#qCount").inner_text().split("/")[1])
    for i in range(total):
        if pg.locator("#nextBtn").count():
            pg.click("#nextBtn"); pg.wait_for_timeout(150)
        a = pg.evaluate("""() => { const el = document.querySelector('.prompt'); if (!el) return null;
            const norm = s => s.replace('_____','').replace(/\\s+/g,'');
            const shown = norm(el.innerText);
            const c = window.__recap.state.cards.find(c => norm(c.prompt) === shown);
            return c ? c.answer : null; }""")
        if a: pg.click(f'.opt[data-answer="{a}"]'); pg.wait_for_timeout(150)
    pg.click("text=기록"); pg.wait_for_timeout(300)
    pg.screenshot(path=str(OUT / "04-stats.png"), full_page=True)
    pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(200)
    pg.screenshot(path=str(OUT / "05-mobile.png"), full_page=True)
    b.close()
print("ok")
