const crypto = require('crypto');
const env = require('../config/env');
const ApiError = require('./ApiError');

// Returns what the browser needs to upload straight to Cloudinary. The API secret never leaves the server.
function signUpload(kind, folder) {
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new ApiError(503, 'File uploads are not configured. Add the CLOUDINARY_* values to backend/.env and restart the API.', 'UPLOADS_DISABLED');
  }
  const resourceType = kind === 'image' ? 'image' : 'raw';
  const params = { folder: `faf/${folder}`, timestamp: Math.floor(Date.now() / 1000) };
  if (kind === 'image') params.allowed_formats = 'jpg,jpeg,png,webp,gif';
  const toSign = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  const signature = crypto.createHash('sha1').update(toSign + env.CLOUDINARY_API_SECRET).digest('hex');
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/${resourceType}/upload`,
    apiKey: env.CLOUDINARY_API_KEY,
    signature,
    params,
  };
}
module.exports = { signUpload };