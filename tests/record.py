"""Records the 2–3 minute demo for Devpost.

    python3 tests/record.py
Writes work/teensinai-recap/demo/recap-demo.webm (then convert with ffmpeg).
Captions are injected into the page so they are part of the recording.
"""
import pathlib, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "demo"
OUT.mkdir(exist_ok=True)
URL = (ROOT / "index.html").as_uri()

CAPTION_JS = """
(text) => {
  let el = document.getElementById('cap');
  if (!el) {
    el = document.createElement('div');
    el.id = 'cap';
    el.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:rgba(9,32,30,.92);color:#eaf7f4;font:500 22px/1.5 "Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif;padding:16px 28px 18px;box-shadow:0 -8px 24px rgba(0,0,0,.25)';
    document.body.appendChild(el);
  }
  el.innerHTML = text;
}
"""

def cap(page, text, wait):
    page.evaluate(CAPTION_JS, text)
    time.sleep(wait)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1280, "height": 720}, record_video_dir=str(OUT),
                        record_video_size={"width": 1280, "height": 720})
    page = ctx.new_page()
    page.goto(URL)
    page.wait_for_timeout(600)

    cap(page, "<b>Recap 되새김</b> — turn a passage you just studied into questions you can ask yourself.", 7)
    cap(page, "Usually I re-read the page and feel like I know it. Then the exam asks a word I skipped.", 6)
    page.click("#sampleBtn")
    page.wait_for_timeout(1500)
    cap(page, "Paste the text. This is one section of a biology chapter, in Korean.", 6)
    page.click("#makeBtn")
    page.wait_for_timeout(2500)
    cap(page, "Recap splits it into sentences and scores them: TF-IDF inside the passage, adjusted for length, position and cue words like 원인·결과.", 12)
    page.wait_for_timeout(2000)

    answer = page.evaluate("() => window.__recap.state.cards[0].answer")
    opts = page.locator(".opt")
    for i in range(opts.count()):
        if opts.nth(i).inner_text().strip() != answer:
            opts.nth(i).click()
            break
    page.wait_for_timeout(1200)
    cap(page, "A wrong answer shows the sentence it came from — not just the right word. The card comes back in ten minutes.", 10)
    page.wait_for_timeout(3000)

    page.click("#nextBtn")
    page.wait_for_timeout(1200)
    cap(page, "Right: 1 day, then 3 days, then the gap widens by the card's ease. The schedule is SM-2 with the ease kept between 1.3 and 2.6.", 10)
    page.wait_for_timeout(2000)

    for _ in range(4):
        if page.locator("#nextBtn").count():
            page.click("#nextBtn")
            page.wait_for_timeout(900)
        if page.locator(".opt").count():
            ans = page.evaluate("""() => {
                const norm = s => s.replace('_____', '').replace(/\\s+/g, '');
                const shown = norm(document.querySelector('.prompt').innerText);
                const c = window.__recap.state.cards.find(c => norm(c.prompt) === shown);
                return c ? c.answer : null;
            }""")
            if ans:
                page.click(f'.opt[data-answer="{ans}"]')
                page.wait_for_timeout(900)
                if page.locator("#nextBtn").count():
                    page.click("#nextBtn")
                    page.wait_for_timeout(600)

    cap(page, "Every answer updates the card. Nothing is stored on a server: the deck lives in this browser.", 8)
    page.wait_for_timeout(1500)

    page.click("text=오늘 복습")
    page.wait_for_timeout(1800)
    cap(page, "The next day, only what is due comes back.", 7)
    page.wait_for_timeout(1200)

    page.click("text=기록")
    page.wait_for_timeout(1800)
    cap(page, "Retention is estimated from each card's own forgetting curve, so I can see which section is actually slipping.", 12)
    page.wait_for_timeout(2500)

    cap(page, "Built with plain HTML and JavaScript · no account, no server, no data leaving the device.<br><span style='font-size:17px;color:#a8ccc6'>github.com/hadangs516/recap · hadangs516.github.io/recap</span>", 15)
    ctx.close()
    b.close()

videos = sorted(OUT.glob("*.webm"))
print("recorded:", videos[-1] if videos else "none")
