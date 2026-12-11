import { Types } from 'mongoose';
import { z } from 'zod';

export function isValidObjectId(value: string): boolean {
  return Types.ObjectId.isValid(value) && new Types.ObjectId(value).toString() === value;
}

export const objectIdSchema = z
  .string({ required_error: 'ID is required' })
  .trim()
  .refine(isValidObjectId, 'Invalid MongoDB ObjectId');

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

export const isoDateSchema = z
  .string()
  .trim()
  .refine(isValidISODate, 'Date must be a valid YYYY-MM-DD date');

export const optionalIsoDateSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || isValidISODate(v), 'Date must be empty or a valid YYYY-MM-DD date');
