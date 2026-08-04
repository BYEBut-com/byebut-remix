/**
 * Documentation Generator
 * 
 * Automatically generates API documentation from code by scanning:
 * - server/routes/ - Express route handlers
 * - server/services/ - Business logic services
 * - src/components/ - React components
 * 
 * Usage:
 *   npm run generate:docs
 *   node --import tsx scripts/docs-generator.ts
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuration
const CONFIG = {
  rootDir: path.join(__dirname, '..'),
  docsDir: path.join(__dirname, '..', 'docs'),
  apiDocsDir: path.join(__dirname, '..', 'docs', 'api'),
  serverDir: path.join(__dirname, '..', 'server'),
  srcDir: path.join(__dirname, '..', 'src'),
};

interface RouteInfo {
  path: string;
  method: string;
  description?: string;
  file: string;
  line?: number;
}

interface ServiceInfo {
  name: string;
  description?: string;
  methods: MethodInfo[];
  file: string;
}

interface MethodInfo {
  name: string;
  description?: string;
  params?: string[];
  returns?: string;
}

interface ComponentInfo {
  name: string;
  description?: string;
  props?: PropInfo[];
  file: string;
}

interface PropInfo {
  name: string;
  type?: string;
  description?: string;
}

class DocsGenerator {
  private routes: RouteInfo[] = [];
  private services: ServiceInfo[] = [];
  private components: ComponentInfo[] = [];

  async generate(): Promise<void> {
    console.log('🚀 Starting documentation generation...\n');

    // Scan server routes
    await this.scanServerRoutes();
    
    // Scan server services
    await this.scanServerServices();
    
    // Scan frontend components
    await this.scanFrontendComponents();

    // Generate documentation files
    this.generateApiDocs();
    this.generateArchitectureDocs();

    console.log('✅ Documentation generated successfully!\n');
    console.log('📊 Statistics:');
    console.log(`   - Routes scanned: ${this.routes.length}`);
    console.log(`   - Services scanned: ${this.services.length}`);
    console.log(`   - Components scanned: ${this.components.length}`);
  }

  private async scanServerRoutes(): Promise<void> {
    console.log('📡 Scanning server routes...');
    const routesDir = path.join(CONFIG.serverDir, 'routes');
    
    if (!fs.existsSync(routesDir)) {
      console.warn('⚠️  Routes directory not found');
      return;
    }

    const files = fs.readdirSync(routesDir).filter(f => f.endsWith('.ts'));
    
    for (const file of files) {
      const filePath = path.join(routesDir, file);
      const content = fs.readFileSync(filePath, 'utf-8');
      
      // Extract route information from comments and code
      const routes = this.extractRoutesFromContent(content, file);
      this.routes.push(...routes);
    }

    console.log(`   ✓ Found ${this.routes.length} routes`);
  }

  private async scanServerServices(): Promise<void> {
    console.log('🔧 Scanning server services...');
    const servicesDir = path.join(CONFIG.serverDir, 'services');
    
    if (!fs.existsSync(servicesDir)) {
      console.warn('⚠️  Services directory not found');
      return;
    }

    const files = fs.readdirSync(servicesDir).filter(f => f.endsWith('.ts') && !f.includes('.test.'));
    
    for (const file of files) {
      const filePath = path.join(servicesDir, file);
      const content = fs.readFileSync(filePath, 'utf-8');
      
      const service = this.extractServiceFromContent(content, file);
      if (service) {
        this.services.push(service);
      }
    }

    console.log(`   ✓ Found ${this.services.length} services`);
  }

  private async scanFrontendComponents(): Promise<void> {
    console.log('🎨 Scanning frontend components...');
    const componentsDir = path.join(CONFIG.srcDir, 'components');
    
    if (!fs.existsSync(componentsDir)) {
      console.warn('⚠️  Components directory not found');
      return;
    }

    const scanDirectory = (dir: string, base: string = '') => {
      const items = fs.readdirSync(dir);
      
      for (const item of items) {
        const itemPath = path.join(dir, item);
        const stat = fs.statSync(itemPath);
        
        if (stat.isDirectory()) {
          scanDirectory(itemPath, path.join(base, item));
        } else if (item.endsWith('.tsx') || item.endsWith('.ts')) {
          const content = fs.readFileSync(itemPath, 'utf-8');
          const component = this.extractComponentFromContent(content, path.join(base, item));
          if (component) {
            this.components.push(component);
          }
        }
      }
    };

    scanDirectory(componentsDir);
    console.log(`   ✓ Found ${this.components.length} components`);
  }

  private extractRoutesFromContent(content: string, file: string): RouteInfo[] {
    const routes: RouteInfo[] = [];
    const lines = content.split('\n');
    
    // Common Express route patterns
    const patterns = [
      /router\.(get|post|put|delete|patch)\s*\(\s*['"`]([^'"`]+)['"`]/g,
      /app\.(get|post|put|delete|patch)\s*\(\s*['"`]([^'"`]+)['"`]/g,
    ];

    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(content)) !== null) {
        routes.push({
          method: match[1].toUpperCase(),
          path: match[2],
          file: file,
        });
      }
    }

    return routes;
  }

  private extractServiceFromContent(content: string, file: string): ServiceInfo | null {
    // Extract class name
    const classMatch = content.match(/export\s+(?:class|const)\s+(\w+)/);
    if (!classMatch) return null;

    const serviceName = classMatch[1];
    const descriptionMatch = content.match(/\/\*\*\s*\n\s*\*\s*([^*]+)/);
    const description = descriptionMatch ? descriptionMatch[1].trim() : undefined;

    // Extract methods
    const methods: MethodInfo[] = [];
    const methodPattern = /(async\s+)?(\w+)\s*\([^)]*\)\s*:\s*\w+/g;
    let methodMatch;
    
    while ((methodMatch = methodPattern.exec(content)) !== null) {
      methods.push({
        name: methodMatch[2],
      });
    }

    return {
      name: serviceName,
      description,
      methods,
      file,
    };
  }

  private extractComponentFromContent(content: string, file: string): ComponentInfo | null {
    // Extract component name
    const componentMatch = content.match(/export\s+(?:default\s+)?(?:function|const)\s+(\w+)/);
    if (!componentMatch) return null;

    const componentName = componentMatch[1];
    const descriptionMatch = content.match(/\/\*\*\s*\n\s*\*\s*([^*]+)/);
    const description = descriptionMatch ? descriptionMatch[1].trim() : undefined;

    // Extract interface props
    const props: PropInfo[] = [];
    const interfaceMatch = content.match(/interface\s+(\w+)\s*Props\s*{([^}]+)}/);
    
    if (interfaceMatch) {
      const propsContent = interfaceMatch[2];
      const propPattern = /(\w+)\s*:\s*([^;]+);?\s*\/\/?\s*(.*)/g;
      let propMatch;
      
      while ((propMatch = propPattern.exec(propsContent)) !== null) {
        props.push({
          name: propMatch[1],
          type: propMatch[2].trim(),
          description: propMatch[3].trim() || undefined,
        });
      }
    }

    return {
      name: componentName,
      description,
      props,
      file,
    };
  }

  private generateApiDocs(): void {
    console.log('📝 Generating API documentation...');
    
    // Generate routes documentation
    const routesContent = this.generateRoutesDoc();
    fs.writeFileSync(path.join(CONFIG.apiDocsDir, 'ROUTES.md'), routesContent);

    // Generate services documentation
    const servicesContent = this.generateServicesDoc();
    fs.writeFileSync(path.join(CONFIG.apiDocsDir, 'SERVICES.md'), servicesContent);

    console.log('   ✓ API documentation generated');
  }

  private generateRoutesDoc(): string {
    let content = `# API Routes Documentation

**Generated automatically from code** - Last updated: ${new Date().toISOString()}

## Overview

This document lists all API routes available in the backend server.

## Routes

`;

    // Group routes by file
    const routesByFile = this.routes.reduce((acc, route) => {
      if (!acc[route.file]) acc[route.file] = [];
      acc[route.file].push(route);
      return acc;
    }, {} as Record<string, RouteInfo[]>);

    for (const [file, routes] of Object.entries(routesByFile)) {
      content += `### ${file}\n\n`;
      
      for (const route of routes) {
        content += `#### ${route.method} ${route.path}\n\n`;
        content += `- **File**: \`${file}\`\n`;
        content += `- **Method**: ${route.method}\n`;
        content += `- **Path**: ${route.path}\n\n`;
      }
    }

    return content;
  }

  private generateServicesDoc(): string {
    let content = `# Services Documentation

**Generated automatically from code** - Last updated: ${new Date().toISOString()}

## Overview

This document lists all backend services and their methods.

## Services

`;

    for (const service of this.services) {
      content += `### ${service.name}\n\n`;
      
      if (service.description) {
        content += `${service.description}\n\n`;
      }

      content += `- **File**: \`${service.file}\`\n\n`;

      if (service.methods.length > 0) {
        content += `#### Methods\n\n`;
        for (const method of service.methods) {
          content += `- \`${method.name}\`\n`;
        }
        content += '\n';
      }
    }

    return content;
  }

  private generateArchitectureDocs(): void {
    console.log('🏗️  Generating architecture documentation...');
    
    const content = `# Architecture Overview

**Generated automatically from code** - Last updated: ${new Date().toISOString()}

## Statistics

- **API Routes**: ${this.routes.length}
- **Backend Services**: ${this.services.length}
- **Frontend Components**: ${this.components.length}

## Architecture Layers

### Frontend Layer (React + TypeScript)
- **Components**: ${this.components.length}
- **Framework**: React 19 + Vite
- **Styling**: Tailwind CSS
- **State Management**: React hooks + Supabase client

### Backend Layer (Node.js + Express)
- **API Routes**: ${this.routes.length}
- **Services**: ${this.services.length}
- **Authentication**: Supabase Auth
- **Database**: PostgreSQL (Supabase)

### Sidecar Layer (Rust)
- **Framework**: Actix-web
- **Runtime**: Tokio
- **Purpose**: Heavy computations (CO₂, curfew, sentiment)

## Data Flow

\`\`\`
Frontend (React, port 3000)
    ↓ HTTP/WebSocket
Backend (Express, port 3001)
    ↓ HTTP
Rust Sidecar (Actix-web, port 8080)
    ↓ SQLx
PostgreSQL (Supabase)
\`\`\`

## Key Services

${this.services.slice(0, 5).map(s => `- **${s.name}**: ${s.description || 'Business logic service'}`).join('\n')}
`;

    fs.writeFileSync(path.join(CONFIG.docsDir, 'architecture', 'OVERVIEW.md'), content);
    console.log('   ✓ Architecture documentation generated');
  }
}

// Run the generator
const generator = new DocsGenerator();
generator.generate().catch(console.error);
