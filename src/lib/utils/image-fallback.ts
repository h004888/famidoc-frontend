import type { SyntheticEvent } from 'react';

export const DOCTOR_IMAGE_FALLBACK = '/images/medsev/home-one/doctor/1.jpg';

/** `onError` cho thẻ `<img>` public: đổi sang ảnh local đúng một lần để không lặp. */
export const imageFallback =
  (fallback: string = DOCTOR_IMAGE_FALLBACK) =>
  (event: SyntheticEvent<HTMLImageElement>) => {
    const image = event.currentTarget;
    if (image.getAttribute('src') !== fallback) image.src = fallback;
  };
