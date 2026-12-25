const statuses = [
  'sent',
  'queued',
  'scheduled',
  'rejected',
  'invalid',
] as const;

/** A request can succeed even when individual recipients are rejected. */
export interface MailchimpRecipient {
  email: string;
  status: (typeof statuses)[number];
  _id?: string;
  reject_reason?: string | null;
  queued_reason?: string | null;
}

export class MailchimpSendError extends Error {
  override readonly name = 'MailchimpSendError';

  constructor(readonly status?: number) {
    super('Mailchimp send failed.');
  }
}

// Axios errors may include the API key in both the request body and config.
function requestError(error: unknown): MailchimpSendError {
  const failure = error as {
    response?: { status?: number };
    status?: number;
  } | null;
  try {
    const status = failure?.response?.status ?? failure?.status;
    if (
      typeof status === 'number' &&
      Number.isInteger(status) &&
      status >= 400 &&
      status < 600
    ) {
      return new MailchimpSendError(status);
    }
  } catch {
    // Accessors on a thrown object can themselves throw with request details.
  }

  return new MailchimpSendError();
}

function recipient(
  row: Partial<MailchimpRecipient> | null,
): MailchimpRecipient {
  if (
    typeof row?.email !== 'string' ||
    !row.status ||
    !statuses.includes(row.status)
  ) {
    throw new MailchimpSendError();
  }

  const result: MailchimpRecipient = { email: row.email, status: row.status };
  if (typeof row._id === 'string') result._id = row._id;
  if (typeof row.reject_reason === 'string' || row.reject_reason === null) {
    result.reject_reason = row.reject_reason;
  }
  if (typeof row.queued_reason === 'string' || row.queued_reason === null) {
    result.queued_reason = row.queued_reason;
  }
  return result;
}

async function send(
  request: () => Promise<object>,
): Promise<MailchimpRecipient[]> {
  let response: object;
  try {
    response = await request();
    if (Array.isArray(response) && response.length > 0) {
      return response.map(recipient);
    }
  } catch (error) {
    throw requestError(error);
  }

  // The SDK resolves with an Axios error on HTTP and network failures.
  throw requestError(response);
}

/** Send once. The SDK writes the key onto the top-level request object. */
export function sendMailchimp<Body extends object>(
  client: { messages: { send: (body: Body) => Promise<object> } },
  body: NoInfer<Body>,
): Promise<MailchimpRecipient[]> {
  return send(() => client.messages.send({ ...body, outputFormat: 'json' }));
}

/** Send a stored template with the same per-recipient handling as sendMailchimp. */
export function sendMailchimpTemplate<Body extends object>(
  client: { messages: { sendTemplate: (body: Body) => Promise<object> } },
  body: NoInfer<Body>,
): Promise<MailchimpRecipient[]> {
  return send(() =>
    client.messages.sendTemplate({ ...body, outputFormat: 'json' }),
  );
}
