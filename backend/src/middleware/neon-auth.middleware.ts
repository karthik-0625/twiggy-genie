
import type { NextFunction, Request, Response } from "express";
import {
  createRemoteJWKSet,
  jwtVerify,
  type JWTPayload,
} from "jose";

const NEON_AUTH_URL =
  "https://ep-flat-dream-bnwmtnfy.neonauth.c-10.us-east-2.aws.neon.tech/neondb/auth";
  const NEON_AUTH_ISSUER =
  "https://ep-flat-dream-bnwmtnfy.neonauth.c-10.us-east-2.aws.neon.tech";

const JWKS_URL = new URL(
  `${NEON_AUTH_URL}/.well-known/jwks.json`
);

const JWKS = createRemoteJWKSet(JWKS_URL);

export interface NeonAuthPayload extends JWTPayload {
  sub: string;
  email?: string;
  name?: string;
}

declare global {
  namespace Express {
    interface Request {
      neonAuth?: NeonAuthPayload;
    }
  }
}

export async function requireNeonAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authorization = req.header("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "Authentication required. Please sign in.",
    });
    return;
  }

  const token = authorization.slice("Bearer ".length).trim();

  if (!token) {
    res.status(401).json({
      success: false,
      message: "Missing authentication token.",
    });
    return;
  }

  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: NEON_AUTH_ISSUER,
    });

    if (typeof payload.sub !== "string" || !payload.sub) {
      res.status(401).json({
        success: false,
        message: "Invalid authentication identity.",
      });
      return;
    }

    req.neonAuth = payload as NeonAuthPayload;
    next();
  } catch (error) {
    console.error("Neon JWT verification failed:", error);

    res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token. Please sign in again.",
    });
  }
}
