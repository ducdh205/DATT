import type { RequestHandler } from 'express';
import multer from 'multer';
import { HttpError } from '../utils/http-error';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_FILES_PER_UPLOAD = 10;

const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: MAX_FILES_PER_UPLOAD },
}).array('files', MAX_FILES_PER_UPLOAD);

const MULTER_ERRORS: Record<string, [string, string]> = {
  LIMIT_FILE_SIZE: ['IMAGE_TOO_LARGE', 'Ảnh tối đa 5 MB'],
  LIMIT_FILE_COUNT: ['TOO_MANY_FILES', `Mỗi lần tải tối đa ${MAX_FILES_PER_UPLOAD} ảnh`],
  LIMIT_UNEXPECTED_FILE: ['TOO_MANY_FILES', `Mỗi lần tải tối đa ${MAX_FILES_PER_UPLOAD} ảnh (trường "files")`],
};

/** multipart/form-data with up to 10 images under "files", kept in memory; multer errors become 400s. */
export const imageUpload: RequestHandler = (req, res, next) => {
  parser(req, res, (err: unknown) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      const [code, message] = MULTER_ERRORS[err.code] ?? ['INVALID_UPLOAD', 'Tải ảnh không hợp lệ'];
      return next(new HttpError(400, code, message));
    }
    next(err);
  });
};
