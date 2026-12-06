/** Turns the database's fake-only constraint errors into plain words. */
export function friendlyResumeError(message: string) {
  if (message.includes('resumes_no_real_emails')) return 'That text has a real-looking email. Only example.com addresses are allowed.';
  if (message.includes('resumes_no_real_phones')) return 'That text has a real-looking phone number. Use 555 numbers, like (602) 555-0123.';
  if (message.includes('resumes_must_be_fictional')) return 'Only made-up people are allowed.';
  return message;
}
