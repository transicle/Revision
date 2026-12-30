import { createServer } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { controllerPath } from "@mercuryworkshop/scramjet-controller/path";
import { server as wisp } from "@mercuryworkshop/wisp-js/server";
import { PUBLIC_DIR } from "../config/paths.js";

const require = createRequire(import.meta.url);
const libcurlDistPath = path.dirname(
  require.resolve("@mercuryworkshop/libcurl-transport")
);

export function createRevisionApp() {
  wisp.options.allow_loopback_ips = true;
  wisp.options.allow_private_ips = true;

  const fastify = Fastify({
    serverFactory: (handler) =>
      createServer()
        .on("request", (req, res) => {
          res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
          res.setHeader("Cross-Origin-Embedder-Policy", "credentialless");
          handler(req, res);
        })
        .on("upgrade", (req, socket, head) => {
          wisp.routeRequest(req, socket, head);
        }),
  });

  fastify.register(fastifyStatic, {
    root: PUBLIC_DIR,
    decorateReply: false,
  });

  fastify.register(fastifyStatic, {
    root: scramjetPath,
    prefix: "/scramjet/",
    decorateReply: false,
  });

  fastify.register(fastifyStatic, {
    root: controllerPath,
    prefix: "/controller/",
    decorateReply: false,
  });

  fastify.register(fastifyStatic, {
    root: libcurlDistPath,
    prefix: "/libcurl/",
    decorateReply: false,
  });

  fastify.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith("/~/sj/")) {
      console.error(`PAGE PUNCHED THROUGH SW - ${request.url}`);
      reply.code(593).send("punch through");
      return;
    }

    reply.code(404).send("Not Found");
  });

  return fastify;
}
