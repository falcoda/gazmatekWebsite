import type { OrganizationResponse } from "@src/controllers/organization/types";
import { HTTP_STATUS } from "@src/helpers/error/constants";
import { UnauthorizedError } from "@src/helpers/error/errors";
import type { ValidatedRequest } from "@src/helpers/validation";
import type OrganizationService from "@src/services/organization/organizationService";
import type { NextFunction, Response } from "express";

/**
 * Reference org-scoped controller. The route runs `requireMembership(pool)`
 * before these handlers, so `req.membership` is guaranteed to hold the verified
 * tenant context — the controller never re-resolves the tenant itself.
 */
export class OrganizationCRUD {
  constructor(private organizationService: OrganizationService) {}

  async getById(
    req: ValidatedRequest,
    res: Response<OrganizationResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const { membership } = req;

      // Defensive: requireMembership always sets this on a guarded route.
      if (!membership) {
        throw new UnauthorizedError();
      }

      const organization = await this.organizationService.getById(
        membership.organizationId,
      );

      res.status(HTTP_STATUS.OK).json({ organization, membership });
    } catch (error) {
      next(error);
    }
  }
}

export default OrganizationCRUD;
