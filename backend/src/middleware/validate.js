// validate({ body, query, params }) with zod schemas. Parsed (and trimmed/coerced) values replace the originals.
module.exports = (schemas) => (req, res, next) => {
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part]);
    if (!result.success) return next(result.error);
    req[part] = result.data;
  }
  next();
};