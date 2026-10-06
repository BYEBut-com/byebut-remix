/**
 * Supabase Universal Mock
 *
 * Proporciona un mock completo y flexible de Supabase con almacenamiento
 * en memoria para operaciones CRUD reales en tests de integración.
 */

import { vi } from 'vitest';

export interface MockQueryResult {
  data: any;
  error: any;
}

export function createSupabaseMock() {
  const store: Map<string, any[]> = new Map();

  function getTableData(table: string): any[] {
    if (!store.has(table)) {
      store.set(table, []);
    }
    return store.get(table)!;
  }

  function createTableBuilder(tableName: string) {
    const filters: Array<(item: any) => boolean> = [];
    let sortFn: ((a: any, b: any) => number) | null = null;
    let limitCount: number | null = null;
    let isSingle = false;
    let pendingAction: 'select' | 'insert' | 'update' | 'delete' = 'select';
    let insertedData: any = null;
    let updatePayload: any = null;
    let customResult: MockQueryResult | null = null;

    const builder: any = {
      // Control / Overrides
      setMockResult(mockResult: MockQueryResult) {
        customResult = mockResult;
        return builder;
      },
      setMockError(error: Error) {
        customResult = { data: null, error };
        return builder;
      },

      select(columns?: string) {
        // If not following an insert, it's a regular select
        if (pendingAction !== 'insert') {
          pendingAction = 'select';
        }
        return builder;
      },

      insert(data: any) {
        pendingAction = 'insert';
        const table = getTableData(tableName);
        const items = Array.isArray(data) ? data : [data];
        const created = items.map((item) => ({
          id: item.id || `mock-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          created_at: item.created_at || new Date().toISOString(),
          enforcement_status:
            item.enforcement_status !== undefined ? item.enforcement_status : 'unlocked',
          is_active: item.is_active !== undefined ? item.is_active : true,
          ...item,
        }));
        table.push(...created);
        insertedData = Array.isArray(data) ? created : created[0];
        return builder;
      },

      update(data: any) {
        pendingAction = 'update';
        updatePayload = data;
        return builder;
      },

      delete() {
        pendingAction = 'delete';
        return builder;
      },

      upsert(data: any) {
        return builder.insert(data);
      },

      // Filtros
      eq(column: string, value: any) {
        filters.push((item) => item && item[column] === value);
        return builder;
      },
      neq(column: string, value: any) {
        filters.push((item) => item && item[column] !== value);
        return builder;
      },
      gt(column: string, value: any) {
        filters.push((item) => item && item[column] > value);
        return builder;
      },
      gte(column: string, value: any) {
        filters.push((item) => item && item[column] >= value);
        return builder;
      },
      lt(column: string, value: any) {
        filters.push((item) => item && item[column] < value);
        return builder;
      },
      lte(column: string, value: any) {
        filters.push((item) => item && item[column] <= value);
        return builder;
      },
      in(column: string, values: any[]) {
        filters.push((item) => item && values.includes(item[column]));
        return builder;
      },
      is(column: string, value: any) {
        filters.push((item) => item && item[column] === value);
        return builder;
      },
      like(column: string, value: any) {
        return builder;
      },
      ilike(column: string, value: any) {
        return builder;
      },
      contains(column: string, value: any) {
        return builder;
      },
      containedBy(column: string, value: any) {
        return builder;
      },
      rangeGt: () => builder,
      rangeGte: () => builder,
      rangeLt: () => builder,
      rangeLte: () => builder,
      rangeAdjacent: () => builder,
      overlaps: () => builder,

      order(column: string, options?: { ascending?: boolean }) {
        const asc = options?.ascending !== false;
        sortFn = (a: any, b: any) => {
          if (a[column] < b[column]) return asc ? -1 : 1;
          if (a[column] > b[column]) return asc ? 1 : -1;
          return 0;
        };
        return builder;
      },

      limit(count: number) {
        limitCount = count;
        return builder;
      },

      offset(count: number) {
        return builder;
      },

      range(from: number, to: number) {
        return builder;
      },

      single() {
        isSingle = true;
        return builder;
      },

      maybeSingle() {
        isSingle = true;
        return builder;
      },

      execute() {
        if (customResult) return customResult;

        const table = getTableData(tableName);

        if (pendingAction === 'insert') {
          return {
            data: isSingle && Array.isArray(insertedData) ? insertedData[0] : insertedData,
            error: null,
          };
        }

        if (pendingAction === 'delete') {
          const remaining: any[] = [];
          const deleted: any[] = [];
          for (const item of table) {
            const matches = filters.every((fn) => fn(item));
            if (matches) {
              deleted.push(item);
            } else {
              remaining.push(item);
            }
          }
          store.set(tableName, remaining);
          return { data: deleted, error: null };
        }

        if (pendingAction === 'update') {
          const updated: any[] = [];
          for (let i = 0; i < table.length; i++) {
            const matches = filters.every((fn) => fn(table[i]));
            if (matches) {
              table[i] = { ...table[i], ...updatePayload, updated_at: new Date().toISOString() };
              updated.push(table[i]);
            }
          }
          return { data: isSingle ? updated[0] || null : updated, error: null };
        }

        // Select action
        let results = table.filter((item) => filters.every((fn) => fn(item)));
        if (sortFn) results.sort(sortFn);
        if (limitCount !== null) results = results.slice(0, limitCount);

        if (isSingle) {
          return { data: results[0] || null, error: null };
        }

        return { data: results, error: null };
      },

      then(onFulfilled?: any, onRejected?: any) {
        const result = builder.execute();
        return Promise.resolve(result).then(onFulfilled, onRejected);
      },
    };

    return builder;
  }

  const mock = {
    from: vi.fn((table: string) => createTableBuilder(table)),

    rpc: vi.fn(async (fnName: string, params?: any) => ({
      data: null,
      error: null,
    })),

    auth: {
      getSession: vi.fn(async () => ({
        data: { session: null },
        error: null,
      })),
      getUser: vi.fn(async () => ({
        data: { user: null },
        error: null,
      })),
    },

    __setTableData: (table: string, data: any[]) => {
      store.set(table, Array.isArray(data) ? [...data] : [data]);
    },

    __getTableData: (table: string) => {
      return store.get(table) || [];
    },

    __reset: () => {
      store.clear();
    },
  };

  return mock;
}

export const supabaseMockFactory = {
  create: () => createSupabaseMock(),
  createWithData: (tables: Record<string, any[]>) => {
    const mock = createSupabaseMock();
    Object.entries(tables).forEach(([table, data]) => {
      mock.__setTableData(table, data);
    });
    return mock;
  },
};
