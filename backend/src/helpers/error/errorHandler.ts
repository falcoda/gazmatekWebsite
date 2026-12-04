import {
  BODY_PARSER_ERROR_TYPES,
  ERROR_MESSAGES,
  HTTP_STATUS,
} from "@src/helpers/error/constants";
import { AppError } from "@src/helpers/error/errors";
import { logger } from "@src/helpers/logger";
import type { Request, Response } from "express";

export const ErrorHandler = {
  handle(error: Error, req: Request, res: Response): void {
    if (error instanceof AppError) {
      // Server-side faults (DatabaseError, ServiceUnavailableError, …) are sent
      // to the client with a generic message but MUST leave a server-side trace,
      // otherwise a 5xx is completely invisible in the logs.
      if (error.statusCode >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
        logger.error(error.message, {
          status_code: error.statusCode,
          request_id: req.requestId,
        });
      }

      res.status(error.statusCode).json({
        message: error.message,
        details: error.details,
        requestId: req.requestId,
      });
      return;
    }

    // Translate body-parser / Express built-in errors into the right 4xx before
    // falling back to a generic 500 (e.g. an oversized upload is a client error,
    // not a server fault).
    const parserError = error as {
      type?: string;
      status?: number;
      statusCode?: number;
    };

    if (parserError.type === BODY_PARSER_ERROR_TYPES.TOO_LARGE) {
      res.status(HTTP_STATUS.PAYLOAD_TOO_LARGE).json({
        message: ERROR_MESSAGES.PAYLOAD_TOO_LARGE,
        requestId: req.requestId,
      });
      return;
    }

    const status = parserError.status ?? parserError.statusCode;

    if (
      parserError.type === BODY_PARSER_ERROR_TYPES.PARSE_FAILED ||
      (error instanceof SyntaxError && status === HTTP_STATUS.BAD_REQUEST)
    ) {
      res.status(HTTP_STATUS.BAD_REQUEST).json({
        message: ERROR_MESSAGES.MALFORMED_REQUEST_BODY,
        requestId: req.requestId,
      });
      return;
    }

    logger.error(ERROR_MESSAGES.UNHANDLED_ERROR, {
      error: error.message,
      stack: error.stack,
      request_id: req.requestId,
    });

    res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
      message: ERROR_MESSAGES.INTERNAL_SERVER_ERROR,
      requestId: req.requestId,
    });
  },
};
