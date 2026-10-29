declare module 'better-sqlite3' {
  namespace Database {
    interface Statement {
      run(...params: unknown[]): unknown;
      all(...params: unknown[]): unknown[];
    }

    interface Database {
      exec(sql: string): void;
      prepare(sql: string): Statement;
      close(): void;
    }
  }

  const Database: {
    new (filename: string): Database.Database;
  };

  export = Database;
}
