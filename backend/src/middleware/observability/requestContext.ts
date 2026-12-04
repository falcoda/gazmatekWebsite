import { randomUUID } from "node:crypto";

import { config } from "@src/helpers/config";
import type { RequestHandler } from "express";

// Accept a client-supplied request id only when it is a short, safe token;
// otherwise mint our own. This prevents an attacker from injecting arbitrary
// content (which is reflected into the response header, error bodies and logs)
// via the request-id header.
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;

export const requestContextMiddleware: RequestHandler = (req, res, next) => {
  const inbound = req.header(config.observability.requestIdHeader);
  const requestId =
    inbound && REQUEST_ID_PATTERN.test(inbound) ? inbound : randomUUID();

  req.requestId = requestId;
  res.setHeader(config.observability.requestIdHeader, requestId);

  next();
};
