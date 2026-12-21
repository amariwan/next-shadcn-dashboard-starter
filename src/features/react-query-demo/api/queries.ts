import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';

const pokemonSchema = z.object({
  id: z.number(),
  name: z.string(),
  sprites: z.object({
    front_shiny: z.string(),
    front_default: z.string()
  }),
  types: z.array(z.object({ type: z.object({ name: z.string() }) })),
  stats: z.array(z.object({ base_stat: z.number(), stat: z.object({ name: z.string() }) })),
  height: z.number(),
  weight: z.number()
});

export type Pokemon = z.infer<typeof pokemonSchema>;

export const pokemonOptions = (id: number = 25) =>
  queryOptions({
    queryKey: ['pokemon', id],
    queryFn: async (): Promise<Pokemon> => {
      const response = await fetch(`https://pokeapi.co/api/v2/pokemon/${id}`);
      if (!response.ok) throw new Error('Failed to fetch pokemon');
      const body: unknown = await response.json();
      return pokemonSchema.parse(body);
    }
  });
