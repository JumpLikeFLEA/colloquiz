/** request_writing_check's refusals (migration 129) as HTTP statuses (WRITE-008). */
export const CHECK_ERROR_STATUS: Record<string, number> = {
  unauthenticated: 401,
  not_allowed: 403,
  not_found: 404,
  not_a_writing_block: 422,
  invalid_body: 422,
  lesson_not_open: 403,
  already_checked: 409,
  daily_cap: 429,
};
