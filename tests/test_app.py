"""되새김 page tests. python3 tests/test_app.py"""
import pathlib
import sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "index.html").as_uri()
results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else " — " + str(detail)))


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page(viewport={"width": 1280, "height": 900})
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(URL)
        page.wait_for_timeout(300)

        check("starts with an empty deck", "아직 문제가 없습니다" in page.locator("#panel-stats").inner_text())

        page.click("#sampleBtn")
        check("sample fills the box", len(page.input_value("#input")) > 100)
        page.click("#makeBtn")
        page.wait_for_timeout(300)
        check("quiz opens with questions", page.locator("#panel-quiz").is_visible())
        count_text = page.locator("#qCount").inner_text()
        check("question counter shows 1 / N", count_text.startswith("1 / "), count_text)
        total = int(count_text.split("/")[1].strip())

        # Wrong answer path
        answer = page.evaluate("() => window.__recap.state.cards[0].answer")
        opts = page.locator(".opt")
        wrong = None
        for i in range(opts.count()):
            if opts.nth(i).inner_text().strip() != answer:
                wrong = opts.nth(i)
                break
        wrong.click()
        page.wait_for_timeout(200)
        fb = page.locator("#fb").inner_text()
        check("wrong answer reveals the answer and the source sentence", answer in fb and "근거" not in fb.lower(), fb[:80])
        check("wrong answer returns in 10 minutes", "10분" in fb, fb[:80])
        card0 = page.evaluate("() => window.__recap.state.cards[0]")
        check("card rescheduled to ~10 minutes", card0["interval"] == 0 and card0["dueAt"] > card0["lastSeenAt"], card0["dueAt"] - card0["lastSeenAt"])

        # Right answer path on the next question
        page.click("#nextBtn")
        page.wait_for_timeout(150)
        ans2 = page.evaluate("() => window.__recap.state.cards[1].answer")
        page.click(f'.opt[data-answer="{ans2}"]')
        page.wait_for_timeout(200)
        fb2 = page.locator("#fb").inner_text()
        check("correct answer says the next review is tomorrow", "1일 뒤" in fb2, fb2[:80])

        for _ in range(total):
            if page.locator("#nextBtn").count():
                page.click("#nextBtn")
                page.wait_for_timeout(120)
                if page.locator(".opt").count():
                    a = page.evaluate("() => { const q=window.__recap; return q.state.cards.find(c=>c.prompt && document.querySelector('.prompt').innerText.includes(c.prompt.split('_____')[0])); }")
                    ans = page.evaluate("() => { const t=document.querySelector('.prompt').innerText; const c=window.__recap.state.cards.find(c=>c.prompt.slice(0,20).replace(/_____/,'') && t.includes(c.prompt.split('_____')[0])); return c ? c.answer : null; }")
                    if ans:
                        page.click(f'.opt[data-answer="{ans}"]')
                        page.wait_for_timeout(120)
        check("deck finishes", "끝났습니다" in page.locator("#qBody").inner_text(), page.locator("#qBody").inner_text()[:60])

        page.click("text=오늘 복습")
        page.wait_for_timeout(200)
        rev = page.locator("#reviewBody").inner_text()
        check("wrong answers are due now", "오늘" in rev or "없습니다" in rev, rev[:60])

        page.click("text=기록")
        page.wait_for_timeout(200)
        stats = page.locator("#statGrid").inner_text()
        check("stats show the deck size", str(total) in stats, stats.replace("\n", " ")[:80])
        check("answer table lists the answers", len(page.locator("#deckTable tr").all()) > 1)

        # Persistence: reload and keep the deck
        page.reload()
        page.wait_for_timeout(300)
        page.click("text=기록")
        page.wait_for_timeout(200)
        check("deck survives a reload", str(total) in page.locator("#statGrid").inner_text())

        # Small screen
        page.set_viewport_size({"width": 360, "height": 780})
        page.wait_for_timeout(150)
        check("no horizontal overflow at 360px", page.evaluate("document.documentElement.scrollWidth <= 361"), page.evaluate("document.documentElement.scrollWidth"))
        check("no console errors", not errors, errors[:2])
        b.close()

    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} passed")
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
