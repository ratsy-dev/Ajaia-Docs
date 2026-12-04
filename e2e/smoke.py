"""Headless-browser smoke test of the main user flows.
Usage: start the app (npm run build && npm start), then:
  pip install playwright && playwright install chromium
  python e2e/smoke.py <screenshot_dir> [base_url]
"""
import os, sys
from playwright.sync_api import sync_playwright, expect
B=sys.argv[2] if len(sys.argv)>2 else "http://localhost:4000"; out=sys.argv[1]
HERE=os.path.dirname(os.path.abspath(__file__))
CHROME=os.environ.get("CHROME_PATH")
with sync_playwright() as p:
    br=p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    pg=br.new_page(viewport={"width":1280,"height":860})
    errs=[]; pg.on("console", lambda m: m.type=="error" and errs.append(m.text))
    pg.goto(B); pg.screenshot(path=f"{out}/01-login.png")
    pg.get_by_role("button", name="Sign in").click()
    expect(pg.get_by_text("Welcome to Ajaia Docs")).to_be_visible()
    pg.screenshot(path=f"{out}/02-doc-list.png")
    # create + edit
    pg.get_by_role("button", name="Blank document").click()
    pg.wait_for_url("**/d/**"); doc_url=pg.url
    t=pg.get_by_label("Document title"); t.fill("Launch Plan"); t.press("Enter")
    ed=pg.locator(".tiptap"); ed.click()
    pg.get_by_label("Text style").select_option("h1"); pg.keyboard.type("Launch Plan")
    pg.keyboard.press("Enter"); pg.keyboard.type("This is ")
    pg.get_by_role("button", name="Bold (Ctrl+B)").click(); pg.keyboard.type("bold")
    pg.get_by_role("button", name="Bold (Ctrl+B)").click(); pg.keyboard.type(" and ")
    pg.keyboard.press("Control+i"); pg.keyboard.type("italic"); pg.keyboard.press("Control+i")
    pg.keyboard.type(" and "); pg.keyboard.press("Control+u"); pg.keyboard.type("underlined"); pg.keyboard.press("Control+u")
    pg.keyboard.press("Enter"); pg.get_by_role("button", name="Bulleted list").click()
    pg.keyboard.type("Ship editor"); pg.keyboard.press("Enter"); pg.keyboard.type("Ship sharing")
    expect(pg.get_by_text("Saved at")).to_be_visible(timeout=5000)
    pg.screenshot(path=f"{out}/03-editor.png")
    pg.reload()
    expect(pg.locator(".tiptap h1")).to_have_text("Launch Plan")
    expect(pg.locator(".tiptap strong")).to_have_text("bold")
    expect(pg.locator(".tiptap em")).to_have_text("italic")
    expect(pg.locator(".tiptap u")).to_have_text("underlined")
    expect(pg.locator(".tiptap ul li")).to_have_count(2)
    expect(pg.get_by_label("Document title")).to_have_value("Launch Plan")
    print("persist after reload: OK")
    # share
    pg.get_by_role("button", name="Share").click()
    pg.get_by_label("User to share with").select_option("carol@ajaia.test")
    pg.get_by_label("Access level").select_option("viewer")
    pg.get_by_role("dialog").get_by_role("button", name="Share").click()
    expect(pg.get_by_role("dialog").get_by_text("Carol Viewer")).to_be_visible()
    pg.screenshot(path=f"{out}/04-share-dialog.png")
    pg.get_by_role("button", name="Done").click()
    # insert file into existing doc
    with pg.expect_file_chooser() as fc: pg.get_by_role("button", name="Insert content from a .txt, .md or .docx file").click()
    fc.value.set_files(os.path.join(HERE,"sprint-notes.md"))
    expect(pg.get_by_text("Inserted content from sprint-notes.md")).to_be_visible()
    expect(pg.locator(".tiptap ol li")).to_have_count(2)
    print("insert file: OK")
    # upload as new doc
    pg.goto(B)
    pg.get_by_test_id("upload-input").set_input_files(os.path.join(HERE,"sprint-notes.md"))
    pg.wait_for_url("**/d/**")
    expect(pg.get_by_label("Document title")).to_have_value("sprint-notes")
    expect(pg.locator(".tiptap h1")).to_have_text("Imported Notes")
    print("upload new doc: OK")
    # bad upload
    pg.goto(B)
    pg.get_by_test_id("upload-input").set_input_files(files=[{"name":"x.pdf","mimeType":"application/pdf","buffer":b"%PDF"}])
    expect(pg.get_by_role("alert")).to_contain_text("Unsupported file type")
    print("bad upload error: OK")
    # carol view-only
    pg.get_by_role("button", name="Log out").click()
    pg.get_by_role("button", name="Carol").click(); pg.get_by_role("button", name="Sign in").click()
    expect(pg.get_by_role("heading", name="Shared with me")).to_be_visible()
    shared=pg.locator(".doc-section").filter(has_text="Shared with me")
    expect(shared.get_by_text("Launch Plan")).to_be_visible()
    pg.screenshot(path=f"{out}/05-carol-shared-list.png")
    shared.get_by_text("Launch Plan").click()
    expect(pg.get_by_text("You have view-only access")).to_be_visible()
    assert pg.locator(".tiptap").get_attribute("contenteditable")=="false"
    pg.screenshot(path=f"{out}/06-carol-view-only.png")
    print("viewer read-only: OK")
    # carol cannot see alice's unshared doc
    pg.goto(B+"/d/00000000-0000-0000-0000-000000000000")
    expect(pg.get_by_text("Document not found")).to_be_visible()
    # bob edits welcome doc
    pg.goto(B); pg.get_by_role("button", name="Log out").click()
    pg.get_by_role("button", name="Bob").click(); pg.get_by_role("button", name="Sign in").click()
    pg.get_by_text("Welcome to Ajaia Docs").click()
    expect(pg.locator(".badge.editor")).to_be_visible()
    pg.locator(".tiptap").click(); pg.keyboard.press("Control+End"); pg.keyboard.type(" Bob edit")
    expect(pg.get_by_text("Saved at")).to_be_visible(timeout=5000)
    print("editor can edit: OK")
    print("console errors:", errs)
    br.close()
