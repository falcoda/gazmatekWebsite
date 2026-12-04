import { HTTP_STATUS } from "@src/helpers/error/constants";
import type { ValidatedRequest } from "@src/helpers/validation";
import { validated } from "@src/helpers/validation";
import type { ContactBody, ContactResponse } from "@src/schemas/contact";
import ContactService from "@src/services/contact/contactService";
import type { NextFunction, Response } from "express";

export class ContactController {
  constructor(private contactService: ContactService = new ContactService()) {}

  submit = validated<ContactBody, unknown, unknown, ContactResponse>(
    async (
      req: ValidatedRequest<ContactBody>,
      res: Response<ContactResponse>,
      next: NextFunction,
    ): Promise<void> => {
      try {
        await this.contactService.submit(req.body);
        res.status(HTTP_STATUS.OK).json({ ok: true });
      } catch (error) {
        next(error);
      }
    },
  );
}
