import os
import subprocess
import sys
import time
from playwright.sync_api import sync_playwright

PORT = 4179
URL = f"http://127.0.0.1:{PORT}/"
SHOT_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/a45c46c9-6ad6-488b-8d55-0f050cc9b659/scratch/e2e_shots"
os.makedirs(SHOT_DIR, exist_ok=True)

server = subprocess.Popen(
    ["node", "scripts/offline-preview-server.mjs"],
    cwd="/home/antigravity/rackou",
    env={**os.environ, "PORT": str(PORT)},
    stdout=subprocess.PIPE,
    stderr=subprocess.PIPE,
)

try:
    time.sleep(1.2)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=["--disable-dev-shm-usage", "--no-sandbox"])
        context = browser.new_context(
            viewport={"width": 390, "height": 844},
            has_touch=True,
            is_mobile=True,
            accept_downloads=True,
        )
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda err: errors.append(f"PAGEERROR: {err}"))
        page.on("console", lambda msg: errors.append(f"CONSOLE_ERR: {msg.text}") if msg.type == "error" else None)

        print("1. Loading Splash Screen...")
        page.goto(URL, wait_until="networkidle")
        page.get_by_test_id("splash-screen").wait_for(state="visible", timeout=5000)
        page.screenshot(path=f"{SHOT_DIR}/01_splash.png")

        print("2. Skipping to Title Screen...")
        page.get_by_test_id("splash-skip-btn").tap()
        page.get_by_test_id("title-screen").wait_for(state="visible", timeout=5000)
        page.screenshot(path=f"{SHOT_DIR}/02_title.png")

        # Check horizontal overflow on mobile 390px
        overflow = page.evaluate("document.documentElement.scrollWidth > window.innerWidth")
        assert not overflow, "Horizontal overflow detected on Title Screen!"

        print("3. Checking Settings, PT-BR/EN-US & Legal Modals...")
        page.get_by_test_id("title-settings-btn").tap()
        page.get_by_test_id("settings-modal").wait_for(state="visible")
        assert "support@wlansight.com" in page.get_by_test_id("settings-modal").inner_text()
        assert "v1.0.0" in page.get_by_test_id("settings-modal").inner_text()

        page.get_by_test_id("settings-tos-btn").tap()
        page.get_by_test_id("legal-modal").wait_for(state="visible")
        page.get_by_test_id("legal-modal-close").tap()

        page.get_by_test_id("settings-lang-en").tap()
        assert "SETTINGS" in page.get_by_test_id("settings-modal").inner_text()
        page.get_by_test_id("settings-lang-pt").tap()
        page.get_by_test_id("settings-modal").get_by_role("button", name="Fechar").tap()

        print("4. Entering Season Map & Starting M1...")
        page.get_by_test_id("title-play-btn").tap()
        page.get_by_test_id("season-map").wait_for(state="visible")
        page.screenshot(path=f"{SHOT_DIR}/03_season_map.png")

        page.get_by_test_id("mission-node-M1").tap()
        page.get_by_test_id("briefing-screen").wait_for(state="visible")
        page.get_by_test_id("mode-card-padrao").tap()
        page.get_by_test_id("briefing-start-btn").tap()
        page.get_by_test_id("rack-workspace").wait_for(state="visible")

        print("5. Assembling M1 via Auto-Install Slot -> Shop...")
        def install_at(u, part_id):
            page.get_by_test_id(f"rack-slot-A-U{u}").tap()
            page.get_by_test_id("shop-drawer").wait_for(state="visible")
            page.get_by_test_id(f"shop-buy-{part_id}").tap()
            page.get_by_test_id("shop-drawer").wait_for(state="hidden")

        install_at(6, "MODEM_ISP")
        install_at(5, "ROUTER_SOHO")
        install_at(4, "SWITCH_1G")
        install_at(3, "PATCH_1U")
        install_at(2, "GUIDE_1U")
        install_at(1, "PDU_1500")

        print("6. Patching Front Network & Rear Power...")
        # Modem -> Router WAN
        page.get_by_test_id("rack-slot-A-U6").locator('[data-port="lan1"]').tap()
        page.get_by_test_id("rack-slot-A-U5").locator('[data-port="wan"]').tap()
        # Router LAN1 -> Switch UP1
        page.get_by_test_id("rack-slot-A-U5").locator('[data-port="lan1"]').tap()
        page.get_by_test_id("rack-slot-A-U4").locator('[data-port="up1"]').tap()
        # Switch P1 -> Patch P1
        page.get_by_test_id("rack-slot-A-U4").locator('[data-port="p1"]').tap()
        page.get_by_test_id("rack-slot-A-U3").locator('[data-port="p1"]').tap()

        page.screenshot(path=f"{SHOT_DIR}/04_rack_front_wired.png")

        # Rear power
        page.get_by_test_id("layer-tab-energia").tap()
        for idx, u in enumerate([6, 5, 4], start=1):
            page.get_by_test_id("rack-slot-A-U1").locator(f'[data-port="t{idx}"]').tap()
            page.get_by_test_id(f"rack-slot-A-U{u}").locator('[data-port="psuA"]').tap()

        # Check PWR button became PRONTO!
        pwr_state = page.get_by_test_id("pwr-button").get_attribute("data-pwr-state")
        assert pwr_state == "PRONTO", f"Expected PWR=PRONTO, got {pwr_state}"

        print("7. Running PWR Stress Test & Auditing 5/5 Golden Bolts...")
        page.get_by_test_id("pwr-button").tap()
        page.get_by_test_id("contract-audit").wait_for(state="visible", timeout=10000)
        time.sleep(2.7)
        bolts_text = page.get_by_test_id("golden-bolts-count").inner_text()
        grade_text = page.get_by_test_id("audit-grade").inner_text().strip()
        print(f"   Audit result: {bolts_text} | Grade: {grade_text}")
        assert "5/5" in bolts_text, f"Expected 5/5 bolts, got {bolts_text}"
        assert grade_text == "S", f"Expected Grade S, got {grade_text}"
        page.screenshot(path=f"{SHOT_DIR}/05_audit_5_bolts.png")

        page.get_by_test_id("audit-next-mission-btn").tap()
        page.get_by_test_id("briefing-screen").wait_for(state="visible")

        print("8. Testing Vault, Museum & Rack Card PNG Export...")
        page.get_by_role("button", name="Voltar").tap()
        page.get_by_test_id("nav-tab-cofre").tap()
        page.get_by_test_id("vault-screen").wait_for(state="visible")
        page.get_by_test_id("vault-buy-office_decor").tap()

        page.get_by_test_id("nav-tab-museu").tap()
        page.get_by_test_id("museum-screen").wait_for(state="visible")
        page.get_by_test_id("museum-tab-cartao").tap()
        with page.expect_download() as dl_info:
            page.get_by_test_id("rack-card-export-btn").tap()
        dl = dl_info.value
        assert dl.suggested_filename.endswith(".png"), f"Expected .png, got {dl.suggested_filename}"

        print("9. Testing SysAdmin Pro Unlock -> Sandbox Unlock...")
        page.get_by_test_id("nav-tab-missoes").tap()
        page.get_by_role("button", name="PRO", exact=True).tap()
        page.get_by_test_id("pro-store-screen").wait_for(state="visible")
        page.get_by_test_id("iap-buy-rackou_sysadmin_pro").tap()

        assert not errors, f"Runtime errors found: {errors}"
        print("\nALL MOBILE E2E PLAYWRIGHT FLOWS PASSED (0 CONSOLE ERRORS, 0 OVERFLOW)!")
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
