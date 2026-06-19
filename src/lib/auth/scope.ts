import mongoose from 'mongoose';

export function isValidObjectId(id: string): boolean {
  if (!mongoose.Types.ObjectId.isValid(id)) return false;
  return String(new mongoose.Types.ObjectId(id)) === id;
}

export function companyScope(companyId: string) {
  return { companyId };
}

export function companyResourceFilter(companyId: string, resourceId: string) {
  if (!isValidObjectId(resourceId)) return null;
  return { _id: resourceId, companyId };
}
