import { Types } from 'mongoose';

// Ported from src/lib/auth/scope.ts — multi-tenant query scoping helpers.
export function isValidObjectId(id: string): boolean {
  if (!Types.ObjectId.isValid(id)) return false;
  return String(new Types.ObjectId(id)) === id;
}

export function companyScope(companyId: string) {
  return { companyId };
}

export function companyResourceFilter(companyId: string, resourceId: string) {
  if (!isValidObjectId(resourceId)) return null;
  return { _id: resourceId, companyId };
}