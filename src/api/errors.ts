import type { ApiErrorBody } from './types';

/** Error thrown for every non-2xx response. `message` is safe to show to users. */
export class ApiError extends Error {
  status: number;
  code: string;
  fieldErrors: Record<string, string>;

  constructor(status: number, body: Partial<ApiErrorBody>) {
    super(body.message || 'Something went wrong. Please try again.');
    this.status = status;
    this.code = body.code || 'UNKNOWN';
    this.fieldErrors = Object.fromEntries((body.errors ?? []).map((e) => [e.field, e.message]));
  }
}
