export function validateUpload(file, folder = 'products') {
  const imageTypes = { 'image/jpeg': ['jpg','jpeg'], 'image/png': ['png'], 'image/webp': ['webp'], 'image/gif': ['gif'] };
  const documentTypes = { 'application/pdf': ['pdf'], 'text/plain': ['txt'], 'application/msword': ['doc'], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'] };
  const types = folder === 'chat' ? { ...imageTypes, ...documentTypes } : imageTypes;
  const extension = String(file?.name || '').split('.').at(-1).toLowerCase();
  const limit = folder === 'chat' ? 10 * 1024 * 1024 : 5 * 1024 * 1024;
  if (!file || !types[file.type]?.includes(extension) || file.size <= 0 || file.size > limit) throw new Error('Unsupported upload type or size');
  return extension;
}
