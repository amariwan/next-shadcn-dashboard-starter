////////////////////////////////////////////////////////////////////////////////
// 🛑 Nothing in here has anything to do with Nextjs, it's just a fake database
////////////////////////////////////////////////////////////////////////////////

import { faker } from '@faker-js/faker';
import { matchSorter } from 'match-sorter'; // For filtering
import { z } from 'zod';

export const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Define the shape of Product data
export type Product = {
  photo_url: string;
  name: string;
  description: string;
  created_at: string;
  price: number;
  id: number;
  category: string;
  updated_at: string;
};

// Mock product data store
export const fakeProducts = {
  records: [] as Product[], // Holds the list of product objects

  // Initialize with sample data
  initialize() {
    const categories = [
      'Electronics',
      'Furniture',
      'Clothing',
      'Toys',
      'Groceries',
      'Books',
      'Jewelry',
      'Beauty Products'
    ] as const;

    const generateRandomProductData = (id: number): Product => ({
      id,
      name: faker.commerce.productName(),
      description: faker.commerce.productDescription(),
      created_at: faker.date.between({ from: '2022-01-01', to: '2023-12-31' }).toISOString(),
      price: parseFloat(faker.commerce.price({ min: 5, max: 500, dec: 2 })),
      photo_url: `https://api.slingacademy.com/public/sample-products/${id}.png`,
      category: faker.helpers.arrayElement(categories),
      updated_at: faker.date.recent().toISOString()
    });

    this.records = Array.from({ length: 20 }, (_, i) => generateRandomProductData(i + 1));
  },

  // Get all products with optional category filtering and search
  async getAll({
    categories = [],
    search
  }: {
    categories?: string[] | undefined;
    search?: string | undefined;
  }) {
    let products = [...this.records];

    // Filter products based on selected categories
    if (categories.length > 0) {
      products = products.filter((product) => categories.includes(product.category));
    }

    // Search functionality across multiple fields
    if (search) {
      products = matchSorter(products, search, {
        keys: ['name', 'description', 'category']
      });
    }

    return products;
  },

  // Get paginated results with optional category filtering, search, and sorting
  async getProducts({
    page = 1,
    limit = 10,
    categories,
    search,
    sort
  }: {
    page?: number | undefined;
    limit?: number | undefined;
    categories?: string | string[] | undefined;
    search?: string | undefined;
    sort?: string | undefined;
  }) {
    await delay(1000);
    const categoriesArray = categories
      ? Array.isArray(categories)
        ? categories
        : categories.split(/[.,]/)
      : [];
    const allProducts = await this.getAll({
      categories: categoriesArray,
      ...(search ? { search } : {})
    });

    // Sorting
    if (sort) {
      try {
        const sortItems = z
          .array(z.object({ id: z.string(), desc: z.boolean() }))
          .parse(JSON.parse(sort));
        const firstSort = sortItems[0];
        if (firstSort) {
          const { id, desc } = firstSort;
          allProducts.sort((a, b) => {
            const aVal = (a as Record<string, unknown>)[id];
            const bVal = (b as Record<string, unknown>)[id];
            if (typeof aVal === 'number' && typeof bVal === 'number') {
              return desc ? bVal - aVal : aVal - bVal;
            }
            const aStr = (
              typeof aVal === 'string' || typeof aVal === 'number' || typeof aVal === 'boolean'
                ? String(aVal)
                : ''
            ).toLowerCase();
            const bStr = (
              typeof bVal === 'string' || typeof bVal === 'number' || typeof bVal === 'boolean'
                ? String(bVal)
                : ''
            ).toLowerCase();
            return desc ? bStr.localeCompare(aStr) : aStr.localeCompare(bStr);
          });
        }
      } catch {
        // Invalid sort param — ignore
      }
    }

    const totalProducts = allProducts.length;

    // Pagination logic
    const offset = (page - 1) * limit;
    const paginatedProducts = allProducts.slice(offset, offset + limit);

    // Mock current time
    const currentTime = new Date().toISOString();

    // Return paginated response
    return {
      success: true,
      time: currentTime,
      message: 'Sample data for testing and learning purposes',
      total_products: totalProducts,
      offset,
      limit,
      products: paginatedProducts
    };
  },

  // Get a specific product by its ID
  async getProductById(id: number) {
    await delay(3000); // Simulate a slow API call

    // Find the product by its ID
    const product = this.records.find((product) => product.id === id);
    const currentTime = new Date().toISOString();

    if (!product) {
      return {
        success: false,
        time: currentTime,
        message: `Product with ID ${id} not found`,
        product: null
      };
    }

    return {
      success: true,
      time: currentTime,
      message: `Product with ID ${id} found`,
      product
    };
  },

  // Create a new product
  async createProduct(data: Omit<Product, 'id' | 'created_at' | 'updated_at' | 'photo_url'>) {
    await delay(1000);

    const newProduct: Product = {
      ...data,
      id: this.records.length + 1,
      photo_url: `https://api.slingacademy.com/public/sample-products/${this.records.length + 1}.png`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    this.records.push(newProduct);

    return {
      success: true,
      message: 'Product created successfully',
      product: newProduct
    };
  },

  // Update an existing product
  async updateProduct(
    id: number,
    data: Omit<Product, 'id' | 'created_at' | 'updated_at' | 'photo_url'>
  ) {
    await delay(1000);

    const index = this.records.findIndex((product) => product.id === id);

    const existing = this.records[index];
    if (!existing) {
      return {
        success: false,
        message: `Product with ID ${id} not found`
      };
    }

    this.records[index] = {
      ...existing,
      ...data,
      updated_at: new Date().toISOString()
    };

    return {
      success: true,
      message: 'Product updated successfully',
      product: this.records[index]
    };
  },

  // Delete a product
  async deleteProduct(id: number) {
    await delay(1000);

    const index = this.records.findIndex((product) => product.id === id);

    if (index === -1) {
      return { success: false, message: `Product with ID ${id} not found` };
    }

    this.records.splice(index, 1);

    return {
      success: true,
      message: 'Product deleted successfully'
    };
  }
};

// Initialize sample products
fakeProducts.initialize();
