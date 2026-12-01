import { Hono } from "hono";
import { apiRouter } from "./api/router";
import homepage from "./public/index.html";

const app = new Hono();

app.route("/", apiRouter);

const server = Bun.serve({
  idleTimeout: 255,
  routes: {
    "/": homepage,
  },
  fetch: app.fetch,
});

console.log(`Servidor + React corriendo en ${server.url}`);
