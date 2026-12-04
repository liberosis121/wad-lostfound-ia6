// R2: the one error shape, and the handlers that make every failure use it (R13).

const STATUS = {
  VALIDATION: 400,
  INVALID_JSON: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  TOO_LARGE: 413,
  INTERNAL: 500,
};

// An error that is the client's to know about: it is sent as {"error": {code, message[, fields]}}.
export class ApiError extends Error {
  constructor(code, message, fields) {
    super(message);
    this.code = code;
    this.fields = fields;
  }
}

export const notFound = (message = 'Nothing here.') => new ApiError('NOT_FOUND', message);
export const validation = (fields) => new ApiError('VALIDATION', 'Some fields are not valid.', fields);

export function sendError(res, err) {
  const error = { code: err.code, message: err.message };
  if (err.code === 'VALIDATION') error.fields = err.fields;
  res.status(STATUS[err.code]).json({ error });
}

// Any path no route answered (R13). Express would send an HTML page.
export function unknownPath(req, res, next) {
  next(notFound('No such path.'));
}

// The last middleware. Whatever was thrown or passed to next(err) ends here, as JSON (R13).
// `keyIsValid(req)` says whether the request carries the desk key (R6).
export function errorHandler(keyIsValid) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, next) => {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    if (err instanceof ApiError) {
      sendError(res, err);
    } else if (err.type === 'entity.too.large') {
      // body-parser: a JSON body over its limit.
      sendError(res, new ApiError('TOO_LARGE', 'The request body is too large.'));
    } else if (typeof err.type === 'string' && err.status >= 400 && err.status < 500) {
      // body-parser: malformed JSON, or a body it cannot read.
      sendError(res, new ApiError('INVALID_JSON', 'The request body is not valid JSON.'));
    } else if (err.status === 400 && /^Failed to decode param/.test(err.message)) {
      // A %-escape that is not valid in the path: no item or file can have that name.
      // The key still comes first for the requests that need it (R6).
      const guarded = req.method !== 'GET' && req.method !== 'HEAD' && req.path.toLowerCase().startsWith('/api/items/');
      sendError(res, guarded && !keyIsValid(req) ? new ApiError('UNAUTHORIZED', 'A valid desk key is required.') : notFound());
    } else {
      console.error(err);
      sendError(res, new ApiError('INTERNAL', 'Something went wrong on the server.'));
    }
  };
}
