/**
 * Port of `examples/click/app.py`.
 *
 * A page that fetches a site through `Api.fetch` and embeds it so you can
 * click an element to work out its CSS selector.
 *
 * Flask renders `templates/index.html` through Jinja. Express ships no view
 * engine, and the template has exactly one placeholder, so the substitution is
 * done directly and the template file stays byte-identical to the original.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import express from "express";

import { Api } from "../../src/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const template = fs.readFileSync(path.join(here, "templates/index.html"), "utf-8");

const app = express();

app.use("/static", express.static(path.join(here, "static")));

app.get("/", async (req, res, next) => {
  try {
    const html = await new Api().fetch("https://movie.douban.com/");
    // The function form keeps `$&` and friends in the fetched page literal.
    res.type("html").send(template.replace("{{ html |safe}}", () => html));
  } catch (error) {
    next(error);
  }
});

app.listen(5000, "127.0.0.1", () => {
  process.stdout.write("Serving http://127.0.0.1:5000\n");
});
