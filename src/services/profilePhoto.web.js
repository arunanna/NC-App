import {validateProfilePhoto} from '../domain/profile';

export function pickProfilePhoto() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/jpeg,image/png,image/webp,image/gif';
    input.oncancel = () => resolve(null);
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {resolve(null); return;}
      try {
        validateProfilePhoto({size: file.size, contentType: file.type});
        const uri = URL.createObjectURL(file);
        resolve({uri, size: file.size, contentType: file.type, readBytes: async () => new Uint8Array(await file.arrayBuffer()), cleanup: async () => URL.revokeObjectURL(uri)});
      } catch (error) {reject(error);}
    };
    input.click();
  });
}
