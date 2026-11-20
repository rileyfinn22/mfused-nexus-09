// Reject missing selections and addresses outside the product's company.
export function selectProofRecipients(selected: unknown, allowed: string[]): string[] {
  if (!Array.isArray(selected) || selected.length === 0 || selected.length > 100) {
    throw new Error("Choose at least one recipient");
  }
  const allowlist = new Set(allowed.map((email) => email.toLowerCase()));
  const result = new Set<string>();
  for (const value of selected) {
    if (typeof value !== "string" || !allowlist.has(value.trim().toLowerCase())) {
      throw new Error("Select only recipients from this company");
    }
    result.add(value.trim().toLowerCase());
  }
  return [...result];
}