import {
  RESERVED_EMAIL_DOMAINS,
  RESERVED_EMAIL_TLDS,
} from "@src/helpers/constants";

const reservedDomains = new Set<string>(RESERVED_EMAIL_DOMAINS);
const reservedTlds = new Set<string>(RESERVED_EMAIL_TLDS);

const domainOf = (address: string): string | null => {
  const at = address.lastIndexOf("@");
  if (at === -1) {
    return null;
  }
  return address
    .slice(at + 1)
    .trim()
    .toLowerCase();
};

/**
 * True when the address points at an RFC 2606 / RFC 6761 reserved domain that
 * is guaranteed to bounce (example.com, *.test, *.invalid, …). These exist only
 * for documentation and testing; delivering to them inflates the bounce rate
 * and gets the sending domain blocklisted, so the mailer must skip them.
 */
export const isReservedEmailDomain = (address: string): boolean => {
  const domain = domainOf(address);
  if (!domain) {
    return false;
  }

  if (reservedDomains.has(domain)) {
    return true;
  }

  // Subdomains of a reserved domain bounce too (e.g. mx.example.com).
  for (const reserved of reservedDomains) {
    if (domain.endsWith(`.${reserved}`)) {
      return true;
    }
  }

  const tld = domain.slice(domain.lastIndexOf(".") + 1);
  return reservedTlds.has(tld);
};

/**
 * Splits a possibly comma-separated recipient list into the deliverable
 * addresses and the reserved ones that must be skipped before delivery.
 */
export const partitionDeliverableRecipients = (
  to: string,
): { deliverable: string[]; skipped: string[] } => {
  const deliverable: string[] = [];
  const skipped: string[] = [];

  for (const raw of to.split(",")) {
    const address = raw.trim();
    if (!address) {
      continue;
    }
    if (isReservedEmailDomain(address)) {
      skipped.push(address);
    } else {
      deliverable.push(address);
    }
  }

  return { deliverable, skipped };
};
