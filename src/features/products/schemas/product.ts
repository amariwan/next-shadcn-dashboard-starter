import * as z from 'zod';

const MAX_FILE_SIZE = 5_000_000;
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

const fileSchema = z.instanceof(File, { message: 'A file is required.' });

export const productSchema = z.object({
  image: z
    .array(fileSchema)
    .min(1, 'Image is required.')
    .refine((files) => (files[0]?.size ?? Infinity) <= MAX_FILE_SIZE, 'Max file size is 5MB.')
    .refine(
      (files) => (files[0] ? ACCEPTED_IMAGE_TYPES.includes(files[0].type) : false),
      '.jpg, .jpeg, .png and .webp files are accepted.'
    ),
  name: z.string().min(2, 'Product name must be at least 2 characters.'),
  category: z.string().min(1, 'Please select a category'),
  price: z.number({ message: 'Price is required' }),
  description: z.string().min(10, 'Description must be at least 10 characters.')
});

export type ProductFormValues = {
  image: File[];
  name: string;
  category: string;
  price: number | undefined;
  description: string;
};

/** Payload accepted by the products API routes (no file upload). */
export const productMutationSchema = z.object({
  name: z.string().min(2, 'Product name must be at least 2 characters.'),
  category: z.string().min(1, 'Please select a category'),
  price: z.number({ message: 'Price is required' }),
  description: z.string().min(10, 'Description must be at least 10 characters.')
});
