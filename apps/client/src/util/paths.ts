/** encodes a raw s3 path for use in a url, one segment at a time so slashes survive */
export function encodePath(path: string) {
  return path.split('/').map(encodeURIComponent).join('/');
}
