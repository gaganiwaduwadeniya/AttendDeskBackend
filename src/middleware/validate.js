import { AppError } from '../utils/AppError.js';

export function validate(schema) {
  return (req, _res, next) => {
    const validated = {};
    const errors = [];

    for (const part of ['body', 'params', 'query']) {
      if (!schema[part]) continue;

      const result = schema[part].safeParse(req[part] ?? {});
      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({
            field: issue.path.length > 0 ? issue.path.join('.') : part,
            message: issue.message,
          });
        }
      } else {
        validated[part] = result.data;
      }
    }

    if (errors.length > 0) {
      return next(new AppError(400, 'Validation failed.', errors));
    }

    // Store parsed data on req.validated because Express 5 makes req.query read-only
    req.validated = validated;
    return next();
  };
}
