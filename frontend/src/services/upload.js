import axios from 'axios';
import api from './api';

const LIMITS = { image: 8 * 1024 * 1024, document: 10 * 1024 * 1024 };

// Uploads straight to Cloudinary with a signature from our API. Returns the https URL.
export async function uploadFile(file, kind = 'image', publicMode = false) {
  if (file.size > LIMITS[kind]) throw new Error(`File is too large (max ${LIMITS[kind] / 1024 / 1024} MB)`);
  if (kind === 'image' && !file.type.startsWith('image/')) throw new Error('Please choose an image file');
  if (kind === 'document' && !/\.(pdf|docx?)$/i.test(file.name)) throw new Error('Allowed documents: PDF, DOC, DOCX');

  const sign = publicMode ? await api.post('/public/uploads/sign') : await api.post('/files/sign', { kind });
  const { uploadUrl, apiKey, signature, params } = sign.data.data;
  const fd = new FormData();
  Object.entries(params).forEach(([k, v]) => fd.append(k, v));
  fd.append('api_key', apiKey);
  fd.append('signature', signature);
  fd.append('file', file);
  const r = await axios.post(uploadUrl, fd);
  return r.data.secure_url;
}