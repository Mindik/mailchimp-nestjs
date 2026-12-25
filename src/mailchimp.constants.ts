export const MAILCHIMP_TOKEN = Symbol('MAILCHIMP_TOKEN');

export function getMailchimpToken(name?: string): symbol {
  if (name === undefined) {
    return MAILCHIMP_TOKEN;
  }
  if (typeof name !== 'string' || !name || name !== name.trim()) {
    throw new Error(
      'MailchimpModule: name must be a non-empty string without surrounding whitespace.',
    );
  }

  return Symbol.for(`@mindik/mailchimp-nestjs:${name}`);
}
