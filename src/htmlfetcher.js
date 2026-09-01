import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const MISSING_SELENIUM =
  "HTMLFetcher needs the optional peer dependency 'selenium-webdriver'.\n" +
  "Install it with: npm install selenium-webdriver";

function loadSelenium() {
  try {
    return {
      webdriver: require("selenium-webdriver"),
      firefox: require("selenium-webdriver/firefox"),
    };
  } catch (cause) {
    throw new Error(MISSING_SELENIUM, { cause });
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Port of the `htmlfetcher` package.
 *
 * Selenium's JS bindings are promise-based, so `get`/`close` are async here
 * while the Python originals are blocking. `Api.fetch` awaits them either way.
 *
 * The Python version configures preferences through the now-removed
 * `FirefoxProfile`; Selenium 4 moved those onto `Options`, which is what this
 * uses.
 */
export class HTMLFetcher {
  constructor(browser, { logPath = "/tmp/geckodriver.log" } = {}) {
    this.browser = browser;
    this.logPath = logPath;
    this._driver = null;
  }

  driver() {
    if (this._driver === null) {
      this._driver = this._build();
    }
    return this._driver;
  }

  async _build() {
    const { webdriver, firefox } = loadSelenium();

    const options = new firefox.Options()
      .addArguments("-headless")
      .setPreference("permissions.default.stylesheet", 2)
      .setPreference("permissions.default.image", 2)
      .setPreference("dom.ipc.plugins.enabled.libflashplayer.so", "false");

    const service = new firefox.ServiceBuilder(this.browser);
    const log = fs.openSync(this.logPath, "a");
    service.setStdio(["ignore", log, log]);

    const driver = await new webdriver.Builder()
      .forBrowser("firefox")
      .setFirefoxOptions(options)
      .setFirefoxService(service)
      .build();

    await driver.manage().setTimeouts({ pageLoad: 10_000 });
    return driver;
  }

  /** `wait` is in seconds, matching `time.sleep(wait)` in the original. */
  async get(url, wait = 0) {
    const driver = await this.driver();
    await driver.manage().deleteAllCookies();
    await driver.get(url);
    if (wait) await sleep(wait * 1000);
    return driver.getPageSource();
  }

  async close() {
    if (this._driver === null) return;
    const driver = await this._driver;
    await driver.close();
  }
}
