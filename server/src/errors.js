/** An answer for the client: an HTTP status and a short code the page turns into a sentence. */
export const fail = (status, code) => Object.assign(new Error(code), { statusCode: status, code, expected: true });
