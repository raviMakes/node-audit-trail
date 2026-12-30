import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AuditLogger } from '../audit-logger.js';
import { runWithAuditContext } from '../context.js';
import type { AuditActor, AuditCompliance, AuditOutcome } from '../types.js';

export interface HttpRequestLike extends IncomingMessage {
  ip?: string;
  user?: { id?: string; email?: string; name?: string; roles?: string[] };
  originalUrl?: string;
}

export interface HttpAuditMiddlewareOptions {
  logger: AuditLogger;
  /** Resolve actor from incoming request. Defaults to req.user or anonymous with IP/userAgent. */
  getActor?: (req: HttpRequestLike) => AuditActor;
  /** Skip logging for matching requests (e.g. health checks). */
  ignore?: (req: HttpRequestLike) => boolean;
  /** Compliance metadata attached to HTTP audit events. */
  compliance?: AuditCompliance;
  /** Header name used for correlation ID propagation. Defaults to 'x-request-id'. */
  correlationHeader?: string;
}

function defaultGetActor(req: HttpRequestLike): AuditActor {
  const ip =
    req.ip ??
    (typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
      : undefined) ??
    req.socket?.remoteAddress;
  const userAgent =
    typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;

  if (req.user?.id) {
    return {
      id: req.user.id,
      type: 'user',
      name: req.user.name,
      email: req.user.email,
      roles: req.user.roles,
      ip,
      userAgent,
    };
  }

  return {
    id: ip ? `anonymous:${ip}` : 'anonymous',
    type: 'user',
    ip,
    userAgent,
  };
}

function statusToOutcome(statusCode: number): AuditOutcome {
  if (statusCode === 401 || statusCode === 403) return 'denied';
  if (statusCode >= 400) return 'failure';
  return 'success';
}

/**
 * Framework-agnostic HTTP / Express / Connect middleware that:
 * 1. Establishes an AsyncLocalStorage AuditContext for downstream service logs.
 * 2. Records an HTTP audit event when the response finishes.
 */
export function createHttpAuditMiddleware(options: HttpAuditMiddlewareOptions) {
  const headerName = (options.correlationHeader ?? 'x-request-id').toLowerCase();
  const getActor = options.getActor ?? defaultGetActor;

  return function auditMiddleware(
    req: HttpRequestLike,
    res: ServerResponse,
    next: (err?: unknown) => void,
  ): void {
    if (options.ignore?.(req)) {
      next();
      return;
    }

    const headerVal = req.headers[headerName];
    const correlationId =
      typeof headerVal === 'string' && headerVal.trim().length > 0
        ? headerVal.trim()
        : randomUUID();

    res.setHeader(headerName, correlationId);

    const actor = getActor(req);
    const start = Date.now();
    const path = req.originalUrl ?? req.url ?? '/';
    const method = req.method ?? 'GET';

    runWithAuditContext(
      {
        correlationId,
        actor,
        compliance: options.compliance,
      },
      () => {
        res.on('finish', () => {
          const durationMs = Date.now() - start;
          void options.logger.log({
            category: 'user_activity',
            action: `http.${method.toLowerCase()}`,
            outcome: statusToOutcome(res.statusCode),
            actor,
            correlationId,
            compliance: options.compliance,
            target: {
              type: 'http_endpoint',
              id: path,
            },
            metadata: {
              method,
              path,
              statusCode: res.statusCode,
              durationMs,
            },
          });
        });

        next();
      },
    );
  };
}
