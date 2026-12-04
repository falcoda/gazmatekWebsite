// Deterministic refresh tokens
jest.mock("crypto", () => ({
  ...jest.requireActual("crypto"),
  randomBytes: jest.fn(() => Buffer.from("b".repeat(48))),
}));

import { config } from "@src/helpers/config";
import { hashToken } from "@src/helpers/crypto";
import { UnauthorizedError } from "@src/helpers/error/errors";
import type { RefreshTokenStore } from "@src/services/auth/tokenService";
import {
  signAccessToken,
  TokenService,
  verifyAccessToken,
} from "@src/services/auth/tokenService";
import jwt from "jsonwebtoken";

const makeStore = (): jest.Mocked<RefreshTokenStore> => ({
  persist: jest.fn().mockResolvedValue(undefined),
  find: jest.fn().mockResolvedValue(null),
  markUsed: jest.fn().mockResolvedValue({ familyId: "fam-1" }),
  revokeFamily: jest.fn().mockResolvedValue(undefined),
  delete: jest.fn().mockResolvedValue(true),
  deleteAllForSubject: jest.fn().mockResolvedValue(undefined),
});

// A valid, still-unused stored token (the happy-path rotation input).
const activeStored = {
  subjectId: "7",
  claims: { subject: "user@example.com", scope: "user" },
  familyId: "fam-1",
  usedAt: null,
};

const refreshToken = Buffer.from("b".repeat(48)).toString("hex");

describe("signAccessToken / verifyAccessToken", () => {
  it("round-trips the subject and scope", () => {
    const token = signAccessToken({
      subject: "user@example.com",
      scope: "user",
    });

    expect(verifyAccessToken(token)).toEqual({
      subject: "user@example.com",
      scope: "user",
    });
  });

  it("defaults a legacy token without a scope claim to the user scope", () => {
    const legacy = jwt.sign({ data: "legacy@example.com" }, config.jwt.key);

    expect(verifyAccessToken(legacy)).toEqual({
      subject: "legacy@example.com",
      scope: "user",
    });
  });

  it("throws when the payload has no `data` field", () => {
    const invalid = jwt.sign({ sub: "no-data" }, config.jwt.key);

    expect(() => verifyAccessToken(invalid)).toThrow(UnauthorizedError);
  });
});

describe("TokenService", () => {
  afterEach(() => jest.clearAllMocks());

  it("issues a pair and persists the hashed refresh token", async () => {
    const store = makeStore();
    const service = new TokenService(store);

    const pair = await service.issueTokenPair("1", {
      subject: "user@example.com",
      scope: "user",
    });

    expect(pair.refreshToken).toBe(refreshToken);
    expect(pair.accessToken).toBeDefined();
    expect(store.persist).toHaveBeenCalledWith(
      expect.objectContaining({
        subjectId: "1",
        tokenHash: hashToken(refreshToken),
      }),
      undefined,
    );
  });

  it("rotates a valid refresh token: marks it used and issues a new pair in the same family", async () => {
    const store = makeStore();
    store.find.mockResolvedValue(activeStored);
    store.markUsed.mockResolvedValue({ familyId: "fam-1" });
    const service = new TokenService(store);

    const pair = await service.rotateRefreshToken("raw-token");

    expect(store.find).toHaveBeenCalledWith(hashToken("raw-token"));
    expect(store.markUsed).toHaveBeenCalledWith(hashToken("raw-token"));
    expect(store.persist).toHaveBeenCalledWith(
      expect.objectContaining({ subjectId: "7", familyId: "fam-1" }),
      undefined,
    );
    expect(store.revokeFamily).not.toHaveBeenCalled();
    expect(pair.accessToken).toBeDefined();
  });

  it("throws and does not mark/revoke when the refresh token is unknown", async () => {
    const store = makeStore();
    store.find.mockResolvedValue(null);
    const service = new TokenService(store);

    await expect(service.rotateRefreshToken("bad")).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
    expect(store.markUsed).not.toHaveBeenCalled();
    expect(store.revokeFamily).not.toHaveBeenCalled();
  });

  it("detects reuse of an already-rotated token: revokes the family and rejects", async () => {
    const store = makeStore();
    store.find.mockResolvedValue({ ...activeStored, usedAt: new Date() });
    const service = new TokenService(store);

    await expect(service.rotateRefreshToken("replayed")).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
    expect(store.revokeFamily).toHaveBeenCalledWith("fam-1");
    expect(store.markUsed).not.toHaveBeenCalled();
    expect(store.persist).not.toHaveBeenCalled();
  });

  it("revokes the family when the rotation race is lost (markUsed returns null)", async () => {
    const store = makeStore();
    store.find.mockResolvedValue(activeStored);
    store.markUsed.mockResolvedValue(null); // lost the race / replay
    const service = new TokenService(store);

    await expect(service.rotateRefreshToken("raw")).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
    expect(store.revokeFamily).toHaveBeenCalledWith("fam-1");
    expect(store.persist).not.toHaveBeenCalled();
  });

  it("revokes a single refresh token by its hash", async () => {
    const store = makeStore();
    const service = new TokenService(store);

    await service.revokeRefreshToken("raw-token");

    expect(store.delete).toHaveBeenCalledWith(hashToken("raw-token"));
  });

  it("revokes every refresh token for a subject, forwarding the executor", async () => {
    const store = makeStore();
    const service = new TokenService(store);
    const executor = {} as never;

    await service.revokeAllForSubject("7", executor);

    expect(store.deleteAllForSubject).toHaveBeenCalledWith("7", executor);
  });
});
