export function getBasename(path: string) {
  return path.split(/[\\/]/).pop() || path;
}

export function getFileExtension(path: string) {
  return getFileExtensionWithDot(path).slice(1).toLowerCase();
}

export function getFileExtensionWithDot(path: string) {
  return path.match(/\.[^./\\]*$/)?.[0] || '';
}

export function removeFileExtension(path: string) {
  const extension = getFileExtensionWithDot(path);
  return extension ? path.slice(0, -extension.length) : path;
}