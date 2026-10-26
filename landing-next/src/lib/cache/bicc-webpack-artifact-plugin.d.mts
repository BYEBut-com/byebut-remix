export interface BiccWebpackArtifactPluginOptions {
  baseUrl: string;
  token?: string;
  compilerName: string;
}

export class BiccWebpackArtifactPlugin {
  constructor(options: BiccWebpackArtifactPluginOptions);
  apply(compiler: {
    hooks: {
      thisCompilation: {
        tap(name: string, callback: (compilation: {
          fullHash?: string;
          hash?: string;
          assets: Record<string, { source(): string | Uint8Array }>;
          hooks: {
            processAssets: {
              tapPromise(
                options: { name: string; stage: number },
                callback: () => Promise<void>,
              ): void;
            };
          };
        }) => void): void;
      };
    };
    webpack: {
      Compilation: {
        PROCESS_ASSETS_STAGE_REPORT: number;
      };
    };
    getInfrastructureLogger(name: string): { warn(message: string): void };
  }): void;
}
