// Random Vibz Backend - Zod Validation Compiler & Unified Error Handler
import { FastifyInstance, FastifyError } from 'fastify';
import { ZodError, ZodTypeAny } from 'zod';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

function isZodSchema(schema: unknown): schema is ZodTypeAny {
  return Boolean(
    schema &&
      typeof schema === 'object' &&
      typeof (schema as ZodTypeAny).safeParse === 'function'
  );
}

/**
 * Registers a native Zod validator compiler and centralized error formatter
 * across all Fastify routes without requiring external wrapper plugins.
 */
export function registerZodCompiler(app: FastifyInstance) {
  app.setValidatorCompiler(({ schema }) => {
    return (data: unknown) => {
      if (!isZodSchema(schema)) {
        return { value: data };
      }

      const result = schema.safeParse(data);
      if (result.success) {
        return { value: result.data };
      }

      return { error: result.error };
    };
  });

  app.setErrorHandler((error: FastifyError | ZodError, request, reply) => {
    if (error instanceof ZodError) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: error.flatten().fieldErrors,
        },
      });
    }

    const statusCode =
      typeof (error as FastifyError).statusCode === 'number' &&
      (error as FastifyError).statusCode! >= 400
        ? (error as FastifyError).statusCode!
        : 500;

    if (statusCode >= 500) {
      logger.error(
        {
          err: error,
          method: request.method,
          url: request.url,
          reqId: request.id,
        },
        'Unhandled request error'
      );
    }

    return reply.status(statusCode).send({
      success: false,
      error: {
        code: statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : error.code || 'REQUEST_ERROR',
        message:
          statusCode >= 500 && config.NODE_ENV === 'production'
            ? 'An unexpected internal error occurred'
            : error.message || 'Request failed',
      },
    });
  });
}
