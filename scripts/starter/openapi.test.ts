import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { generateApiClient } from './openapi';

const SPEC = path.join(import.meta.dir, '../starter-fixtures/openapi/petstore.json');

function spec(): unknown {
  return JSON.parse(readFileSync(SPEC, 'utf8'));
}

describe('OpenAPI client generation', () => {
  it('generates one function per operation', () => {
    const generated = generateApiClient(spec());
    expect(generated.operations).toEqual(['listPets', 'createPet', 'getPet']);
    expect(generated.types).toEqual(['Pet', 'NewPet']);
  });

  it('generates component types with required and nullable fields', () => {
    const content = generateApiClient(spec()).content;
    expect(content).toContain('export interface Pet {');
    expect(content).toContain('id: string;');
    expect(content).toContain('tag?: string | null;');
    expect(content).toContain('export interface NewPet {');
    expect(content).toContain('name: string;');
  });

  it('encodes path params, query params and JSON bodies', () => {
    const content = generateApiClient(spec()).content;
    expect(content).toContain('encodeURIComponent(params.petId)');
    expect(content).toContain("search.set('limit'");
    expect(content).toContain('body: JSON.stringify(params.body)');
    expect(content).toMatch(/getPet\(config: ApiConfig, params: \{ petId: string \}\): Promise<Pet>/);
    expect(content).toMatch(/createPet\(config: ApiConfig, params: \{ body: NewPet \}\): Promise<Pet>/);
    expect(content).toMatch(/listPets\(config: ApiConfig, params: \{ limit\?: number \}\): Promise<Array<Pet>>/);
  });

  it('rejects an invalid document', () => {
    expect(() => generateApiClient({ openapi: '3.0.0' })).toThrow();
  });
});
